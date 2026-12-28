CREATE TABLE "month_close_skips" (
	"workspace_id" uuid NOT NULL,
	"month" date NOT NULL,
	"subject_type" text NOT NULL,
	"subject_id" uuid NOT NULL,
	"skipped_by_user_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "month_close_skips_workspace_id_month_subject_type_subject_id_pk" PRIMARY KEY("workspace_id","month","subject_type","subject_id"),
	CONSTRAINT "month_close_skips_month_check" CHECK (extract(day from "month_close_skips"."month") = 1),
	CONSTRAINT "month_close_skips_subject_type_check" CHECK ("month_close_skips"."subject_type" in ('account', 'recurring_rule'))
);
--> statement-breakpoint
ALTER TABLE "financial_accounts" ADD COLUMN "expected_until_month" date;--> statement-breakpoint
ALTER TABLE "month_close_skips" ADD CONSTRAINT "month_close_skips_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "month_close_skips" ADD CONSTRAINT "month_close_skips_skipped_by_user_id_users_id_fk" FOREIGN KEY ("skipped_by_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "financial_accounts" ADD CONSTRAINT "financial_accounts_expected_until_month_check" CHECK (extract(day from "financial_accounts"."expected_until_month") = 1);--> statement-breakpoint
UPDATE public.financial_accounts AS account
SET expected_until_month = date_trunc('month', latest.last_transaction_date)::date
FROM (
  SELECT account_id, max(transaction_date) AS last_transaction_date
  FROM public.transactions
  GROUP BY account_id
) AS latest
WHERE latest.account_id = account.id
  AND account.expected_until_month IS NULL
  AND latest.last_transaction_date < (current_date - interval '6 months');
--> statement-breakpoint
ALTER TABLE public.month_close_skips ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY month_close_skips_member_read ON public.month_close_skips FOR SELECT
USING (app.is_workspace_member(workspace_id));
CREATE POLICY month_close_skips_member_insert ON public.month_close_skips FOR INSERT
WITH CHECK (skipped_by_user_id = app.current_user_id() AND app.is_workspace_member(workspace_id));
CREATE POLICY month_close_skips_member_delete ON public.month_close_skips FOR DELETE
USING (app.is_workspace_member(workspace_id));
--> statement-breakpoint
REVOKE ALL ON public.month_close_skips FROM PUBLIC, anon, authenticated;
--> statement-breakpoint
DO $$ BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'finapp_app') THEN
    REVOKE UPDATE, TRUNCATE ON public.month_close_skips FROM finapp_app;
    GRANT SELECT, INSERT, DELETE ON public.month_close_skips TO finapp_app;
  END IF;
END $$;
