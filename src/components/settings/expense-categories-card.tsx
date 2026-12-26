"use client";

import { ConfirmationModal } from "@/components/shared/confirmation-modal";
import type { WorkspaceCategoryItem } from "@/features/workspaces/types";

export function ExpenseCategoriesCard({
  categories,
  newCategoryName,
  setNewCategoryName,
  isSaving,
  isSavingCategory,
  draftCategoryNames,
  setDraftCategoryNames,
  editingCategoryId,
  setEditingCategoryId,
  pendingCategoryId,
  categoryPendingDeletion,
  setCategoryPendingDeletion,
  confirmDeleteCategory,
  onCreateCategory,
  onUpdateCategory,
}: {
  categories: WorkspaceCategoryItem[];
  newCategoryName: string;
  setNewCategoryName: (next: string) => void;
  isSaving: boolean;
  isSavingCategory: boolean;
  draftCategoryNames: Record<string, string>;
  setDraftCategoryNames: (update: (current: Record<string, string>) => Record<string, string>) => void;
  editingCategoryId: string | null;
  setEditingCategoryId: (categoryId: string | null) => void;
  pendingCategoryId: string | null;
  categoryPendingDeletion: WorkspaceCategoryItem | null;
  setCategoryPendingDeletion: (category: WorkspaceCategoryItem | null) => void;
  confirmDeleteCategory: () => void;
  onCreateCategory: () => void;
  onUpdateCategory: (categoryId: string, name: string) => void;
}) {
  return (
    <>
      <article className="card stack compact" id="categories">
        <div className="page-actions">
          <div>
            <h2>Expense categories</h2>
            <p className="muted-text">
              Categories defined here become the shared pick-list for transaction review,
              one-time manual entries, and recurring definitions.
            </p>
          </div>
        </div>

        <form
          className="inline-form"
          onSubmit={(event) => {
            event.preventDefault();
            onCreateCategory();
          }}
        >
          <label className="field">
            <span>New category</span>
            <input
              className="input"
              value={newCategoryName}
              onChange={(event) => setNewCategoryName(event.target.value)}
              placeholder="Groceries"
            />
          </label>
          <div className="field">
            <span>&nbsp;</span>
            <button
              className="button"
              type="submit"
              disabled={isSaving || isSavingCategory}
            >
              {isSavingCategory ? "Saving..." : "Add category"}
            </button>
          </div>
        </form>

        {categories.length === 0 ? (
          <p className="empty-state">
            No categories are defined yet. Add the ones you want people to pick from, like rent,
            groceries, and transport.
          </p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {categories.map((category) => {
                  const draftCategoryName = draftCategoryNames[category.id] ?? category.name;
                  const normalizedDraftCategoryName = draftCategoryName.trim();
                  const hasPendingChanges = normalizedDraftCategoryName !== category.name;

                  return (
                    <tr key={category.id}>
                      <td>
                        {editingCategoryId === category.id ? (
                          <input
                            className="input"
                            value={draftCategoryName}
                            disabled={pendingCategoryId === category.id}
                            onChange={(event) =>
                              setDraftCategoryNames((current) => ({
                                ...current,
                                [category.id]: event.target.value,
                              }))
                            }
                          />
                        ) : (
                          <strong>{category.name}</strong>
                        )}
                      </td>
                      <td>
                        <div className="action-row">
                          {editingCategoryId === category.id ? (
                            <>
                              <button
                                className="button"
                                type="button"
                                disabled={
                                  pendingCategoryId === category.id
                                  || normalizedDraftCategoryName.length === 0
                                  || !hasPendingChanges
                                }
                                onClick={() =>
                                  onUpdateCategory(category.id, draftCategoryName)
                                }
                              >
                                {pendingCategoryId === category.id ? "Saving..." : "Save name"}
                              </button>
                              <button
                                className="button button-secondary"
                                type="button"
                                disabled={pendingCategoryId === category.id}
                                onClick={() => {
                                  setDraftCategoryNames((current) => ({
                                    ...current,
                                    [category.id]: category.name,
                                  }));
                                  setEditingCategoryId(null);
                                }}
                              >
                                Cancel
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                className="link-button"
                                type="button"
                                disabled={pendingCategoryId === category.id}
                                onClick={() => {
                                  setDraftCategoryNames((current) => ({
                                    ...current,
                                    [category.id]: category.name,
                                  }));
                                  setEditingCategoryId(category.id);
                                }}
                              >
                                Edit
                              </button>
                              <button
                                className="category-delete-button"
                                type="button"
                                disabled={pendingCategoryId === category.id}
                                aria-label={`Delete ${category.name} category`}
                                title={`Delete ${category.name} category`}
                                onClick={() => {
                                  setCategoryPendingDeletion(category);
                                }}
                              >
                                {pendingCategoryId === category.id ? (
                                  <span aria-hidden="true">…</span>
                                ) : (
                                  <svg aria-hidden="true" viewBox="0 0 24 24" focusable="false">
                                    <path d="M9 4h6m-8 3h10m-9 0 .6 12h6.8L16 7M10 10v6m4-6v6" />
                                  </svg>
                                )}
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {categories.length > 0 ? (
          <p className="muted-text">
            Renaming a category updates existing transaction classifications, one-time manual
            entries, recurring definitions, generated recurring rows, and matching rules.
          </p>
        ) : null}
      </article>

      <ConfirmationModal
        open={categoryPendingDeletion !== null}
        title="Remove category?"
        description={
          categoryPendingDeletion
            ? `Remove “${categoryPendingDeletion.name}”? Existing records will keep their category history.`
            : ""
        }
        confirmLabel="Remove category"
        confirmDisabled={pendingCategoryId !== null}
        onClose={() => setCategoryPendingDeletion(null)}
        onConfirm={confirmDeleteCategory}
      />
    </>
  );
}
