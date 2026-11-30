import type {
  InvestmentAssetType,
  InvestmentAssetTypeSource,
} from "@/features/investments/types";

export type InvestmentAssetClass =
  | "index"
  | "cash"
  | "stock"
  | "bond"
  | "commodity"
  | "crypto"
  | "fund"
  | "other";

export type InvestmentCurrencyExposure = "ils" | "foreign";

const CASH_PATTERNS = [
  /\bcash\b/i,
  /\bmoney market\b/i,
  /כספ/u,
  /מזומן/u,
  /פיקדון/u,
  /\bdeposit\b/i,
];

const BOND_PATTERNS = [
  /\bbond\b/i,
  /\btreasury\b/i,
  /אג["׳']?ח/u,
  /גוב/u,
  /מק["׳']?מ/u,
  /\bcorp(?:orate)? bond\b/i,
];

const CRYPTO_PATTERNS = [
  /\bibit\b/i,
  /\bfbtc\b/i,
  /\bbitb\b/i,
  /\betha\b/i,
  /\bbitcoin\b/i,
  /\bethereum\b/i,
  /\bcrypto\b/i,
  /ביטקוין/u,
];

const COMMODITY_PATTERNS = [
  /\bgold\b/i,
  /\bsilver\b/i,
  /\bcommodit(?:y|ies)\b/i,
  /\biau\b/i,
  /\bgld\b/i,
  /\bslv\b/i,
  /זהב/u,
];

const INDEX_PATTERNS = [
  /\betf\b/i,
  /\bucits\b/i,
  /\bindex\b/i,
  /\bs&p\b/i,
  /\bnasdaq\b/i,
  /\bmsci\b/i,
  /\bacwi\b/i,
  /\bstoxx\b/i,
  /\bftse\b/i,
  /מחקה/u,
  /מדד/u,
  /\btracker\b/i,
  /\bselect\b/i,
  /סל/u,
];

const FUND_PATTERNS = [
  /\bfund\b/i,
  /\btrust\b/i,
  /קרן/u,
  /אקטיב/u,
  /\bactive\b/i,
];

const STOCK_PATTERNS = [
  /\binc\b/i,
  /\bcorp\b/i,
  /\bco\b/i,
  /\bplc\b/i,
  /\bltd\b/i,
  /\bnv\b/i,
  /\bclass\b/i,
  /\bcl\b/i,
  /\bgroup\b/i,
  /\bholdings?\b/i,
  /\breg shs\b/i,
];

const ILS_HEDGED_PATTERNS = [
  /מנוטרל/u,
  /\bhedged\b/i,
];

const FOREIGN_EXPOSURE_PATTERNS = [
  /\$/,
  /\busd\b/i,
  /\beur\b/i,
  /\bgbp\b/i,
  /\bs&p\b/i,
  /\bmsci\b/i,
  /\bacwi\b/i,
  /\bnasdaq\b/i,
  /\bstoxx\b/i,
  /\bftse\b/i,
  /\bglobal\b/i,
  /\bworld\b/i,
  /\bny\b/i,
  /\bus\b/i,
];

const HEBREW_CHAR_PATTERN = /[\u0590-\u05ff]/u;

function matchesAny(value: string, patterns: RegExp[]) {
  return patterns.some((pattern) => pattern.test(value));
}

function normalizeClassifierInput(assetName: string, assetSymbol: string | null) {
  return [assetName, assetSymbol ?? ""]
    .join(" ")
    .normalize("NFKC")
    .trim();
}

export function inferInvestmentAssetType(
  assetName: string,
  assetSymbol: string | null,
): InvestmentAssetType {
  const normalized = normalizeClassifierInput(assetName, assetSymbol);

  if (!normalized) {
    return "other";
  }

  if (matchesAny(normalized, CASH_PATTERNS)) {
    return "cash";
  }

  if (matchesAny(normalized, BOND_PATTERNS)) {
    return "bond";
  }

  if (matchesAny(normalized, CRYPTO_PATTERNS) || matchesAny(normalized, COMMODITY_PATTERNS)) {
    return "fund";
  }

  if (matchesAny(normalized, INDEX_PATTERNS)) {
    return "index";
  }

  if (matchesAny(normalized, FUND_PATTERNS)) {
    return "fund";
  }

  if (matchesAny(normalized, STOCK_PATTERNS)) {
    return "stock";
  }

  return "other";
}

export function resolveInvestmentAssetType(input: {
  assetName: string;
  assetSymbol: string | null;
  storedAssetType: InvestmentAssetType;
}): {
  assetType: InvestmentAssetType;
  assetTypeSource: InvestmentAssetTypeSource;
} {
  if (input.storedAssetType !== "other") {
    return {
      assetType: input.storedAssetType,
      assetTypeSource: "saved",
    };
  }

  const inferredAssetType = inferInvestmentAssetType(
    input.assetName,
    input.assetSymbol,
  );

  if (inferredAssetType === "other") {
    return {
      assetType: "other",
      assetTypeSource: "saved",
    };
  }

  return {
    assetType: inferredAssetType,
    assetTypeSource: "estimated",
  };
}

export function resolveInvestmentAssetClass(input: {
  assetName: string;
  assetSymbol: string | null;
  storedAssetType: InvestmentAssetType;
}): InvestmentAssetClass {
  const normalized = normalizeClassifierInput(input.assetName, input.assetSymbol);

  if (normalized) {
    if (matchesAny(normalized, CRYPTO_PATTERNS)) {
      return "crypto";
    }

    if (matchesAny(normalized, COMMODITY_PATTERNS)) {
      return "commodity";
    }
  }

  return resolveInvestmentAssetType(input).assetType;
}

export function inferInvestmentCurrencyExposure(input: {
  assetName: string;
  assetSymbol: string | null;
  assetClass: InvestmentAssetClass;
}): InvestmentCurrencyExposure {
  const normalized = normalizeClassifierInput(input.assetName, input.assetSymbol);

  if (!normalized) {
    return "ils";
  }

  if (matchesAny(normalized, ILS_HEDGED_PATTERNS)) {
    return "ils";
  }

  if (input.assetClass === "crypto" || input.assetClass === "commodity") {
    return "foreign";
  }

  if (matchesAny(normalized, FOREIGN_EXPOSURE_PATTERNS)) {
    return "foreign";
  }

  if (input.assetClass === "cash" || input.assetClass === "bond") {
    return HEBREW_CHAR_PATTERN.test(input.assetName) ? "ils" : "foreign";
  }

  if (HEBREW_CHAR_PATTERN.test(input.assetName)) {
    return "ils";
  }

  return "foreign";
}

export function getInvestmentAssetTypeLabel(assetType: InvestmentAssetType) {
  switch (assetType) {
    case "cash":
      return "Cash";
    case "index":
      return "Index";
    case "stock":
      return "Stock";
    case "fund":
      return "Fund";
    case "bond":
      return "Bond";
    case "other":
      return "Other";
    default:
      return assetType;
  }
}

export function getInvestmentAssetClassLabel(assetClass: InvestmentAssetClass) {
  switch (assetClass) {
    case "commodity":
      return "Commodity";
    case "crypto":
      return "Crypto";
    default:
      return getInvestmentAssetTypeLabel(assetClass);
  }
}
