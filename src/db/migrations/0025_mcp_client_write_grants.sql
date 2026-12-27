CREATE TABLE "mcp_client_write_grants" (
	"workspace_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"client_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "mcp_client_write_grants_workspace_id_user_id_client_id_pk" PRIMARY KEY("workspace_id","user_id","client_id")
);
--> statement-breakpoint
CREATE TABLE "mcp_write_audit" (
	"workspace_id" uuid NOT NULL,
	"client_id" text NOT NULL,
	"idempotency_key" text NOT NULL,
	"actor_user_id" uuid NOT NULL,
	"tool" text NOT NULL,
	"payload_sha256" char(64) NOT NULL,
	"result_manual_entry_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "mcp_write_audit_workspace_id_client_id_idempotency_key_pk" PRIMARY KEY("workspace_id","client_id","idempotency_key")
);
--> statement-breakpoint
ALTER TABLE "mcp_client_write_grants" ADD CONSTRAINT "mcp_client_write_grants_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mcp_client_write_grants" ADD CONSTRAINT "mcp_client_write_grants_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mcp_write_audit" ADD CONSTRAINT "mcp_write_audit_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mcp_write_audit" ADD CONSTRAINT "mcp_write_audit_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mcp_write_audit" ADD CONSTRAINT "mcp_write_audit_result_manual_entry_id_manual_entries_id_fk" FOREIGN KEY ("result_manual_entry_id") REFERENCES "public"."manual_entries"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE public.mcp_client_write_grants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mcp_write_audit ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY mcp_write_grants_own_read ON public.mcp_client_write_grants FOR SELECT
USING (user_id = app.current_user_id() AND app.is_workspace_member(workspace_id));
CREATE POLICY mcp_write_grants_own_insert ON public.mcp_client_write_grants FOR INSERT
WITH CHECK (user_id = app.current_user_id() AND app.is_workspace_member(workspace_id));
CREATE POLICY mcp_write_grants_own_delete ON public.mcp_client_write_grants FOR DELETE
USING (user_id = app.current_user_id() AND app.is_workspace_member(workspace_id));
--> statement-breakpoint
CREATE POLICY mcp_write_audit_member_read ON public.mcp_write_audit FOR SELECT
USING (app.is_workspace_member(workspace_id));
CREATE POLICY mcp_write_audit_member_insert ON public.mcp_write_audit FOR INSERT
WITH CHECK (actor_user_id = app.current_user_id() AND app.is_workspace_member(workspace_id));
--> statement-breakpoint
REVOKE ALL ON public.mcp_client_write_grants, public.mcp_write_audit FROM PUBLIC, anon, authenticated;
--> statement-breakpoint
DO $$ BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'finapp_app') THEN
    REVOKE UPDATE, TRUNCATE ON public.mcp_client_write_grants FROM finapp_app;
    REVOKE UPDATE, DELETE, TRUNCATE ON public.mcp_write_audit FROM finapp_app;
    GRANT SELECT, INSERT, DELETE ON public.mcp_client_write_grants TO finapp_app;
    GRANT SELECT, INSERT ON public.mcp_write_audit TO finapp_app;
  END IF;
END $$;
