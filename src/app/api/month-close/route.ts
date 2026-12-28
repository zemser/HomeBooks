import { respondToMonthCloseRequest } from "@/features/month-close/requests";
import { withCurrentWorkspaceDb } from "@/features/workspaces/current-context";

export async function POST(request: Request) {
  return respondToMonthCloseRequest(request, "skip", withCurrentWorkspaceDb);
}

export async function DELETE(request: Request) {
  return respondToMonthCloseRequest(request, "unskip", withCurrentWorkspaceDb);
}

export async function PATCH(request: Request) {
  return respondToMonthCloseRequest(request, "set_account_expected", withCurrentWorkspaceDb);
}
