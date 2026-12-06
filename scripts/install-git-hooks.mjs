#!/usr/bin/env node

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const MANAGED_FORWARDER_MARKER = "# homebooks-managed-githooks-forwarder";
const TARGET_HOOKS_PATH = ".githooks";

function runGit(args, cwd) {
  return execFileSync("git", args, {
    cwd,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
}

function tryRunGit(args, cwd) {
  try {
    return runGit(args, cwd);
  } catch {
    return null;
  }
}

function buildForwarderScript() {
  return [
    "#!/usr/bin/env sh",
    MANAGED_FORWARDER_MARKER,
    "set -eu",
    'REPO_ROOT="$(git rev-parse --show-toplevel)"',
    'if [ -x "$REPO_ROOT/.githooks/pre-commit" ]; then',
    '  exec "$REPO_ROOT/.githooks/pre-commit" "$@"',
    "fi",
    "",
  ].join("\n");
}

export function installGitHooks({ cwd = process.cwd() } = {}) {
  const repoRoot = tryRunGit(["rev-parse", "--show-toplevel"], cwd);
  if (!repoRoot) {
    return { status: "skipped", reason: "not-a-git-repo" };
  }

  const hookFile = path.join(repoRoot, TARGET_HOOKS_PATH, "pre-commit");
  if (!fs.existsSync(hookFile)) {
    return { status: "skipped", reason: "hook-missing" };
  }

  fs.chmodSync(hookFile, 0o755);

  const currentHooksPath = tryRunGit(["config", "--local", "--get", "core.hooksPath"], repoRoot);

  if (!currentHooksPath || currentHooksPath === TARGET_HOOKS_PATH) {
    runGit(["config", "--local", "core.hooksPath", TARGET_HOOKS_PATH], repoRoot);
    return { status: "configured", hooksPath: TARGET_HOOKS_PATH };
  }

  // Some environments (such as agent sandboxes) install a wrapper dispatcher in
  // core.hooksPath that delegates to the original hooks directory recorded in
  // `.cursor-original-hooks-path`. Preserve that wrapper and wire a forwarder
  // into the original hooks directory if it is unoccupied or managed by us.
  const resolvedHooksPath = path.resolve(repoRoot, currentHooksPath);
  const originalPathFile = path.join(resolvedHooksPath, ".cursor-original-hooks-path");
  if (fs.existsSync(originalPathFile)) {
    const rawOriginalHooksDir = fs.readFileSync(originalPathFile, "utf8").trim();
    const originalHooksDir = rawOriginalHooksDir
      ? path.resolve(repoRoot, rawOriginalHooksDir)
      : "";
    if (originalHooksDir && fs.existsSync(originalHooksDir)) {
      const forwarderPath = path.join(originalHooksDir, "pre-commit");
      const canWriteForwarder =
        !fs.existsSync(forwarderPath) ||
        fs.readFileSync(forwarderPath, "utf8").includes(MANAGED_FORWARDER_MARKER);

      if (canWriteForwarder) {
        fs.writeFileSync(forwarderPath, buildForwarderScript(), { mode: 0o755 });
        fs.chmodSync(forwarderPath, 0o755);
        return {
          status: "forwarded",
          hooksPath: currentHooksPath,
          forwarderPath,
        };
      }
    }
  }

  return {
    status: "preserved-existing",
    hooksPath: currentHooksPath,
  };
}

const isCliEntry =
  process.argv[1] !== undefined &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isCliEntry) {
  try {
    installGitHooks();
  } catch (error) {
    console.warn(
      `Warning: could not configure git hooks automatically: ${
        error instanceof Error ? error.message : String(error)
      }`,
    );
  }
}
