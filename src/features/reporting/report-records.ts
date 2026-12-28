import { and, eq, gte, lt, ne } from "drizzle-orm";
import { type DbExecutor } from "@/db";
import { expenseAllocations, expenseEvents, manualEntries, transactionClassifications, transactions } from "@/db/schema";
import { isReportableFxNormalizedSpend } from "@/features/currency/recompute-imported-fx";
import { type CurrentWorkspaceContext } from "@/features/workspaces/current-context";
import { listWorkspaceMembersForSettings } from "@/features/workspaces/members";
import { monthKey, startOfMonth } from "@/lib/dates/months";
import { type ReportingViewMode } from "./report-values";
import { reportedTransactionAmount } from "./transaction-amount";
import { type ReportRecord } from "./report-types";
import { buildMonthWindow } from "./month-completeness";
import { attributionMemberId, toNumber, normalizeImportedDirection, expenseEventSourceToLineItemSourceKind } from "./report-aggregation";

export async function getReportMembers(
  context: CurrentWorkspaceContext,
  db: DbExecutor,
) {
  const members = await listWorkspaceMembersForSettings(context, db);
  return members.map((member) => ({
    id: member.id,
    displayName: member.displayName,
    isActive: member.isActive,
  }));
}

async function listPaymentDateReportRecordsForRange(
  context: CurrentWorkspaceContext,
  startMonth: string,
  endMonth: string,
  db: DbExecutor,
) {
  const rangeStart = monthKey(startOfMonth(new Date(`${startMonth}T00:00:00.000Z`)));
  const { nextMonthStart } = buildMonthWindow(endMonth);

  const [importedTransactions, rangedManualEntries] = await Promise.all([
    db
      .select({
        id: transactions.id,
        merchantRaw: transactions.merchantRaw,
        description: transactions.description,
        transactionDate: transactions.transactionDate,
        originalAmount: transactions.originalAmount,
        originalCurrency: transactions.originalCurrency,
        settlementAmount: transactions.settlementAmount,
        settlementCurrency: transactions.settlementCurrency,
        normalizedAmount: reportedTransactionAmount(transactionClassifications.classificationType),
        valuationState: transactions.valuationState,
        referenceMonth: transactions.referenceMonth,
        normalizationRateSource: transactions.normalizationRateSource,
        classificationType: transactionClassifications.classificationType,
        category: transactionClassifications.category,
        categoryId: transactionClassifications.categoryId,
        personalOwnerMemberId: transactionClassifications.personalOwnerMemberId,
        paidByMemberId: transactionClassifications.paidByMemberId,
        receivedByMemberId: transactionClassifications.receivedByMemberId,
      })
      .from(transactions)
      .innerJoin(
        transactionClassifications,
        eq(transactionClassifications.transactionId, transactions.id),
      )
      .where(
        and(
          eq(transactions.workspaceId, context.workspaceId),
          gte(transactions.transactionDate, rangeStart),
          lt(transactions.transactionDate, nextMonthStart),
          ne(transactionClassifications.classificationType, "transfer"),
          ne(transactionClassifications.classificationType, "ignore"),
        ),
      ),
    db
      .select({
        id: manualEntries.id,
        sourceType: manualEntries.sourceType,
        title: manualEntries.title,
        referenceMonth: manualEntries.referenceMonth,
        originalAmount: manualEntries.originalAmount,
        originalCurrency: manualEntries.originalCurrency,
        normalizationRateSource: manualEntries.normalizationRateSource,
        eventDate: manualEntries.eventDate,
        normalizedAmount: manualEntries.normalizedAmount,
        eventKind: manualEntries.eventKind,
        classificationType: manualEntries.classificationType,
        category: manualEntries.category,
        categoryId: manualEntries.categoryId,
        payerMemberId: manualEntries.payerMemberId,
        personalOwnerMemberId: manualEntries.personalOwnerMemberId,
        receivedByMemberId: manualEntries.receivedByMemberId,
      })
      .from(manualEntries)
      .where(
        and(
          eq(manualEntries.workspaceId, context.workspaceId),
          ne(manualEntries.valuationState, "pending"),
          gte(manualEntries.eventDate, rangeStart),
          lt(manualEntries.eventDate, nextMonthStart),
          ne(manualEntries.classificationType, "transfer"),
          ne(manualEntries.classificationType, "ignore"),
        ),
      ),
  ]);

  const importedRecords: ReportRecord[] = importedTransactions.flatMap((transaction) => {
    if (!isReportableFxNormalizedSpend(transaction)) {
      return [];
    }
    const attribution = {
      personalOwnerMemberId: transaction.personalOwnerMemberId,
      paidByMemberId: transaction.paidByMemberId,
      receivedByMemberId: transaction.receivedByMemberId,
    };

    return [{
      id: transaction.id,
      sourceKind: "imported_transaction" as const,
      sourceRecordId: transaction.id,
      sourceEventDate: transaction.transactionDate,
      sourceNormalizedAmount: toNumber(transaction.normalizedAmount),
      title: transaction.merchantRaw?.trim() || transaction.description,
      eventDate: transaction.transactionDate,
      direction: normalizeImportedDirection(transaction.classificationType),
      normalizedAmount: toNumber(transaction.normalizedAmount),
      classificationType: transaction.classificationType,
      category: transaction.category,
      categoryId: transaction.categoryId,
      memberId: attributionMemberId(transaction.classificationType, attribution),
      personalOwnerMemberId: attribution.personalOwnerMemberId,
      paidByMemberId: attribution.paidByMemberId,
      receivedByMemberId: attribution.receivedByMemberId,
      fxDetails: {
        originalAmount: toNumber(transaction.originalAmount),
        originalCurrency: transaction.originalCurrency,
        settlementAmount:
          transaction.settlementAmount === null
            ? null
            : toNumber(transaction.settlementAmount),
        settlementCurrency: transaction.settlementCurrency,
        referenceMonth: transaction.referenceMonth,
        normalizationRateSource: transaction.normalizationRateSource,
      },
    }];
  });

  const manualRecords: ReportRecord[] = rangedManualEntries.map((entry) => {
    const attribution = {
      personalOwnerMemberId: entry.personalOwnerMemberId,
      paidByMemberId: entry.payerMemberId,
      receivedByMemberId: entry.receivedByMemberId,
    };

    return {
      id: entry.id,
      sourceKind: entry.sourceType,
      sourceRecordId: entry.id,
      sourceEventDate: entry.eventDate,
      sourceNormalizedAmount: toNumber(entry.normalizedAmount),
      title: entry.title,
      eventDate: entry.eventDate,
      direction: entry.eventKind,
      normalizedAmount: toNumber(entry.normalizedAmount),
      classificationType: entry.classificationType,
      category: entry.category,
      categoryId: entry.categoryId,
      memberId: attributionMemberId(entry.classificationType, attribution),
      personalOwnerMemberId: attribution.personalOwnerMemberId,
      paidByMemberId: attribution.paidByMemberId,
      receivedByMemberId: attribution.receivedByMemberId,
      fxDetails: entry.referenceMonth ? {
        originalAmount: toNumber(entry.originalAmount), originalCurrency: entry.originalCurrency,
        settlementAmount: toNumber(entry.originalAmount), settlementCurrency: entry.originalCurrency,
        referenceMonth: entry.referenceMonth, normalizationRateSource: entry.normalizationRateSource,
      } : null,
    };
  });

  return [...importedRecords, ...manualRecords].sort((left, right) => {
    if (left.eventDate !== right.eventDate) {
      return right.eventDate.localeCompare(left.eventDate);
    }

    return left.title.localeCompare(right.title);
  });
}

