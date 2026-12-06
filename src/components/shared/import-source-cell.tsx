import { Badge } from "@/components/ui/badge";

type ImportSourceCellProps = {
  sourceName?: string | null;
  filename: string;
  filenameFirst?: boolean;
};

export function ImportSourceCell({
  sourceName,
  filename,
  filenameFirst = false,
}: ImportSourceCellProps) {
  const source = sourceName?.trim() || "Unknown source";
  const sourceBadge = (
    <Badge tone="brand" size="sm" className="w-fit" dir="auto">
      {source}
    </Badge>
  );
  const file = (
    <span className="truncate text-xs text-muted" title={filename}>
      <span dir="auto">{filename}</span>
    </span>
  );

  return (
    <div className="grid min-w-32 max-w-56 gap-1">
      {filenameFirst ? file : sourceBadge}
      {filenameFirst ? sourceBadge : file}
    </div>
  );
}
