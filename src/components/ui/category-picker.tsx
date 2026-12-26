"use client";

import { Check, ChevronDown, Loader2, Plus, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button as AriaButton } from "react-aria-components/Button";
import { ComboBox } from "react-aria-components/ComboBox";
import { Input as AriaInput } from "react-aria-components/Input";
import { Label as AriaLabel } from "react-aria-components/Label";
import {
  Header,
  ListBox,
  ListBoxItem,
  ListBoxSection,
} from "react-aria-components/ListBox";
import { Popover } from "react-aria-components/Popover";

import { cn } from "@/lib/cn";

export type CategoryPickerOption = {
  id: string;
  name: string;
};

export type CategoryPickerProps = {
  categories: readonly (CategoryPickerOption | string)[];
  value: string;
  onChange: (name: string, id: string | null) => void;
  recentCategories?: readonly string[];
  suggestedCategory?: string | null;
  label?: string;
  hideLabel?: boolean;
  blankLabel?: string;
  placeholder?: string;
  disabled?: boolean;
  onCreateCategory?: (query: string) => void | Promise<CategoryPickerOption | void>;
  className?: string;
};

type NormalizedOption = {
  key: string;
  id: string | null;
  name: string;
};

type CategorySection = {
  id: string;
  title: string;
  items: NormalizedOption[];
};

const BLANK_KEY = "__uncategorized__";

function canonical(value: string) {
  return value.trim().toLocaleLowerCase();
}

export function resolveCreatedCategorySelection(
  created: CategoryPickerOption | void,
): CategoryPickerOption | null {
  const name = created?.name.trim();
  return created?.id && name ? { id: created.id, name } : null;
}

function normalizeCategories(
  categories: readonly (CategoryPickerOption | string)[],
) {
  const byKey = new Map<string, NormalizedOption>();
  const allOptions: NormalizedOption[] = [];

  for (const entry of categories) {
    const name = (typeof entry === "string" ? entry : entry.name).trim();
    if (!name) continue;
    const key = canonical(name);
    if (byKey.has(key)) continue;
    const option: NormalizedOption = {
      key,
      id: typeof entry === "string" ? null : entry.id,
      name,
    };
    byKey.set(key, option);
    allOptions.push(option);
  }

  return { byKey, allOptions };
}

function buildCategorySections(
  allOptions: readonly NormalizedOption[],
  byKey: ReadonlyMap<string, NormalizedOption>,
  suggestedCategory: string | null,
  recentCategories: readonly string[],
  normalizedQuery: string,
): CategorySection[] {
  const seen = new Set<string>();
  const result: CategorySection[] = [];

  const matches = (name: string) =>
    !normalizedQuery || canonical(name).includes(normalizedQuery);

  const resolveOption = (
    candidate: string | null | undefined,
  ): NormalizedOption | null => {
    const trimmed = candidate?.trim();
    if (!trimmed) return null;
    const key = canonical(trimmed);
    if (seen.has(key)) return null;
    const existing = byKey.get(key);
    const option: NormalizedOption = existing ?? { key, id: null, name: trimmed };
    seen.add(key);
    return matches(option.name) ? option : null;
  };

  const suggestedOption = resolveOption(suggestedCategory);
  if (suggestedOption) {
    result.push({
      id: "suggested",
      title: "Suggested",
      items: [suggestedOption],
    });
  }

  const recentItems = recentCategories
    .map((item) => resolveOption(item))
    .filter((item): item is NormalizedOption => item !== null);
  if (recentItems.length > 0) {
    result.push({ id: "recent", title: "Recent", items: recentItems });
  }

  const remainingItems = allOptions
    .map((item) => resolveOption(item.name))
    .filter((item): item is NormalizedOption => item !== null);
  if (remainingItems.length > 0) {
    result.push({
      id: "all",
      title: "All categories",
      items: remainingItems,
    });
  }

  return result;
}

