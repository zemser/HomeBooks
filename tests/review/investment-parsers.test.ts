import assert from "node:assert/strict";
import test from "node:test";

import {
  inferInvestmentAssetType,
  inferInvestmentCurrencyExposure,
  resolveInvestmentAssetClass,
} from "@/features/investments/classification";
import {
  buildInvestmentAccountMetrics,
  buildInvestmentHoldingRows,
  buildInvestmentHoldingsWorkbookRows,
  buildInvestmentOwnerShares,
  buildInvestmentPortfolioSummary,
  buildInvestmentPositionRows,
  daysSinceSnapshot,
} from "@/features/investments/holdings-table";
import { parseInvestmentWorkbookToPreview } from "@/features/investments/parse-investment-workbook";
import { buildInvestmentPortfolioReport } from "@/features/investments/reporting";
import type { InvestmentAccountHoldingsSnapshot, InvestmentAssetType } from "@/features/investments/types";
import type { WorkbookData } from "@/features/imports/types";

function workbook(name: string, rows: string[][]): WorkbookData {
  return {
    fileKind: "xlsx",
    filename: "sample.xlsx",
    sheets: [{ name, rows }],
  };
}

test("excellence holdings export parses without optional AI and personal note columns", () => {
  const parsed = parseInvestmentWorkbookToPreview({
    workbook: workbook("יתרות מקוונות", [
      ["יתרות מקוונות"],
      ["חשבון: 134-607974"],
      ["תאריך הפקת הקובץ: 30/11/2026"],
      ["תאריך נכונות הנתונים: 30/11/2026, בשעה 21:15"],
      [
        "שם נייר",
        "מספר נייר",
        "שער אחרון",
        "כמות בתיק",
        "שווי אחזקה (₪)",
        "שווי במטבע",
        "שינוי יומי %",
        "שינוי יומי במטבע",
        "שער עלות",
        "שינוי מעלות %",
        "שינוי מעלות במטבע",
        "שינוי מעלות (₪)",
        "נתח מהתיק",
        "כמות מושאלת",
      ],
      [
        "ALPHABET INC-CL A",
        "60032877",
        "291.87",
        "16",
        "15,293.05",
        "4,669.92",
        "6.15",
        "270.56",
        "224.09",
        "30.25",
        "1,084.48",
        "3,551.4542",
        "2.49",
        "0",
      ],
      [
        "אנליסט כספית",
        "5121140",
        "120.26",
        "18,713",
        "22,504.25",
        "22,504.25",
        "0",
        "0",
        "106.32",
        "13.11",
        "2,608.5922",
        "2,608.5922",
        "3.67",
        "0",
      ],
    ]),
  });

  assert.equal(parsed.detectedTemplate.id, "excellence");
  assert.equal(parsed.preview.accountLabel, "134-607974");
  assert.equal(parsed.preview.snapshotDate, "2026-11-30");
  assert.equal(parsed.preview.holdings.length, 2);
  assert.equal(parsed.preview.holdings[0]?.assetName, "ALPHABET INC-CL A");
  assert.equal(parsed.preview.holdings[0]?.securityId, "60032877");
  assert.equal(parsed.preview.holdings[0]?.marketValueIls, 15293.05);
  assert.equal(parsed.preview.holdings[0]?.gainLossIls, 3551.4542);
  assert.equal(parsed.preview.holdings[0]?.portfolioWeightPct, 2.49);
  assert.equal(parsed.preview.holdings[0]?.aiRecommendation, null);
  assert.equal(parsed.preview.holdings[0]?.aiScore, null);
  assert.equal(parsed.preview.holdings[0]?.personalNote, null);
});

