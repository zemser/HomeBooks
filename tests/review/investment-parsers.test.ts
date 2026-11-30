import assert from "node:assert/strict";
import test from "node:test";

import {
  inferInvestmentCurrencyExposure,
  resolveInvestmentAssetClass,
} from "@/features/investments/classification";
import {
  buildInvestmentAccountMetrics,
  buildInvestmentAllocation,
  buildInvestmentHoldingRows,
  buildInvestmentHoldingsWorkbookRows,
  buildInvestmentPortfolioSummary,
  buildInvestmentPositionRows,
  daysSinceSnapshot,
} from "@/features/investments/holdings-table";
import { parseInvestmentWorkbookToPreview } from "@/features/investments/parse-investment-workbook";
import type { InvestmentAccountHoldingsSnapshot } from "@/features/investments/types";
import type { WorkbookData } from "@/features/imports/types";

function workbook(name: string, rows: string[][]): WorkbookData {
  return {
    fileKind: "xlsx",
    filename: "sample.xlsx",
    sheets: [{ name, rows }],
  };
}

test("current portfolio export skips summary rows and computes weights", () => {
  const parsed = parseInvestmentWorkbookToPreview({
    workbook: workbook("תיק עדכני", [
      ["תיק עדכני"],
      ["חשבון: 719-617715"],
      ["תאריך נכונות הנתונים: 18/08/2026, בשעה 09:33"],
      ["שווי תיק", "שינוי יומי"],
      ["₪ 100", "0"],
      [
        "שם נייר",
        "מספר נייר",
        "שער אחרון",
        "שינוי יומי %",
        "שינוי יומי במטבע הנייר",
        "כמות בתיק",
        "שווי אחזקה במטבע הנייר",
        "שווי אחזקה (₪)",
        "שער עלות",
        "שינוי מעלות במטבע הנייר",
        "שינוי מעלות %",
        "שינוי מעלות בש”ח",
        "הערה אישית",
      ],
      ["Fund A", "111", "10", "0", "0", "1", "25", "25", "9", "1", "1", "1", "-"],
      ["Fund B", "222", "10", "0", "0", "1", "75", "75", "9", "1", "1", "1", "-"],
    ]),
  });

  assert.equal(parsed.detectedTemplate.id, "current-portfolio");
  assert.equal(parsed.preview.accountLabel, "719-617715");
  assert.equal(parsed.preview.snapshotDate, "2026-08-18");
  assert.equal(parsed.preview.holdings.length, 2);
  assert.equal(parsed.preview.holdings[0]?.portfolioWeightPct, 25);
  assert.equal(parsed.preview.holdings[1]?.portfolioWeightPct, 75);
});

test("bank securities export skips group and subtotal rows", () => {
  const parsed = parseInvestmentWorkbookToPreview({
    workbook: workbook("Portfolio", [
      ["תיק ני\"ע"],
      ["", "סניף: 93", "חשבון: 219431", "תאריך ייצוא: 21/08/2026"],
      [
        "",
        "נייר",
        "מספר נייר",
        "סימבול",
        "ISIN",
        "כמות",
        "שער אחרון",
        "מטבע",
        "שינוי יומי בסכום",
        "שינוי יומי באחוז",
        "שער עלות מותאם",
        "שער עלות נומינלי",
        "שינוי משער עלות מותאם בשח",
        "שינוי משער עלות מותאם באחוז",
        "שינוי משער עלות נומינלי בשח",
        "שינוי משער עלות נומינלי באחוז",
        "שווי אחזקה בשח",
        "שווי אחזקה במטבע",
        "הכנסה לקבל בשח",
        "הכנסה לקבל במטבע",
        "אחוז מהתיק",
        "ריבית צבורה במטבע",
        "ריבית צבורה בש\"ח",
      ],
      ["", "קרנות נאמנות"],
      ["", "אש כספית", "5138763", "", "", "10", "100", "₪", "0", "0", "90", "90", "10", "1", "10", "1", "1000", "1000", "", "", "100", "0", ""],
      ["", ":סה\"כ קרנות נאמנות", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "1000"],
      ["", "ניע זרים"],
    ]),
  });

  assert.equal(parsed.detectedTemplate.id, "bank-securities");
  assert.equal(parsed.preview.accountLabel, "93-219431");
  assert.equal(parsed.preview.snapshotDate, "2026-08-21");
  assert.equal(parsed.preview.holdings.length, 1);
  assert.equal(parsed.preview.holdings[0]?.assetName, "אש כספית");
  assert.equal(parsed.preview.holdings[0]?.securityId, "5138763");
  assert.equal(parsed.preview.holdings[0]?.marketValueIls, 1000);
  assert.equal(parsed.preview.holdings[0]?.portfolioWeightPct, 100);
});

