import type { FilterValues } from "./types";

export function countActiveFilterValues(values: FilterValues): number {
  return Object.keys(values).filter((k) => {
    const v = values[k];
    if (v === undefined || v === "" || v === null || v === "all") return false;
    if (typeof v === "boolean") return v;
    if (Array.isArray(v)) return v.length > 0;
    if (typeof v === "object" && v !== null) {
      const hasRangeNum =
        (v.min !== undefined && v.min !== "") ||
        (v.max !== undefined && v.max !== "");
      const hasDateRange = Boolean(v.from) || Boolean(v.to);
      return hasRangeNum || hasDateRange;
    }
    return true;
  }).length;
}
