import { respondToVariableAmountRequest } from "@/features/recurring/variable-amount-request";
import { withCurrentWorkspaceDb } from "@/features/workspaces/current-context";

type RouteProps = {
  params: Promise<{
    recurringEntryId: string;
  }>;
};

export async function POST(request: Request, { params }: RouteProps) {
  const { recurringEntryId } = await params;
  return respondToVariableAmountRequest(request, recurringEntryId, withCurrentWorkspaceDb);
}
