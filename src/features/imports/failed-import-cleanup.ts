import type { SupabaseClient } from "@supabase/supabase-js";

import {
  SUPABASE_TEMP_IMPORT_PREFIX,
  getImportStorageMode,
  getSupabaseImportBucket,
} from "@/lib/storage/import-files";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const DEFAULT_TTL_HOURS = 24;
const PAGE_SIZE = 500;

type FailedImportRow = {
  id: string;
  storage_path: string;
  completed_at: string | null;
  updated_at: string | null;
  created_at: string;
};

export function getFailedImportFileTtlHours() {
  const rawValue = process.env.FINAPP_FAILED_IMPORT_FILE_TTL_HOURS;
  if (!rawValue) return DEFAULT_TTL_HOURS;

  const parsed = Number(rawValue);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    throw new Error("FINAPP_FAILED_IMPORT_FILE_TTL_HOURS must be a positive number.");
  }
  return parsed;
}

/**
 * Deletes temporary source files of imports that failed longer ago than the TTL.
 *
 * Reads `imports` with the Supabase service client, not DATABASE_URL: this job has
 * no signed-in user, so RLS would hide every row from the application role and the
 * cleanup would silently find nothing.
 *
 * Import rows stay as history, so `expired` includes files removed by earlier runs;
 * `deleted` counts only the objects that storage actually removed this time.
 */
export async function cleanupFailedImportFiles(options: {
  dryRun?: boolean;
  now?: Date;
  supabase?: SupabaseClient;
} = {}) {
  const dryRun = options.dryRun ?? false;
  if (getImportStorageMode() !== "supabase") {
    return { enabled: false as const };
  }

  const ttlHours = getFailedImportFileTtlHours();
  const cutoff = (options.now ?? new Date()).getTime() - ttlHours * 60 * 60 * 1000;
  const supabase = options.supabase ?? createSupabaseAdminClient();
  const bucket = supabase.storage.from(getSupabaseImportBucket());
  const expiredPaths: string[] = [];
  let deleted = 0;
  let lastId: string | null = null;

  while (true) {
    let query = supabase
      .from("imports")
      .select("id, storage_path, completed_at, updated_at, created_at")
      .eq("import_status", "failed")
      .like("storage_path", `${SUPABASE_TEMP_IMPORT_PREFIX}/%`)
      .order("id")
      .limit(PAGE_SIZE);
    if (lastId) query = query.gt("id", lastId);

    const { data, error } = await query.returns<FailedImportRow[]>();
    if (error) throw new Error(`Failed-import lookup failed: ${error.message}`);
    if (data.length === 0) break;
    lastId = data[data.length - 1].id;

    const paths = data
      .filter((row) =>
        Date.parse(row.completed_at ?? row.updated_at ?? row.created_at) < cutoff)
      .map((row) => row.storage_path);
    expiredPaths.push(...paths);

    if (!dryRun && paths.length > 0) {
      const { data: removed, error: removeError } = await bucket.remove(paths);
      if (removeError) {
        throw new Error(`Failed-import file deletion failed: ${removeError.message}`);
      }
      deleted += removed.length;
    }
  }

  return { enabled: true as const, dryRun, ttlHours, expiredPaths, deleted };
}
