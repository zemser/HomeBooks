import Big from "big.js";

const ENTERED_AMOUNT_PATTERN = /^\d+(\.\d{1,2})?$/;
const MAX_ENTERED_AMOUNT = new Big("9999999999.99");

export function normalizeEnteredAmountInput(value: string) {
  return value.trim().replaceAll(",", "");
}

export function describeEnteredAmountError(value: string): string | null {
  const normalized = normalizeEnteredAmountInput(value);
  if (/^\d+\.\d{3,}$/.test(normalized)) {
    return "Use at most 2 decimal places.";
  }
  if (!ENTERED_AMOUNT_PATTERN.test(normalized) || new Big(normalized).lte(0)) {
    return "Enter an amount greater than 0.";
  }
  if (new Big(normalized).gt(MAX_ENTERED_AMOUNT)) {
    return "Enter an amount up to 9,999,999,999.99.";
  }
  return null;
}

export function toEnteredAmountInputValue(amount: string) {
  return new Big(amount).toFixed(2);
}
