export function resolveLocalTargets(targets: { baseUrl: string; databaseUrl: string }): {
  baseUrl: URL;
  databaseUrl: string;
};

export function assertServerUsesLocalDatabase(
  owner: { id: string },
  databaseUrl: string,
  memberExists?: (databaseUrl: string, memberId: string) => Promise<boolean>,
): Promise<void>;

export interface SeedMonths {
  months: Record<"stale" | "prev" | "anchor" | "next", Date>;
  english: string;
  hebrew: string;
  label: string;
}

export function resolveSeedMonths(runDate?: Date): SeedMonths;

export function renderFixtureDates(template: string, seedMonths: SeedMonths): string;
