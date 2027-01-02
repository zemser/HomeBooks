#!/usr/bin/env node

import { execFileSync, spawn } from "node:child_process";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

export const MAX_TOKENS = 5_000;
export const BYTES_PER_TOKEN = 4;
export const MAX_BYTES = MAX_TOKENS * BYTES_PER_TOKEN;
export const RECOMMENDED_TARGET_TOKENS = 3_500;
export const RECOMMENDED_TARGET_BYTES = RECOMMENDED_TARGET_TOKENS * BYTES_PER_TOKEN;

const REGULAR_FILE_MODES = new Set(["100644", "100755"]);
const HEADER_INSPECT_BYTES = 8_192;

/**
 * Path patterns for files not authored by agents (lockfiles, codegen, build
 * outputs, snapshots, and binary/media assets).
 */
export const IGNORED_PATH_PATTERNS = [
  // Lockfiles
  {
    category: "lockfile",
    pattern:
      /(^|\/)(?:package-lock\.json|npm-shrinkwrap\.json|yarn\.lock|pnpm-lock\.yaml|bun\.lockb?|skills-lock\.json|Cargo\.lock|Gemfile\.lock|poetry\.lock|uv\.lock|composer\.lock|Pipfile\.lock|Podfile\.lock|flake\.lock|go\.sum)$/,
  },
  {
    category: "lockfile",
    pattern: /\.lock$/,
  },

  // Database migrations & schema snapshots (Drizzle / Supabase codegen)
  {
    category: "codegen",
    pattern: /^src\/db\/migrations\//,
  },
  {
    category: "codegen",
    pattern: /^supabase\/\.(?:branches|temp)\//,
  },
  {
    category: "codegen",
    pattern: /(^|\/)(?:database|supabase)\.types\.ts$/,
  },

  // Framework, compiler & codegen outputs
  {
    category: "codegen",
    pattern: /(^|\/)next-env\.d\.ts$/,
  },
  {
    category: "codegen",
    pattern: /\.tsbuildinfo$/,
  },
  {
    category: "codegen",
    pattern: /(^|\/)(?:__generated__|generated)\//,
  },
  {
    category: "codegen",
    pattern: /\.(?:generated|gen)\.[^/]+$/,
  },
  {
    category: "codegen",
    pattern: /\.g\.(?:ts|tsx|js|mjs|cjs|dart)$/,
  },
  {
    category: "codegen",
    pattern: /\.pb\.(?:ts|js|go)$/,
  },
  {
    category: "codegen",
    pattern: /\.min\.(?:js|mjs|cjs|css)$/,
  },
  {
    category: "codegen",
    pattern: /\.map$/,
  },
  {
    category: "snapshot",
    pattern: /\.snap$/,
  },

  // Build / dependency directories if force-staged
  {
    category: "build-output",
    pattern: /(^|\/)(?:node_modules|\.next|out|dist|build|coverage)\//,
  },

  // Binary, media, font, archive, and exported office assets
  {
    category: "binary-asset",
    pattern:
      /\.(?:png|jpe?g|gif|webp|avif|ico|bmp|tiff?|svg|pdf|woff2?|ttf|otf|eot|mp4|webm|mov|mp3|wav|ogg|zip|tar|gz|tgz|7z|rar|xlsx?|docx?|pptx?|sqlite3?|db|wasm)$/i,
  },
];

