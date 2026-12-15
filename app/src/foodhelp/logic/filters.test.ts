import { describe, expect, test } from "vitest";
import type { Site } from "../../logic/types.ts";
import { NO_FILTERS, activeFilters, filtersFromUrl, passes, withFilters } from "./filters.ts";
import type { Filters } from "./filters.ts";
import { programFromRecord } from "./programs.ts";

/** A kosher pantry on Tuesday mornings that also runs a soup kitchen on Tuesday afternoons. */
const program: Site = {
  type: "Feature",
  geometry: { type: "Point", coordinates: [-73.9, 40.86] },
  properties: programFromRecord({
    FID: 1, program: "P", type_fp: "FPK", type_sk: "SK",
    fp_tue: "open", fp_tue_open1: "09:00 AM", fp_tue_close1: "11:00 AM",
    sk_tue: "open", sk_tue_open1: "01:00 PM", sk_tue_close1: "03:00 PM",
  }),
};
const TUESDAY = 1;

describe("filters in the address", () => {
  test("reads every filter, and nothing as no filters", () => {
    expect(filtersFromUrl("?type=FPK,SK&now=1")).toEqual({ types: ["FPK", "SK"], openNow: true });
    expect(filtersFromUrl("?now=true&type=")).toEqual(NO_FILTERS);
  });
  test("writes the filters in use, takes out the rest, and reads back the same", () => {
    const url = new URL("https://example.org/foodhelp.html?lang=es&type=SK");
    expect(withFilters(url, { ...NO_FILTERS, openNow: true }).search).toBe("?lang=es&now=1");
    const filters: Filters = { types: ["FPK"], openNow: true };
    expect(filtersFromUrl(withFilters(url, filters).search)).toEqual(filters);
  });
  test("counts the filters in use", () => {
    expect(activeFilters(NO_FILTERS)).toBe(0);
    expect(activeFilters({ types: ["FP", "SK"], openNow: true })).toBe(2);
  });
});

describe("passes", () => {
  test("keeps a program with any of the kinds chosen", () => {
    expect(passes(program, NO_FILTERS, TUESDAY, 600)).toBe(true);
    expect(passes(program, { ...NO_FILTERS, types: ["SK"] }, TUESDAY, 600)).toBe(true);
    expect(passes(program, { ...NO_FILTERS, types: ["FPH"] }, TUESDAY, 600)).toBe(false);
  });
  test("open now asks only after the services of the kinds chosen", () => {
    const openNow = { ...NO_FILTERS, openNow: true };
    expect(passes(program, openNow, TUESDAY, 600)).toBe(true);
    expect(passes(program, { ...openNow, types: ["SK"] }, TUESDAY, 600)).toBe(false);
    expect(passes(program, { ...openNow, types: ["SK"] }, TUESDAY, 800)).toBe(true);
    expect(passes(program, openNow, TUESDAY + 1, 600)).toBe(false);
  });
});
