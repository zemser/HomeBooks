import { changeTone, formatSignedPercent } from "@/components/investments/format";

type ChangeSuffixProps =
  | { pct: number | null; amount?: undefined; formatAmount?: undefined }
  | { pct: number | null; amount: number | null; formatAmount: (amount: number) => string };

export function ChangeSuffix({ pct, amount, formatAmount }: ChangeSuffixProps) {
  if (formatAmount) {
    if (amount === null || amount === undefined) return null;

    return (
      <>
        {" · "}
        <span className={changeTone(amount)}>
          {formatAmount(amount)}
          {pct !== null ? ` (${formatSignedPercent(pct)})` : ""}
        </span>
      </>
    );
  }

  if (pct === null) return null;

  return (
    <>
      {" · "}
      <span className={changeTone(pct)}>{formatSignedPercent(pct)}</span>
    </>
  );
}
