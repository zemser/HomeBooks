import { Badge } from "@/components/ui/badge";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  DataTable,
  DataTableBody,
  DataTableCell,
  DataTableHead,
  DataTableHeader,
  DataTableRow,
} from "@/components/ui/data-table";
import { MoneyAmount } from "@/components/ui/money-amount";
import { StatusBanner } from "@/components/ui/status-banner";
import {
  formatClassificationTypeLabel,
  formatMoneyDisplay,
} from "@/features/expenses/presentation";
import type { GeneratedManualEntryItem } from "@/features/recurring/types";
import { currentMonthString, monthLabel } from "@/features/recurring/utils";

export function RecurringThisMonthTable({
  generatedEntries,
}: {
  generatedEntries: GeneratedManualEntryItem[] | undefined;
}) {
  const currentMonthLabel = monthLabel(currentMonthString());
  const pendingCount =
    generatedEntries?.filter((entry) => entry.valuationState === "pending").length ?? 0;

  return (
    <Card className="flex flex-col gap-4">
      <CardHeader>
        <div className="min-w-0 space-y-1">
          <CardTitle>This month</CardTitle>
          <CardDescription>
            A compact preview of what recurring rules add to {currentMonthLabel} reports.
          </CardDescription>
        </div>
      </CardHeader>
      {pendingCount > 0 ? (
        <StatusBanner tone="warning">
          {pendingCount === 1
            ? "1 recurring row is awaiting currency conversion."
            : `${pendingCount} recurring rows are awaiting currency conversion.`}
        </StatusBanner>
      ) : null}
      {generatedEntries?.length ? (
        <DataTable ariaLabel={`${currentMonthLabel} entries`} minWidthClassName="min-w-[40rem]">
          <DataTableHeader>
            <tr>
              <DataTableHead className="text-start">Date</DataTableHead>
              <DataTableHead className="text-start">Title</DataTableHead>
              <DataTableHead className="text-start">Kind</DataTableHead>
              <DataTableHead numeric>Amount</DataTableHead>
              <DataTableHead className="text-start">Classification</DataTableHead>
              <DataTableHead className="text-start">Payer</DataTableHead>
            </tr>
          </DataTableHeader>
          <DataTableBody>
            {generatedEntries.map((entry) => (
              <DataTableRow key={entry.id}>
                <DataTableCell className="whitespace-nowrap">{monthLabel(entry.eventDate)}</DataTableCell>
                <DataTableCell>
                  <span dir="auto">{entry.title}</span>
                </DataTableCell>
                <DataTableCell>{entry.eventKind}</DataTableCell>
                <DataTableCell numeric>
                  {entry.valuationState === "pending" ? (
                    <span className="inline-flex flex-col items-end gap-1">
                      <MoneyAmount
                        tone="muted"
                        formatted={formatMoneyDisplay(entry.originalAmount, entry.originalCurrency)}
                      />
                      <Badge tone="warning" size="sm">
                        awaiting conversion
                      </Badge>
                    </span>
                  ) : (
                    <MoneyAmount
                      formatted={formatMoneyDisplay(entry.normalizedAmount, entry.workspaceCurrency)}
                    />
                  )}
                </DataTableCell>
                <DataTableCell>
                  {formatClassificationTypeLabel(entry.classificationType)}
                  {entry.category ? (
                    <div className="text-xs text-muted">
                      <span dir="auto">{entry.category}</span>
                    </div>
                  ) : null}
                </DataTableCell>
                <DataTableCell>
                  <span dir="auto">{entry.payerMemberName ?? "-"}</span>
                </DataTableCell>
              </DataTableRow>
            ))}
          </DataTableBody>
        </DataTable>
      ) : (
        <p className="text-sm text-muted">
          No recurring rows are active for {currentMonthLabel} yet.
        </p>
      )}
    </Card>
  );
}
