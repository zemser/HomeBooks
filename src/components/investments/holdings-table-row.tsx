import { ChevronDown } from "lucide-react";

import {
  changeTone,
  formatPercent,
  formatQuantity,
  formatSignedMoney,
  formatSignedPercent,
} from "@/components/investments/format";
import { DataTableCell, DataTableRow } from "@/components/ui/data-table";
import { getInvestmentAssetClassLabel } from "@/features/investments/classification";
import type { InvestmentPositionRow } from "@/features/investments/holdings-table";
import { cn } from "@/lib/cn";
import { formatMoneyWithCurrency } from "@/lib/money/format";

type HoldingsTableRowProps = {
  row: InvestmentPositionRow;
  showOwner: boolean;
  isExpanded: boolean;
  workspaceCurrency: string;
  onToggleExpanded: (key: string) => void;
};

type HoldingFigures = {
  invested: number | null;
  marketValue: number;
  portfolioSharePct: number | null;
  gainLoss: number | null;
  gainLossPct: number | null;
};

function heldInLabel(row: InvestmentPositionRow, showOwner: boolean) {
  if (row.holdings.length > 1) {
    return `${row.holdings.length} accounts`;
  }

  const holding = row.holdings[0];

  if (!holding) {
    return "-";
  }

  return showOwner ? `${holding.ownerDisplayName} · ${holding.accountDisplayName}` : holding.accountDisplayName;
}

function FigureCells({ figures, workspaceCurrency }: { figures: HoldingFigures; workspaceCurrency: string }) {
  return (
    <>
      <DataTableCell numeric className="whitespace-nowrap text-muted">
        {figures.invested === null ? "-" : formatMoneyWithCurrency(figures.invested, workspaceCurrency)}
      </DataTableCell>
      <DataTableCell numeric className="whitespace-nowrap">
        {formatMoneyWithCurrency(figures.marketValue, workspaceCurrency)}
      </DataTableCell>
      <DataTableCell numeric>{formatPercent(figures.portfolioSharePct)}</DataTableCell>
      <DataTableCell numeric className={cn("whitespace-nowrap", changeTone(figures.gainLoss))}>
        {figures.gainLoss === null ? (
          "-"
        ) : (
          <>
            {formatSignedMoney(figures.gainLoss, workspaceCurrency)}
            <span className="block text-xs">{formatSignedPercent(figures.gainLossPct)}</span>
          </>
        )}
      </DataTableCell>
    </>
  );
}

export function HoldingsTableRow({
  row,
  showOwner,
  isExpanded,
  workspaceCurrency,
  onToggleExpanded,
}: HoldingsTableRowProps) {
  const canExpand = row.holdings.length > 1;
  const quantityLabel = formatQuantity(row.quantity);

  return (
    <>
      <DataTableRow>
        <DataTableCell>
          <strong className="font-semibold [overflow-wrap:anywhere]" dir="auto">{row.assetName}</strong>
          <span className="block text-xs text-muted">
            {getInvestmentAssetClassLabel(row.assetClass)}
            {quantityLabel ? ` · ${quantityLabel} units` : ""}
            {row.securityId ? ` · ${row.securityId}` : ""}
          </span>
        </DataTableCell>
        <DataTableCell>
          {canExpand ? (
            <button
              type="button"
              className="inline-flex cursor-pointer items-center gap-1 rounded font-medium text-accent-primary hover:text-accent-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/40"
              aria-expanded={isExpanded}
              onClick={() => onToggleExpanded(row.key)}
            >
              {heldInLabel(row, showOwner)}
              <ChevronDown
                aria-hidden="true"
                className={cn("h-4 w-4 motion-safe:transition-transform", isExpanded && "rotate-180")}
              />
            </button>
          ) : (
            <span dir="auto">{heldInLabel(row, showOwner)}</span>
          )}
        </DataTableCell>
        <FigureCells figures={row} workspaceCurrency={workspaceCurrency} />
      </DataTableRow>
      {canExpand && isExpanded
        ? row.holdings.map((holding) => {
            const holdingQty = formatQuantity(holding.quantity);

            return (
              <DataTableRow key={`${row.key}-${holding.accountId}`} className="bg-subtle/60 text-sm text-muted">
                <DataTableCell className="py-2 text-xs text-muted">
                  {holdingQty ? `${holdingQty} units` : ""}
                </DataTableCell>
                <DataTableCell className="py-2 text-muted" dir="auto">
                  {showOwner ? `${holding.ownerDisplayName} · ` : ""}
                  {holding.accountDisplayName}
                </DataTableCell>
                <FigureCells figures={holding} workspaceCurrency={workspaceCurrency} />
              </DataTableRow>
            );
          })
        : null}
    </>
  );
}
