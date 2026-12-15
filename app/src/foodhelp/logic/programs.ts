/**
 * programs.ts — Food Help NYC's food pantries and soup kitchens, read from the public
 * ArcGIS layer that finder.nyc.gov/foodhelp reads, the same way: the browser queries it as
 * GeoJSON each time the page loads, so the map is as current as the City's own.
 *
 * A program runs a food pantry, a soup kitchen or both. Each service has a kind ("FPK", a
 * kosher food pantry) and a week of hours of its own (see hours.ts).
 */
import type { PinCategories, PinStyle } from "../../core/map-core.ts";
import { PIN_STOCK } from "../../core/pins.ts";
import type { Config, Site, SiteCollection, SiteProperties } from "../../logic/types.ts";
import { DAYS, statusAt, weekFromRecord } from "./hours.ts";
import type { OpenStatus, Week } from "./hours.ts";

/** "Food_Help_Programs_PROD_view" in NYCMaps, NYC's ArcGIS Online organization. */
const LAYER = "https://services6.arcgis.com/yG5s3afENB5iO9fj/arcgis/rest/services/"
  + "Food_Help_Programs_PROD_view/FeatureServer/0";

/** The two services: food pantry and soup kitchen, by the prefix of their fields. */
export const SERVICES = ["fp", "sk"] as const;
export type Service = typeof SERVICES[number];

export const SERVICE_LABELS: Record<Service, string> = {
  fp: "Food pantry",
  sk: "Soup kitchen",
};

/** Each kind, by its code in `type_fp` or `type_sk`, in the order Food Help NYC's filters
 *  list them, with its service. */
export const KINDS = new Map<string, { label: string; service: Service }>([
  ["FP", { label: "Food pantry", service: "fp" }],
  ["FPH", { label: "Food pantry – Halal", service: "fp" }],
  ["FPHA", { label: "Food pantry – HIV customers", service: "fp" }],
  ["FPK", { label: "Food pantry – Kosher", service: "fp" }],
  ["FPM", { label: "Food pantry – Mobile", service: "fp" }],
  ["SK", { label: "Soup kitchen", service: "sk" }],
  ["SKK", { label: "Soup kitchen – Kosher", service: "sk" }],
  ["SKM", { label: "Soup kitchen – Mobile", service: "sk" }],
]);

/** The fields the page reads; the layer has some 130. */
const FIELDS = [
  "FID", "program", "org_phone", "distadd", "distboro", "distzip", "dist_location_info",
  "type_fp", "type_sk", "fp_notes", "sk_notes",
  ...SERVICES.flatMap((service) => DAYS.flatMap((day) => [
    `${service}_${day}`,
    ...[1, 2, 3].flatMap((i) => [`${service}_${day}_open${i}`, `${service}_${day}_close${i}`]),
  ])),
];

/** The query for every program, as GeoJSON. */
export const LAYER_QUERY = `${LAYER}/query?${new URLSearchParams({
  where: "1=1",
  outFields: FIELDS.join(","),
  f: "geojson",
})}`;

const BOROUGHS: Record<string, string> = {
  BK: "Brooklyn", BX: "Bronx", NY: "Manhattan", QN: "Queens", SI: "Staten Island",
};

/** What a program's pin shows: a pantry, a kitchen, or both at one place. */
export type PinKind = "pantry" | "kitchen" | "both";

/** The fields of a program the app reads, beyond a site's. */
export interface ProgramDetails {
  /** The food pantry's kind, such as "FPK"; absent when it runs none. */
  fp?: string;
  /** The soup kitchen's kind, such as "SK"; absent when it runs none. */
  sk?: string;
  pin?: PinKind;
  /** Each service's week of hours, when it has hours that can be read. */
  weeks: Partial<Record<Service, Week>>;
  /** Where inside the building to go: "2ND FLOOR". */
  where?: string;
  fp_notes?: string;
  sk_notes?: string;
}
type ProgramProperties = SiteProperties & ProgramDetails;

/**
 * The pins, by `pin`: green for a food pantry, burnt orange for a soup kitchen, purple for
 * a place with both, each with a mark from the kit's stock (core/pins.ts) so the colour is
 * not the only sign. Each clears 3:1 against the basemap's land. An interim choice until
 * the designers set Food Help's own.
 */
export const PINS: Record<PinKind, PinStyle> = {
  pantry: { color: "#2e7d55", glyph: PIN_STOCK[1].glyph, fill: true },
  kitchen: { color: "#c2410c", glyph: PIN_STOCK[0].glyph, fill: true },
  both: { color: "#6460a6", glyph: PIN_STOCK[4].glyph, fill: true },
};

export const PROGRAM_PINS: PinCategories = { field: "pin", values: PINS };

/** The site's own mark, before its name in the top bar. */
export const SITE_MARK = PINS.pantry;

