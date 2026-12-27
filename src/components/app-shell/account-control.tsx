"use client";

import Link from "next/link";
import { unstable_rethrow, usePathname } from "next/navigation";
import { createContext, useContext, useTransition } from "react";
import { ChevronsUpDown, LogOut, Settings } from "lucide-react";
import { toast } from "sonner";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuPopover,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { signOutAction } from "@/features/auth/actions";
import { cn } from "@/lib/cn";

export type AccountControlPlacement = "top start" | "bottom end";

export type AccountControlProps = {
  displayName: string;
  email: string;
  canSignOut: boolean;
  placement?: AccountControlPlacement;
};

const AccountControlPlacementContext =
  createContext<AccountControlPlacement>("bottom end");

export function AccountControlPlacementProvider({
  placement,
  children,
}: {
  placement: AccountControlPlacement;
  children: React.ReactNode;
}) {
  return (
    <AccountControlPlacementContext value={placement}>
      {children}
    </AccountControlPlacementContext>
  );
}

function initialsFromName(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function AccountChip({
  displayName,
  email,
  showCaret = false,
}: {
  displayName: string;
  email: string;
  showCaret?: boolean;
}) {
  return (
    <>
      <span
        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent-soft text-xs font-semibold tracking-wide text-accent-text"
        aria-hidden="true"
      >
        {initialsFromName(displayName)}
      </span>
      <span className="min-w-0 flex-1 text-left not-min-[1025px]:hidden">
        <span className="block truncate text-sm font-medium leading-tight text-primary">
          {displayName}
        </span>
        <span className="block truncate text-xs leading-tight text-muted">
          {email}
        </span>
      </span>
      {showCaret ? (
        <ChevronsUpDown
          className="h-3.5 w-3.5 shrink-0 text-caption"
          aria-hidden="true"
        />
      ) : null}
    </>
  );
}

export function AccountControlSkeleton() {
  return (
    <div
      className="flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 not-min-[1025px]:w-auto not-min-[1025px]:p-1"
      aria-busy="true"
    >
      <Skeleton className="h-8 w-8 shrink-0 rounded-full" />
      <div className="min-w-0 flex-1 space-y-1.5 not-min-[1025px]:hidden">
        <Skeleton className="h-3.5 w-24" />
        <Skeleton className="h-3 w-32" />
      </div>
    </div>
  );
}

function AccountSettingsLink({
  displayName,
  email,
}: Omit<AccountControlProps, "canSignOut">) {
  const pathname = usePathname();
  const settingsActive =
    pathname === "/settings" || pathname.startsWith("/settings/");

  return (
    <Link
      href="/settings"
      aria-current={settingsActive ? "page" : undefined}
      aria-label={`${displayName}, Settings`}
      className={cn(
        "flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 transition-colors hover:bg-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/40 not-min-[1025px]:w-auto not-min-[1025px]:rounded-full not-min-[1025px]:p-1",
        settingsActive && "bg-accent-soft text-accent-text hover:bg-accent-soft",
      )}
    >
      <AccountChip displayName={displayName} email={email} />
    </Link>
  );
}

function AccountMenu({
  displayName,
  email,
  placement,
}: Omit<AccountControlProps, "canSignOut">) {
  const pathname = usePathname();
  const contextPlacement = useContext(AccountControlPlacementContext);
  const resolvedPlacement = placement ?? contextPlacement;
  const [isSigningOut, startSignOut] = useTransition();
  const settingsActive =
    pathname === "/settings" || pathname.startsWith("/settings/");

  function handleSignOut() {
    startSignOut(async () => {
      try {
        await signOutAction();
      } catch (error) {
        unstable_rethrow(error);
        toast.error("Could not sign out. Please try again.");
      }
    });
  }

  return (
    <div className="min-w-0">
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label={`${displayName}, account menu`}
          aria-busy={isSigningOut || undefined}
          aria-current={settingsActive ? "page" : undefined}
          isDisabled={isSigningOut}
          className={cn(
            "flex w-full justify-between gap-2.5 rounded-lg border-transparent bg-transparent px-2 py-1.5 text-left font-normal shadow-none hover:bg-subtle not-min-[1025px]:w-auto not-min-[1025px]:gap-1 not-min-[1025px]:rounded-full not-min-[1025px]:border-default not-min-[1025px]:bg-surface not-min-[1025px]:py-1 not-min-[1025px]:pl-1 not-min-[1025px]:pr-2",
            settingsActive &&
              "bg-accent-soft/70 hover:bg-accent-soft not-min-[1025px]:border-accent-primary/25 not-min-[1025px]:bg-accent-soft/70",
          )}
        >
          <AccountChip displayName={displayName} email={email} showCaret />
        </DropdownMenuTrigger>

        <DropdownMenuPopover
          placement={resolvedPlacement}
          className="min-w-52 max-w-[min(18rem,calc(100vw-2rem))]"
        >
          <div className="border-b border-default px-3 py-2">
            <p className="truncate text-sm font-medium text-primary">
              {displayName}
            </p>
            <p className="truncate text-xs text-muted">{email}</p>
          </div>
          <DropdownMenuContent aria-label="Account" className="pt-1">
            <DropdownMenuItem
              id="settings"
              href="/settings"
              icon={<Settings className="h-4 w-4" />}
              textValue="Settings"
            >
              Settings
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              id="sign-out"
              tone="danger"
              icon={<LogOut className="h-4 w-4" />}
              isDisabled={isSigningOut}
              textValue={isSigningOut ? "Signing out" : "Sign out"}
              onAction={handleSignOut}
            >
              {isSigningOut ? "Signing out…" : "Sign out"}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenuPopover>
      </DropdownMenu>
    </div>
  );
}

export function AccountControl({
  displayName,
  email,
  canSignOut,
  placement,
}: AccountControlProps) {
  if (!canSignOut) {
    return <AccountSettingsLink displayName={displayName} email={email} />;
  }

  return (
    <AccountMenu
      displayName={displayName}
      email={email}
      placement={placement}
    />
  );
}
