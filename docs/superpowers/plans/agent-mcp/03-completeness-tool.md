# Slice 3 — `get_completeness`

Part of [Agent-Friendly MCP Plan](./plan.md). Depends on slice 2's `listMcpAccounts` and `maskDigitRuns`.

- **Branch:** `cursor/mcp-completeness`
- **Base branch:** `cursor/mcp-portfolio-tools`

## Goal

For one month, an agent gets every deterministic signal HomeBooks has about what is in and what is missing, so it can tell each member "what's missing, whose is it". The output says plainly what it cannot see.

## Tool

`get_completeness`, `capability: "read"`, `annotations: { readOnlyHint: true, openWorldHint: false }`.

Args: `{ month?: "YYYY-MM" }` (strict; default current month, same parsing as `compareArgs.month` in `src/features/mcp/reports.ts`).

Returns:

```ts
{
  month: string;
  isCurrentMonth: boolean;
  report: {                    // from getMonthlyReport(..., { mode: "payment_date" }).completeness
    status: "empty" | "in_progress" | "complete";
    importedTransactionCount: number; reviewedTransactionCount: number; pendingTransactionCount: number;
    unresolvedAttributionCount: number; manualEntryCount: number; pendingFxCount: number;
  };
  monthlyClose: { steps: { id: "import" | "review" | "recurring"; state: "done" | "current" | "upcoming" }[] };
  recurring: { status: string; missingRuleCount: number };          // from deriveRecurringMonthStatus
  accounts: { accountId: string; displayName: string; ownerName: string | null; source: string | null;
              transactionCountInMonth: number; firstDateInMonth: string | null; lastDateInMonth: string | null;
              lastTransactionDateEver: string | null }[];         // every financial_accounts row in the workspace
  importSources: { source: string; type: string; lastCompletedImportAt: string | null;
                   importsCompletedInMonth: number }[];
  manualEntries: { ownerName: string | null; eventKind: string; origin: "one_time" | "recurring";
                   count: number; titles: string[] }[];           // titles masked, at most 20 per group
  investments: McpAccountFreshness[];                              // from listMcpAccounts
  limitations: string[];
}
```

`limitations` always includes, word for word:

1. "This tool cannot detect manual items that were never entered (for example a bill or an income that nobody typed in). Compare `manualEntries` against what the household expects and ask the responsible member."
2. "Manual entry titles are free text and may be written differently each month; do not treat a missing title as proof that an item is missing."
3. "Counts reflect what has been imported or entered so far; a current month is partial."

The owner of a manual entry is `personalOwnerMemberId`, else `receivedByMemberId`, else `payerMemberId`, else `null` (shared). The tool does not guess owners beyond that.

## Files To Change

| File | Change |
| --- | --- |
| `src/features/mcp/completeness.ts` | new. `getMcpCompleteness(context, db, args, today)` assembles the shape above. Reuses `getMonthlyReport` (`src/features/reporting/monthly-report.ts`), `buildMonthlyCloseSteps` (`src/features/home/monthly-close.ts`), `listRecurringEntries` + `listGeneratedManualEntries` + `deriveRecurringMonthStatus` (the same calls `getWorkspaceHomeRecurringStatus` makes, but passing the MCP `db` and not wrapping in `runWithWorkspaceDatabaseUser`), and `listMcpAccounts`. Adds three small grouped Drizzle selects, each filtered by `workspaceId`: transactions per `financial_accounts` row for the month and overall max date; `imports` grouped by import source (completed only); `manual_entries` in the month grouped by owner, `eventKind`, and `sourceType`. All names and titles go through `maskDigitRuns`. Never select `externalAccountLabel`, `originalFilename`, `storagePath`, or `fileChecksum`. |
| `src/features/mcp/tools.ts` | Add `get_completeness`. Description: "Deterministic completeness signals for a HomeBooks month… It cannot detect never-entered manual items; read `limitations`." |
| `src/features/mcp/workspace.ts` | No change unless the grouped selects need a helper. |

If `src/features/mcp/completeness.ts` passes 16,000 bytes, split the three grouped selects into `completeness-queries.ts`.

Read DB login: these selects touch `financial_accounts`, `transactions`, `imports`, `import_sources`, `manual_entries`, `manual_recurring_expenses`. Slice 5 documents the `SELECT` grants `FINAPP_MCP_DATABASE_URL` needs.

## Interfaces

Consumes: `withMcpReadContext`, `McpTool` (slice 1); `listMcpAccounts`, `McpAccountFreshness`, `maskDigitRuns` (slice 2).

Produces: `getMcpCompleteness(context: CurrentWorkspaceContext, db: DbExecutor, args: { month?: string }, today: Date): Promise<McpCompleteness>` and the exported `McpCompleteness` type. Slice 5's runbook refers to these field names.

## Tests

`tests/review/mcp-completeness.test.ts`. Keep the assembly separable from the queries: `buildMcpCompleteness(inputs)` takes the raw query results and is pure, so tests need no DB.

- [ ] `limitations` contains the three sentences exactly, for an empty month and a complete month.
- [ ] Owner precedence: personal owner wins over received-by and payer; all null → `ownerName: null`.
- [ ] An account with no transactions in the month is still listed with `transactionCountInMonth: 0`.
- [ ] Titles are masked and capped at 20 per group.
- [ ] `month` arg: `"2026-13"` and `"26-01"` rejected; missing → current month.
- [ ] JSON walk: no `externalAccountLabel`, `originalFilename`, `storagePath`, `fileChecksum` keys anywhere.
- [ ] Handler test: `tools/list` for `["read"]` lists five tools.

## Done Means

- Gates pass.
- The builder ran the tool against the local seeded household for a month with imports and a month without, and checked the counts against Home's monthly close checklist and `/reports` completeness for the same month. The PR shows both outputs with values that look real replaced.
