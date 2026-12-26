import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

const projectRoot = path.resolve(import.meta.dirname, "../..");

export async function source(relativePath: string) {
  return readFile(path.join(projectRoot, relativePath), "utf8");
}

export async function directorySource(relativeDirectory: string): Promise<string> {
  const entries = await readdir(path.join(projectRoot, relativeDirectory), { withFileTypes: true });
  const sortedEntries = entries.sort((first, second) => first.name.localeCompare(second.name));
  const contents = await Promise.all(
    sortedEntries.map((entry) => {
      const relativePath = path.posix.join(relativeDirectory, entry.name);
      return entry.isDirectory() ? directorySource(relativePath) : source(relativePath);
    }),
  );
  return contents.join("\n");
}

export async function reviewComponentsSource() {
  const contents = await Promise.all([
    source("src/components/expenses/review-queue-client.tsx"),
    directorySource("src/components/expenses/review"),
  ]);
  return contents.join("\n");
}
