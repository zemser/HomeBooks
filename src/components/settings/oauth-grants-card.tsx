"use client";

import type { OAuthGrant } from "@supabase/supabase-js";
import { useEffect, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/checkbox";
import { StatusBanner } from "@/components/ui/status-banner";

type OAuthGrantsCardProps = {
  initialEnabled: boolean;
  initialGrants: OAuthGrant[];
  initialNotice?: string;
  initialWriteEnabledClientIds: string[];
};

type GrantChangeResponse = {
  ok?: boolean;
  error?: string;
};

function formatGrantedDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}

export function OAuthGrantsCard({
  initialEnabled,
  initialGrants,
  initialNotice,
  initialWriteEnabledClientIds,
}: OAuthGrantsCardProps) {
  const [grants, setGrants] = useState<OAuthGrant[]>(initialGrants);
  const [writeEnabledClientIds, setWriteEnabledClientIds] = useState(
    () => new Set(initialWriteEnabledClientIds),
  );
  const [updatingClientId, setUpdatingClientId] = useState<string | null>(null);
  const [mcpUrl, setMcpUrl] = useState("/api/mcp");
  const [copied, setCopied] = useState(false);
  const [revokingClientId, setRevokingClientId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    setMcpUrl(`${window.location.origin}/api/mcp`);
  }, []);

  async function handleCopyUrl() {
    setError(null);
    try {
      await navigator.clipboard.writeText(mcpUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Could not copy the MCP URL to your clipboard.");
    }
  }

  async function handleRevoke(grant: OAuthGrant) {
    if (revokingClientId !== null) return;

    setError(null);
    setMessage(null);
    setRevokingClientId(grant.client.id);

    try {
      const response = await fetch("/api/oauth/grants", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clientId: grant.client.id }),
      });
      const payload = (await response.json()) as GrantChangeResponse;
      if (!response.ok) {
        throw new Error(payload.error ?? "Could not revoke access.");
      }
      setGrants((current) => current.filter((item) => item.client.id !== grant.client.id));
      setMessage(`Revoked access for ${grant.client.name || "connected assistant"}.`);
    } catch (revokeError) {
      setError(
        revokeError instanceof Error ? revokeError.message : "Could not revoke access.",
      );
    } finally {
      setRevokingClientId(null);
    }
  }

  async function handleWriteAccessChange(grant: OAuthGrant, enabled: boolean) {
    if (updatingClientId !== null) return;

    const clientName = grant.client.name || "connected assistant";
    setError(null);
    setMessage(null);
    setUpdatingClientId(grant.client.id);

    try {
      const response = await fetch("/api/oauth/grants", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clientId: grant.client.id, enabled }),
      });
      const payload = (await response.json()) as GrantChangeResponse;
      if (!response.ok) {
        throw new Error(payload.error ?? "Could not change access.");
      }
      setWriteEnabledClientIds((current) => {
        const next = new Set(current);
        if (enabled) next.add(grant.client.id);
        else next.delete(grant.client.id);
        return next;
      });
      setMessage(
        enabled
          ? `${clientName} can now add manual entries.`
          : `${clientName} can no longer add manual entries.`,
      );
    } catch (changeError) {
      setError(changeError instanceof Error ? changeError.message : "Could not change access.");
    } finally {
      setUpdatingClientId(null);
    }
  }

  return (
    <Card className="grid gap-4" data-testid="oauth-grants-card">
      <CardHeader>
        <div className="min-w-0 space-y-1">
          <div className="text-xs font-medium uppercase tracking-[0.06em] text-caption">MCP access</div>
          <CardTitle>Connected AI assistants</CardTitle>
          <CardDescription>
            Connect any MCP-compatible assistant (Cursor, Codex, Claude, VS Code) to read your
            household data using your HomeBooks login — no manual API tokens required.
          </CardDescription>
        </div>
      </CardHeader>

      <div className="grid justify-items-start gap-3 sm:flex sm:flex-wrap sm:items-center">
        <code
          dir="ltr"
          className="min-w-0 max-w-full break-all rounded-md border border-default bg-subtle px-3 py-2 text-sm text-primary"
        >
          {mcpUrl}
        </code>
        <Button variant="secondary" onClick={() => void handleCopyUrl()}>
          {copied ? "Copied" : "Copy MCP URL"}
        </Button>
      </div>

      {error ? <StatusBanner tone="negative">{error}</StatusBanner> : null}

      {message ? <StatusBanner tone="positive">{message}</StatusBanner> : null}

      {!initialEnabled && initialNotice ? (
        <StatusBanner tone="info" role="note">{initialNotice}</StatusBanner>
      ) : grants.length === 0 ? (
        <p className="text-sm text-muted">
          No AI assistants are currently authorized for your account. Add the MCP URL above in
          your assistant to sign in and approve read access.
        </p>
      ) : (
        <ul aria-label="Connected AI assistants" className="grid gap-3">
          {grants.map((grant) => {
            const clientName = grant.client.name || "MCP client";
            const canWrite = writeEnabledClientIds.has(grant.client.id);
            return (
              <li key={grant.client.id} className="grid gap-3 rounded-xl border border-default p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <p className="font-medium text-primary">
                      <span dir="auto">{clientName}</span>
                    </p>
                    <p className="text-xs text-muted">
                      Connected{" "}
                      <span className="tabular-nums-lining">{formatGrantedDate(grant.granted_at)}</span>
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={canWrite ? "brand" : "neutral"}>
                      {canWrite ? "Reads and adds manual entries" : "Read only"}
                    </Badge>
                    <Button
                      size="sm"
                      variant="secondary"
                      loading={revokingClientId === grant.client.id}
                      disabled={revokingClientId !== null || updatingClientId !== null}
                      onClick={() => void handleRevoke(grant)}
                    >
                      {revokingClientId === grant.client.id ? "Revoking..." : "Revoke"}
                    </Button>
                  </div>
                </div>
                <Switch
                  isSelected={canWrite}
                  isDisabled={updatingClientId !== null || revokingClientId !== null}
                  onChange={(enabled) => void handleWriteAccessChange(grant, enabled)}
                  description="Lets this assistant add one-time manual entries. It can never edit, delete, or move money."
                >
                  Can add manual entries
                  <span className="sr-only"> for {clientName}</span>
                </Switch>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
