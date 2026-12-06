#!/usr/bin/env node
// Seeds a local dev:local workspace with synthetic household data through the
// app's HTTP routes. The only direct database write is the second workspace
// member, because dev auth has a single user and there is no route that adds
// a member without a second signed-in user.
import fs from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import pg from "pg";

const LOCAL_DATABASE_URL = "postgres://postgres:postgres@127.0.0.1:54322/postgres";
const LOCAL_HOSTNAMES = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);
const FIXTURE_DIRECTORY = path.join(process.cwd(), "tests/fixtures/seed");
const SEED_PARTNER = { email: "partner@homebooks.local", displayName: "Noa (seed)" };

const ENGLISH_MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const HEBREW_MONTHS = [
  "ינואר", "פברואר", "מרץ", "אפריל", "מאי", "יוני", "יולי", "אוגוסט", "ספטמבר", "אוקטובר", "נובמבר", "דצמבר",
];

const STATEMENTS = [
  { file: "owner-card.csv", uploadName: ({ english }) => `owner-card-${english}.csv`, owner: "owner" },
  { file: "partner-card.csv", uploadName: ({ english }) => `partner-card-${english}.csv`, owner: "partner" },
  { file: "joint-card.csv", uploadName: ({ hebrew }) => `כרטיס-משותף-${hebrew}.csv`, owner: "joint" },
];

// Fixture dates are templates anchored to the last full calendar month before the run date:
// {{prev:DD}} is the month before it, {{anchor:DD}} the anchor month, {{next:DD}} the month after,
// {{stale:DD}} two months before, and {{label}} the statement period. Re-running in the same month
// reproduces identical files, so the API reports duplicates. Re-running in a later month renders a
// new anchor and imports a new set of statements next to the earlier ones.
export function resolveSeedMonths(runDate = new Date()) {
  const monthStart = (offset) => new Date(runDate.getFullYear(), runDate.getMonth() - 1 + offset, 1);
  const anchor = monthStart(0);
  const previous = monthStart(-1);
  const label = (date) => `${ENGLISH_MONTHS[date.getMonth()]} ${date.getFullYear()}`;
  return {
    months: { stale: monthStart(-2), prev: previous, anchor, next: monthStart(1) },
    english: `${ENGLISH_MONTHS[anchor.getMonth()]}-${anchor.getFullYear()}`,
    hebrew: `${HEBREW_MONTHS[anchor.getMonth()]}-${anchor.getFullYear()}`,
    label: `${label(previous)} to ${label(anchor)}`,
  };
}

export function renderFixtureDates(template, seedMonths) {
  return template
    .replaceAll("{{label}}", seedMonths.label)
    .replace(/\{\{(stale|prev|anchor|next):(\d\d)\}\}/g, (_, monthKey, day) => {
      const month = seedMonths.months[monthKey];
      return `${day}/${String(month.getMonth() + 1).padStart(2, "0")}/${month.getFullYear()}`;
    });
}

// Owner-card rows stay in the review queue for the Review specs; the partner
// and joint rows are classified so Home and Reports have reviewed spending.
const CLASSIFICATIONS_BY_MERCHANT = {
  "Holmes Place Givatayim": { type: "personal", owner: "partner", category: "Healthcare" },
  Wolt: { type: "personal", owner: "partner", category: "Dining" },
  "רמי לוי שיווק השקמה": { type: "shared", category: "Groceries" },
  Netflix: { type: "personal", owner: "partner", category: "Entertainment" },
  "ארנונה עיריית תל אביב": { type: "shared", category: "Housing" },
  "חברת החשמל לישראל": { type: "shared", category: "Utilities" },
  Bezeq: { type: "shared", category: "Utilities" },
};

const INVESTMENT_SNAPSHOT = {
  file: "investment-snapshot.csv",
  accountLabel: "Seed brokerage 4444",
  owner: "owner",
};

export function resolveLocalTargets({ baseUrl: baseUrlText, databaseUrl: databaseUrlText }) {
  const baseUrl = new URL(baseUrlText);
  const databaseUrl = new URL(databaseUrlText);
  for (const [label, url] of [["--base-url", baseUrl], ["--database-url", databaseUrl]]) {
    if (!LOCAL_HOSTNAMES.has(url.hostname)) {
      throw new Error(`${label} must point at localhost; refusing to seed ${url.host}.`);
    }
  }
  if (databaseUrl.search !== "") {
    throw new Error(
      "--database-url must not carry query parameters: pg lets ?host= override the hostname checked above.",
    );
  }
  return { baseUrl, databaseUrl: databaseUrl.toString() };
}

