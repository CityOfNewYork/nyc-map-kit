/**
 * filters.ts — which Food Help programs the reader has asked to see.
 *
 * A filter hides the same programs from the list and the map, and lives in the address bar
 * so a copied link carries it: ?type=FPK,SKK&now=1. No kinds named means every kind.
 */
import type { Site } from "../../logic/types.ts";
import { programKinds, programStatus } from "./programs.ts";

export interface Filters {
  /** The kinds to show, by code ("FPK"). Empty shows every kind. */
  types: string[];
  /** Only programs open at this minute; with kinds chosen, only those kinds' services. */
  openNow: boolean;
}

export const NO_FILTERS: Filters = { types: [], openNow: false };

export function filtersFromUrl(search: string): Filters {
  const params = new URLSearchParams(search);
  return {
    types: (params.get("type") || "").split(",").filter(Boolean),
    openNow: params.get("now") === "1",
  };
}

/** `url` with the filters written into it, and any filter not in use taken out. */
export function withFilters(url: URL, filters: Filters): URL {
  const out = new URL(url);
  const set = (key: string, value: string | null) => {
    if (value) out.searchParams.set(key, value);
    else out.searchParams.delete(key);
  };
  set("type", filters.types.join(",") || null);
  set("now", filters.openNow ? "1" : null);
  return out;
}

/** How many filters are in use, for the count on the Filters button. */
export function activeFilters(filters: Filters): number {
  return (filters.types.length ? 1 : 0) + Number(filters.openNow);
}

/** Whether a program passes the filters at `minute` past midnight on `day` (0 is Monday),
 *  New York time. */
export function passes(feature: Site, filters: Filters, day: number, minute: number): boolean {
  const { types, openNow } = filters;
  if (types.length && !programKinds(feature).some((kind) => types.includes(kind.code))) {
    return false;
  }
  return !openNow || programStatus(feature, day, minute, types)?.state === "open";
}