test("holding rows recompute portfolio share for one owner or everyone", () => {
  const accounts = [
    snapshot("a", "member-1", "Lee", "100", 100),
    snapshot("b", "member-2", "Izzy", "200", 300),
  ];

  const combined = buildInvestmentHoldingRows(accounts, null);
  const lee = buildInvestmentHoldingRows(accounts, "member-1");

  assert.equal(combined.length, 2);
  assert.equal(combined[0]?.ownerDisplayName, "Izzy");
  assert.equal(combined[0]?.portfolioSharePct, 75);
  assert.equal(combined[1]?.portfolioSharePct, 25);
  assert.equal(lee.length, 1);
  assert.equal(lee[0]?.portfolioSharePct, 100);
});

test("position rows merge the same security held in several accounts", () => {
  const accounts = [
    snapshot("a", "member-1", "Lee", "S&P 500", 100, { securityId: "1159250", gainLoss: 20 }),
    snapshot("b", "member-2", "Izzy", "S&P 500 ETF", 300, { securityId: "1159250", gainLoss: 30 }),
    snapshot("c", "member-2", "Izzy", "Cash fund", 100, { securityId: "5138763", gainLoss: null }),
  ];

  const combined = buildInvestmentPositionRows(accounts, null);
  const izzy = buildInvestmentPositionRows(accounts, "member-2");

  assert.equal(combined.length, 2);
  assert.equal(combined[0]?.marketValue, 400);
  assert.equal(combined[0]?.holdings.length, 2);
  assert.equal(combined[0]?.holdings[0]?.accountId, "b");
  assert.equal(combined[0]?.gainLoss, 50);
  assert.equal(combined[0]?.gainLossPct, 50 / 350 * 100);
  assert.equal(combined[0]?.portfolioSharePct, 80);
  assert.equal(combined[1]?.gainLoss, null);
  assert.equal(izzy[0]?.holdings.length, 1);
  assert.equal(izzy[0]?.portfolioSharePct, 75);
});

test("portfolio summary compares only accounts with an earlier export", () => {
  const accounts = [
    snapshot("a", "member-1", "Lee", "A", 120, { securityId: "1", gainLoss: 20, previousTotal: 100 }),
    snapshot("b", "member-2", "Izzy", "B", 300, { securityId: "2", gainLoss: 50 }),
  ];

  const summary = buildInvestmentPortfolioSummary(accounts, null);

  assert.equal(summary.totalMarketValue, 420);
  assert.equal(summary.changeSincePrevious, 20);
  assert.equal(summary.comparedAccountCount, 1);
  assert.equal(summary.totalGainLoss, 70);
  assert.equal(buildInvestmentPortfolioSummary(accounts, "member-2").changeSincePrevious, null);
});

test("snapshot age counts whole calendar days", () => {
  assert.equal(daysSinceSnapshot("2026-09-20", new Date(2026, 8, 25, 23, 30)), 5);
  assert.equal(daysSinceSnapshot("2026-09-25", new Date(2026, 8, 25, 0, 5)), 0);
});

test("asset class and currency exposure classify gold, bitcoin, and local ILS funds accurately", () => {
  assert.equal(
    resolveInvestmentAssetClass({
      assetName: "IBIT",
      assetSymbol: "20023933",
      storedAssetType: "other",
    }),
    "crypto",
  );
  assert.equal(
    resolveInvestmentAssetClass({
      assetName: "ISHARES GOLD TRUST",
      assetSymbol: "60043874",
      storedAssetType: "fund",
    }),
    "commodity",
  );
  assert.equal(
    inferInvestmentCurrencyExposure({
      assetName: "אש כספית",
      assetSymbol: "5138763",
      assetClass: "cash",
    }),
    "ils",
  );
  assert.equal(
    inferInvestmentCurrencyExposure({
      assetName: "MTF סל תל גוב – כללי",
      assetSymbol: "1193069",
      assetClass: "bond",
    }),
    "ils",
  );
  assert.equal(
    inferInvestmentCurrencyExposure({
      assetName: "iShares $ CORE S&P 500 UCITS ETF-TA",
      assetSymbol: "1159250",
      assetClass: "index",
    }),
    "foreign",
  );
  assert.equal(
    inferInvestmentCurrencyExposure({
      assetName: "קסם S&P 500 מנוטרל מט\"ח",
      assetSymbol: "5123456",
      assetClass: "index",
    }),
    "ils",
  );
});

