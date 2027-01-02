export const MAX_TOKENS: number;
export const BYTES_PER_TOKEN: number;
export const MAX_BYTES: number;
export const RECOMMENDED_TARGET_TOKENS: number;
export const RECOMMENDED_TARGET_BYTES: number;

export interface IgnoredPathRule {
  category: string;
  pattern: RegExp;
}

export const IGNORED_PATH_PATTERNS: IgnoredPathRule[];

export interface StagedEntry {
  path: string;
  mode: string;
  sha: string;
  status: string;
}

export interface TokenLimitViolation {
  path: string;
  bytes: number;
  tokens: number;
}

export interface TokenLimitCheckResult {
  ok: boolean;
  checkedCount: number;
  ignoredCount: number;
  violations: TokenLimitViolation[];
  message: string;
}

export function normalizeRepoPath(filePath: string): string;
export function estimateTokens(bytes: number): number;
export function isOverTokenLimit(bytes: number): boolean;
export function getIgnoredReason(filePath: string): string | null;
export function isIgnoredPath(filePath: string): boolean;
export function isBinaryBuffer(buffer: Buffer): boolean;
export function hasGeneratedHeader(buffer: Buffer, filePath?: string): boolean;
export function parseStagedDiffRaw(outputBuffer: Buffer): StagedEntry[];
export function formatViolationReport(
  violations: TokenLimitViolation[],
  options?: { baseRef?: string },
): string;
export function runStagedTokenLimitCheck(options?: {
  cwd?: string;
  baseRef?: string;
}): Promise<TokenLimitCheckResult>;
