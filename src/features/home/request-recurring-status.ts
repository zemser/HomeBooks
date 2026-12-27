import "server-only";

import { io } from "next/cache";
import { cache } from "react";

import { getWorkspaceHomeRecurringStatus } from "@/features/home/service";
import { withCurrentWorkspaceDb } from "@/features/workspaces/current-context";

export const getRequestHomeRecurringStatus = cache(async (month: string) => {
  await io();
  return withCurrentWorkspaceDb((context, db) =>
    getWorkspaceHomeRecurringStatus(context, { month }, db),
  );
});
