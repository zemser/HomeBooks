"use client";

import {
  isValidElement,
  type DOMAttributes,
  type ReactElement,
  type ReactNode,
} from "react";
import {
  Button as AriaButton,
  type ButtonProps as AriaButtonProps,
} from "react-aria-components/Button";
import {
  Menu as AriaMenu,
  MenuItem as AriaMenuItem,
  MenuTrigger as AriaMenuTrigger,
  Pressable,
  type MenuItemProps as AriaMenuItemProps,
  type MenuProps as AriaMenuProps,
  type MenuTriggerProps as AriaMenuTriggerProps,
} from "react-aria-components/Menu";
import {
  Popover as AriaPopover,
  type PopoverProps as AriaPopoverProps,
} from "react-aria-components/Popover";
import {
  Separator as AriaSeparator,
  type SeparatorProps as AriaSeparatorProps,
} from "react-aria-components/Separator";

import { cn } from "@/lib/cn";

function resolveClassName<T>(
  className: string | ((renderProps: T) => string) | undefined,
  renderProps: T,
) {
  return typeof className === "function" ? className(renderProps) : className;
}

export type DropdownMenuProps = AriaMenuTriggerProps;

export function DropdownMenu(props: DropdownMenuProps) {
  return <AriaMenuTrigger {...props} />;
}

export type DropdownMenuTriggerProps =
  | ({ asChild: true; children: ReactElement } & { className?: never })
  | (AriaButtonProps & { asChild?: false });

export function DropdownMenuTrigger(props: DropdownMenuTriggerProps) {
  if (props.asChild) {
    return (
      <Pressable>
        {props.children as ReactElement<DOMAttributes<Element>, string>}
      </Pressable>
    );
  }

  const { className, ...buttonProps } = props;
  return (
    <AriaButton
      {...buttonProps}
      className={(renderProps) =>
        cn(
          "inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-default bg-surface px-3 py-2 text-sm font-medium text-primary transition-colors hover:bg-subtle outline-none focus-visible:ring-2 focus-visible:ring-accent-primary focus-visible:ring-offset-1 focus-visible:ring-offset-surface data-[focus-visible]:ring-2 data-[focus-visible]:ring-accent-primary data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50",
          resolveClassName(className, renderProps),
        )
      }
    />
  );
}

export type DropdownMenuPopoverProps = AriaPopoverProps;

export function DropdownMenuPopover({
  placement = "bottom end",
  offset = 6,
  className,
  ...props
}: DropdownMenuPopoverProps) {
  return (
    <AriaPopover
      {...props}
      placement={placement}
      offset={offset}
      className={(renderProps) =>
        cn(
          "z-50 min-w-48 rounded-xl border border-default bg-surface p-1 shadow-popover outline-none",
          resolveClassName(className, renderProps),
        )
      }
    />
  );
}

export type DropdownMenuContentProps<T extends object> = AriaMenuProps<T>;

export function DropdownMenuContent<T extends object>({
  className,
  ...props
}: DropdownMenuContentProps<T>) {
  return (
    <AriaMenu
      {...props}
      className={(renderProps) =>
        cn("outline-none", resolveClassName(className, renderProps))
      }
    />
  );
}

export function extractTextValue(node: ReactNode): string | undefined {
  const parts: string[] = [];

  function collect(current: ReactNode): void {
    if (typeof current === "string" || typeof current === "number") {
      parts.push(String(current));
      return;
    }
    if (Array.isArray(current)) {
      for (const item of current) {
        collect(item);
      }
      return;
    }
    if (isValidElement<{ children?: ReactNode }>(current)) {
      collect(current.props.children);
    }
  }

  collect(node);
  const text = parts.join("").replace(/\s+/g, " ").trim();
  return text || undefined;
}

export type DropdownMenuItemTone = "default" | "danger";

export type DropdownMenuItemProps<T extends object = object> =
  AriaMenuItemProps<T> & {
    tone?: DropdownMenuItemTone;
    icon?: ReactNode;
  };

export function DropdownMenuItem<T extends object = object>({
  tone = "default",
  icon,
  textValue,
  className,
  children,
  ...props
}: DropdownMenuItemProps<T>) {
  const derivedTextValue =
    textValue ??
    (typeof children === "function" ? undefined : extractTextValue(children));

  return (
    <AriaMenuItem
      {...props}
      textValue={derivedTextValue}
      className={(renderProps) =>
        cn(
          "flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-sm outline-none transition-colors data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50",
          tone === "danger"
            ? "text-status-negative data-[focused]:bg-status-negative-bg data-[hovered]:bg-status-negative-bg"
            : "text-primary data-[focused]:bg-subtle data-[hovered]:bg-subtle",
          resolveClassName(className, renderProps),
        )
      }
    >
      {(renderProps) => {
        const content =
          typeof children === "function" ? children(renderProps) : children;
        return (
          <>
            {icon ? (
              <span
                className="inline-flex h-4 w-4 shrink-0 items-center justify-center"
                aria-hidden="true"
              >
                {icon}
              </span>
            ) : null}
            <span className="min-w-0 flex-1 truncate">{content}</span>
          </>
        );
      }}
    </AriaMenuItem>
  );
}

export type DropdownMenuSeparatorProps = AriaSeparatorProps;

export function DropdownMenuSeparator({
  className,
  ...props
}: DropdownMenuSeparatorProps) {
  return (
    <AriaSeparator
      {...props}
      className={cn("my-1 h-px bg-default", className)}
    />
  );
}
