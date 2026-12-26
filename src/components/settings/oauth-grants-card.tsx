"use client";

import type { OAuthGrant } from "@supabase/supabase-js";
import { useEffect, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  DataTable,
  DataTableBody,
  DataTableCell,
  DataTableHead,
  DataTableHeader,
  DataTableRow,
} from "@/components/ui/data-table";
import { StatusBanner } from "@/components/ui/status-banner";

type OAuthGrantsCardProps = {
  initialEnabled: boolean;
  initialGrants: OAuthGrant[];
  initialNotice?: string;
};

type RevokeResponse = {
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
}: OAuthGrantsCardProps) {
  const [grants, setGrants] = useState<OAuthGrant[]>(initialGrants);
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
      const payload = (await response.json()) as RevokeResponse;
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

  return (
    <Card className="grid gap-4" data-testid="oauth-grants-card">
      <CardHeader>
        <div className="min-w-0 space-y-1">
          <div className="text-xs font-medium uppercase tracking-[0.06em] text-caption">MCP access</div>
          <CardTitle>Connected AI assistants</CardTitle>
          <CardDescription>
            Connect any MCP-compatible assistant (Cursor, Codex, Claude, VS Code) to read your
            monthly reports using your HomeBooks login — no manual API tokens required.
          </CardDescription>
        </div>
      </CardHeader>

      <div className="flex flex-wrap items-center gap-3">
        <code
          dir="ltr"
          className="min-w-0 break-all rounded-md border border-default bg-subtle px-3 py-2 text-sm text-primary"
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
          your assistant to sign in and approve read-only report access.
        </p>
      ) : (
        <DataTable ariaLabel="Connected AI assistants" minWidthClassName="min-w-[36rem]">
          <DataTableHeader>
            <tr>
              <DataTableHead className="text-start">Assistant</DataTableHead>
              <DataTableHead className="text-start">Connected</DataTableHead>
              <DataTableHead className="text-start">Access</DataTableHead>
              <DataTableHead className="text-end">Actions</DataTableHead>
            </tr>
          </DataTableHeader>
          <DataTableBody>
            {grants.map((grant) => (
              <DataTableRow key={grant.client.id}>
                <DataTableCell className="font-medium">
                  <span dir="auto">{grant.client.name || "MCP client"}</span>
                </DataTableCell>
                <DataTableCell className="whitespace-nowrap tabular-nums-lining">
                  {formatGrantedDate(grant.granted_at)}
                </DataTableCell>
                <DataTableCell>
                  <Badge tone="neutral">Read-only reports</Badge>
                </DataTableCell>
                <DataTableCell className="text-end">
                  <Button
                    size="sm"
                    variant="secondary"
                    loading={revokingClientId === grant.client.id}
                    disabled={revokingClientId !== null}
                    onClick={() => void handleRevoke(grant)}
                  >
                    {revokingClientId === grant.client.id ? "Revoking..." : "Revoke"}
                  </Button>
                </DataTableCell>
              </DataTableRow>
            ))}
          </DataTableBody>
        </DataTable>
      )}
    </Card>
  );
}
