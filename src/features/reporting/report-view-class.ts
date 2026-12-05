/** Dims the report sections while the toolbar's URL transition is pending. */
export const REPORT_VIEW_CLASS =
  "flex flex-col gap-6 [&>*]:transition-opacity [&>*]:duration-150 motion-reduce:[&>*]:transition-none [&:has(>[data-report-controls][aria-busy=true])>:not([data-report-controls])]:opacity-70";
