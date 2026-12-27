import { createHash } from "node:crypto";

import { and, eq } from "drizzle-orm";
import { z } from "zod/v4";

import type { DbExecutor } from "@/db";
import { mcpWriteAudit } from "@/db/mcp-schema";
import { manualEntries } from "@/db/schema";
import { listWorkspaceMembers } from "@/features/expenses/queries";
import {
  ONE_TIME_MANUAL_ENTRY_CLASSIFICATION_TYPES,
  ONE_TIME_MANUAL_ENTRY_EVENT_KINDS,
} from "@/features/manual-entries/constants";
import { createOneTimeManualEntry } from "@/features/manual-entries/service";
import { WorkspaceCategoryInputError } from "@/features/workspaces/categories";
import type { CurrentWorkspaceContext } from "@/features/workspaces/current-context";
import { resolveManualEntryOwnerId } from "./completeness";
import { maskNullableDigitRuns } from "./masking";
import { McpToolError } from "./tool-error";
import type { McpCaller } from "./tools";
import { withMcpWriteContext } from "./workspace";
import { hasMcpWriteGrant } from "./write-grants";

const twoDecimalAmount = /^\d+(\.\d{1,2})?$/;

export const addManualEntryArgs = z.object({
  idempotencyKey: z.string().min(8).max(128).regex(/^[A-Za-z0-9._:-]+$/, "Use only letters, digits, and . _ : -"),
  dryRun: z.boolean().default(true),
  entry: z.object({
    title: z.string().trim().min(1).max(200),
    eventKind: z.enum(ONE_TIME_MANUAL_ENTRY_EVENT_KINDS),
    classificationType: z.enum(ONE_TIME_MANUAL_ENTRY_CLASSIFICATION_TYPES),
    amount: z.number().positive().refine((amount) => twoDecimalAmount.test(String(amount)), "Use at most 2 decimals"),
    eventDate: z.iso.date(),
    categoryId: z.uuid().optional(),
    category: z.string().trim().min(1).max(200).optional(),
    personalOwnerMemberId: z.uuid().optional(),
    payerMemberId: z.uuid().optional(),
    receivedByMemberId: z.uuid().optional(),
    splitForSettlement: z.boolean().optional(),
  }).strict(),
}).strict();

export type AddManualEntryArgs = z.output<typeof addManualEntryArgs>;
type ManualEntryPayload = AddManualEntryArgs["entry"];
type WriteAuditKey = { workspaceId: string; clientId: string; idempotencyKey: string };
type WriteAuditRecord = { payloadSha256: string; resultManualEntryId: string | null };

export type ManualEntryPreview = {
  title: string;
  eventKind: string;
  classificationType: string;
  amount: string;
  currency: string;
  eventDate: string;
  ownerName: string | null;
  category: string | null;
};

export type AddManualEntryDeps = {
  withWriteContext: typeof withMcpWriteContext;
  hasWriteGrant: typeof hasMcpWriteGrant;
  createEntry: (context: CurrentWorkspaceContext, entry: ManualEntryPayload, db: DbExecutor) => Promise<{ manualEntryId: string }>;
  readPreview: (context: CurrentWorkspaceContext, manualEntryId: string, db: DbExecutor) => Promise<ManualEntryPreview>;
  findAudit: (db: DbExecutor, key: WriteAuditKey) => Promise<WriteAuditRecord | null>;
  insertAudit: (db: DbExecutor, row: WriteAuditKey & WriteAuditRecord & { actorUserId: string; tool: string }) => Promise<void>;
};

export const writeTurnedOffMessage =
  "Adding manual entries is turned off for this assistant. The user can turn it on in HomeBooks Settings.";
export const idempotencyConflictMessage =
  "This idempotency key was already used for a different entry. Use a new key.";

export class DryRunRollback extends Error {
  constructor(readonly preview: ManualEntryPreview) {
    super("Dry run rolled back");
  }
}

export function hashManualEntryPayload(entry: ManualEntryPayload) {
  const canonical = Object.fromEntries(
    Object.entries(entry)
      .filter(([, value]) => value !== undefined)
      .sort(([left], [right]) => (left < right ? -1 : 1)),
  );
  return createHash("sha256").update(JSON.stringify(canonical)).digest("hex");
}

export function decideIdempotentWrite(existing: WriteAuditRecord | null, payloadSha256: string) {
  if (!existing) return { action: "create" } as const;
  if (existing.payloadSha256 === payloadSha256) {
    return { action: "replay", manualEntryId: existing.resultManualEntryId } as const;
  }
  return { action: "conflict" } as const;
}

function isIdempotencyKeyRace(error: unknown) {
  const candidates = [error, error instanceof Error ? error.cause : undefined];
  return candidates.some((candidate) =>
    typeof candidate === "object" && candidate !== null
    && "code" in candidate && candidate.code === "23505"
    && "constraint" in candidate && candidate.constraint === "mcp_write_audit_workspace_id_client_id_idempotency_key_pk");
}

