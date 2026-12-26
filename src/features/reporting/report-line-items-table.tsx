"use client";

import Link from "next/link";
import type { MonthlyReportLineItem, ReportingViewMode } from "./monthly-report";
import { buildReportHistoryHref } from "./line-item-slice";
import { Badge } from "@/components/ui/badge";
import {
  DataTable,
  DataTableBody,
  DataTableCell,
  DataTableHead,
  DataTableHeader,
  DataTableRow,
} from "@/components/ui/data-table";
import { MoneyAmount } from "@/components/ui/money-amount";
import { Tooltip } from "@/components/ui/tooltip";
import { getCurrencyNormalizationDisplayState } from "@/features/currency/display";
import { formatMoneyDisplay } from "@/features/expenses/presentation";
import { formatClassificationTypeLabel, formatReportMoney, formatSourceKind } from "./presentation";

function formatFxAmount(amount: number | null, currency: string | null) {
  return amount === null ? null : formatMoneyDisplay(amount, currency);
}

export function ReportLineItemsTable({ items, mode }: { items: MonthlyReportLineItem[]; mode: ReportingViewMode }) {
  const showFxColumn = items.some((item) => item.fxDetails && getCurrencyNormalizationDisplayState({ ...item.fxDetails, workspaceCurrency: item.workspaceCurrency }).label);
  return (
    <DataTable borderless className="rounded-none" minWidthClassName="min-w-[56rem]">
      <DataTableHeader>
        <tr>
          <DataTableHead>{mode === "allocated_period" ? "Report month" : "Date"}</DataTableHead>
          <DataTableHead>Title</DataTableHead>
          <DataTableHead>Source</DataTableHead>
          <DataTableHead>Type</DataTableHead>
          <DataTableHead>Category</DataTableHead>
          <DataTableHead>Member</DataTableHead>
          <DataTableHead numeric>{mode === "allocated_period" ? "Included this month" : "Amount"}</DataTableHead>
          {showFxColumn ? <DataTableHead>FX</DataTableHead> : null}
        </tr>
      </DataTableHeader>
      <DataTableBody>
        {items.map((item) => {
          const fxState = item.fxDetails
            ? getCurrencyNormalizationDisplayState({
                ...item.fxDetails,
                workspaceCurrency: item.workspaceCurrency,
              })
            : null;
          const originalFxAmount = item.fxDetails
            ? formatFxAmount(
                item.fxDetails.originalAmount,
                item.fxDetails.originalCurrency,
              )
            : null;
          const settlementFxAmount = item.fxDetails
            ? formatFxAmount(
                item.fxDetails.settlementAmount,
                item.fxDetails.settlementCurrency,
              )
            : null;
          const showSettlementAmount =
            settlementFxAmount !== null && settlementFxAmount !== originalFxAmount;

          const historyHref = buildReportHistoryHref(item);
          return (
            <DataTableRow key={item.id}>
              <DataTableCell className="whitespace-nowrap tabular-nums-lining" dir="ltr">{item.eventDate}</DataTableCell>
              <DataTableCell className="min-w-48">
                <span dir="auto" className="font-medium">{item.title}</span>
                {mode === "allocated_period" ? (
                  item.sourceEventDate !== null && item.sourceNormalizedAmount !== null ? <div className="mt-1 space-y-0.5 text-xs text-muted">
                    <div>Source payment/event date: <span dir="ltr" className="tabular-nums-lining">{item.sourceEventDate}</span></div>
                    <div>Full source amount: <MoneyAmount formatted={formatReportMoney(item.sourceNormalizedAmount, item.workspaceCurrency)} tone="muted" /></div>
                  </div> : <div className="mt-1 text-xs text-muted">Source details unavailable</div>
                ) : null}
                {historyHref ? <div className="mt-1"><Link className="text-xs font-medium text-accent-text underline-offset-2 hover:underline" href={historyHref}>Open in History</Link></div> : null}
              </DataTableCell>
              <DataTableCell>
                <Badge size="sm" tone={item.sourceKind === "recurring_generated" ? "warning" : "neutral"}>
                  {formatSourceKind(item.sourceKind)}
                </Badge>
              </DataTableCell>
              <DataTableCell className="whitespace-nowrap">{formatClassificationTypeLabel(item.classificationType)}</DataTableCell>
              <DataTableCell dir="auto">{item.category ?? "Uncategorized"}</DataTableCell>
              <DataTableCell dir="auto">{item.memberName ?? "-"}</DataTableCell>
              <DataTableCell numeric className="whitespace-nowrap">
                <MoneyAmount formatted={formatReportMoney(item.normalizedAmount, item.workspaceCurrency)} />
              </DataTableCell>
              {showFxColumn ? (
                <DataTableCell>
                  {fxState?.label ? (
                    <div className="flex flex-col items-start gap-1">
                      <Tooltip content={fxState.fullDescription} isDisabled={!fxState.fullDescription}>
                        <Badge tabIndex={fxState.fullDescription ? 0 : undefined} size="sm" tone={fxState.tone === "warning" ? "warning" : "neutral"}
                          className="cursor-help outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/40">
                          {fxState.label}
                        </Badge>
                      </Tooltip>
                      {originalFxAmount ? (
                        <div className="text-xs text-muted">Original <span dir="ltr" className="tabular-nums-lining">{originalFxAmount}</span></div>
                      ) : null}
                      {showSettlementAmount ? (
                        <div className="text-xs text-muted">
                          Settlement <span dir="ltr" className="tabular-nums-lining">{settlementFxAmount}</span>
                        </div>
                      ) : null}
                      {!originalFxAmount && !showSettlementAmount && fxState.shortDescription ? (
                        <div className="text-xs text-muted">{fxState.shortDescription}</div>
                      ) : null}
                    </div>
                  ) : (
                    "-"
                  )}
                </DataTableCell>
              ) : null}
            </DataTableRow>
          );
        })}
      </DataTableBody>
    </DataTable>
  );
}
