import "./load-env.mjs";

import { cleanupFailedImportFiles } from "../src/features/imports/failed-import-cleanup";

const dryRun =
  process.argv.includes("--dry-run")
  || process.env.FINAPP_IMPORT_CLEANUP_DRY_RUN === "1";
const result = await cleanupFailedImportFiles({ dryRun });

if (!result.enabled) {
  console.log("FINAPP_IMPORT_STORAGE is not \"supabase\"; nothing to clean.");
} else if (result.dryRun) {
  console.log(
    `Dry run: ${result.expiredPaths.length} failed import(s) older than ${result.ttlHours} hour(s). Any source files still stored at these paths would be deleted:`,
  );
  result.expiredPaths.forEach((path) => console.log(path));
} else {
  console.log(
    `Deleted ${result.deleted} source file(s) from failed imports older than ${result.ttlHours} hour(s).`,
  );
}
