import { AsyncLocalStorage } from "node:async_hooks";

import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool, type PoolClient } from "pg";

import * as schema from "@/db/schema";
import { getFinappAuthMode } from "@/lib/supabase/config";
import {
  recordDatabaseUnit,
  recordPoolAcquisition,
  recordPoolWait,
  recordRlsSetup,
  recordSqlStatement,
  withTelemetrySpan,
} from "@/lib/telemetry/server";

let pool: Pool | undefined;
let database: NodePgDatabase<typeof schema> | undefined;
let validatedConnectionString: string | undefined;
const customPools = new Map<string, Pool>();

const globalForDb = globalThis as typeof globalThis & {
  finappPool?: Pool;
  finappDatabase?: NodePgDatabase<typeof schema>;
  finappDatabaseConnectionString?: string;
};

const activeExecutor = new AsyncLocalStorage<DbExecutor>();

const wrappedClient = Symbol("finappWrappedClient");
const BYPASS_DATABASE_USERS = new Set([
  "postgres",
  "service_role",
  "supabase_admin",
  "supabase_auth_admin",
  "supabase_storage_admin",
]);

type WrappedPoolClient = PoolClient & {
  [wrappedClient]?: boolean;
};

/**
 * The only executor type repositories and services should need to know about.
 * A transaction executor has the same Drizzle query surface as the root DB,
 * while making its connection and RLS lifetime explicit at the unit boundary.
 */
type RootDb = NodePgDatabase<typeof schema>;
export type DbTransaction = Parameters<Parameters<RootDb["transaction"]>[0]>[0];
export type DbExecutor = RootDb | DbTransaction;

function usesTransactionPooler(connectionString: string) {
  try {
    return new URL(connectionString).port === "6543";
  } catch {
    return false;
  }
}

function wrapClientForCurrentUser(client: PoolClient) {
  const scopedClient = client as WrappedPoolClient;

  if (scopedClient[wrappedClient]) {
    return scopedClient;
  }

  const originalQuery = scopedClient.query.bind(scopedClient);

  scopedClient.query = (async (...args: unknown[]) => {
    recordSqlStatement();
    return (originalQuery as (...queryArgs: unknown[]) => unknown)(...args);
  }) as PoolClient["query"];

  scopedClient[wrappedClient] = true;
  return scopedClient;
}

