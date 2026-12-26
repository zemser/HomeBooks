import { Badge } from "@/components/ui/badge";
import type { ExpenseAllocationState } from "@/features/expenses/allocation";
import { formatAllocationSummary } from "@/features/expenses/presentation";

export function AllocationBadge({ allocation }: { allocation: ExpenseAllocationState | null }) {
  return (
    <Badge size="sm" tone={allocation?.reportingMode === "allocated_period" ? "warning" : "neutral"}>
      {formatAllocationSummary(allocation)}
    </Badge>
  );
}
