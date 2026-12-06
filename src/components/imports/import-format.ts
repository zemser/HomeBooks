import type { SavedImportSummary } from "./import-types";

export function formatSavedAt(value: string) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export function formatImportActivityRange(item: SavedImportSummary) {
  if (!item.earliestTransactionDate || !item.latestTransactionDate) {
    return "No transaction dates recorded yet";
  }

  const earliest = item.earliestTransactionDate.slice(0, 7);
  const latest = item.latestTransactionDate.slice(0, 7);

  if (earliest === latest) {
    return new Intl.DateTimeFormat("en", {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    }).format(new Date(`${earliest}-01T00:00:00.000Z`));
  }

  return `${earliest} to ${latest}`;
}

export function reviewImportHref(importId: string) {
  return `/transactions/review?import=${encodeURIComponent(importId)}`;
}

export function formatTemplateName(value: string | null | undefined) {
  switch (value) {
    case "max_credit_statement":
      return "Max credit-card statement";
    case "cal_card_export":
      return "Cal card export";
    case "cal_recent_transactions_report":
      return "Cal recent transactions report";
    default:
      return value ?? "Unknown template";
  }
}

export const JOINT_OWNER_KEY = "joint";

export function ownerKey(item: SavedImportSummary) {
  return item.accountOwnerMemberId ?? JOINT_OWNER_KEY;
}

export type SavedStatementsOwnerScope = "everyone" | "mine" | "joint" | { memberName: string };

export function describeEmptySavedStatements({
  needsReviewOnly,
  owner,
  source,
}: {
  needsReviewOnly: boolean;
  owner: SavedStatementsOwnerScope;
  source: string | null;
}) {
  const statements = source ? `${source} statements` : "statements";
  const waiting = needsReviewOnly ? " waiting for review" : "";
  if (owner === "mine") return `You have no ${statements}${waiting}.`;
  if (typeof owner === "object") return `${owner.memberName} has no ${statements}${waiting}.`;

  const scopedStatements = owner === "joint" ? `joint ${statements}` : statements;
  if (!needsReviewOnly) return `No ${scopedStatements} match.`;
  if (owner === "everyone" && !source) return "Nothing is waiting for review.";
  return `No ${scopedStatements} are waiting for review.`;
}

export function ownerLabel(item: SavedImportSummary) {
  if (!item.accountOwnerMemberId) return "Joint";
  return item.accountOwnerName?.trim() || "Account owner";
}
