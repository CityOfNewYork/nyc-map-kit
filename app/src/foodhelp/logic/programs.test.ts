import { afterEach, describe, expect, test, vi } from "vitest";
import {
  LAYER_QUERY, loadPrograms, programFromRecord, programKinds, programStatus, programsFromLayer,
} from "./programs.ts";
import type { Site } from "../../logic/types.ts";

/** A program as the layer gives it: a kosher pantry on Tuesday mornings and a soup kitchen
 *  on Tuesday afternoons. */
const record = {
  FID: 42,
  program: "BRONX FOOD PROGRAM",
  org_phone: "(718) 295-6800",
  distadd: "2345 University Ave, Bronx, New York, 10468",
  distboro: "BX",
  distzip: "10468",
  dist_location_info: " BASEMENT ENTRANCE",
  type_fp: "FPK",
  type_sk: "SK",
  fp_notes: "1st and 3rd Tuesdays",
  sk_notes: "",
  fp_tue: "open", fp_tue_open1: "09:00 AM", fp_tue_close1: "11:00 AM",
  sk_tue: "open", sk_tue_open1: "01:00 PM", sk_tue_close1: "03:00 PM",
};

const feature = (properties: Record<string, unknown>): Site => ({
  type: "Feature",
  geometry: { type: "Point", coordinates: [-73.9, 40.86] },
  properties: programFromRecord(properties),
});

describe("programFromRecord", () => {
  test("reads a program as the page shows it", () => {
    const p = programFromRecord(record);
    expect(p).toMatchObject({
      id: "42", org: "BRONX FOOD PROGRAM", org_id: "42",
      address: "2345 University Ave, Bronx 10468", borough: "Bronx",
      phone: "(718) 295-6800", fp: "FPK", sk: "SK", pin: "both",
      where: "BASEMENT ENTRANCE", fp_notes: "1st and 3rd Tuesdays",
    });
    expect(p.weeks.fp?.[1]).toEqual([[540, 660]]);
    expect(p.weeks.sk?.[1]).toEqual([[780, 900]]);
    expect("sk_notes" in p).toBe(false);
  });
  test("takes the street before the first comma, however the rest is written", () => {
    expect(programFromRecord({ ...record, distadd: "200 FOURTH AVENUE, BK 11217", distboro: "BK", distzip: 11217 }).address)
      .toBe("200 FOURTH AVENUE, Brooklyn 11217");
    expect(programFromRecord({ ...record, distadd: null, distboro: null, distzip: null }).address).toBe("");
  });
  test("pins a pantry, a kitchen, or neither", () => {
    expect(programFromRecord({ ...record, type_sk: null }).pin).toBe("pantry");
    expect(programFromRecord({ ...record, type_fp: "" }).pin).toBe("kitchen");
    expect("pin" in programFromRecord({ ...record, type_fp: null, type_sk: null })).toBe(false);
  });
});

describe("programKinds and programStatus", () => {
  const both = feature(record);
  test("names each kind, and a code it does not know by its service", () => {
    expect(programKinds(both).map((kind) => kind.label))
      .toEqual(["Food pantry – Kosher", "Soup kitchen"]);
    expect(programKinds(feature({ ...record, type_fp: "FPX" }))[0].label).toBe("Food pantry");
  });
  test("counts every service, or only those of the kinds asked for", () => {
    expect(programStatus(both, 1, 600)).toEqual({ state: "open", until: 660 });
    expect(programStatus(both, 1, 600, ["SK"])).toEqual({ state: "closed", opens: 780, inDays: 0 });
  });
  test("is null when the services asked for have no hours", () => {
    expect(programStatus(both, 1, 600, ["SKK"])).toBeNull();
  });
});

describe("loadPrograms", () => {
  afterEach(() => vi.unstubAllGlobals());
  const layer = { features: [
    { geometry: { type: "Point", coordinates: [-73.9, 40.86] }, properties: record },
    { geometry: null, properties: { ...record, FID: 43 } },
  ] };
  const answer = (body: unknown, ok = true) => {
    const fetch = vi.fn(async () => ({ ok, status: ok ? 200 : 500, json: async () => body }));
    vi.stubGlobal("fetch", fetch);
    return fetch;
  };

  test("queries the layer for the fields the page reads, and drops records without a point", async () => {
    const fetch = answer(layer);
    const data = await loadPrograms();
    expect(fetch).toHaveBeenCalledWith(LAYER_QUERY);
    const query = new URL(LAYER_QUERY).searchParams;
    expect(query.get("f")).toBe("geojson");
    expect(query.get("outFields")!.split(",")).toEqual(
      expect.arrayContaining(["FID", "program", "type_fp", "sk_sun_close3"]));
    expect(data.features.map((f) => f.properties.id)).toEqual(["42"]);
    expect(programsFromLayer({}).features).toEqual([]);
  });
  test("fails on an error the layer reports, a short answer, or an HTTP error", async () => {
    answer({ error: { details: ["Invalid field"] } });
    await expect(loadPrograms()).rejects.toThrow("Invalid field");
    answer({ error: { message: "Invalid token." } });
    await expect(loadPrograms()).rejects.toThrow("Invalid token.");
    answer({});
    await expect(loadPrograms()).rejects.toThrow("no features");
    answer({ ...layer, properties: { exceededTransferLimit: true } });
    await expect(loadPrograms()).rejects.toThrow("more programs");
    answer({}, false);
    await expect(loadPrograms()).rejects.toThrow("500");
  });
});
