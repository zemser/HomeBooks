import { cache } from "react";

import {
  getLatestFinancialActivityMonth,
  normalizeMonthInput,
} from "@/features/reporting/monthly-report";
import { withCurrentWorkspaceDb } from "@/features/workspaces/current-context";

export type HomePageProps = {
  searchParams: Promise<{
    month?: string | string[];
  }>;
};

const MONTH_PARAM_PATTERN = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/;

export function parseMonthParam(value: string | string[] | undefined): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  const match = MONTH_PARAM_PATTERN.exec(trimmed);
  if (!match) return null;

  const monthNumber = Number(match[2]);
  if (monthNumber < 1 || monthNumber > 12) return null;

  try {
    const normalized = normalizeMonthInput(trimmed);
    return normalized.startsWith(`${match[1]}-${match[2]}-`) ? normalized : null;
  } catch {
    return null;
  }
}

export const getSelectedHomeMonth = cache(async (searchParams: HomePageProps["searchParams"]) => {
  const params = await searchParams;
  const parsed = parseMonthParam(params.month);
  if (parsed) {
    return parsed;
  }

  return withCurrentWorkspaceDb((context, db) =>
    getLatestFinancialActivityMonth(context, db),
  );
});
