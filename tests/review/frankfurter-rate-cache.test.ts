import assert from "node:assert/strict";
import test from "node:test";
import { fetchFrankfurterMonthlyRates } from "@/features/currency/frankfurter-provider";
import { FRANKFURTER_MONTHLY_SOURCE_PREFIX } from "@/features/currency/rate-keys";

const header = "date,base,quote,rate";
const usd = "2026-09-01,USD,ILS,3.0317";
const yen = "2026-09-01,JPY,ILS,0.019375";
const months = ["2026-09-01"];

function provider(body: string) {
  return async (url: URL) => {
    assert.equal(url.origin + url.pathname, "https://api.frankfurter.dev/v2/rates.csv");
    assert.equal(url.searchParams.get("quotes"), "ILS");
    assert.equal(url.searchParams.get("group"), "month");
    assert.equal(url.searchParams.get("from"), "2026-09-01");
    assert.equal(url.searchParams.get("to"), "2026-09-30");
    assert.equal(url.searchParams.get("providers"), null);
    return new Response([header, body].filter(Boolean).join("\n"), {
      headers: { "content-type": "text/csv" },
    });
  };
}

test("a completed month is stored as one shekel rate per currency unit", async () => {
  for (const [currency, body, expected] of [
    ["USD", usd, "3.03170000"],
    ["JPY", yen, "0.01937500"],
  ] as const) {
    const [result] = await fetchFrankfurterMonthlyRates(
      currency,
      months,
      provider(body),
    );
    assert.equal(result.averageRate, expected);
    assert.equal(result.quoteCurrency, "ILS");
    assert.equal(result.provider, "Frankfurter");
    assert.equal(result.observationCount, null);
    assert.equal(result.calculationVersion, "frankfurter-monthly-blend-v1");
    assert.ok(result.sourceName.startsWith(FRANKFURTER_MONTHLY_SOURCE_PREFIX));
  }
});

test("the column scale keeps a longer published decimal", async () => {
  const [result] = await fetchFrankfurterMonthlyRates(
    "LBP",
    months,
    provider("2026-09-01,LBP,ILS,0.000033705"),
  );
  assert.equal(result.averageRate, "0.00003371");
});

test("incomplete, swapped, duplicate, or non-positive responses fail closed", async () => {
  for (const bad of [
    "",
    "2026-09-01,ILS,USD,3.0317",
    usd + "\n" + usd,
    "2026-09-01,USD,ILS,0",
    "2026-09-01,USD,ILS,",
    "2026-08-01,USD,ILS,2.9921",
  ]) {
    await assert.rejects(
      fetchFrankfurterMonthlyRates("USD", months, provider(bad)),
    );
  }
  await assert.rejects(
    fetchFrankfurterMonthlyRates(
      "USD",
      months,
      async () => new Response("", { status: 503 }),
    ),
  );
  await assert.rejects(
    fetchFrankfurterMonthlyRates("USD", ["2099-01-01"], provider(usd)),
  );
});
