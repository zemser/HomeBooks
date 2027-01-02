import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test, { beforeEach } from "node:test";

import { createClient } from "@supabase/supabase-js";

import { GET } from "../../src/app/api/cron/failed-imports/route";
import { cleanupFailedImportFiles } from "../../src/features/imports/failed-import-cleanup";
import { noRealtimeOptions } from "../../src/lib/supabase/noop-websocket";

const now = new Date("2027-01-02T12:00:00Z");
const hoursAgo = (hours: number) => new Date(now.getTime() - hours * 3_600_000).toISOString();

function importRow(id: string, completedHoursAgo: number | null, createdHoursAgo = 100) {
  return {
    id,
    storage_path: `tmp/workspaces/w/imports/${id}/file.csv`,
    completed_at: completedHoursAgo === null ? null : hoursAgo(completedHoursAgo),
    updated_at: null,
    created_at: hoursAgo(createdHoursAgo),
  };
}

/** Real supabase-js client over a fake network, so the actual requests are checked. */
function fakeSupabase(
  rows: ReturnType<typeof importRow>[],
  options: { stored?: string[]; lookupFails?: boolean; removeFails?: boolean } = {},
) {
  const lookups: URL[] = [];
  const removals: string[][] = [];
  const stored = new Set(options.stored ?? rows.map((row) => row.storage_path));
  const supabase = createClient("https://test.supabase.co", "test-secret", {
    ...noRealtimeOptions,
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: async (input, init) => {
        const url = new URL(String(input));
        if (url.pathname === "/rest/v1/imports") {
          lookups.push(url);
          if (options.lookupFails) return Response.json({ message: "denied" }, { status: 403 });
          const after = url.searchParams.get("id")?.replace("gt.", "") ?? "";
          const limit = Number(url.searchParams.get("limit"));
          return Response.json(rows.filter((row) => row.id > after).slice(0, limit));
        }
        assert.equal(init?.method, "DELETE");
        assert.equal(url.pathname, "/storage/v1/object/import-files");
        if (options.removeFails) return Response.json({ message: "offline" }, { status: 500 });
        const { prefixes } = JSON.parse(String(init?.body)) as { prefixes: string[] };
        removals.push(prefixes);
        return Response.json(prefixes.filter((path) => stored.delete(path)).map((name) => ({ name })));
      },
    },
  });
  return { supabase, lookups, removals };
}

beforeEach(() => {
  process.env.FINAPP_IMPORT_STORAGE = "supabase";
  delete process.env.SUPABASE_IMPORT_BUCKET;
  delete process.env.FINAPP_FAILED_IMPORT_FILE_TTL_HOURS;
});

test("deletes only files of failed imports older than the TTL", async () => {
  const fake = fakeSupabase([importRow("a", 25), importRow("b", 23), importRow("c", null, 30)]);
  const result = await cleanupFailedImportFiles({ now, supabase: fake.supabase });

  assert.equal(fake.lookups[0].searchParams.get("import_status"), "eq.failed");
  assert.equal(fake.lookups[0].searchParams.get("storage_path"), "like.tmp/%");
  assert.deepEqual(fake.removals, [[
    "tmp/workspaces/w/imports/a/file.csv",
    "tmp/workspaces/w/imports/c/file.csv",
  ]]);
  assert.equal(result.enabled && result.deleted, 2);
});

test("dry run lists expired files without deleting", async () => {
  const fake = fakeSupabase([importRow("a", 25)]);
  const result = await cleanupFailedImportFiles({ now, dryRun: true, supabase: fake.supabase });
  assert.deepEqual(result.enabled && result.expiredPaths, ["tmp/workspaces/w/imports/a/file.csv"]);
  assert.equal(fake.removals.length, 0);
});

test("covers every page and counts only files storage really removed", async () => {
  const rows = Array.from({ length: 501 }, (_, i) => importRow(String(i).padStart(4, "0"), 48));
  const fake = fakeSupabase(rows, { stored: [rows[500].storage_path] });
  const result = await cleanupFailedImportFiles({ now, supabase: fake.supabase });
  assert.deepEqual(fake.removals.map((paths) => paths.length), [500, 1]);
  assert.equal(result.enabled && result.deleted, 1);
});

test("honours a custom TTL and rejects an invalid one before any request", async () => {
  process.env.FINAPP_FAILED_IMPORT_FILE_TTL_HOURS = "72";
  const fake = fakeSupabase([importRow("a", 48)]);
  await cleanupFailedImportFiles({ now, supabase: fake.supabase });
  assert.equal(fake.removals.length, 0);

  process.env.FINAPP_FAILED_IMPORT_FILE_TTL_HOURS = "-1";
  const invalid = fakeSupabase([importRow("a", 48)]);
  await assert.rejects(cleanupFailedImportFiles({ now, supabase: invalid.supabase }), /positive number/);
  assert.equal(invalid.lookups.length, 0);
});

test("lookup and storage errors are raised, not reported as an empty cleanup", async () => {
  await assert.rejects(
    cleanupFailedImportFiles({ now, supabase: fakeSupabase([], { lookupFails: true }).supabase }),
    /lookup failed: denied/,
  );
  await assert.rejects(
    cleanupFailedImportFiles({ now, supabase: fakeSupabase([importRow("a", 48)], { removeFails: true }).supabase }),
    /deletion failed: offline/,
  );
});

test("the cron route needs its secret and skips local storage", async (t) => {
  const previous = process.env.CRON_SECRET;
  t.after(() => {
    if (previous === undefined) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = previous;
  });
  const call = (authorization?: string) =>
    GET(new Request("http://localhost/api/cron/failed-imports", {
      headers: authorization ? { authorization } : {},
    }));

  delete process.env.CRON_SECRET;
  assert.equal((await call("Bearer undefined")).status, 401);
  process.env.CRON_SECRET = "test-cron-secret";
  assert.equal((await call()).status, 401);
  assert.equal((await call("Bearer wrong")).status, 401);

  process.env.FINAPP_IMPORT_STORAGE = "local";
  assert.deepEqual(await (await call("Bearer test-cron-secret")).json(), { enabled: false });
});

test("the documented command and schedule exist", () => {
  const { scripts } = JSON.parse(readFileSync("package.json", "utf8"));
  const { crons } = JSON.parse(readFileSync("vercel.json", "utf8"));
  assert.ok(readFileSync("README.md", "utf8").includes("npm run imports:cleanup-failed"));
  assert.ok(scripts["imports:cleanup-failed"]);
  assert.ok(crons.some((cron: { path: string }) => cron.path === "/api/cron/failed-imports"));
});
