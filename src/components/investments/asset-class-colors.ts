import type {
  InvestmentAssetClass,
  InvestmentCurrencyExposure,
} from "@/features/investments/types";

export const ASSET_CLASS_COLORS: Record<InvestmentAssetClass, string> = {
  index: "var(--chart-1)",
  stock: "var(--chart-6)",
  bond: "var(--chart-2)",
  cash: "var(--chart-3)",
  commodity: "var(--chart-4)",
  crypto: "var(--chart-5)",
  fund: "color-mix(in oklab, var(--chart-1) 50%, var(--bg-surface))",
  other: "var(--text-caption)",
};

export const CURRENCY_EXPOSURE_COLORS: Record<InvestmentCurrencyExposure, string> = {
  ils: "var(--chart-1)",
  foreign: "var(--chart-2)",
};
