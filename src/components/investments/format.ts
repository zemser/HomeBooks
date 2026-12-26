import { formatMoneyWithCurrency } from "@/lib/money/format";

const percentFormat = new Intl.NumberFormat("en", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

const signedPercentFormat = new Intl.NumberFormat("en", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
  signDisplay: "exceptZero",
});

const quantityFormat = new Intl.NumberFormat("en", {
  minimumFractionDigits: 0,
  maximumFractionDigits: 4,
  useGrouping: true,
});

const snapshotDateFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

const wholeMoneyFormat = new Intl.NumberFormat("en", { maximumFractionDigits: 0 });
const signedWholeMoneyFormat = new Intl.NumberFormat("en", {
  maximumFractionDigits: 0,
  signDisplay: "exceptZero",
});

export function formatWholeMoney(value: number, currency: string) {
  return `${wholeMoneyFormat.format(value)} ${currency}`;
}

export function formatSignedWholeMoney(value: number, currency: string) {
  return `${signedWholeMoneyFormat.format(value)} ${currency}`;
}

export function formatPercent(value: number | null) {
  return value === null ? "-" : `${percentFormat.format(value)}%`;
}

export function formatSignedPercent(value: number | null) {
  return value === null ? "-" : `${signedPercentFormat.format(value)}%`;
}

export function formatQuantity(value: number | null) {
  if (value === null || !Number.isFinite(value)) {
    return null;
  }

  return quantityFormat.format(value);
}

export function formatSignedMoney(value: number, currency: string) {
  return formatMoneyWithCurrency(value, currency, { signDisplay: "exceptZero" });
}

export function describeStaleInvestmentAccounts(staleAccountCount: number) {
  return staleAccountCount === 1
    ? "1 account hasn't been updated in over 45 days."
    : `${staleAccountCount} accounts haven't been updated in over 45 days.`;
}

export function formatSnapshotDate(value: string | null) {
  if (!value) {
    return "-";
  }

  const date = new Date(`${value}T00:00:00Z`);

  return Number.isNaN(date.getTime()) ? value : snapshotDateFormat.format(date);
}

export function formatDaysAgo(days: number | null) {
  if (days === null) {
    return null;
  }

  if (days === 0) {
    return "today";
  }

  if (days === 1) {
    return "yesterday";
  }

  return `${days} days ago`;
}

export function changeTone(value: number | null) {
  if (value === null || value === 0) {
    return "";
  }

  return value > 0 ? "text-status-positive" : "text-status-negative";
}
