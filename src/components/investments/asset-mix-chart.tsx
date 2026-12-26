"use client";

import { Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";

import { ASSET_CLASS_COLORS } from "@/components/investments/asset-class-colors";
import { formatPercent, formatWholeMoney } from "@/components/investments/format";
import type {
  InvestmentAssetClass,
  InvestmentAssetMixItem,
} from "@/features/investments/types";

type AssetMixSegment = {
  assetClass: InvestmentAssetClass;
  label: string;
  value: number;
  fill: string;
  shareLabel: string;
  valueLabel: string;
};

type AssetMixChartProps = {
  items: InvestmentAssetMixItem[];
  workspaceCurrency: string;
  onSelectAssetClass: (assetClass: InvestmentAssetClass) => void;
};

export function AssetMixChart({ items, workspaceCurrency, onSelectAssetClass }: AssetMixChartProps) {
  const segments: AssetMixSegment[] = items
    .filter((item) => item.totalMarketValue > 0)
    .map((item) => ({
      assetClass: item.assetClass,
      label: item.assetClassLabel,
      value: item.totalMarketValue,
      fill: ASSET_CLASS_COLORS[item.assetClass],
      shareLabel: formatPercent(item.portfolioSharePct),
      valueLabel: formatWholeMoney(item.totalMarketValue, workspaceCurrency),
    }));

  return (
    <div
      className="h-52 w-full"
      role="img"
      aria-label={`Donut chart of the asset mix: ${segments
        .map((segment) => `${segment.label} ${segment.shareLabel}`)
        .join(", ")}. The list below shows the same shares.`}
    >
      <ResponsiveContainer width="100%" height="100%">
        <PieChart accessibilityLayer={false} margin={{ top: 4, right: 4, bottom: 4, left: 4 }}>
          <Tooltip
            isAnimationActive={false}
            content={({ active, payload }) => {
              const segment = active ? (payload?.[0]?.payload as AssetMixSegment | undefined) : undefined;
              if (!segment) return null;
              return (
                <div className="min-w-36 rounded-lg border border-default bg-surface px-3 py-2 text-xs shadow-popover">
                  <p className="mb-1 inline-flex items-center gap-1.5 font-semibold text-primary">
                    <span className="h-2 w-2 rounded-sm" style={{ background: segment.fill }} aria-hidden="true" />
                    {segment.label}
                  </p>
                  <p className="flex justify-between gap-3 text-muted">
                    <span dir="ltr" className="tabular-nums-lining">{segment.valueLabel}</span>
                    <span dir="ltr" className="tabular-nums-lining font-medium text-primary">{segment.shareLabel}</span>
                  </p>
                </div>
              );
            }}
          />
          <Pie
            data={segments}
            dataKey="value"
            nameKey="label"
            innerRadius="62%"
            outerRadius="100%"
            paddingAngle={segments.length > 1 ? 1.5 : 0}
            stroke="var(--bg-surface)"
            strokeWidth={segments.length > 1 ? 2 : 0}
            rootTabIndex={-1}
            isAnimationActive={false}
            className="cursor-pointer"
            onClick={(_sector, index) => {
              const segment = segments[index];
              if (segment) onSelectAssetClass(segment.assetClass);
            }}
          />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}
