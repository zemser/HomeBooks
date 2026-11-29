import { createHash } from "node:crypto";
import Big from "big.js";
import { parse } from "csv-parse/sync";
import {
  canonicalFxKey,
  FRANKFURTER_MONTHLY_SOURCE_PREFIX,
} from "./rate-keys";

const endpoint = "https://api.frankfurter.dev/v2/rates.csv";

export type MonthlyRateVersion = {
  baseCurrency: string;
  quoteCurrency: string;
  yearMonth: string;
  averageRate: string;
  seriesCode: string;
  observationCount: number | null;
  provider: string;
  calculationVersion: string;
  sourceName: string;
};

export async function fetchFrankfurterMonthlyRates(
  currency: string,
  yearMonths: readonly string[],
  fetchCsv: (url: URL, init: RequestInit) => Promise<Response> = fetch,
): Promise<MonthlyRateVersion[]> {
  const months = [...new Set(yearMonths)].sort();
  const currentMonth = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Jerusalem",
    year: "numeric",
    month: "2-digit",
  }).format(new Date());
  if (
    !months.length ||
    months.some(
      (yearMonth) =>
        !canonicalFxKey({
          baseCurrency: currency,
          quoteCurrency: "ILS",
          yearMonth,
        }) || yearMonth.slice(0, 7) >= currentMonth,
    )
  )
    throw new Error("Expected completed monthly observation months");
  const lastDate = new Date(`${months[months.length - 1]}T00:00:00.000Z`);
  lastDate.setUTCMonth(lastDate.getUTCMonth() + 1, 0);
  const url = new URL(endpoint);
  url.search = new URLSearchParams({
    base: currency,
    quotes: "ILS",
    from: months[0],
    to: lastDate.toISOString().slice(0, 10),
    group: "month",
  }).toString();
  const res = await fetchCsv(url, {
    signal: AbortSignal.timeout(12_000),
    cache: "no-store",
    headers: { accept: "text/csv" },
  });
  if (!res.ok || !res.headers.get("content-type")?.includes("text/csv"))
    throw new Error(
      `Frankfurter returned HTTP ${res.status} without usable CSV`,
    );
  const records: Record<string, string>[] = parse(await res.text(), {
    columns: true,
    bom: true,
    skip_empty_lines: true,
  });
  const values = new Map<string, string>();
  for (const row of records) {
    if (
      row.base !== currency ||
      row.quote !== "ILS" ||
      !months.includes(row.date) ||
      values.has(row.date) ||
      !/^\d+(\.\d+)?$/.test(row.rate)
    ) {
      throw new Error("Unexpected Frankfurter monthly observation");
    }
    const value = new Big(row.rate);
    if (!value.gt(0)) throw new Error("Invalid Frankfurter monthly rate");
    const averageRate = value.toFixed(8);
    if (!new Big(averageRate).gt(0))
      throw new Error("Frankfurter rate below supported precision");
    values.set(row.date, averageRate);
  }
  if (values.size !== months.length)
    throw new Error("Incomplete Frankfurter monthly series");
  return months.map((yearMonth) => {
    const averageRate = values.get(yearMonth)!;
    const version = createHash("sha256")
      .update(["frankfurter-blend", currency, yearMonth, averageRate].join("|"))
      .digest("hex");
    return {
      baseCurrency: currency,
      quoteCurrency: "ILS",
      yearMonth,
      averageRate,
      seriesCode: `${currency}/ILS`,
      observationCount: null,
      provider: "Frankfurter",
      calculationVersion: "frankfurter-monthly-blend-v1",
      sourceName: FRANKFURTER_MONTHLY_SOURCE_PREFIX + version,
    };
  });
}