test("excellence holdings export still parses full 17-column header including AI and note fields", () => {
  const parsed = parseInvestmentWorkbookToPreview({
    workbook: workbook("יתרות מקוונות", [
      ["חשבון: 134-607974"],
      ["תאריך נכונות הנתונים: 30/11/2026, בשעה 21:15"],
      [
        "שם נייר",
        "מספר נייר",
        "שער אחרון",
        "כמות בתיק",
        "שווי אחזקה (₪)",
        "שווי במטבע",
        "שינוי יומי %",
        "שינוי יומי במטבע",
        "שער עלות",
        "שינוי מעלות %",
        "שינוי מעלות במטבע",
        "שינוי מעלות (₪)",
        "נתח מהתיק",
        "כמות מושאלת",
        "המלצת AI",
        "דרוג AI",
        "הערה אישית",
      ],
      [
        "ALPHABET INC-CL A",
        "60032877",
        "291.87",
        "16",
        "15,293.05",
        "4,669.92",
        "6.15",
        "270.56",
        "224.09",
        "30.25",
        "1,084.48",
        "3,551.4542",
        "100",
        "0",
        "Buy",
        "9",
        "Core holding",
      ],
    ]),
  });

  assert.equal(parsed.detectedTemplate.id, "excellence");
  assert.equal(parsed.preview.holdings.length, 1);
  assert.equal(parsed.preview.holdings[0]?.aiRecommendation, "Buy");
  assert.equal(parsed.preview.holdings[0]?.aiScore, "9");
  assert.equal(parsed.preview.holdings[0]?.personalNote, "Core holding");
});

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

test("classification distinguishes crypto, commodity, and currency exposure", () => {
  assert.equal(inferInvestmentAssetType("IBIT", "20023933"), "fund");
  assert.equal(inferInvestmentAssetType("ISHARES GOLD TRUST", "60043874"), "fund");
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
      assetName: "iShares $ CORE S&P 500 UCITS ETF-TA",
      assetSymbol: "1159250",
      assetClass: "index",
    }),
    "foreign",
  );
  assert.equal(
    inferInvestmentCurrencyExposure({
      assetName: "קסם S&P 500 מנוטרל מטח",
      assetSymbol: "5120000",
      assetClass: "index",
    }),
    "ils",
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
      assetName: "IBIT",
      assetSymbol: "20023933",
      assetClass: "crypto",
    }),
    "foreign",
  );
});

test("reporting derives ILS cost basis safely from marketValue - gainLoss despite legacy mixed costBasis", () => {
  const accounts: InvestmentAccountHoldingsSnapshot[] = [
    {
      ...snapshot("acc-1", "member-1", "Izzy", "iShares $ CORE S&P 500 UCITS ETF-TA", 182770, {
        securityId: "1159250",
        gainLoss: 48100,
        assetType: "index",
        costBasis: 13_466_977,
        quantity: 70,
      }),
      holdingCount: 3,
      totalMarketValue: 182770 + 18554 + 18551,
      totalCostBasis: 13_466_977 + 6884 + 7709,
      totalGainLoss: 48100 - 3990 - 6694,
      holdings: [
        {
          assetName: "iShares $ CORE S&P 500 UCITS ETF-TA",
          assetSymbol: "1159250",
          assetType: "index",
          assetTypeSource: "saved",
          quantity: 70,
          marketValue: 182770,
          marketValueCurrency: "ILS",
          normalizedMarketValue: 182770,
          costBasis: 13_466_977,
          gainLoss: 48100,
        },
        {
          assetName: "ISHARES GOLD TRUST",
          assetSymbol: "60043874",
          assetType: "fund",
          assetTypeSource: "saved",
          quantity: 83,
          marketValue: 18554,
          marketValueCurrency: "ILS",
          normalizedMarketValue: 18554,
          costBasis: 6884,
          gainLoss: -3990,
        },
        {
          assetName: "IBIT",
          assetSymbol: "20023933",
          assetType: "other",
          assetTypeSource: "saved",
          quantity: 172,
          marketValue: 18551,
          marketValueCurrency: "ILS",
          normalizedMarketValue: 18551,
          costBasis: 7709,
          gainLoss: -6694,
        },
      ],
    },
    snapshot("acc-2", "member-2", "Lee", "אש כספית", 100000, {
      securityId: "5138763",
      gainLoss: 6000,
      assetType: "cash",
      costBasis: 9_400_000,
      quantity: 90000,
    }),
  ];

  const report = buildInvestmentPortfolioReport(accounts);
  const summary = buildInvestmentPortfolioSummary(accounts, null);
  const ownerShares = buildInvestmentOwnerShares(accounts);

  assert.equal(summary.positionCount, 4);
  assert.equal(summary.totalInvested, 319875 - 43416);
  assert.equal(summary.singleSnapshotDate, "2026-08-21");
  assert.ok(Math.abs((ownerShares.get("member-1")?.sharePct ?? 0) - (219875 / 319875) * 100) < 0.01);

  assert.equal(report.summary.totalCostBasis, 319875 - 43416);
  assert.ok(Math.abs((report.summary.totalGainLossPct ?? 0) - (43416 / (319875 - 43416)) * 100) < 0.01);

  const mixByClass = new Map(report.assetMix.map((item) => [item.assetClass, item]));
  assert.equal(mixByClass.get("crypto")?.totalMarketValue, 18551);
  assert.equal(mixByClass.get("commodity")?.totalMarketValue, 18554);
  assert.equal(mixByClass.has("other"), false);
  assert.equal(mixByClass.has("fund"), false);

  assert.equal(report.currencyExposure[0]?.exposure, "foreign");
  assert.equal(report.currencyExposure[1]?.exposure, "ils");
  assert.equal(report.currencyExposure[1]?.totalMarketValue, 100000);

  assert.equal(report.performance.gainersCount, 2);
  assert.equal(report.performance.losersCount, 2);
  assert.equal(report.performance.topDrags[0]?.assetName, "IBIT");
  assert.equal(report.performance.topDrags[1]?.assetName, "ISHARES GOLD TRUST");
});

