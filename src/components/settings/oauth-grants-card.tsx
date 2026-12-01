"use client";

import type { OAuthGrant } from "@supabase/supabase-js";
import { useEffect, useState } from "react";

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
    <article className="card stack" data-testid="oauth-grants-card">
      <div className="section-header">
        <div>
          <span className="eyebrow">MCP access</span>
          <h2>Connected AI assistants</h2>
          <p className="muted-text">
            Connect any MCP-compatible assistant (Cursor, Codex, Claude, VS Code) to read your
            monthly reports using your HomeBooks login — no manual API tokens required.
          </p>
        </div>
      </div>

      <div className="action-row" style={{ alignItems: "center", flexWrap: "wrap" }}>
        <code
          style={{
            padding: "0.45rem 0.7rem",
            borderRadius: "var(--radius-sm, 8px)",
            background: "var(--surface-subtle, rgba(0, 0, 0, 0.04))",
            fontSize: "0.875rem",
            wordBreak: "break-all",
          }}
        >
          {mcpUrl}
        </code>
        <button className="button button-secondary" onClick={() => void handleCopyUrl()} type="button">
          {copied ? "Copied" : "Copy MCP URL"}
        </button>
      </div>

      {error ? (
        <p className="status error" role="alert">
          {error}
        </p>
      ) : null}

      {message ? (
        <p className="status success" role="status">
          {message}
        </p>
      ) : null}

      {!initialEnabled && initialNotice ? (
        <p className="status neutral">{initialNotice}</p>
      ) : grants.length === 0 ? (
        <p className="muted-text">
          No AI assistants are currently authorized for your account. Add the MCP URL above in
          your assistant to sign in and approve read-only report access.
        </p>
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Assistant</th>
                <th>Connected</th>
                <th>Access</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {grants.map((grant) => (
                <tr key={grant.client.id}>
                  <td>
                    <strong>{grant.client.name || "MCP client"}</strong>
                  </td>
                  <td>{formatGrantedDate(grant.granted_at)}</td>
                  <td>
                    <span className="badge badge-neutral">Read-only reports</span>
                  </td>
                  <td>
                    <button
                      className="button button-secondary"
                      disabled={revokingClientId === grant.client.id}
                      onClick={() => void handleRevoke(grant)}
                      type="button"
                    >
                      {revokingClientId === grant.client.id ? "Revoking..." : "Revoke"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </article>
  );
}
