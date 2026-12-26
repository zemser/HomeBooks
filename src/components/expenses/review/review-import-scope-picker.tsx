import { useRef, useState } from "react";

import type { ReviewImportOption } from "./review-types";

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
    <div className="field import-scope-field">
      <span id="review-import-scope-label">Import</span>
      <details className="import-scope-picker" ref={detailsRef}>
        <summary aria-labelledby="review-import-scope-label">
          {value === "all" ? "All remaining" : selectedLabel ?? "Selected import"}
        </summary>
        <div className="import-scope-menu">
          <input
            className="input"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search imports"
            aria-label="Search imports"
          />
          <div className="import-scope-options" role="listbox" aria-label="Import options">
            <button
              className={value === "all" ? "is-selected" : ""}
              type="button"
              role="option"
              aria-selected={value === "all"}
              onClick={() => selectImport("all")}
            >
              All remaining
            </button>
            {filteredImports.map((item) => (
              <button
                className={value === item.id ? "is-selected" : ""}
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
              <p className="helper-text">No imports match this search.</p>
            ) : null}
          </div>
        </div>
      </details>
    </div>
  );
}
