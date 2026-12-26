import { formatPercent } from "@/components/investments/format";
import {
  DataTable,
  DataTableBody,
  DataTableCell,
  DataTableHead,
  DataTableHeader,
  DataTableRow,
} from "@/components/ui/data-table";
import type { InvestmentPreviewResult } from "@/features/investments/types";
import { formatMoneyWithCurrency } from "@/lib/money/format";

export function holdingKey(name: string, securityId: string | null) {
  const id = securityId?.trim();

  return id ? `id:${id}` : `name:${name.normalize("NFKC").trim().toLowerCase()}`;
}

export function InvestmentUpdatePreviewTable({
  holdings,
  workspaceCurrency,
}: {
  holdings: InvestmentPreviewResult["holdings"];
  workspaceCurrency: string;
}) {
  return (
    <DataTable borderless tableClassName="table-fixed" ariaLabel="Positions in this file">
      <colgroup>
        <col />
        <col className="w-32" />
        <col className="w-16" />
      </colgroup>
      <DataTableHeader>
        <tr>
          <DataTableHead className="ps-0 text-start">Asset</DataTableHead>
          <DataTableHead numeric>Value</DataTableHead>
          <DataTableHead numeric className="pe-0">Share</DataTableHead>
        </tr>
      </DataTableHeader>
      <DataTableBody>
        {holdings.map((holding, index) => (
          <DataTableRow key={`${holdingKey(holding.assetName, holding.securityId)}-${index}`}>
            <DataTableCell className="ps-0 [overflow-wrap:anywhere]">
              <strong className="font-medium" dir="auto">{holding.assetName}</strong>
              {holding.securityId ? (
                <span className="block text-xs text-muted">{holding.securityId}</span>
              ) : null}
            </DataTableCell>
            <DataTableCell numeric className="whitespace-nowrap">
              {holding.marketValueIls === null
                ? "-"
                : formatMoneyWithCurrency(holding.marketValueIls, workspaceCurrency)}
            </DataTableCell>
            <DataTableCell numeric className="pe-0">{formatPercent(holding.portfolioWeightPct)}</DataTableCell>
          </DataTableRow>
        ))}
      </DataTableBody>
    </DataTable>
  );
}
