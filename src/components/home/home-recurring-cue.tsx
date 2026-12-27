import { io } from "next/cache";
import { ArrowRight } from "lucide-react";

import {
  getSelectedHomeMonth,
  type HomePageProps,
} from "@/components/home/selected-home-month";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardAction, CardHeader, CardTitle } from "@/components/ui/card";
import { getWorkspaceHomeRecurringStatus } from "@/features/home/service";
import type {
  RecurringMonthStatus,
  WorkspaceHomeRecurringStatus,
} from "@/features/home/types";
import { formatReportMonthLabel } from "@/features/reporting/presentation";
import { withCurrentWorkspaceDb } from "@/features/workspaces/current-context";

const MAX_LISTED_MISSING_TITLES = 3;

const STATUS_BADGE_TONE: Record<RecurringMonthStatus, BadgeTone> = {
  none: "neutral",
  upcoming: "neutral",
  complete: "positive",
  missing: "warning",
  pending_fx: "warning",
};

function describeStatusBadge(recurring: WorkspaceHomeRecurringStatus) {
  switch (recurring.status) {
    case "none":
      return "No recurring rules";
    case "upcoming":
      return "Not due yet";
    case "complete":
      return `${recurring.expectedRuleCount === 1 ? "1 rule" : `${recurring.expectedRuleCount} rules`} added`;
    case "missing":
      return `${recurring.missingRuleTitles.length} not yet added`;
    case "pending_fx":
      return `${recurring.pendingFxCount} awaiting currency conversion`;
  }
}

function describeStatusDetail(recurring: WorkspaceHomeRecurringStatus, monthLabel: string) {
  switch (recurring.status) {
    case "none":
      return "No active recurring income or expenses cover this month.";
    case "upcoming":
      return `Recurring entries are added once ${monthLabel} begins.`;
    case "complete":
      return "Every active recurring rule has its entry for this month.";
    case "missing":
      return recurring.monthTiming === "current"
        ? "Open Recurring to add this month's entries for:"
        : `Not added for ${monthLabel}:`;
    case "pending_fx":
      return "Every rule has its entry, but some amounts wait for an exchange rate.";
  }
}

export async function HomeRecurringCue({ searchParams }: HomePageProps) {
  await io();
  const month = await getSelectedHomeMonth(searchParams);
  const recurring = await withCurrentWorkspaceDb((context, db) =>
    getWorkspaceHomeRecurringStatus(context, { month }, db),
  );
  const monthLabel = formatReportMonthLabel(recurring.month);
  const listedMissingTitles = recurring.missingRuleTitles.slice(0, MAX_LISTED_MISSING_TITLES);
  const unlistedMissingCount = recurring.missingRuleTitles.length - listedMissingTitles.length;

  return (
    <Card as="article" className="flex flex-col gap-3" data-testid="home-recurring-cue">
      <CardHeader>
        <CardTitle as="h3">Recurring in {monthLabel}</CardTitle>
        <CardAction>
          <ButtonLink variant="ghost" size="sm" href="/recurring">
            Open recurring
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </ButtonLink>
        </CardAction>
      </CardHeader>

      <div className="space-y-1.5">
        <Badge tone={STATUS_BADGE_TONE[recurring.status]} size="md">
          {describeStatusBadge(recurring)}
        </Badge>
        <p className="text-sm text-muted">{describeStatusDetail(recurring, monthLabel)}</p>
      </div>

      {recurring.status === "missing" ? (
        <ul className="space-y-1 text-sm text-primary">
          {listedMissingTitles.map((title, index) => (
            <li key={`${index}-${title}`} dir="auto" className="truncate">
              {title}
            </li>
          ))}
          {unlistedMissingCount > 0 ? (
            <li className="text-muted">and {unlistedMissingCount} more</li>
          ) : null}
        </ul>
      ) : null}

      {recurring.status === "missing" && recurring.pendingFxCount > 0 ? (
        <p className="text-sm text-muted">
          {recurring.pendingFxCount} added {recurring.pendingFxCount === 1 ? "entry is" : "entries are"} also
          awaiting currency conversion.
        </p>
      ) : null}
    </Card>
  );
}