async function listAllocatedPeriodReportRecordsForRange(
  context: CurrentWorkspaceContext,
  startMonth: string,
  endMonth: string,
  db: DbExecutor,
) {
  const rangeStart = monthKey(startOfMonth(new Date(`${startMonth}T00:00:00.000Z`)));
  const { nextMonthStart } = buildMonthWindow(endMonth);
  const allocatedRows = await db
    .select({
      id: expenseAllocations.id,
      sourceId: expenseEvents.sourceId,
      sourceType: expenseEvents.sourceType,
      reportMonth: expenseAllocations.reportMonth,
      transactionDate: transactions.transactionDate,
      transactionAmount: reportedTransactionAmount(expenseEvents.classificationType),
      manualEventDate: manualEntries.eventDate,
      manualAmount: manualEntries.normalizedAmount,
      manualValuationState: manualEntries.valuationState,
      manualReferenceMonth: manualEntries.referenceMonth,
      manualOriginalAmount: manualEntries.originalAmount,
      manualCurrency: manualEntries.originalCurrency,
      manualRateSource: manualEntries.normalizationRateSource,
      allocatedAmount: expenseAllocations.allocatedAmount,
      eventKind: expenseEvents.eventKind,
      title: expenseEvents.title,
      classificationType: expenseEvents.classificationType,
      category: expenseEvents.category,
      categoryId: expenseEvents.categoryId,
      payerMemberId: expenseEvents.payerMemberId,
      personalOwnerMemberId: expenseEvents.personalOwnerMemberId,
      receivedByMemberId: expenseEvents.receivedByMemberId,
      originalAmount: transactions.originalAmount,
      originalCurrency: transactions.originalCurrency,
      settlementAmount: transactions.settlementAmount,
      settlementCurrency: transactions.settlementCurrency,
      valuationState: transactions.valuationState,
      referenceMonth: transactions.referenceMonth,
      normalizationRateSource: transactions.normalizationRateSource,
    })
    .from(expenseAllocations)
    .innerJoin(expenseEvents, eq(expenseEvents.id, expenseAllocations.expenseEventId))
    .leftJoin(
      transactions,
      and(
        eq(expenseEvents.sourceType, "transaction"),
        eq(transactions.workspaceId, context.workspaceId),
        eq(transactions.id, expenseEvents.sourceId),
      ),
    )
    .leftJoin(
      manualEntries,
      and(
        ne(expenseEvents.sourceType, "transaction"),
        eq(manualEntries.workspaceId, context.workspaceId),
        eq(manualEntries.id, expenseEvents.sourceId),
      ),
    )
    .where(
      and(
        eq(expenseEvents.workspaceId, context.workspaceId),
        gte(expenseAllocations.reportMonth, rangeStart),
        lt(expenseAllocations.reportMonth, nextMonthStart),
        ne(expenseEvents.classificationType, "transfer"),
        ne(expenseEvents.classificationType, "ignore"),
      ),
    );

  return allocatedRows
    .filter((row) => row.sourceType === "transaction" ? isReportableFxNormalizedSpend(row) : row.manualValuationState !== "pending")
    .map<ReportRecord>((row) => {
      const attribution = {
        personalOwnerMemberId: row.personalOwnerMemberId,
        paidByMemberId: row.payerMemberId,
        receivedByMemberId: row.receivedByMemberId,
      };
      const sourceAmount = row.sourceType === "transaction" ? row.transactionAmount : row.manualAmount;

      return {
      id: row.id,
      sourceKind: expenseEventSourceToLineItemSourceKind(row.sourceType),
      sourceRecordId: row.sourceId,
      sourceEventDate: row.sourceType === "transaction" ? row.transactionDate : row.manualEventDate,
      sourceNormalizedAmount: sourceAmount === null ? null : toNumber(sourceAmount),
      title: row.title,
      eventDate: row.reportMonth,
      direction: row.eventKind,
      normalizedAmount: toNumber(row.allocatedAmount),
      classificationType: row.classificationType,
      category: row.category,
      categoryId: row.categoryId,
      memberId: attributionMemberId(row.classificationType, attribution),
      personalOwnerMemberId: attribution.personalOwnerMemberId,
      paidByMemberId: attribution.paidByMemberId,
      receivedByMemberId: attribution.receivedByMemberId,
      fxDetails:
        row.sourceType === "transaction"
          ? {
              originalAmount: toNumber(row.originalAmount),
              originalCurrency: row.originalCurrency,
              settlementAmount:
                row.settlementAmount === null ? null : toNumber(row.settlementAmount),
              settlementCurrency: row.settlementCurrency,
              referenceMonth: row.referenceMonth,
              normalizationRateSource: row.normalizationRateSource,
            }
          : row.manualReferenceMonth ? {
              originalAmount: toNumber(row.manualOriginalAmount), originalCurrency: row.manualCurrency,
              settlementAmount: toNumber(row.manualOriginalAmount), settlementCurrency: row.manualCurrency,
              referenceMonth: row.manualReferenceMonth, normalizationRateSource: row.manualRateSource,
            } : null,
    };
    })
    .sort((left, right) => {
      if (left.eventDate !== right.eventDate) {
        return right.eventDate.localeCompare(left.eventDate);
      }

      return left.title.localeCompare(right.title);
    });
}

export async function listReportRecordsForRange(
  context: CurrentWorkspaceContext,
  startMonth: string,
  endMonth: string,
  reportingMode: ReportingViewMode,
  db: DbExecutor,
) {
  if (reportingMode === "allocated_period") {
    return listAllocatedPeriodReportRecordsForRange(context, startMonth, endMonth, db);
  }

  return listPaymentDateReportRecordsForRange(context, startMonth, endMonth, db);
}
