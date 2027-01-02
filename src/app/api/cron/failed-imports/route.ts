import { cleanupFailedImportFiles } from "@/features/imports/failed-import-cleanup";

export const maxDuration = 60;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response(null, { status: 401 });
  }

  const result = await cleanupFailedImportFiles();
  // Paths contain workspace ids and filenames, so report counts only.
  return Response.json(
    result.enabled
      ? { enabled: true, expired: result.expiredPaths.length, deleted: result.deleted }
      : { enabled: false },
  );
}
