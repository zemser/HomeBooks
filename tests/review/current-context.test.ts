import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const sourcePath = new URL(
  "../../src/features/workspaces/current-context.ts",
  import.meta.url,
);

const onboardingPath = new URL("../../src/features/workspaces/onboarding.ts", import.meta.url);

test("hosted workspace resolution is read-only and redirects missing state to onboarding", async () => {
  const source = await readFile(sourcePath, "utf8");
  const hostedResolverStart = source.indexOf("async function resolveSupabaseRequestContext");
  const hostedSource = source.slice(hostedResolverStart);

  assert.notEqual(hostedResolverStart, -1);
  assert.match(hostedSource, /users\.id/);
  assert.match(hostedSource, /redirect\("\/onboarding"\)/);
  assert.doesNotMatch(hostedSource, /pg_advisory_xact_lock/);
  assert.doesNotMatch(hostedSource, /\.insert\(users\)/);
  assert.doesNotMatch(hostedSource, /\.insert\(workspaces\)/);
  assert.doesNotMatch(hostedSource, /seedStarterWorkspaceCategories/);
});

test("dev bootstrap never attaches the dev login to a pre-existing workspace", async () => {
  const source = await readFile(sourcePath, "utf8");
  const devResolverStart = source.indexOf("async function resolveSeededDevWorkspaceContext");
  const devResolverEnd = source.indexOf("async function resolveSupabaseRequestContext");
  const devSource = source.slice(devResolverStart, devResolverEnd);
  const onboardingSource = await readFile(onboardingPath, "utf8");
  const devWorkspaceName = source.match(/const DEV_WORKSPACE_NAME = "([^"]+)"/)?.[1];
  const onboardingDefaultName = onboardingSource.match(/\|\| "([^"]+)"/)?.[1];

  assert.notEqual(devResolverStart, -1);
  assert.notEqual(devResolverEnd, -1);
  assert.doesNotMatch(devSource, /workspaces\.name/);
  assert.doesNotMatch(devSource, /tx\.query\.workspaces\.findFirst\(\{\s*where: eq\(workspaces\.name/);
  assert.match(devSource, /\.insert\(workspaces\)/);
  assert.ok(devWorkspaceName);
  assert.ok(onboardingDefaultName);
  assert.notEqual(devWorkspaceName, onboardingDefaultName);
});