async function queryLocalMemberExists(databaseUrl, memberId) {
  const client = new pg.Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    const { rowCount } = await client.query("select 1 from workspace_members where id = $1", [memberId]);
    return rowCount > 0;
  } finally {
    await client.end();
  }
}

export async function assertServerUsesLocalDatabase(owner, databaseUrl, memberExists = queryLocalMemberExists) {
  if (await memberExists(databaseUrl, owner.id)) return;
  throw new Error(
    `The server's workspace owner (${owner.id}) is not in the local database, so the server is using a different database; refusing to write.`,
  );
}

function readOptions() {
  const { values } = parseArgs({
    options: {
      "base-url": { type: "string", default: "http://localhost:3101" },
      "database-url": { type: "string", default: LOCAL_DATABASE_URL },
      solo: { type: "boolean", default: false },
    },
  });
  const targets = resolveLocalTargets({ baseUrl: values["base-url"], databaseUrl: values["database-url"] });
  return { ...targets, solo: values.solo };
}

async function requestJson(baseUrl, route, init = {}) {
  const response = await fetch(new URL(route, baseUrl), init);
  const body = await response.json().catch(() => ({}));
  return { status: response.status, ok: response.ok, body };
}

async function expectJson(baseUrl, route, init) {
  const result = await requestJson(baseUrl, route, init);
  if (!result.ok) {
    throw new Error(`${init?.method ?? "GET"} ${route} failed with ${result.status}: ${JSON.stringify(result.body)}`);
  }
  return result.body;
}

async function buildFileForm(fixtureFile, uploadName, seedMonths, fields = {}) {
  const template = await fs.readFile(path.join(FIXTURE_DIRECTORY, fixtureFile), "utf8");
  const contents = Buffer.from(renderFixtureDates(template, seedMonths));
  const form = new FormData();
  form.set("file", new File([contents], uploadName, { type: "text/csv" }));
  for (const [key, value] of Object.entries(fields)) form.set(key, value);
  return form;
}

async function listMembers(baseUrl) {
  const { members } = await expectJson(baseUrl, "/api/workspace-members");
  return members;
}

function findOwner(members) {
  const owner = members.find((member) => member.role === "owner") ?? members[0];
  if (!owner) throw new Error("The dev workspace has no members yet.");
  return owner;
}

async function ensurePartnerMember(baseUrl, databaseUrl, members, owner) {

  const existingPartner = members.find((member) => member.email === SEED_PARTNER.email);
  if (existingPartner) {
    console.log(`member: ${SEED_PARTNER.displayName} already exists`);
    return { owner, partner: existingPartner };
  }

  const client = new pg.Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    await client.query("begin");
    const {
      rows: [{ workspace_id: workspaceId }],
    } = await client.query("select workspace_id from workspace_members where id = $1", [owner.id]);
    await client.query(
      "insert into users (email, display_name) values ($1, $2) on conflict (email) do nothing",
      [SEED_PARTNER.email, SEED_PARTNER.displayName],
    );
    const {
      rows: [{ id: userId }],
    } = await client.query("select id from users where email = $1", [SEED_PARTNER.email]);
    await client.query(
      `insert into workspace_members (workspace_id, user_id, role)
       values ($1, $2, 'member') on conflict (workspace_id, user_id) do nothing`,
      [workspaceId, userId],
    );
    await client.query("commit");
  } catch (error) {
    await client.query("rollback").catch(() => undefined);
    throw error;
  } finally {
    await client.end();
  }

  const partner = (await listMembers(baseUrl)).find((member) => member.email === SEED_PARTNER.email);
  if (!partner) throw new Error("The seeded partner member is not visible through the API.");
  console.log(`member: created ${SEED_PARTNER.displayName}`);
  return { owner, partner };
}

function resolveOwnerField(owner, members) {
  if (owner === "joint") return "joint";
  return members[owner].id;
}

