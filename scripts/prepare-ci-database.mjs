import process from "node:process";
import pg from "pg";
import { prepareLocalDatabase } from "./local-database.mjs";

const databaseUrl =
  process.env.DATABASE_URL ??
  "postgres://postgres:postgres@127.0.0.1:54322/postgres";
const supabaseRoleDefinitions = {
  anon: "nologin",
  authenticated: "nologin",
  service_role: "nologin bypassrls",
};

const admin = new pg.Client({ connectionString: databaseUrl });
await admin.connect();
try {
  for (const [role, attributes] of Object.entries(supabaseRoleDefinitions)) {
    await admin.query(`do $$ begin
      if not exists(select from pg_roles where rolname='${role}') then
        create role ${role} ${attributes};
      end if;
    end $$;`);
  }
  await prepareLocalDatabase(admin, process.cwd());
  console.log(`Prepared ${new URL(databaseUrl).host} with Supabase roles and migrations.`);
} finally {
  await admin.end();
}