export function CategoryPicker({
  categories,
  value,
  onChange,
  recentCategories = [],
  suggestedCategory = null,
  label = "Category",
  hideLabel = false,
  blankLabel = "Uncategorized",
  placeholder,
  disabled = false,
  onCreateCategory,
  className,
}: CategoryPickerProps) {
  const [inputValue, setInputValue] = useState(value);
  const [isFiltering, setIsFiltering] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const justSelectedRef = useRef(false);
  const ignoreBlankInputResetRef = useRef(false);
  const toggleButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    setInputValue(value);
  }, [value]);

  const normalized = normalizeCategories(categories);
  const trimmedQuery = inputValue.trim();
  const normalizedQuery = isFiltering ? canonical(trimmedQuery) : "";
  const sections = buildCategorySections(
    normalized.allOptions,
    normalized.byKey,
    suggestedCategory,
    recentCategories,
    normalizedQuery,
  );

  const showBlankOption =
    Boolean(blankLabel) &&
    (!normalizedQuery || canonical(blankLabel).includes(normalizedQuery));

  const hasExactMatch =
    trimmedQuery.length > 0 && normalized.byKey.has(canonical(trimmedQuery));
  const canCreate = Boolean(onCreateCategory) && trimmedQuery.length > 0 && !hasExactMatch;
  const selectedKey = value.trim()
    ? canonical(value)
    : blankLabel
      ? BLANK_KEY
      : null;
  const hasVisibleItems = sections.length > 0 || showBlankOption;
  const selectedItemIsVisible =
    selectedKey === BLANK_KEY
      ? showBlankOption
      : sections.some((section) =>
          section.items.some((item) => item.key === selectedKey),
        );
  const hiddenSelectedItem =
    selectedKey && !selectedItemIsVisible
      ? selectedKey === BLANK_KEY
        ? { id: BLANK_KEY, textValue: "" }
        : normalized.byKey.has(selectedKey)
          ? { id: selectedKey, textValue: normalized.byKey.get(selectedKey)!.name }
          : null
      : null;

  async function handleCreate() {
    if (!onCreateCategory || !trimmedQuery || isCreating) return;
    setIsCreating(true);
    setCreateError(null);
    try {
      const created = resolveCreatedCategorySelection(await onCreateCategory(trimmedQuery));
      justSelectedRef.current = true;
      setIsFiltering(false);
      // Move focus off the input first: changing its text while focused reopens the menu,
      // and a modal's focus trap would put a plain blur straight back on the input.
      toggleButtonRef.current?.focus();
      if (created) {
        setInputValue(created.name);
        onChange(created.name, created.id);
      }
    } catch (error) {
      setCreateError(
        error instanceof Error ? error.message : "Could not create the category.",
      );
    } finally {
      setIsCreating(false);
    }
  }

  return (
    <ComboBox
      aria-label={hideLabel ? label : undefined}
      inputValue={inputValue}
      selectedKey={selectedKey}
      defaultFilter={() => true}
      isDisabled={disabled}
      allowsCustomValue
      allowsEmptyCollection
      menuTrigger="focus"
      onInputChange={(next) => {
        if (ignoreBlankInputResetRef.current) {
          ignoreBlankInputResetRef.current = false;
          if (next === blankLabel) {
            return;
          }
        }
        setInputValue(next);
        setIsFiltering(true);
        setCreateError(null);
      }}
      onOpenChange={(isOpen) => {
        if (!isOpen) {
          setIsFiltering(false);
          ignoreBlankInputResetRef.current = false;
          if (!justSelectedRef.current) {
            setInputValue(value);
          }
          justSelectedRef.current = false;
        }
      }}
      onSelectionChange={(key) => {
        if (key === null) return;
        justSelectedRef.current = true;
        setIsFiltering(false);

        if (key === BLANK_KEY) {
          ignoreBlankInputResetRef.current = true;
          setInputValue("");
          onChange("", null);
          return;
        }

        const keyStr = String(key);
        const match =
          normalized.byKey.get(keyStr) ??
          sections.flatMap((section) => section.items).find((item) => item.key === keyStr);
        if (match) {
          setInputValue(match.name);
          onChange(match.name, match.id);
        }
      }}
      className={cn("flex flex-col gap-1.5", className)}
    >
      {!hideLabel ? (
        <AriaLabel className="text-sm font-medium text-primary">
          {label}
        </AriaLabel>
      ) : null}

      <div
        className={cn(
          "relative flex items-center rounded-lg border border-default bg-surface transition-colors focus-within:border-accent-primary focus-within:ring-2 focus-within:ring-accent-primary/20",
          disabled && "opacity-60",
        )}
      >
        <AriaInput
          dir="auto"
          placeholder={placeholder ?? blankLabel}
          className="h-10 w-full bg-transparent ps-3 pe-14 text-sm text-primary placeholder:text-caption outline-none disabled:cursor-not-allowed"
        />

        <div className="absolute end-1.5 flex items-center gap-0.5">
          {(value || inputValue) && !disabled ? (
            <button
              type="button"
              aria-label={`Clear ${label.toLowerCase()}`}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => {
                setInputValue("");
                setIsFiltering(false);
                onChange("", null);
              }}
              className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-muted transition-colors hover:bg-subtle hover:text-primary outline-none focus-visible:ring-2 focus-visible:ring-accent-primary"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          ) : null}

          <AriaButton
            ref={toggleButtonRef}
            aria-label={`Toggle ${label.toLowerCase()} options`}
            className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-muted transition-colors hover:bg-subtle hover:text-primary outline-none data-[disabled]:cursor-not-allowed"
          >
            <ChevronDown className="h-4 w-4" aria-hidden="true" />
          </AriaButton>
        </div>
      </div>

      {createError ? (
        <p role="alert" className="text-xs font-medium leading-relaxed text-status-negative">
          {createError}
        </p>
      ) : null}

      <Popover
        offset={6}
        className="z-50 w-(--trigger-width) min-w-56 overflow-hidden rounded-xl border border-default bg-surface shadow-popover outline-none"
      >
        <ListBox className="max-h-64 overflow-y-auto overscroll-contain p-1 outline-none">
          {showBlankOption ? (
            <ListBoxItem
              id={BLANK_KEY}
              textValue=""
              aria-label={blankLabel}
              className="flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-sm text-muted outline-none transition-colors data-[focused]:bg-subtle data-[hovered]:bg-subtle data-[selected]:bg-accent-soft data-[selected]:font-medium data-[selected]:text-accent-text"
            >
              {({ isSelected }) => (
                <>
                  <span className="truncate">{blankLabel}</span>
                  {isSelected ? (
                    <Check
                      className="h-4 w-4 shrink-0 text-accent-primary"
                      aria-hidden="true"
                    />
                  ) : null}
                </>
              )}
            </ListBoxItem>
          ) : null}

          {sections.map((section) => (
            <ListBoxSection key={section.id} id={section.id}>
              <Header className="px-2.5 pt-2 pb-1 text-xs font-semibold uppercase tracking-wide text-caption">
                {section.title}
              </Header>
              {section.items.map((item) => (
                <ListBoxItem
                  key={item.key}
                  id={item.key}
                  textValue={item.name}
                  className="flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-sm text-primary outline-none transition-colors data-[focused]:bg-subtle data-[hovered]:bg-subtle data-[selected]:bg-accent-soft data-[selected]:font-medium data-[selected]:text-accent-text"
                >
                  {({ isSelected }) => (
                    <>
                      <span dir="auto" className="truncate">{item.name}</span>
                      {isSelected ? (
                        <Check
                          className="h-4 w-4 shrink-0 text-accent-primary"
                          aria-hidden="true"
                        />
                      ) : null}
                    </>
                  )}
                </ListBoxItem>
              ))}
            </ListBoxSection>
          ))}

          {hiddenSelectedItem ? (
            <ListBoxItem
              id={hiddenSelectedItem.id}
              textValue={hiddenSelectedItem.textValue}
              isDisabled
              className="hidden"
            >
              {hiddenSelectedItem.textValue}
            </ListBoxItem>
          ) : null}
        </ListBox>

        {!hasVisibleItems && !canCreate ? (
          <p className="px-3 py-4 text-center text-xs text-muted">
            No matching categories
          </p>
        ) : null}

        {canCreate ? (
          <div className="border-t border-default bg-subtle/40 p-1">
            <button
              type="button"
              disabled={isCreating}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => {
                void handleCreate();
              }}
              className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-start text-sm font-medium text-accent-text transition-colors hover:bg-accent-soft outline-none focus-visible:ring-2 focus-visible:ring-accent-primary disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isCreating ? (
                <Loader2
                  className="h-4 w-4 shrink-0 motion-safe:animate-spin"
                  aria-hidden="true"
                />
              ) : (
                <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
              )}
              <span className="truncate">
                Create &ldquo;{trimmedQuery}&rdquo;
              </span>
            </button>
          </div>
        ) : null}
      </Popover>
    </ComboBox>
  );
}