test("allocation, summary insights, account metrics, and workbook export include enriched fields", () => {
  const accounts = [
    snapshot("a", "member-1", "Lee", "iShares $ CORE S&P 500 UCITS ETF-TA", 200, {
      securityId: "1159250",
      assetType: "index",
      quantity: 10,
      gainLoss: 50,
    }),
    snapshot("b", "member-2", "Izzy", "iShares $ CORE S&P 500 UCITS ETF-TA", 100, {
      securityId: "1159250",
      assetType: "index",
      quantity: 5,
      gainLoss: 20,
    }),
    snapshot("c", "member-2", "Izzy", "אש כספית", 100, {
      securityId: "5138763",
      assetType: "cash",
      quantity: 100,
      gainLoss: 10,
    }),
    snapshot("d", "member-2", "Izzy", "IBIT", 100, {
      securityId: "20023933",
      assetType: "other",
      quantity: 2,
      gainLoss: -20,
    }),
  ];

  const allocation = buildInvestmentAllocation(accounts, null);
  assert.deepEqual(
    allocation.map((item) => [item.assetClass, item.portfolioSharePct]),
    [
      ["index", 60],
      ["cash", 20],
      ["crypto", 20],
    ],
  );

  const summary = buildInvestmentPortfolioSummary(accounts, null);
  assert.equal(summary.positionCount, 3);
  assert.equal(summary.totalInvested, 440);
  assert.equal(summary.winnersCount, 2);
  assert.equal(summary.losersCount, 1);
  assert.equal(summary.winnersGainTotal, 80);
  assert.equal(summary.losersLossTotal, -20);
  assert.equal(summary.topTwoSharePct, 80);
  assert.equal(summary.foreignExposurePct, 80);
  assert.equal(summary.ilsExposurePct, 20);
  assert.deepEqual(
    summary.ownerShares.map((owner) => [owner.ownerDisplayName, owner.sharePct]),
    [
      ["Izzy", 60],
      ["Lee", 40],
    ],
  );

  const positions = buildInvestmentPositionRows(accounts, null);
  assert.equal(positions[0]?.quantity, 15);
  assert.equal(positions[0]?.invested, 230);
  assert.equal(positions[0]?.holdings[0]?.portfolioSharePct, 40);
  assert.equal(positions[0]?.holdings[0]?.gainLossPct, (50 / 150) * 100);

  const accountMetrics = buildInvestmentAccountMetrics(accounts[0]!, summary.totalMarketValue);
  assert.equal(accountMetrics.portfolioSharePct, 40);
  assert.equal(accountMetrics.totalInvested, 150);
  assert.equal(accountMetrics.totalGainLossPct, (50 / 150) * 100);

  const workbookRows = buildInvestmentHoldingsWorkbookRows(buildInvestmentHoldingRows(accounts, null));
  assert.equal(workbookRows[0]?.[3], "Asset class");
  assert.equal(workbookRows[0]?.[5], "Quantity");
  assert.equal(workbookRows[0]?.[6], "Invested (ILS)");
  assert.equal(workbookRows[0]?.[8], "Gain/loss (ILS)");
  assert.equal(workbookRows[0]?.[9], "Return %");
});

function snapshot(
  accountId: string,
  ownerMemberId: string,
  ownerDisplayName: string,
  assetName: string,
  marketValue: number,
  options: {
    securityId?: string;
    assetType?: "cash" | "index" | "stock" | "fund" | "bond" | "other";
    quantity?: number | null;
    gainLoss?: number | null;
    previousTotal?: number;
  } = {},
): InvestmentAccountHoldingsSnapshot {
  const gainLoss = options.gainLoss ?? null;

  return {
    accountId,
    accountDisplayName: accountId,
    ownerMemberId,
    ownerDisplayName,
    sourceName: "Bank",
    snapshotDate: "2026-08-21",
    importId: accountId,
    importCreatedAt: "2026-08-21T00:00:00.000Z",
    importOriginalFilename: "export.xlsx",
    holdingCount: 1,
    totalMarketValue: marketValue,
    totalCostBasis: null,
    totalGainLoss: gainLoss,
    previousSnapshotDate: options.previousTotal === undefined ? null : "2026-06-01",
    previousTotalMarketValue: options.previousTotal ?? null,
    holdings: [
      {
        assetName,
        assetSymbol: options.securityId ?? accountId,
        assetType: options.assetType ?? "fund",
        assetTypeSource: "estimated",
        quantity: options.quantity ?? 1,
        marketValue,
        marketValueCurrency: "ILS",
        normalizedMarketValue: marketValue,
        costBasis: null,
        gainLoss,
      },
    ],
  };
}