test("filtering positions by account isolates that account lot while preserving portfolio share", () => {
  const accounts = [
    snapshot("acc-lee", "member-1", "Lee", "S&P 500", 200, { securityId: "1159250", gainLoss: 40, quantity: 2 }),
    snapshot("acc-izzy", "member-2", "Izzy", "S&P 500", 300, { securityId: "1159250", gainLoss: 90, quantity: 3 }),
  ];

  const filtered = buildInvestmentPositionRows(accounts, null, "acc-lee");
  const metrics = buildInvestmentAccountMetrics(accounts[0]!, 500);

  assert.equal(filtered.length, 1);
  assert.equal(filtered[0]?.marketValue, 200);
  assert.equal(filtered[0]?.quantity, 2);
  assert.equal(filtered[0]?.invested, 160);
  assert.equal(filtered[0]?.gainLoss, 40);
  assert.equal(filtered[0]?.portfolioSharePct, 40);
  assert.equal(filtered[0]?.holdings.length, 1);
  assert.equal(metrics.portfolioSharePct, 40);
  assert.equal(metrics.totalGainLossPct, 25);
});

test("holdings workbook export includes asset class, quantity, invested, gain/loss, and return %", () => {
  const accounts = [
    snapshot("acc-1", "member-1", "Izzy", "IBIT", 18551, {
      securityId: "20023933",
      gainLoss: -6694,
      assetType: "other",
      quantity: 172,
    }),
  ];

  const rows = buildInvestmentHoldingRows(accounts, null);
  const sheet = buildInvestmentHoldingsWorkbookRows(rows);

  assert.deepEqual(sheet[0], [
    "Owner",
    "Account",
    "Asset",
    "Asset class",
    "Security number",
    "Quantity",
    "Invested (ILS)",
    "Market value (ILS)",
    "Gain/loss (ILS)",
    "Return %",
    "Portfolio %",
    "Snapshot date",
  ]);
  assert.equal(sheet[1]?.[3], "Crypto");
  assert.equal(sheet[1]?.[5], 172);
  assert.equal(sheet[1]?.[6], 25245);
  assert.equal(sheet[1]?.[8], -6694);
  assert.equal(sheet[1]?.[9], -26.52);
});

function snapshot(
  accountId: string,
  ownerMemberId: string,
  ownerDisplayName: string,
  assetName: string,
  marketValue: number,
  options: {
    securityId?: string;
    gainLoss?: number | null;
    previousTotal?: number;
    assetType?: InvestmentAssetType;
    costBasis?: number | null;
    quantity?: number | null;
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
    totalCostBasis: options.costBasis ?? null,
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
        costBasis: options.costBasis ?? null,
        gainLoss,
      },
    ],
  };
}
