const digitRunPattern = /[0-9]+(?:[ -][0-9]+)*/g;
const minimumMaskedDigitCount = 5;
const visibleDigitCount = 4;

export function maskDigitRuns(text: string): string {
  return text.replace(digitRunPattern, (run) => {
    const digits = run.replace(/[ -]/g, "");
    return digits.length < minimumMaskedDigitCount ? run : `****${digits.slice(-visibleDigitCount)}`;
  });
}

export function maskNullableDigitRuns(text: string | null): string | null {
  return text === null ? null : maskDigitRuns(text);
}
