import { ChevronDown, Search } from "lucide-react";
import { useId, useRef, useState } from "react";

import { Field, FieldDescription } from "@/components/ui/field";
import { Input } from "@/components/ui/input";

import type { ReviewImportOption } from "./review-types";

const optionClass =
  "w-full cursor-pointer rounded-lg px-2.5 py-2 text-start text-sm text-primary outline-none transition-colors hover:bg-subtle focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent-primary/40 aria-selected:bg-accent-soft aria-selected:font-medium aria-selected:text-accent-text";

export function ImportScopePicker({
  imports,
  value,
  onChange,
}: {
  imports: ReviewImportOption[];
  value: string;
  onChange: (value: string) => void;
}) {
  const detailsRef = useRef<HTMLDetailsElement>(null);
  const labelId = useId();
  const [query, setQuery] = useState("");
  const selectedLabel = imports.find((item) => item.id === value)?.label;
  const normalizedQuery = query.trim().toLocaleLowerCase();
  const filteredImports = imports.filter((item) =>
    item.label.toLocaleLowerCase().includes(normalizedQuery),
  );

  function selectImport(importId: string) {
    onChange(importId);
    setQuery("");
    if (detailsRef.current) detailsRef.current.open = false;
  }

  return (
    <Field className="min-w-0">
      <span id={labelId} className="text-sm font-medium leading-5 text-primary">Import</span>
      <details className="import-scope-picker group/import relative min-w-0" ref={detailsRef}>
        <summary
          aria-labelledby={labelId}
          className="flex h-10 w-full cursor-pointer list-none items-center justify-between gap-2 rounded-lg border border-default bg-surface ps-3 pe-3 text-sm text-primary outline-none transition-colors marker:hidden focus-visible:border-accent-primary focus-visible:ring-2 focus-visible:ring-accent-primary/35 group-open/import:border-accent-primary [&::-webkit-details-marker]:hidden"
        >
          <span className="truncate">
            {value === "all" ? "All remaining" : selectedLabel ?? "Selected import"}
          </span>
          <ChevronDown
            className="h-4 w-4 shrink-0 text-muted transition-transform group-open/import:rotate-180"
            aria-hidden="true"
          />
        </summary>
        <div className="absolute inset-x-0 top-[calc(100%+0.4rem)] z-10 grid gap-2 rounded-xl border border-default bg-surface p-2 shadow-popover">
          <Input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search imports"
            aria-label="Search imports"
            leadingIcon={<Search />}
          />
          <div className="grid max-h-64 overflow-y-auto" role="listbox" aria-label="Import options">
            <button
              className={optionClass}
              type="button"
              role="option"
              aria-selected={value === "all"}
              onClick={() => selectImport("all")}
            >
              All remaining
            </button>
            {filteredImports.map((item) => (
              <button
                className={optionClass}
                type="button"
                role="option"
                aria-selected={value === item.id}
                onClick={() => selectImport(item.id)}
                key={item.id}
              >
                {item.label}
              </button>
            ))}
            {filteredImports.length === 0 ? (
              <FieldDescription className="px-2.5 py-2">No imports match this search.</FieldDescription>
            ) : null}
          </div>
        </div>
      </details>
    </Field>
  );
}
