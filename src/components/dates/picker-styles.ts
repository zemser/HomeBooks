/** `compact` matches FieldLabel; `legacy` matches the `.field` label on pages still on legacy CSS. */
export const PICKER_FIELD_LABEL_CLASS = {
  compact: "text-sm font-medium leading-none text-primary",
  legacy: "text-[0.95rem] font-semibold",
} as const;

export const PICKER_FIELD_GROUP_CLASS = {
  compact: "grid gap-1.5",
  legacy: "grid gap-[0.45rem]",
} as const;

export const PICKER_FIELD_TRIGGER_CLASS =
  "flex w-full cursor-pointer items-center justify-between gap-3 rounded-lg border border-default bg-surface px-3 text-start text-sm text-primary transition-colors outline-none data-[hovered]:border-strong data-[focus-visible]:border-accent-primary data-[focus-visible]:ring-2 data-[focus-visible]:ring-accent-primary/35 data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50";

export const PICKER_FIELD_HEIGHT_CLASS = {
  compact: "min-h-10",
  legacy: "min-h-[3.325rem]",
} as const;

export const PICKER_POPOVER_CLASS =
  "date-picker-popover z-100 w-[296px] max-w-[calc(100vw-1.5rem)] rounded-2xl border border-default bg-surface p-3 text-primary shadow-popover outline-none";

export const PICKER_STEP_CLASS =
  "inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg text-primary outline-none data-[hovered]:bg-subtle data-[focus-visible]:ring-2 data-[focus-visible]:ring-accent-primary data-[disabled]:cursor-not-allowed data-[disabled]:opacity-40 data-[disabled]:hover:bg-transparent";

export const PICKER_HEADING_CLASS =
  "text-sm font-semibold tabular-nums-lining";
