import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool, type PoolClient } from "pg";
import { withDbTransaction, type DbExecutor } from "@/db";
import * as schema from "@/db/schema";
import {
  fetchFrankfurterMonthlyRates,
  type MonthlyRateVersion,
} from "./frankfurter-provider";
import {
  BOI_MONTHLY_SOURCE_PREFIX,
  canonicalFxKey,
  FRANKFURTER_MONTHLY_SOURCE_PREFIX,
  type FxRateKey,
} from "./rate-keys";
import { SEED_BOI_MONTHLY_AVERAGE_SOURCE } from "./seed-boi-monthly-averages";

import {
  drainWorkspaceRepairPage,
  enqueueWorkspaceRepairs,
  type RepairPage,
} from "./workspace-repair-queue";

type Claim = FxRateKey & {
  id: string;
  phase: "fetch" | "refresh" | "repair";
  attempts: number;
  cached: boolean;
};

type WorkerOptions = {
  fetchRates: (
    currency: string,
    yearMonths: readonly string[],
  ) => Promise<MonthlyRateVersion[]>;
  repairPage: RepairPage;
};

function groupAdjacent(claims: Claim[]) {
  const groups: Claim[][] = [];
  for (const claim of claims.sort(
    (a, b) =>
      a.baseCurrency.localeCompare(b.baseCurrency) ||
      a.yearMonth.localeCompare(b.yearMonth),
  )) {
    const group = groups.at(-1);
    const previous = group?.at(-1);
    if (
      previous &&
      group &&
      previous.attempts === 0 &&
      claim.attempts === 0 &&
      previous.baseCurrency === claim.baseCurrency
    ) {
      const nextMonth = new Date(previous.yearMonth);
      nextMonth.setUTCMonth(nextMonth.getUTCMonth() + 1);
      if (nextMonth.toISOString().slice(0, 10) === claim.yearMonth) {
        group.push(claim);
        continue;
      }
    }
    groups.push([claim]);
  }
  return groups;
}

export async function drainFxRateRequests(
  db: DbExecutor,
  options: WorkerOptions,
) {
  const lease = randomUUID();
  const { rows } = await db.execute<Claim>(sql`
    with batch as (
      select id from public.fx_rate_requests where available_at <= now()
      order by available_at, year_month, base_currency limit 8 for update skip locked
    )
    update public.fx_rate_requests r set lease=${lease}, available_at=now()+interval '5 minutes'
    from batch where r.id=batch.id
    returning r.id,r.base_currency as "baseCurrency",r.quote_currency as "quoteCurrency",
      r.year_month::text as "yearMonth",r.phase,r.attempts, exists (
        select from public.exchange_rate_monthly c where (c.base_currency,c.quote_currency,c.year_month)
          =(r.base_currency,r.quote_currency,r.year_month) and c.average_rate>0
          and (starts_with(c.source_name,${FRANKFURTER_MONTHLY_SOURCE_PREFIX})
            or starts_with(c.source_name,${BOI_MONTHLY_SOURCE_PREFIX})
            or c.source_name=${SEED_BOI_MONTHLY_AVERAGE_SOURCE})
      ) as cached
  `);

  async function retry(id: string, error: unknown) {
    const message =
      error instanceof Error ? error.message.slice(0, 500) : "FX worker failed";
    await db.execute(sql`update public.fx_rate_requests set attempts=attempts+1, lease=null,
      available_at=now()+ interval '1 minute' * power(2,least(attempts,10)),last_error=${message}, failed_at=now()
      where id=${id} and lease=${lease}`);
  }
  async function queueRepairs(row: Claim) {
    try {
      await db.transaction(async (tx) => {
        await enqueueWorkspaceRepairs(tx, row);
        // Lock before clearing: a competing enqueue either marks this claim or inserts the next one.
        const deleted =
          await tx.execute(sql`delete from public.fx_rate_requests where id=${row.id} and lease=${lease}
          and not requested_during_repair returning id`);
        if (!deleted.rowCount) {
          await tx.execute(sql`update public.fx_rate_requests set lease=null,requested_during_repair=false,
            attempts=0,last_error=null,failed_at=null,available_at=now() where id=${row.id} and lease=${lease}`);
        }
      });
    } catch (error) {
      await retry(row.id, error);
    }
  }
  for (const group of groupAdjacent(
    rows.filter(
      (row) =>
        row.phase === "refresh" || (row.phase === "fetch" && !row.cached),
    ),
  )) {
    try {
      const rates = await options.fetchRates(
        group[0].baseCurrency,
        group.map((row) => row.yearMonth),
      );
      await db.transaction(async (tx) => {
        for (const row of group) {
          const rate = rates.find((rate) => rate.yearMonth === row.yearMonth);
          if (!rate) throw new Error("Incomplete monthly rate batch");
          const advanced =
            await tx.execute(sql`update public.fx_rate_requests set phase='repair',attempts=0,
            last_error=null,failed_at=null where id=${row.id} and lease=${lease} returning id`);
          if (!advanced.rowCount) continue;
          if (row.phase === "refresh") {
            const previous = (
              await tx.execute<{
                source_name: string;
              }>(sql`select source_name from public.exchange_rate_monthly
              where base_currency=${row.baseCurrency} and quote_currency=${row.quoteCurrency} and year_month=${row.yearMonth}
                and starts_with(source_name,${FRANKFURTER_MONTHLY_SOURCE_PREFIX})
              order by fetched_at desc,id desc limit 1`)
            ).rows[0];
            if (previous?.source_name.split("/")[0] === rate.sourceName)
              continue;
            // A return to an earlier published value is a new revision, too.
            rate.sourceName += "/" + lease;
          }
          await tx
            .insert(schema.exchangeRateMonthly)
            .values(rate)
            .onConflictDoNothing();
        }
      });
      for (const row of group) await queueRepairs(row);
    } catch (error) {
      for (const row of group) await retry(row.id, error);
    }
  }
  for (const row of rows.filter(
    (row) => row.phase === "repair" || (row.phase === "fetch" && row.cached),
  )) {
    if (row.phase === "fetch") {
      await db.execute(
        sql`update public.fx_rate_requests set phase='repair', attempts=0 where id=${row.id} and lease=${lease}`,
      );
    }
    await queueRepairs(row);
  }
  const page = await drainWorkspaceRepairPage(db, options.repairPage);
  const [status] = (
    await db.execute<{
      pending: number;
      oldestMonth: string | null;
      lastFailure: string | null;
    }>(sql`select count(*)::int as pending, min(year_month)::text as "oldestMonth",
    (array_agg(last_error order by failed_at desc) filter (where last_error is not null))[1] as "lastFailure"
    from (select year_month,last_error,failed_at from public.fx_rate_requests union all
      select year_month,last_error,failed_at from app.fx_workspace_repairs) pending_work`)
  ).rows;
  return {
    claimed: rows.length + page.claimed,
    repaired: page.completed,
    ...status,
  };
}