async function createEntryWithToolErrors(
  deps: AddManualEntryDeps,
  context: CurrentWorkspaceContext,
  entry: ManualEntryPayload,
  db: DbExecutor,
) {
  try {
    return await deps.createEntry(context, entry, db);
  } catch (error) {
    const isValidationError = error instanceof WorkspaceCategoryInputError
      || (error instanceof Error && Object.getPrototypeOf(error) === Error.prototype);
    throw isValidationError ? new McpToolError(error.message) : error;
  }
}

async function readManualEntryPreview(context: CurrentWorkspaceContext, manualEntryId: string, db: DbExecutor) {
  const [entry] = await db
    .select({
      title: manualEntries.title,
      eventKind: manualEntries.eventKind,
      classificationType: manualEntries.classificationType,
      amount: manualEntries.normalizedAmount,
      currency: manualEntries.workspaceCurrency,
      eventDate: manualEntries.eventDate,
      category: manualEntries.category,
      personalOwnerMemberId: manualEntries.personalOwnerMemberId,
      receivedByMemberId: manualEntries.receivedByMemberId,
      payerMemberId: manualEntries.payerMemberId,
    })
    .from(manualEntries)
    .where(and(eq(manualEntries.id, manualEntryId), eq(manualEntries.workspaceId, context.workspaceId)));
  const ownerId = resolveManualEntryOwnerId(entry);
  const owner = ownerId ? (await listWorkspaceMembers(context, db)).find((member) => member.id === ownerId) : undefined;
  return {
    title: entry.title,
    eventKind: entry.eventKind,
    classificationType: entry.classificationType,
    amount: entry.amount,
    currency: entry.currency,
    eventDate: entry.eventDate,
    ownerName: maskNullableDigitRuns(owner?.displayName ?? null),
    category: entry.category,
  };
}

async function findWriteAudit(db: DbExecutor, key: WriteAuditKey) {
  const [audit] = await db
    .select({ payloadSha256: mcpWriteAudit.payloadSha256, resultManualEntryId: mcpWriteAudit.resultManualEntryId })
    .from(mcpWriteAudit)
    .where(and(
      eq(mcpWriteAudit.workspaceId, key.workspaceId),
      eq(mcpWriteAudit.clientId, key.clientId),
      eq(mcpWriteAudit.idempotencyKey, key.idempotencyKey),
    ))
    .limit(1);
  return audit ?? null;
}

const addManualEntryDeps: AddManualEntryDeps = {
  withWriteContext: withMcpWriteContext,
  hasWriteGrant: hasMcpWriteGrant,
  createEntry: createOneTimeManualEntry,
  readPreview: readManualEntryPreview,
  findAudit: findWriteAudit,
  insertAudit: async (db, row) => {
    await db.insert(mcpWriteAudit).values(row);
  },
};

function attemptAddManualEntry(caller: McpCaller, args: AddManualEntryArgs, deps: AddManualEntryDeps) {
  return deps.withWriteContext(caller.userId, async (context, db) => {
    const grant = { workspaceId: context.workspaceId, userId: caller.userId, clientId: caller.clientId };
    if (!(await deps.hasWriteGrant(db, grant))) throw new McpToolError(writeTurnedOffMessage);

    if (args.dryRun) {
      const { manualEntryId } = await createEntryWithToolErrors(deps, context, args.entry, db);
      throw new DryRunRollback(await deps.readPreview(context, manualEntryId, db));
    }

    const auditKey = { workspaceId: context.workspaceId, clientId: caller.clientId, idempotencyKey: args.idempotencyKey };
    const payloadSha256 = hashManualEntryPayload(args.entry);
    const decision = decideIdempotentWrite(await deps.findAudit(db, auditKey), payloadSha256);
    if (decision.action === "conflict") throw new McpToolError(idempotencyConflictMessage);
    if (decision.action === "replay") {
      return { dryRun: false, created: false, replayed: true, manualEntryId: decision.manualEntryId };
    }

    const { manualEntryId } = await createEntryWithToolErrors(deps, context, args.entry, db);
    await deps.insertAudit(db, {
      ...auditKey,
      actorUserId: caller.userId,
      tool: "add_manual_entry",
      payloadSha256,
      resultManualEntryId: manualEntryId,
    });
    return { dryRun: false, created: true, manualEntryId };
  });
}

export async function runAddManualEntry(
  caller: McpCaller,
  args: AddManualEntryArgs,
  deps: AddManualEntryDeps = addManualEntryDeps,
) {
  try {
    return await attemptAddManualEntry(caller, args, deps);
  } catch (error) {
    if (error instanceof DryRunRollback) return { dryRun: true, valid: true, preview: error.preview };
    if (isIdempotencyKeyRace(error)) return attemptAddManualEntry(caller, args, deps);
    throw error;
  }
}
