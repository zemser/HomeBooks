import type { BadgeTone } from "@/components/ui/badge";

export function computeSavingsRateBadge(
  incomeTotal: number,
  savingsTotal: number,
): { label: string; tone: BadgeTone } | undefined {
  if (incomeTotal <= 0) {
    return undefined;
  }

  const roundedRate = Math.round((savingsTotal / incomeTotal) * 100) || 0;
  const tone: BadgeTone =
    roundedRate > 0 ? "positive" : roundedRate < 0 ? "negative" : "neutral";

  return {
    label: `${roundedRate}% saved`,
    tone,
  };
}