const GENERATED_HEADER_PATTERN =
  /^\s*(?:\/\/|\/\*|\*|#|<!--|--)\s*(?:@generated\b|(?:code\s+)?(?:auto-?generated|automatically\s+generated|generated\s+by\b|do\s+not\s+edit\b))/im;

const MARKDOWN_GENERATED_HEADER_PATTERN =
  /^\s*<!--\s*(?:@generated\b|(?:code\s+)?(?:auto-?generated|automatically\s+generated|generated\s+by\b|do\s+not\s+edit\b))/im;

export function normalizeRepoPath(filePath) {
  return filePath.replaceAll("\\", "/").replace(/^\.\//, "");
}

export function estimateTokens(bytes) {
  return Math.ceil(bytes / BYTES_PER_TOKEN);
}

export function isOverTokenLimit(bytes) {
  return bytes > MAX_BYTES;
}

export function getIgnoredReason(filePath) {
  const normalized = normalizeRepoPath(filePath);
  for (const rule of IGNORED_PATH_PATTERNS) {
    if (rule.pattern.test(normalized)) {
      return rule.category;
    }
  }
  return null;
}

export function isIgnoredPath(filePath) {
  return getIgnoredReason(filePath) !== null;
}

export function isBinaryBuffer(buffer) {
  return buffer.subarray(0, HEADER_INSPECT_BYTES).includes(0);
}

export function hasGeneratedHeader(buffer, filePath = "") {
  const head = buffer.subarray(0, 1_024).toString("utf8");
  const firstLines = head.split(/\r?\n/, 10).join("\n");
  const isMarkdown = /\.(?:md|mdx)$/i.test(normalizeRepoPath(filePath));
  const pattern = isMarkdown
    ? MARKDOWN_GENERATED_HEADER_PATTERN
    : GENERATED_HEADER_PATTERN;
  return pattern.test(firstLines);
}

export function parseStagedDiffRaw(outputBuffer) {
  const entries = [];
  let offset = 0;

  while (offset < outputBuffer.length) {
    const metaEnd = outputBuffer.indexOf(0, offset);
    if (metaEnd === -1) break;
    const meta = outputBuffer.subarray(offset, metaEnd).toString("utf8");
    offset = metaEnd + 1;

    const pathEnd = outputBuffer.indexOf(0, offset);
    if (pathEnd === -1) break;
    const filePath = outputBuffer.subarray(offset, pathEnd).toString("utf8");
    offset = pathEnd + 1;

    // Format: ":<oldMode> <newMode> <oldSha> <newSha> <status>"
    const trimmed = meta.startsWith(":") ? meta.slice(1) : meta;
    const parts = trimmed.split(/\s+/);
    if (parts.length < 5) continue;

    const [, newMode, , newSha, status] = parts;
    if (!REGULAR_FILE_MODES.has(newMode)) continue;

    entries.push({
      path: normalizeRepoPath(filePath),
      mode: newMode,
      sha: newSha,
      status,
    });
  }

  return entries;
}

function getChangedEntries(cwd, baseRef) {
  const comparedRevisions = baseRef ? [`${baseRef}...HEAD`] : ["--cached"];
  const output = execFileSync(
    "git",
    ["diff", ...comparedRevisions, "--raw", "--no-renames", "-z", "--diff-filter=ACMRT"],
    {
      cwd,
      maxBuffer: 16 * 1024 * 1024,
    },
  );
  return parseStagedDiffRaw(output);
}

function getBlobSizes(cwd, shas) {
  if (shas.length === 0) return [];
  const input = `${shas.join("\n")}\n`;
  const output = execFileSync("git", ["cat-file", "--batch-check=%(objectsize)"], {
    cwd,
    input,
    encoding: "utf8",
    maxBuffer: 16 * 1024 * 1024,
  });

  const lines = output.trimEnd().split("\n");
  return lines.map((line) => Number.parseInt(line.trim(), 10));
}

function readBlobPrefix(cwd, sha, maxBytes = HEADER_INSPECT_BYTES) {
  return new Promise((resolve, reject) => {
    const child = spawn("git", ["cat-file", "blob", sha], {
      cwd,
      stdio: ["ignore", "pipe", "pipe"],
    });

    const chunks = [];
    let total = 0;
    let settled = false;
    let truncated = false;

    const finish = (err) => {
      if (settled) return;
      settled = true;
      if (err) {
        reject(err);
      } else {
        resolve(Buffer.concat(chunks, Math.min(total, maxBytes)));
      }
    };

    child.stdout.on("data", (chunk) => {
      const remaining = maxBytes - total;
      if (remaining > 0) {
        chunks.push(chunk.length > remaining ? chunk.subarray(0, remaining) : chunk);
        total += Math.min(chunk.length, remaining);
      }
      if (total >= maxBytes) {
        truncated = true;
        child.stdout.destroy();
        child.kill();
        finish();
      }
    });

    let stderr = "";
    child.stderr.on("data", (chunk) => {
      stderr += chunk.toString("utf8");
    });

    child.on("error", (err) => finish(err));
    child.on("close", (code) => {
      if (truncated || code === 0) {
        finish();
      } else {
        finish(new Error(`git cat-file blob ${sha} failed (${code}): ${stderr.trim()}`));
      }
    });
  });
}

function classifyFileKind(filePath) {
  const normalized = normalizeRepoPath(filePath);
  const lower = normalized.toLowerCase();

  if (/\.(?:test|spec)\.[cm]?[jt]sx?$/.test(lower)) {
    return "test";
  }
  if (/\.[jt]sx$/.test(lower)) {
    return "react";
  }
  if (/\.[cm]?[jt]s$/.test(lower)) {
    return "script";
  }
  if (/\.(?:css|scss|sass|less)$/.test(lower)) {
    return "css";
  }
  if (/\.(?:md|mdx)$/.test(lower)) {
    return "markdown";
  }
  return "general";
}

const SPLIT_GUIDES = {
  react: {
    heading: "React / UI components (.tsx, .jsx):",
    steps: [
      "Extract distinct UI sections (toolbar, filters, table/rows, detail panel, modals/sheets) into sibling components in the same feature folder.",
      "Move state reducers, effects, and subscriptions into focused custom hooks (use-*.ts).",
      "Move pure formatters, types, schemas, and constants into sibling .ts modules (types.ts, constants.ts, utils.ts).",
    ],
  },
  script: {
    heading: "TypeScript / JavaScript modules (.ts, .js, .mjs, .cjs):",
    steps: [
      "Separate types/schemas (types.ts), pure domain helpers (helpers.ts / format.ts), and I/O or DB orchestration (queries.ts, mutations.ts, service.ts).",
      "Split multi-concern services by domain operation and re-export the public surface from a small entry module if callers expect one path.",
    ],
  },
  css: {
    heading: "Stylesheets (.css, .scss):",
    steps: [
      "Split monolithic stylesheets by concern or feature (tokens, base, layout, feature partials) and import them from the entry CSS file.",
      "Prefer Tailwind utilities or scoped component primitives over adding new rules to global stylesheets.",
    ],
  },
  test: {
    heading: "Test suites (*.test.*, *.spec.*):",
    steps: [
      "Split tests by user flow, feature slice, or invariant group (e.g. review-filtering.test.ts, review-batch-save.test.ts).",
      "Extract shared fixtures, builders, and setup helpers into a sibling helper module.",
    ],
  },
  markdown: {
    heading: "Markdown & documentation (.md, .mdx):",
    steps: [
      "Keep entry documents (especially AGENTS.md) as a short index with links so every session loads minimal context.",
      "Split large specs, design token tables, or multi-phase plans into focused sub-documents under docs/ that agents read on demand.",
      "Prefer deterministic checks (lint rules, hooks, tests) or path-scoped rules over long always-loaded prose.",
    ],
  },
  general: {
    heading: "Other text/config files:",
    steps: [
      "Split large structured configs or scripts into smaller domain-scoped files and compose them from the entrypoint.",
      "If the file is machine-generated (lockfile or codegen), add its path pattern to IGNORED_PATH_PATTERNS in scripts/check-staged-token-limit.mjs.",
    ],
  },
};

function formatNumber(value) {
  return value.toLocaleString("en-US");
}

export function formatViolationReport(violations, { baseRef } = {}) {
  const count = violations.length;
  const noun = count === 1 ? "file exceeds" : "files exceed";
  const limit = `${formatNumber(MAX_TOKENS)}-token context limit (tokens = bytes / ${BYTES_PER_TOKEN}, max ${formatNumber(MAX_BYTES)} bytes)`;
  const lines = baseRef
    ? [
        `File size check failed: ${count} changed ${noun} the ${limit} since ${baseRef}.`,
        "",
        "Oversized changed files:",
      ]
    : [`Commit blocked: ${count} staged ${noun} the ${limit}.`, "", "Oversized staged files:"];

  const kinds = new Set();
  for (const violation of violations) {
    const overTokens = violation.tokens - MAX_TOKENS;
    lines.push(`  - ${violation.path}`);
    lines.push(
      `    ${formatNumber(violation.tokens)} tokens (${formatNumber(violation.bytes)} bytes; ${formatNumber(overTokens)} tokens over limit)`,
    );
    kinds.add(classifyFileKind(violation.path));
  }

  lines.push("", "How to split these files:");

  for (const kind of kinds) {
    const guide = SPLIT_GUIDES[kind];
    lines.push("", `  ${guide.heading}`);
    guide.steps.forEach((step, index) => {
      lines.push(`    ${index + 1}. ${step}`);
    });
  }

  lines.push(
    "",
    "Next steps:",
    `  1. Split each oversized file into cohesive modules (aim for <= ${formatNumber(RECOMMENDED_TARGET_TOKENS)} tokens / ${formatNumber(RECOMMENDED_TARGET_BYTES)} bytes each for future headroom).`,
    "  2. Update imports/re-exports so existing callers keep working cleanly.",
    baseRef
      ? `  3. Commit the split files and run \`npm run check:file-size -- --base ${baseRef}\` before pushing again.`
      : "  3. Re-stage the split files (`git add ...`) and run `npm run check:file-size` before re-running `git commit`.",
    "  4. If a file is machine-generated (lockfile or codegen) rather than authored by agents, add its pattern to IGNORED_PATH_PATTERNS in scripts/check-staged-token-limit.mjs.",
  );

  return lines.join("\n");
}

export async function runStagedTokenLimitCheck({ cwd = process.cwd(), baseRef } = {}) {
  const changed = getChangedEntries(cwd, baseRef);
  const candidates = [];
  let ignoredCount = 0;

  for (const entry of changed) {
    if (isIgnoredPath(entry.path)) {
      ignoredCount += 1;
    } else {
      candidates.push(entry);
    }
  }

  const sizes = getBlobSizes(
    cwd,
    candidates.map((entry) => entry.sha),
  );

  const violations = [];
  let checkedCount = 0;

  for (let i = 0; i < candidates.length; i += 1) {
    const entry = candidates[i];
    const bytes = sizes[i];
    if (!Number.isFinite(bytes)) continue;

    if (!isOverTokenLimit(bytes)) {
      checkedCount += 1;
      continue;
    }

    const prefix = await readBlobPrefix(cwd, entry.sha);
    if (isBinaryBuffer(prefix) || hasGeneratedHeader(prefix, entry.path)) {
      ignoredCount += 1;
      continue;
    }

    checkedCount += 1;
    violations.push({
      path: entry.path,
      bytes,
      tokens: estimateTokens(bytes),
    });
  }

  violations.sort((a, b) => b.bytes - a.bytes || a.path.localeCompare(b.path));

  const ok = violations.length === 0;
  return {
    ok,
    checkedCount,
    ignoredCount,
    violations,
    message: ok ? "" : formatViolationReport(violations, { baseRef }),
  };
}

const isCliEntry =
  process.argv[1] !== undefined &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isCliEntry) {
  const verbose = process.argv.includes("--verbose");
  const baseFlagIndex = process.argv.indexOf("--base");
  const baseRef = baseFlagIndex < 0 ? undefined : process.argv[baseFlagIndex + 1];
  if (baseFlagIndex >= 0 && (!baseRef || baseRef.startsWith("--"))) {
    console.error("Usage: check-staged-token-limit.mjs [--base <ref>] [--verbose]");
    process.exit(1);
  }
  const checkedScope = baseRef ? `Files changed since ${baseRef}` : "Staged file";
  runStagedTokenLimitCheck({ baseRef })
    .then((result) => {
      if (!result.ok) {
        console.error(result.message);
        process.exit(1);
      }
      if (verbose) {
        console.log(
          `${checkedScope} token check passed (${result.checkedCount} checked, ${result.ignoredCount} ignored; limit ${formatNumber(MAX_TOKENS)} tokens).`,
        );
      }
    })
    .catch((error) => {
      console.error(
        `Staged file token check failed: ${error instanceof Error ? error.message : String(error)}`,
      );
      process.exit(1);
    });
}