function createPool(connectionString: string, ca?: string) {
  const transactionPooler = usesTransactionPooler(connectionString);
  const poolMax = getPoolMax();
  const nextPool = new Pool({
    connectionString,
    ...(ca ? { ssl: { ca } } : {}),
    // Hosted Supabase session poolers have a small project-wide client limit.
    // Keep this configurable for deployments with a different connection budget,
    // but avoid pg's default of 10 connections per app process.
    max: poolMax,
    idleTimeoutMillis: 10_000,
    // A sleeping hosted database or a busy serverless function can take longer
    // than ten seconds to hand out a connection. Failing the whole app shell
    // during that window makes a transient database wake-up look like an app
    // error. Keep this configurable for deployments with tighter limits.
    connectionTimeoutMillis: getConnectionTimeoutMillis(),
  });
  const originalConnect = nextPool.connect.bind(nextPool);

  nextPool.connect = (async () => {
    const acquireStartedAt = performance.now();
    const client = await withTelemetrySpan<PoolClient>(
      "db.pool-acquire",
      () => originalConnect(),
      {
        poolMax,
        poolTotalCount: nextPool.totalCount,
        poolIdleCount: nextPool.idleCount,
        poolWaitingCount: nextPool.waitingCount,
      },
    );
    recordPoolAcquisition();
    recordPoolWait(Number((performance.now() - acquireStartedAt).toFixed(2)));
    recordDatabaseUnit();
    // Reset pooled connections before handing them to a request. This keeps
    // the preservation above safe when the previous request belonged to a
    // different authenticated user.
    await client.query("select set_config('app.current_user_id', '', false)");
    return wrapClientForCurrentUser(client);
  }) as Pool["connect"];

  nextPool.query = (async (...args: unknown[]) => {
    const client = await nextPool.connect();

    if (!transactionPooler) {
      try {
        return await (client.query as (...queryArgs: unknown[]) => unknown)(...args);
      } finally {
        client.release();
      }
    }

    try {
      await client.query("begin");
      const result = await (client.query as (...queryArgs: unknown[]) => unknown)(...args);
      await client.query("commit");
      return result;
    } catch (error) {
      await client.query("rollback").catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }) as Pool["query"];

  return nextPool;
}

function getConnectionTimeoutMillis() {
  const configuredTimeout = Number(
    process.env.FINAPP_DB_CONNECTION_TIMEOUT_MS ?? "30000",
  );

  if (!Number.isInteger(configuredTimeout) || configuredTimeout < 1_000) {
    throw new Error("FINAPP_DB_CONNECTION_TIMEOUT_MS must be an integer of at least 1000.");
  }

  return configuredTimeout;
}

function getPoolMax() {
  const isServerless =
    process.env.VERCEL === "1"
    || Boolean(process.env.AWS_LAMBDA_FUNCTION_NAME)
    || Boolean(process.env.FUNCTIONS_WORKER_RUNTIME);
  const configuredMax = Number(
    process.env.FINAPP_DB_POOL_MAX ?? (isServerless ? "1" : "4"),
  );

  if (!Number.isInteger(configuredMax) || configuredMax < 1) {
    throw new Error("FINAPP_DB_POOL_MAX must be a positive integer.");
  }

  return configuredMax;
}

function assertHostedDatabaseRole(connectionString: string) {
  if (
    getFinappAuthMode() !== "supabase"
    || process.env.FINAPP_ALLOW_BYPASS_DATABASE_URL === "1"
  ) {
    return;
  }

  let username = "";

  try {
    username = new URL(connectionString).username;
  } catch {
    throw new Error("DATABASE_URL must be a valid URL.");
  }

  if (BYPASS_DATABASE_USERS.has(username)) {
    throw new Error(
      "Hosted app traffic must use a non-bypass database role so Postgres RLS is enforced. Use admin/postgres credentials only for migrations or maintenance, or set FINAPP_ALLOW_BYPASS_DATABASE_URL=1 for a one-off maintenance process.",
    );
  }
}

export function getDb(): DbExecutor {
  const executor = activeExecutor.getStore();
  if (executor) {
    return executor;
  }

  const connectionString = process.env.DATABASE_URL;

  if (!connectionString) {
    throw new Error("DATABASE_URL is not set");
  }

  if (validatedConnectionString !== connectionString) {
    assertHostedDatabaseRole(connectionString);
    validatedConnectionString = connectionString;
  }

  if (!pool) {
    pool =
      globalForDb.finappDatabaseConnectionString === connectionString
        ? globalForDb.finappPool
        : undefined;
  }

  if (!pool) {
    pool = createPool(connectionString);
    globalForDb.finappPool = pool;
    globalForDb.finappDatabaseConnectionString = connectionString;
  }

  if (!database) {
    database =
      globalForDb.finappDatabaseConnectionString === connectionString
        ? globalForDb.finappDatabase
        : undefined;
  }

  if (!database) {
    database = drizzle(pool, { schema });
    globalForDb.finappDatabase = database;
  }

  return database;
}

/**
 * Run one short database unit with one connection and one transaction-local
 * RLS identity. The callback must contain database work only; Auth, Storage,
 * parsing, and other network work belong before or after this boundary.
 */
function getCustomPool(connectionString: string, ca?: string) {
  const key = `${connectionString}\0${ca ?? ""}`;
  let customPool = customPools.get(key);
  if (!customPool) {
    customPool = createPool(connectionString, ca);
    customPools.set(key, customPool);
  }
  return customPool;
}

export async function withDbTransaction<T>(
  currentUserId: string,
  callback: (executor: DbExecutor) => Promise<T>,
  options?: { readOnly?: boolean; connectionString?: string; ca?: string },
) {
  const transactionPool = options?.connectionString
    ? getCustomPool(options.connectionString, options.ca)
    : getPool();
  const client = (await transactionPool.connect()) as WrappedPoolClient;

  return withTelemetrySpan("db.transaction", async () => {
    try {
      const connection = drizzle(client, { schema });
      // Pass Drizzle's transaction object to services. Their nested transactions
      // must use savepoints so only this boundary commits the transaction-local identity.
      return await connection.transaction(
        async (executor) => {
          recordRlsSetup();
          await client.query(
            "select set_config('app.current_user_id', $1, true)",
            [currentUserId],
          );
          return activeExecutor.run(executor, () => callback(executor));
        },
        options?.readOnly
          ? { isolationLevel: "repeatable read", accessMode: "read only" }
          : undefined,
      );
    } finally {
      client.release();
    }
  });
}

function getPool() {
  // getDb() owns validation and lazy initialization; the executor shares the
  // same pool without exposing it to repositories or services.
  getDb();
  if (!pool) {
    throw new Error("Database pool was not initialized.");
  }
  return pool;
}
