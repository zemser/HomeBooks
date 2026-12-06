import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import path from "node:path";
import test from "node:test";

import fs from "node:fs";

import {
  assertServerUsesLocalDatabase,
  renderFixtureDates,
  resolveLocalTargets,
  resolveSeedMonths,
} from "../../scripts/seed-local-household.mjs";

const PROJECT_ROOT = path.resolve(import.meta.dirname, "../..");
const SEED_SCRIPT = path.join(PROJECT_ROOT, "scripts/seed-local-household.mjs");
const LOCAL_BASE_URL = "http://localhost:3101";
const LOCAL_DATABASE_URL = "postgres://postgres:postgres@127.0.0.1:54322/postgres";

function runSeedScript(args: string[]) {
  return spawnSync(process.execPath, [SEED_SCRIPT, ...args], { cwd: PROJECT_ROOT, encoding: "utf8" });
}

test("resolveLocalTargets accepts localhost targets", () => {
  const targets = resolveLocalTargets({ baseUrl: LOCAL_BASE_URL, databaseUrl: LOCAL_DATABASE_URL });
  assert.equal(targets.baseUrl.hostname, "localhost");
  assert.equal(targets.databaseUrl, LOCAL_DATABASE_URL);
});

test("resolveLocalTargets rejects a non-local server", () => {
  assert.throws(
    () => resolveLocalTargets({ baseUrl: "https://app.example.com", databaseUrl: LOCAL_DATABASE_URL }),
    /--base-url must point at localhost/,
  );
});

test("resolveLocalTargets rejects a non-local database host", () => {
  assert.throws(
    () => resolveLocalTargets({ baseUrl: LOCAL_BASE_URL, databaseUrl: "postgres://u:p@db.example.com:5432/postgres" }),
    /--database-url must point at localhost/,
  );
});

test("resolveLocalTargets rejects a database URL whose host is overridden by a query parameter", () => {
  for (const query of ["?host=db.example.com", "?host=/var/run/postgresql", "?sslmode=require&host=db.example.com"]) {
    assert.throws(
      () => resolveLocalTargets({ baseUrl: LOCAL_BASE_URL, databaseUrl: `${LOCAL_DATABASE_URL}${query}` }),
      /must not carry query parameters/,
      query,
    );
  }
});

test("assertServerUsesLocalDatabase aborts when the server's owner is not in the local database", async () => {
  const lookups: Array<[string, string]> = [];
  await assert.rejects(
    assertServerUsesLocalDatabase({ id: "hosted-owner" }, LOCAL_DATABASE_URL, async (databaseUrl: string, memberId: string) => {
      lookups.push([databaseUrl, memberId]);
      return false;
    }),
    /server is using a different database/,
  );
  assert.deepEqual(lookups, [[LOCAL_DATABASE_URL, "hosted-owner"]]);
});

test("assertServerUsesLocalDatabase passes when the owner is in the local database", async () => {
  await assertServerUsesLocalDatabase({ id: "local-owner" }, LOCAL_DATABASE_URL, async () => true);
});

test("the seed command refuses a database URL with ?host= before any network or database access", () => {
  const result = runSeedScript(["--solo", "--database-url", `${LOCAL_DATABASE_URL}?host=db.example.com`]);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /must not carry query parameters/);
  assert.equal(result.stdout, "");
});

test("the seed command refuses a non-local server before any network or database access", () => {
  const result = runSeedScript(["--base-url", "https://app.example.com"]);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /--base-url must point at localhost/);
  assert.equal(result.stdout, "");
});

test("seed fixture dates anchor to the last full month before the run date", () => {
  const seedMonths = resolveSeedMonths(new Date(2027, 0, 15));
  assert.equal(seedMonths.english, "dec-2026");
  assert.equal(seedMonths.hebrew, "דצמבר-2026");
  assert.equal(seedMonths.label, "nov 2026 to dec 2026");
  assert.equal(
    renderFixtureDates("{{stale:15}} {{prev:28}} {{anchor:03}} {{next:10}} {{label}}", seedMonths),
    "15/10/2026 28/11/2026 03/12/2026 10/01/2027 nov 2026 to dec 2026",
  );
});

test("seed fixtures render to the same files for any run date in one month and leave no placeholders", () => {
  const fixtureDirectory = path.join(PROJECT_ROOT, "tests/fixtures/seed");
  const earlyInMonth = resolveSeedMonths(new Date(2027, 2, 1));
  const lateInMonth = resolveSeedMonths(new Date(2027, 2, 31));
  for (const file of fs.readdirSync(fixtureDirectory)) {
    const template = fs.readFileSync(path.join(fixtureDirectory, file), "utf8");
    const rendered = renderFixtureDates(template, earlyInMonth);
    assert.equal(rendered, renderFixtureDates(template, lateInMonth), file);
    assert.doesNotMatch(rendered, /\{\{/, file);
  }
});

test("every rendered seed fixture date is a real calendar date, including after a short month", () => {
  const fixtureDirectory = path.join(PROJECT_ROOT, "tests/fixtures/seed");
  const rendered = fs
    .readdirSync(fixtureDirectory)
    .map((file) => renderFixtureDates(fs.readFileSync(path.join(fixtureDirectory, file), "utf8"), resolveSeedMonths(new Date(2027, 2, 10))))
    .join("\n");
  for (const [, day, month, year] of rendered.matchAll(/\b(\d\d)\/(\d\d)\/(\d{4})\b/g)) {
    const date = new Date(Number(year), Number(month) - 1, Number(day));
    assert.equal(date.getDate(), Number(day), `${day}/${month}/${year}`);
  }
});