let workerPool: Pool | undefined;

function connectAsFxWorker(pool: Pool) {
  // Supabase's session pooler ignores the startup role option, so the restricted
  // login would otherwise keep its own empty privileges.
  const connect = pool.connect.bind(pool);
  pool.connect = ((callback?: (error: Error | undefined, client: PoolClient, release: () => void) => void) => {
    const assume = (client: PoolClient) => client.query("set role homebooks_fx_worker");
    if (callback) {
      return connect((error, client, release) => {
        if (error || !client) {
          callback(error ?? new Error("FX worker connection failed"), client as PoolClient, release);
          return;
        }
        assume(client).then(
          () => callback(undefined, client, release),
          (roleError: Error) => {
            release();
            callback(roleError, client, release);
          },
        );
      });
    }
    return connect().then(async (client) => {
      try {
        await assume(client);
        return client;
      } catch (error) {
        client.release();
        throw error;
      }
    });
  }) as Pool["connect"];
  return pool;
}

export async function runFxWorker(refresh?: FxRateKey) {
  const url = process.env.FX_WORKER_DATABASE_URL;
  if (!url) throw new Error("FX_WORKER_DATABASE_URL is required");
  // This role has cache INSERT and queue access, with no household table grants.
  workerPool ??= connectAsFxWorker(new Pool({
    connectionString: url,
    max: 2,
    options: "-c role=homebooks_fx_worker",
    connectionTimeoutMillis: 5000,
    idleTimeoutMillis: 10000,
  }));
  const db = drizzle(workerPool, { schema });
  if (refresh) {
    const key = canonicalFxKey(refresh);
    const currentMonth = new Date().toISOString().slice(0, 7);
    if (!key || key.yearMonth.slice(0, 7) >= currentMonth)
      throw new Error("Expected a supported pair and completed month");
    await db.execute(sql`insert into public.fx_rate_requests(base_currency,quote_currency,year_month,phase)
      values (${key.baseCurrency},${key.quoteCurrency},${key.yearMonth},'refresh')
      on conflict (base_currency,quote_currency,year_month) do nothing`);
  }
  const { reconcilePendingFxForWorkspace } =
    await import("./backfill-imported-fx");
  const options: WorkerOptions = {
    fetchRates: fetchFrankfurterMonthlyRates,
    repairPage: (context, key, cursor) =>
      withDbTransaction(context.userId, async (tx) => {
        await tx.execute(sql`set local lock_timeout='2s'`);
        return reconcilePendingFxForWorkspace(context, tx, key, cursor);
      }),
  };
  const deadline = Date.now() + 60_000;
  let claimed = 0;
  let repaired = 0;
  let status;
  do {
    status = await drainFxRateRequests(db, options);
    claimed += status.claimed;
    repaired += status.repaired;
  } while (status.claimed > 0 && Date.now() < deadline);
  return { ...status, claimed, repaired };
}
