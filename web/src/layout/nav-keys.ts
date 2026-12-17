import type { ModuleNavEntry } from "@platform/web-sdk";

export interface KeyedNavEntry {
  entry: ModuleNavEntry;
  key: string;
  hasPrevious: boolean;
}

/**
 * Computes deterministic React keys for module navigation entries without using array indices directly in JSX.
 */
export function keyNavEntries(nav: ModuleNavEntry[]): KeyedNavEntry[] {
  const counts = new Map<string, number>();
  return nav.map((entry, idx) => {
    const next = nav[idx + 1];
    const nextKey =
      next && next.type !== "separator" ? (next.to ?? next.label) : undefined;
    const base =
      entry.type === "separator"
        ? `sep-${nextKey ?? "end"}`
        : (entry.to ?? entry.label ?? "nav-item");
    const count = (counts.get(base) ?? 0) + 1;
    counts.set(base, count);
    return {
      entry,
      key: count === 1 ? base : `${base}#${count}`,
      hasPrevious: idx > 0,
    };
  });
}