async function importStatement(baseUrl, statement, members, seedMonths) {
  const uploadName = statement.uploadName(seedMonths);
  const preview = await expectJson(baseUrl, "/api/imports/preview", {
    method: "POST",
    body: await buildFileForm(statement.file, uploadName, seedMonths, { workspaceCurrency: "ILS" }),
  });
  const rowDecisions = Object.fromEntries((preview.ambiguousRows ?? []).map((row) => [row.key, "keep"]));
  const fields = { accountOwnerMemberId: resolveOwnerField(statement.owner, members) };
  if (Object.keys(rowDecisions).length > 0) fields.rowDecisions = JSON.stringify(rowDecisions);

  const saved = await requestJson(baseUrl, "/api/imports", {
    method: "POST",
    body: await buildFileForm(statement.file, uploadName, seedMonths, fields),
  });
  if (saved.status === 409 && saved.body.status === "duplicate") {
    console.log(`statement: ${uploadName} is a duplicate, nothing imported`);
    return saved.body.importId;
  }
  if (!saved.ok) {
    throw new Error(`POST /api/imports failed for ${statement.file} with ${saved.status}: ${JSON.stringify(saved.body)}`);
  }
  console.log(`statement: imported ${uploadName} (${saved.body.transactionCount} rows, ${saved.body.pendingFxCount ?? 0} pending FX)`);
  return saved.body.importId;
}

async function classifyQueuedRows(baseUrl, importId, members, categoryIdByName) {
  const { queue } = await expectJson(baseUrl, `/api/imports/review?import=${importId}&page=1&pageSize=100`);
  let classifiedCount = 0;
  for (const row of queue) {
    const plan = CLASSIFICATIONS_BY_MERCHANT[row.merchantRaw?.trim()];
    if (!plan) continue;
    await expectJson(baseUrl, "/api/transaction-classifications", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        transactionId: row.id,
        classificationType: plan.type,
        categoryId: categoryIdByName.get(plan.category),
        personalOwnerMemberId: plan.type === "personal" ? members[plan.owner].id : undefined,
      }),
    });
    classifiedCount += 1;
  }
  return classifiedCount;
}

async function importInvestmentSnapshot(baseUrl, members, seedMonths) {
  const saved = await requestJson(baseUrl, "/api/investments", {
    method: "POST",
    body: await buildFileForm(INVESTMENT_SNAPSHOT.file, INVESTMENT_SNAPSHOT.file, seedMonths, {
      ownerMemberId: members[INVESTMENT_SNAPSHOT.owner].id,
      accountLabel: INVESTMENT_SNAPSHOT.accountLabel,
    }),
  });
  if (saved.status === 409 && saved.body.status === "duplicate") {
    console.log(`investment: ${INVESTMENT_SNAPSHOT.file} is a duplicate, nothing imported`);
    return;
  }
  if (!saved.ok) {
    throw new Error(`POST /api/investments failed with ${saved.status}: ${JSON.stringify(saved.body)}`);
  }
  console.log(`investment: saved snapshot for ${INVESTMENT_SNAPSHOT.accountLabel}`);
}

async function main() {
  const { baseUrl, databaseUrl, solo } = readOptions();
  const serverMembers = await listMembers(baseUrl);
  const serverOwner = findOwner(serverMembers);
  await assertServerUsesLocalDatabase(serverOwner, databaseUrl);
  const members = solo
    ? { owner: serverOwner }
    : await ensurePartnerMember(baseUrl, databaseUrl, serverMembers, serverOwner);
  const { categories } = await expectJson(baseUrl, "/api/workspace-categories");
  const categoryIdByName = new Map(categories.map((category) => [category.name, category.id]));
  const statements = STATEMENTS.filter((statement) => !solo || statement.owner !== "partner");
  const seedMonths = resolveSeedMonths();

  for (const statement of statements) {
    const importId = await importStatement(baseUrl, statement, members, seedMonths);
    const classifiedCount = await classifyQueuedRows(baseUrl, importId, members, categoryIdByName);
    if (classifiedCount > 0) console.log(`classified: ${classifiedCount} rows from ${statement.uploadName(seedMonths)}`);
  }

  await importInvestmentSnapshot(baseUrl, members, seedMonths);
  console.log("seed: done");
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
