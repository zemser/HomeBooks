import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

import { estimateTokens } from "../../scripts/check-staged-token-limit.mjs";

const PROJECT_ROOT = path.resolve(import.meta.dirname, "../..");
const AGENTS_MD_MAX_TOKENS = 600;
const SCOPED_RULE_MAX_TOKENS = 1_200;

const BANNED_UI_PACKAGES = [/^@radix-ui\//, /^@headlessui\//];
const DISALLOWED_VERSION_RANGE_PATTERN = /^(?:[\^~><=*x]|latest\b)/i;
const EXACT_SEMVER_PATTERN =
  /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;
const RAW_PALETTE_COLOR_PATTERN =
  /(?:#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\b|\b(?:rgba?|hsla?|oklch)\s*\()/i;
const BARE_TAILWIND_SELECTOR_PATTERN =
  /\.(grid|flex|block|inline|hidden|table|border|shadow|relative|absolute|fixed|sticky|truncate)(?![a-zA-Z0-9_-])/;
const UI_BARREL_IMPORT_PATTERN =
  /(?:from\s+|import\s*\(\s*|import\s+)["'](?:@\/components\/ui|(?:\.\.?\/)+components\/ui)(?:\/index(?:\.tsx?)?)?["']/;

function collectFiles(directory: string): string[] {
  if (!fs.existsSync(directory)) return [];
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = path.join(directory, entry.name);
    return entry.isDirectory() ? collectFiles(fullPath) : [fullPath];
  });
}

test("GUARD-001 keeps AGENTS.md lean and preserves the Next.js agent rules block", () => {
  const agentsPath = path.join(PROJECT_ROOT, "AGENTS.md");
  const content = fs.readFileSync(agentsPath, "utf8");
  const bytes = Buffer.byteLength(content, "utf8");
  const tokens = estimateTokens(bytes);

  assert.match(content, /<!-- BEGIN:nextjs-agent-rules -->/);
  assert.match(content, /<!-- END:nextjs-agent-rules -->/);
  assert.ok(
    tokens <= AGENTS_MD_MAX_TOKENS,
    `AGENTS.md is ${tokens} tokens (${bytes} bytes), exceeding the ${AGENTS_MD_MAX_TOKENS}-token always-loaded budget. Move area-specific guidance into glob-scoped .cursor/rules/*.mdc files or docs/.`,
  );
});

test("GUARD-002 keeps .cursor/rules/*.mdc path-scoped and compact", () => {
  const rulesDir = path.join(PROJECT_ROOT, ".cursor", "rules");
  const ruleFiles = collectFiles(rulesDir).filter((filePath) => filePath.endsWith(".mdc"));
  assert.ok(ruleFiles.length > 0, "Expected at least one path-scoped rule in .cursor/rules/");

  for (const filePath of ruleFiles) {
    const relPath = path.relative(PROJECT_ROOT, filePath);
    const content = fs.readFileSync(filePath, "utf8");
    const tokens = estimateTokens(Buffer.byteLength(content, "utf8"));

    assert.match(
      content,
      /^---\r?\n[\s\S]*?\r?\n---/,
      `${relPath} must include YAML frontmatter`,
    );
    assert.match(
      content,
      /^alwaysApply:\s*false\s*$/m,
      `${relPath} must set alwaysApply: false so it does not bloat unrelated sessions`,
    );
    assert.match(
      content,
      /^globs:\s*\S+/m,
      `${relPath} must declare explicit globs so it loads only for matching files`,
    );
    assert.ok(
      tokens <= SCOPED_RULE_MAX_TOKENS,
      `${relPath} is ${tokens} tokens, exceeding the ${SCOPED_RULE_MAX_TOKENS}-token scoped-rule budget`,
    );
  }
});

test("GUARD-003 keeps direct dependencies exact-pinned and blocks duplicate headless UI stacks", () => {
  const pkgPath = path.join(PROJECT_ROOT, "package.json");
  const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8")) as {
    dependencies?: Record<string, string>;
    devDependencies?: Record<string, string>;
  };

  for (const section of ["dependencies", "devDependencies"] as const) {
    const deps = pkg[section] ?? {};
    for (const [name, version] of Object.entries(deps)) {
      for (const banned of BANNED_UI_PACKAGES) {
        assert.equal(
          banned.test(name),
          false,
          `Banned headless UI package "${name}" found in package.json ${section}. Use react-aria-components instead.`,
        );
      }
      assert.equal(
        DISALLOWED_VERSION_RANGE_PATTERN.test(version),
        false,
        `Dependency "${name}": "${version}" in ${section} must be exact-pinned (no ^, ~, >, <, =, *, x, or latest ranges).`,
      );
      assert.match(
        version,
        EXACT_SEMVER_PATTERN,
        `Dependency "${name}": "${version}" in ${section} must use a strict exact semver version.`,
      );
    }
  }
});

test("GUARD-004 disallows hardcoded hex, rgb/rgba, hsl/hsla, or oklch palette colors in src/components/ui/", () => {
  const uiDir = path.join(PROJECT_ROOT, "src", "components", "ui");
  const uiFiles = collectFiles(uiDir).filter((filePath) => /\.(?:tsx?|css)$/.test(filePath));
  assert.ok(
    uiFiles.length > 0,
    "Expected at least one UI component file in src/components/ui/",
  );

  for (const filePath of uiFiles) {
    const relPath = path.relative(PROJECT_ROOT, filePath);
    const content = fs.readFileSync(filePath, "utf8");
    const match = content.match(RAW_PALETTE_COLOR_PATTERN);
    assert.equal(
      match,
      null,
      `Hardcoded palette color "${match?.[0] ?? ""}" found in ${relPath}. Use semantic design tokens instead.`,
    );
  }
});

test("GUARD-005 prevents legacy stylesheets from defining colliding bare Tailwind utility selectors", () => {
  const legacyDir = path.join(PROJECT_ROOT, "src", "app", "legacy");
  const legacyCssFiles = collectFiles(legacyDir).filter((filePath) =>
    filePath.endsWith(".css"),
  );
  assert.ok(
    legacyCssFiles.length > 0,
    "Expected at least one legacy stylesheet in src/app/legacy/",
  );

  for (const filePath of legacyCssFiles) {
    const relPath = path.relative(PROJECT_ROOT, filePath);
    const rawContent = fs.readFileSync(filePath, "utf8");
    const strippedContent = rawContent
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/(["'])(?:\\.|(?!\1).)*\1/g, "");
    const match = strippedContent.match(BARE_TAILWIND_SELECTOR_PATTERN);
    assert.equal(
      match,
      null,
      `Colliding bare Tailwind utility selector "${match?.[0] ?? ""}" found in ${relPath}. Prefix legacy selectors instead.`,
    );
  }
});

test("GUARD-006 blocks a mixed Server/Client UI barrel file and barrel imports under src/", () => {
  const uiIndexTs = path.join(PROJECT_ROOT, "src", "components", "ui", "index.ts");
  const uiIndexTsx = path.join(PROJECT_ROOT, "src", "components", "ui", "index.tsx");
  assert.equal(
    fs.existsSync(uiIndexTs),
    false,
    "src/components/ui/index.ts must not exist; import UI primitives directly by module path.",
  );
  assert.equal(
    fs.existsSync(uiIndexTsx),
    false,
    "src/components/ui/index.tsx must not exist; import UI primitives directly by module path.",
  );

  const srcDir = path.join(PROJECT_ROOT, "src");
  const srcFiles = collectFiles(srcDir).filter((filePath) =>
    /\.[cm]?[jt]sx?$/.test(filePath),
  );
  assert.ok(srcFiles.length > 0, "Expected source files under src/");

  for (const filePath of srcFiles) {
    const relPath = path.relative(PROJECT_ROOT, filePath);
    const content = fs.readFileSync(filePath, "utf8");
    const match = content.match(UI_BARREL_IMPORT_PATTERN);
    assert.equal(
      match,
      null,
      `Barrel UI import "${match?.[0] ?? ""}" found in ${relPath}. Import directly from "@/components/ui/<primitive>" instead.`,
    );
  }
});
