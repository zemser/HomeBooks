"use client";

import type { DOMAttributes, ReactElement, ReactNode } from "react";
import {
  Focusable,
  Tooltip as AriaTooltip,
  TooltipTrigger as AriaTooltipTrigger,
  type TooltipProps as AriaTooltipProps,
  type TooltipTriggerComponentProps,
} from "react-aria-components/Tooltip";

import { cn } from "@/lib/cn";

export type TooltipTriggerProps = TooltipTriggerComponentProps;

export function TooltipTrigger({
  delay = 300,
  closeDelay = 150,
  ...props
}: TooltipTriggerProps) {
  return <AriaTooltipTrigger delay={delay} closeDelay={closeDelay} {...props} />;
}

export type TooltipContentProps = AriaTooltipProps;

export function TooltipContent({
  offset = 6,
  className,
  ...props
}: TooltipContentProps) {
  return (
    <AriaTooltip
      {...props}
      offset={offset}
      className={(renderProps) =>
        cn(
          "z-50 max-w-xs rounded-lg bg-primary px-2.5 py-1.5 text-xs font-medium text-accent-on-primary shadow-popover outline-none",
          typeof className === "function" ? className(renderProps) : className,
        )
      }
    />
  );
}

export type TooltipProps = {
  content: ReactNode;
  /**
   * Must be a single focusable element that forwards `ref` and spreads DOM props
   * (for example `Button`, a native `<button>`/`<a>`, or `Badge` with `tabIndex={0}`).
   */
  children: ReactElement;
  delay?: number;
  closeDelay?: number;
  placement?: AriaTooltipProps["placement"];
  offset?: number;
  isDisabled?: boolean;
  className?: string;
};

/**
 * Convenience wrapper around React Aria `TooltipTrigger` + `Focusable`.
 * Children must be focusable and forward `ref` + DOM event/ARIA props so hover
 * and keyboard focus both open the tooltip reliably (e.g. `Button`, or `Badge`
 * with `tabIndex={0}`).
 */
export function Tooltip({
  content,
  children,
  delay = 300,
  closeDelay = 150,
  placement = "top",
  offset = 6,
  isDisabled = false,
  className,
}: TooltipProps) {
  return (
    <TooltipTrigger delay={delay} closeDelay={closeDelay} isDisabled={isDisabled}>
      <Focusable>
        {children as ReactElement<DOMAttributes<Element>, string>}
      </Focusable>
      <TooltipContent placement={placement} offset={offset} className={className}>
        {content}
      </TooltipContent>
    </TooltipTrigger>
  );
}
