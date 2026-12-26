import type * as React from "react";
import Link from "next/link";

import { cn } from "@/lib/cn";

import { Badge, type BadgeTone } from "./badge";
import { Card, cardVariants } from "./card";
import { MoneyAmount, type MoneyTone } from "./money-amount";

type KpiCardBaseProps = {
  label: string;
  value?: React.ReactNode;
  amount?: number | null;
  currency?: string;
  moneyTone?: MoneyTone;
  signDisplay?: "auto" | "exceptZero";
  whole?: boolean;
  tier?: "primary" | "secondary";
  subtitle?: React.ReactNode;
  badge?: { label: string; tone?: BadgeTone };
  icon?: React.ReactNode;
  active?: boolean;
  className?: string;
};

type KpiCardLinkProps = KpiCardBaseProps &
  Omit<
    React.AnchorHTMLAttributes<HTMLAnchorElement>,
    keyof KpiCardBaseProps | "href" | "onClick" | "children"
  > & {
    href: string;
    onClick?: never;
  };

type KpiCardButtonProps = KpiCardBaseProps &
  Omit<
    React.ButtonHTMLAttributes<HTMLButtonElement>,
    keyof KpiCardBaseProps | "onClick" | "type" | "children"
  > & {
    href?: never;
    onClick: React.MouseEventHandler<HTMLButtonElement>;
  };

type KpiCardStaticProps = KpiCardBaseProps &
  Omit<
    React.HTMLAttributes<HTMLDivElement>,
    keyof KpiCardBaseProps | "onClick" | "children"
  > & {
    href?: never;
    onClick?: never;
  };

export type KpiCardProps =
  | KpiCardLinkProps
  | KpiCardButtonProps
  | KpiCardStaticProps;

const TIER_CLASSES: Record<NonNullable<KpiCardBaseProps["tier"]>, string> = {
  primary:
    "text-2xl sm:text-[1.875rem] font-semibold tracking-[-0.03em] leading-none",
  secondary: "text-xl font-semibold tracking-[-0.02em] leading-none",
};

export function KpiCard(allProps: KpiCardProps) {
  const {
    label,
    value,
    amount,
    currency,
    moneyTone = "neutral",
    signDisplay,
    whole = false,
    tier = "secondary",
    subtitle,
    badge,
    icon,
    active = false,
    className,
    ...rest
  } = allProps;

  const tierClass = TIER_CLASSES[tier];
  const activeClass = active
    ? "border-accent-primary bg-accent-soft/30 ring-1 ring-accent-primary/25"
    : undefined;

  const content = (
    <div className="flex h-full flex-col justify-between gap-3">
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs font-medium text-muted">{label}</span>
        {badge || icon ? (
          <div className="flex shrink-0 items-center gap-1.5">
            {badge ? (
              <Badge tone={badge.tone ?? "neutral"} size="sm">
                {badge.label}
              </Badge>
            ) : null}
            {icon ? (
              <span
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-subtle text-muted [&>svg]:h-4 [&>svg]:w-4"
                aria-hidden="true"
              >
                {icon}
              </span>
            ) : null}
          </div>
        ) : null}
      </div>

      <div className="space-y-1.5">
        {value !== undefined ? (
          <div className={cn("tabular-nums-lining text-primary", tierClass)}>
            {value}
          </div>
        ) : amount !== undefined ? (
          <MoneyAmount
            amount={amount}
            currency={currency}
            tone={moneyTone}
            signDisplay={signDisplay}
            whole={whole}
            className={tierClass}
          />
        ) : null}
        {subtitle ? (
          <div className="text-xs leading-relaxed text-muted">{subtitle}</div>
        ) : null}
      </div>
    </div>
  );

  if (rest.href !== undefined) {
    const { href, ...linkProps } = rest;
    return (
      <Link
        {...linkProps}
        href={href}
        aria-current={active ? "page" : linkProps["aria-current"]}
        className={cn(
          cardVariants({ variant: "interactive", padding: "md" }),
          "block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/40 focus-visible:ring-offset-2 focus-visible:ring-offset-surface",
          activeClass,
          className,
        )}
      >
        {content}
      </Link>
    );
  }

  if (rest.onClick !== undefined) {
    const { onClick, ...buttonProps } = rest;
    return (
      <button
        {...buttonProps}
        type="button"
        onClick={onClick}
        aria-pressed={active}
        className={cn(
          cardVariants({ variant: "interactive", padding: "md" }),
          "w-full cursor-pointer text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/40 focus-visible:ring-offset-2 focus-visible:ring-offset-surface",
          activeClass,
          className,
        )}
      >
        {content}
      </button>
    );
  }

  const cardProps = rest as Omit<
    KpiCardStaticProps,
    keyof KpiCardBaseProps | "href" | "onClick"
  >;

  return (
    <Card
      {...cardProps}
      as="div"
      variant="default"
      padding="md"
      className={cn(activeClass, className)}
    >
      {content}
    </Card>
  );
}
