export interface InstallGitHooksResult {
  status: "skipped" | "configured" | "forwarded" | "preserved-existing";
  reason?: string;
  hooksPath?: string;
  forwarderPath?: string;
}

export function installGitHooks(options?: {
  cwd?: string;
}): InstallGitHooksResult;
