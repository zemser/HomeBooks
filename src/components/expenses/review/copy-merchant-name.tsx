import { Check, Copy } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { cn } from "@/lib/cn";

export function CopyMerchantName({ name }: { name: string }) {
  const [copied, setCopied] = useState(false);
  const resetTimer = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (resetTimer.current !== null) window.clearTimeout(resetTimer.current);
    };
  }, []);

  async function copyName() {
    let didCopy = false;

    try {
      await navigator.clipboard.writeText(name);
      didCopy = true;
    } catch {
      const field = document.createElement("textarea");
      field.value = name;
      field.setAttribute("readonly", "");
      field.style.position = "fixed";
      field.style.left = "-9999px";
      document.body.append(field);
      field.select();
      didCopy = document.execCommand("copy");
      field.remove();
    }

    if (!didCopy) return;

    setCopied(true);
    if (resetTimer.current !== null) window.clearTimeout(resetTimer.current);
    resetTimer.current = window.setTimeout(() => setCopied(false), 1400);
  }

  const MarkIcon = copied ? Check : Copy;

  return (
    <>
      <button
        className={cn(
          "review-detail-merchant group/merchant flex w-fit max-w-full cursor-pointer rounded-md border-0 bg-transparent p-0 text-start text-[1.05rem] font-bold leading-[1.3] tracking-[-0.02em] text-primary outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/40 focus-visible:ring-offset-2 focus-visible:ring-offset-surface",
          copied && "is-copied",
        )}
        type="button"
        aria-label={`Copy ${name}`}
        onClick={() => void copyName()}
      >
        <span className="review-detail-merchant-name min-w-0 [overflow-wrap:anywhere]">
          <bdi>{name}</bdi>
          <MarkIcon
            className={cn(
              "ms-1.5 inline h-3.5 w-3.5 align-[-0.1em] opacity-40 transition-[opacity,color] duration-150 group-hover/merchant:opacity-100 group-focus-visible/merchant:opacity-100 motion-reduce:transition-none",
              copied ? "text-accent-primary opacity-100" : "text-muted",
            )}
            aria-hidden="true"
          />
        </span>
      </button>
      <span className="sr-only" aria-live="polite">
        {copied ? "Copied" : ""}
      </span>
    </>
  );
}
