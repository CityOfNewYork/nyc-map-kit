/**
 * names.ts — the basemaps the block can draw, by id and display name.
 *
 * No map code, so the URL parser and the pages' basemap menus can list the basemaps
 * without loading MapLibre. index.ts says how each one is drawn.
 */

/** In the order the menus list them, the default first. */
export const BASEMAP_NAMES = {
  nyc: "OTI NYC Basemap, our palette",
  protomaps: "Protomaps, self-hosted",
  "nyc-original": "OTI NYC Basemap, its own colours",
} as const;

export type BasemapId = keyof typeof BASEMAP_NAMES;

/** OTI's NYC Basemap: the City's own basemap, served from ArcGIS Online, so a page draws
 *  it with nothing to host. Protomaps (`?basemap=protomaps`) is the self-hosted
 *  alternative, with street labels in the page's language; it needs
 *  app/public/nyc.pmtiles, which build/protomaps.sh cuts. */
export const DEFAULT_BASEMAP: BasemapId = "nyc";

/** The basemap a `?basemap=` value names, or the default for anything else. */
export function basemapId(value: string | null): BasemapId {
  return value && Object.hasOwn(BASEMAP_NAMES, value) ? value as BasemapId : DEFAULT_BASEMAP;
}