/** What a program's card shows, as the block's config.json would say it (see Card in ui/).
 *  Its kinds, status and hours are worked out from its own fields (ProgramCard). */
export const PROGRAM_CONFIG: Config = {
  featureType: "pin",
  actions: [{ key: "phone", source: "site", label: "Call", as: "tel" }],
  card: [
    { key: "where", source: "site", label: "How to get in" },
    // Notes on when each service runs, such as "1st and 3rd Tuesdays", under its name.
    { key: "fp_notes", source: "site", label: "Food pantry" },
    { key: "sk_notes", source: "site", label: "Soup kitchen" },
  ],
};

type LayerRecord = Record<string, unknown>;

/** A field's text, trimmed, or undefined when it has none. */
function text(value: unknown): string | undefined {
  const s = typeof value === "string" || typeof value === "number" ? String(value).trim() : "";
  return s || undefined;
}

/** A layer record as a program. Its address is one line, "2345 University Ave, Bronx
 *  10468": the street as the layer gives it (the part before the first comma; the rest is
 *  written many ways), then the borough and ZIP code from their own fields. */
export function programFromRecord(record: LayerRecord): ProgramProperties {
  const id = String(record.FID);
  const street = text(String(record.distadd ?? "").split(",")[0]);
  const borough = BOROUGHS[String(record.distboro)];
  const place = [borough, text(record.distzip)].filter(Boolean).join(" ");
  const fp = text(record.type_fp);
  const sk = text(record.type_sk);
  const weeks: Partial<Record<Service, Week>> = {};
  for (const service of SERVICES) {
    const week = weekFromRecord(record, service);
    if (week) weeks[service] = week;
  }
  const properties: ProgramProperties = {
    id,
    org: text(record.program) ?? "",
    org_id: id,
    address: [street, place].filter(Boolean).join(", "),
    borough,
    phone: text(record.org_phone),
    fp,
    sk,
    pin: fp && sk ? "both" : fp ? "pantry" : sk ? "kitchen" : undefined,
    weeks,
    where: text(record.dist_location_info),
    fp_notes: text(record.fp_notes),
    sk_notes: text(record.sk_notes),
  };
  for (const key of Object.keys(properties) as (keyof ProgramProperties)[]) {
    if (properties[key] === undefined) delete properties[key];
  }
  return properties;
}

interface LayerResponse {
  features?: { geometry: Site["geometry"] | null; properties: LayerRecord }[];
  properties?: { exceededTransferLimit?: boolean };
  error?: { message?: string; details?: string[] };
}

/** The layer's records as programs. Records without a point are left out. */
export function programsFromLayer(data: LayerResponse): SiteCollection {
  const features: Site[] = [];
  for (const { geometry, properties } of data.features ?? []) {
    if (geometry) features.push({ type: "Feature", geometry, properties: programFromRecord(properties) });
  }
  return { type: "FeatureCollection", features };
}

/** Every program in the layer. Throws when the layer can't answer in full: ArcGIS reports
 *  most errors with a 200 status, and cuts a long answer short without failing. */
export async function loadPrograms(): Promise<SiteCollection> {
  const resp = await fetch(LAYER_QUERY);
  if (!resp.ok) throw new Error(`The layer returned ${resp.status}`);
  const data = await resp.json() as LayerResponse;
  if (data.error || !Array.isArray(data.features)) {
    throw new Error(`The layer returned an error: ${data.error?.details?.join("; ") || data.error?.message || "no features"}`);
  }
  if (data.properties?.exceededTransferLimit) {
    throw new Error("The layer has more programs than one query returns");
  }
  return programsFromLayer(data);
}

/** A program's own fields. */
export function programDetails(feature: Site): ProgramDetails {
  return feature.properties as ProgramProperties;
}

/** A program's kinds, food pantry first: each with its code and service. A code not
 *  listed in KINDS is shown under its service's name. */
export function programKinds(feature: Site): { code: string; label: string; service: Service }[] {
  const p = programDetails(feature);
  return SERVICES.flatMap((service) => {
    const code = p[service];
    if (!code) return [];
    return [{ code, service, label: KINDS.get(code)?.label ?? SERVICE_LABELS[service] }];
  });
}

/** Where a program stands at `minute` past midnight on `day` (0 is Monday), New York
 *  time. With `types`, only the services of those kinds count, so a soup kitchen filter
 *  asks whether the soup kitchen is open. Null when none of them has hours. */
export function programStatus(
  feature: Site, day: number, minute: number, types: string[] = [],
): OpenStatus | null {
  const { weeks } = programDetails(feature);
  const services = programKinds(feature)
    .filter((kind) => !types.length || types.includes(kind.code))
    .map((kind) => kind.service);
  const chosen = services.map((service) => weeks[service]).filter((week) => week !== undefined);
  return chosen.length ? statusAt(chosen, day, minute) : null;
}
