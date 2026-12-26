"use client";

import { Pencil, Trash2 } from "lucide-react";
import { useId, useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmationModal } from "@/components/ui/confirmation-modal";
import {
  DataTable,
  DataTableBody,
  DataTableCell,
  DataTableHead,
  DataTableHeader,
  DataTableRow,
} from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import type { WorkspaceCategoryItem } from "@/features/workspaces/types";

export function ExpenseCategoriesCard({
  categories,
  newCategoryName,
  setNewCategoryName,
  isAnyMutationPending,
  isSavingCategory,
  draftCategoryNames,
  setDraftCategoryNames,
  pendingCategoryId,
  onCreateCategory,
  onUpdateCategory,
  onDeleteCategory,
}: {
  categories: WorkspaceCategoryItem[];
  newCategoryName: string;
  setNewCategoryName: (next: string) => void;
  isAnyMutationPending: boolean;
  isSavingCategory: boolean;
  draftCategoryNames: Record<string, string>;
  setDraftCategoryNames: (update: (current: Record<string, string>) => Record<string, string>) => void;
  pendingCategoryId: string | null;
  onCreateCategory: () => void;
  onUpdateCategory: (categoryId: string, name: string) => Promise<boolean>;
  onDeleteCategory: (categoryId: string) => Promise<boolean>;
}) {
  const fieldId = useId();
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null);
  const [categoryPendingDeletion, setCategoryPendingDeletion] = useState<WorkspaceCategoryItem | null>(null);
  const isDeletingPendingCategory =
    categoryPendingDeletion !== null && pendingCategoryId === categoryPendingDeletion.id;

  async function saveCategoryName(categoryId: string, name: string) {
    const saved = await onUpdateCategory(categoryId, name);
    if (saved) {
      setEditingCategoryId((current) => (current === categoryId ? null : current));
    }
  }

  async function confirmDeleteCategory() {
    const category = categoryPendingDeletion;
    if (!category || isAnyMutationPending) return;

    await onDeleteCategory(category.id);
    setCategoryPendingDeletion((current) => (current?.id === category.id ? null : current));
  }

  function resetDraftName(category: WorkspaceCategoryItem) {
    setDraftCategoryNames((current) => ({
      ...current,
      [category.id]: category.name,
    }));
  }

  return (
    <>
      <Card id="categories" className="grid gap-4">
        <CardHeader>
          <div className="min-w-0 space-y-1">
            <CardTitle>Expense categories</CardTitle>
            <CardDescription>
              Categories defined here become the shared pick-list for transaction review,
              one-time manual entries, and recurring definitions.
            </CardDescription>
          </div>
        </CardHeader>

        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            onCreateCategory();
          }}
        >
          <Field className="min-w-0 flex-[1_1_14rem]">
            <FieldLabel htmlFor={`${fieldId}-new`}>New category</FieldLabel>
            <Input
              id={`${fieldId}-new`}
              dir="auto"
              value={newCategoryName}
              onChange={(event) => setNewCategoryName(event.target.value)}
              placeholder="Groceries"
            />
          </Field>
          <Button
            type="submit"
            className="max-sm:w-full"
            loading={isSavingCategory}
            disabled={isAnyMutationPending}
          >
            {isSavingCategory ? "Saving..." : "Add category"}
          </Button>
        </form>

        {categories.length === 0 ? (
          <EmptyState
            variant="plain"
            headingLevel="h3"
            className="py-6"
            title="No categories yet"
            description="Add the ones you want people to pick from, like rent, groceries, and transport."
          />
        ) : (
          <DataTable ariaLabel="Expense categories" minWidthClassName="min-w-[20rem]">
            <DataTableHeader>
              <tr>
                <DataTableHead className="text-start">Name</DataTableHead>
                <DataTableHead className="text-end">
                  <span className="sr-only">Actions</span>
                </DataTableHead>
              </tr>
            </DataTableHeader>
            <DataTableBody>
              {categories.map((category) => {
                const draftCategoryName = draftCategoryNames[category.id] ?? category.name;
                const normalizedDraftCategoryName = draftCategoryName.trim();
                const hasPendingChanges = normalizedDraftCategoryName !== category.name;
                const isEditing = editingCategoryId === category.id;
                const isPending = pendingCategoryId === category.id;

                return (
                  <DataTableRow key={category.id}>
                    <DataTableCell className="w-full">
                      {isEditing ? (
                        <Input
                          aria-label={`Name for ${category.name} category`}
                          dir="auto"
                          className="h-9"
                          value={draftCategoryName}
                          disabled={isPending}
                          onChange={(event) =>
                            setDraftCategoryNames((current) => ({
                              ...current,
                              [category.id]: event.target.value,
                            }))
                          }
                        />
                      ) : (
                        <span dir="auto" className="font-medium">{category.name}</span>
                      )}
                    </DataTableCell>
                    <DataTableCell className="text-end">
                      <div className="flex items-center justify-end gap-1.5">
                        {isEditing ? (
                          <>
                            <Button
                              size="sm"
                              loading={isPending}
                              disabled={
                                isAnyMutationPending
                                || normalizedDraftCategoryName.length === 0
                                || !hasPendingChanges
                              }
                              onClick={() => void saveCategoryName(category.id, draftCategoryName)}
                            >
                              {isPending ? "Saving..." : "Save name"}
                            </Button>
                            <Button
                              size="sm"
                              variant="secondary"
                              disabled={isPending}
                              onClick={() => {
                                resetDraftName(category);
                                setEditingCategoryId(null);
                              }}
                            >
                              Cancel
                            </Button>
                          </>
                        ) : (
                          <>
                            <Button
                              size="sm"
                              variant="ghost"
                              aria-label={`Edit ${category.name} category`}
                              disabled={isPending}
                              onClick={() => {
                                resetDraftName(category);
                                setEditingCategoryId(category.id);
                              }}
                            >
                              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                              <span aria-hidden="true">Edit</span>
                            </Button>
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-8 w-8 text-status-negative hover:bg-status-negative-bg"
                              aria-label={`Delete ${category.name} category`}
                              title={`Delete ${category.name} category`}
                              loading={isPending}
                              disabled={isAnyMutationPending}
                              onClick={() => setCategoryPendingDeletion(category)}
                            >
                              {isPending ? null : <Trash2 className="h-4 w-4" aria-hidden="true" />}
                            </Button>
                          </>
                        )}
                      </div>
                    </DataTableCell>
                  </DataTableRow>
                );
              })}
            </DataTableBody>
          </DataTable>
        )}

        {categories.length > 0 ? (
          <p className="text-xs leading-relaxed text-muted">
            Renaming a category updates existing transaction classifications, one-time manual
            entries, recurring definitions, generated recurring rows, and matching rules.
          </p>
        ) : null}
      </Card>

      <ConfirmationModal
        open={categoryPendingDeletion !== null}
        title="Remove category?"
        description={
          categoryPendingDeletion
            ? `Remove “${categoryPendingDeletion.name}”? Existing records will keep their category history.`
            : ""
        }
        confirmLabel="Remove category"
        loading={isDeletingPendingCategory}
        confirmDisabled={isAnyMutationPending}
        onClose={() => setCategoryPendingDeletion(null)}
        onConfirm={() => void confirmDeleteCategory()}
      />
    </>
  );
}
