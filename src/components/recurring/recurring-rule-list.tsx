import { Plus } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { formatClassificationTypeLabel } from "@/features/expenses/presentation";
import type { RecurringEntryItem } from "@/features/recurring/types";
import { cn } from "@/lib/cn";

import { recurringCardAmountLine } from "./recurring-version-utils";

export function RecurringRuleList({
  entries,
  selectedEntryId,
  isLoading,
  onAddRule,
  onSelectRule,
}: {
  entries: RecurringEntryItem[] | undefined;
  selectedEntryId: string | null;
  isLoading: boolean;
  onAddRule: () => void;
  onSelectRule: (entryId: string) => void;
}) {
  return (
    <Card className="flex flex-col gap-4">
      <CardHeader>
        <div className="min-w-0 space-y-1">
          <CardTitle>Rules</CardTitle>
          <CardDescription>Open a rule to change, pause, or delete it.</CardDescription>
        </div>
        <CardAction>
          <Button onClick={onAddRule}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add recurring rule
          </Button>
        </CardAction>
      </CardHeader>
      {isLoading ? <p className="text-sm text-muted" role="status">Loading recurring entries...</p> : null}
      {!isLoading && !entries?.length ? (
        <EmptyState
          variant="plain"
          headingLevel="h3"
          className="py-6"
          title="No recurring rules yet"
          description="Add the first rent, salary, or repeating shared item."
        />
      ) : null}

      {entries?.length ? (
        <ul className="grid gap-3 md:grid-cols-2">
          {entries.map((entry) => {
            const amountLine = recurringCardAmountLine(entry);

            return (
              <li key={entry.id} className="min-w-0">
                <button
                  type="button"
                  className={cn(
                    "flex h-full w-full cursor-pointer flex-col gap-1.5 rounded-xl border border-default bg-surface p-4 text-start transition-colors hover:border-strong hover:bg-subtle/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/40",
                    selectedEntryId === entry.id && "border-accent-primary/50 bg-accent-soft/40",
                  )}
                  onClick={() => onSelectRule(entry.id)}
                >
                  <span className="flex w-full items-start justify-between gap-3">
                    <span className="min-w-0 break-words font-semibold text-primary">
                      <span dir="auto">{entry.title}</span>
                    </span>
                    <Badge tone={entry.active ? "neutral" : "warning"} size="sm" className="shrink-0">
                      {entry.active ? "Active" : "Paused"}
                    </Badge>
                  </span>
                  <span className="text-xs text-muted">
                    {entry.eventKind} / {formatClassificationTypeLabel(entry.classificationType)}
                    {entry.category ? (
                      <>
                        {" / "}
                        <span dir="auto">{entry.category}</span>
                      </>
                    ) : null}
                  </span>
                  {amountLine ? (
                    <span className="text-sm text-primary tabular-nums-lining">{amountLine}</span>
                  ) : null}
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
    </Card>
  );
}
