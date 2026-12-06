import { Badge } from "@/components/ui/badge";
import { getRequestShellSnapshot } from "@/features/home/request-shell-snapshot";

export async function ReviewQueueBadge() {
  const snapshot = await getRequestShellSnapshot();

  if (snapshot.reviewQueueCount === 0) return null;

  return (
    <Badge
      tone="warning"
      size="sm"
      className="tabular-nums-lining"
      aria-label={`${snapshot.reviewQueueCount} transactions pending review`}
    >
      <span aria-hidden="true">{snapshot.reviewQueueCount}</span>
    </Badge>
  );
}
