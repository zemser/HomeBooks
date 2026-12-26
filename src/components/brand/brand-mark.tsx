import { cn } from "@/lib/cn";

const sizeClasses = {
  sm: "h-8 w-8",
  md: "h-9 w-9",
  lg: "h-11 w-11",
} as const;

export type BrandMarkProps = {
  size?: keyof typeof sizeClasses;
  className?: string;
};

export function BrandMark({ size = "md", className }: BrandMarkProps) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-[27%] bg-accent-primary text-accent-on-primary shadow-xs",
        sizeClasses[size],
        className,
      )}
      aria-hidden="true"
    >
      <svg className="block h-[56%] w-[56%]" viewBox="0 0 24 24">
        <path
          d="M12 4.35c.36 0 .7.17.92.46l6.85 8.05c.35.41.05 1.04-.48 1.04H4.71c-.53 0-.83-.63-.48-1.04l6.85-8.05c.22-.29.56-.46.92-.46Z"
          fill="currentColor"
        />
        <rect
          fill="currentColor"
          height="8.35"
          rx="1.45"
          width="6.55"
          x="4.2"
          y="12.2"
        />
        <rect
          fill="currentColor"
          height="8.35"
          rx="1.45"
          width="6.55"
          x="13.25"
          y="12.2"
        />
      </svg>
    </span>
  );
}
