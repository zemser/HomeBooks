import process from "node:process";

import "./load-env.mjs";

const DEFAULT_SUPABASE_IMPORT_BUCKET = "import-files";

export function requireEnv(name) {
  const value = process.env[name];

  if (!value) {
    throw new Error(`${name} is required.`);
  }

  return value;
}

export function getSupabaseImportStorageConfig() {
  return {
    bucketName: process.env.SUPABASE_IMPORT_BUCKET || DEFAULT_SUPABASE_IMPORT_BUCKET,
    supabaseSecretKey: requireEnv("SUPABASE_SECRET_KEY"),
    supabaseUrl: requireEnv("NEXT_PUBLIC_SUPABASE_URL"),
  };
}
