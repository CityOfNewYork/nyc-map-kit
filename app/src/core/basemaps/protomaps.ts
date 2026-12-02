/**
 * protomaps.ts — OpenStreetMap from a Protomaps file the block hosts, in this block's look.
 *
 * Protomaps builds the planet from OpenStreetMap every day in its own tile schema, and
 * build/protomaps.sh cuts the map's area out of a build into one file, nyc.pmtiles,
 * served next to the app. The browser reads the tiles it needs out of that file by HTTP
 * range request (the `pmtiles://` protocol, registered in map-core.ts), so there is no
 * tile server to run. The fonts and icons the style draws its labels with sit beside it,
 * in protomaps/ (build/protomaps-assets.sh).
 *
 * The style is not fetched: @protomaps/basemaps writes it in code from a flavor, a table
 * of colours. This file sets that table to positron's colours and the block's palette,
 * then applies the few rules a colour cannot express, the same ones the other basemaps
 * get: cemeteries apart from parks, park names, the borough labels, place labels
 * balanced on the city, and the land outside the city greyed and its parks muted. Its own
 * rule: river lines only from street level, and no pools, fountains or basins.
 */
import { layers, namedFlavor } from "@protomaps/basemaps";
import type { Flavor } from "@protomaps/basemaps";
import type { ExpressionSpecification, LayerSpecification, StyleSpecification } from "maplibre-gl";
import {
  addBoroughLabels, addLandmarkLabels, addSubwayStations, and, CEMETERY_HEAD_START,
  dotCityLine, flatBuildings, nameExpression, NEIGHBOURHOOD_ZOOM, PARK_NAME_COLOR,
  PARK_NAME_ZOOM, POSITRON_BUILDING, POSITRON_LAND, OUTSIDE, POSITRON_ROADS, POSITRON_RUNWAY,
  OTI_CREDIT, reportUnmatched, SHIELD_ZOOM, warmTint,
} from "../basemap-style.ts";
import type { Palette } from "./index.ts";

/** The basemap file, next to the page. Written by build/protomaps.sh. */
const TILES = "nyc.pmtiles";
/** Protomaps' fonts and icons, next to the page. Written by build/protomaps-assets.sh. */
const ASSETS = "protomaps/";
/** Protomaps' icons, which the NYC basemap borrows for its highway shields. */
export const PROTOMAPS_SPRITE = `${ASSETS}sprites/v4/light`;
const SOURCE = "protomaps";

/** The basemap, with labels in `lang` where OpenStreetMap has that language. */
export async function loadProtomaps(lang: string, palette: Palette): Promise<StyleSpecification> {
  return protomapsStyle(lang, palette, document.baseURI);
}

/** The style itself, for the page at `pageUrl`, whose host serves the tiles, fonts and
 *  icons. Separate so it can be tested without a page. */
export function protomapsStyle(
  lang: string, palette: Palette, pageUrl: string,
): StyleSpecification {
  const tilesUrl = new URL(TILES, pageUrl).href;
  // MapLibre needs these absolute. The placeholders are added after new URL, which would
  // percent-encode their braces.
  const assetsUrl = new URL(ASSETS, pageUrl).href;
  const style: StyleSpecification = {
    version: 8,
    glyphs: `${assetsUrl}fonts/{fontstack}/{range}.pbf`,
    sprite: new URL(PROTOMAPS_SPRITE, pageUrl).href,
    sources: {
      [SOURCE]: {
        type: "vector",
        url: `pmtiles://${tilesUrl}`,
        attribution: `${OTI_CREDIT} | © `
          + '<a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      },
    },
    layers: layers(SOURCE, flavor(palette), { lang }),
  };
  parkland(style, palette);
  protomapsBuildings(style);
  positronRoads(style);
  placeLabels(style, lang);
  paleRoadsOutside(style);
  dotCityLine(style, style.layers.findIndex((l) => l.type === "symbol"));
  quietWater(style);
  quietAirports(style);
  // Outside the city the file holds only land, water, parks and roads
  // (build/protomaps-outside.py), so all that is left to do there is the grey and the
  // parks.
  return warmTint(muteParksOutside(greyOutsideCity(style)));
}

/** The outside's shape: in each tile outside the city or crossing its line, the tile with
 *  the city cut out (build/protomaps-outside.py). It comes with the land it covers, so
 *  the grey is never drawn on its own while the tiles load. */
const OUTSIDE_SHAPE = { source: SOURCE, "source-layer": "outside_city" } as const;

/** Grey the land outside the city, in place, directly under the water, so water outside
 *  the city keeps its colour. */
function greyOutsideCity(style: StyleSpecification): StyleSpecification {
  const at = style.layers.findIndex((l) => l.id === "water");
  if (at < 0) {
    reportUnmatched(style, { water: 0 });
    return style;
  }
  style.layers.splice(at, 0, {
    id: "outside_city", type: "fill", ...OUTSIDE_SHAPE,
    paint: { "fill-color": OUTSIDE.color, "fill-opacity": OUTSIDE.opacity },
  });
  return style;
}

/** River lines from this zoom, not Protomaps' z9: below it the rivers wide enough to
 *  matter are drawn as water, and the lines are every creek in the region. */
const RIVER_LINE_ZOOM = 12;
/** Water too small to draw: pools, fountains and retention basins. */
const SMALL_WATER = ["swimming_pool", "fountain", "basin"];

/** Draw river lines from RIVER_LINE_ZOOM, and no SMALL_WATER, in place. */
function quietWater(style: StyleSpecification) {
  for (const layer of style.layers) {
    if (layer.id === "water_river") layer.minzoom = RIVER_LINE_ZOOM;
    if (layer.id === "water" && layer.type === "fill") {
      layer.filter = and(layer.filter, ["!in", "kind", ...SMALL_WATER]);
    }
  }
}

/** The runways and taxiways: as lines along the roads, and as areas in the land use. */
const RUNWAY_LAYERS = ["roads_runway", "roads_taxiway", "landuse_runway"];

/**
 * Draw the airports as positron does, in place: the grounds in the land's colour, under
 * the runways and taxiways in POSITRON_RUNWAY's grey. OpenStreetMap maps the grass
 * between the runways as lawn, which this style draws as parkland, and the runways as
 * roads, so without this an airport reads as a park striped with highways.
 */
function quietAirports(style: StyleSpecification) {
  const earth = style.layers.find((l) => l.id === "earth");
  const at = style.layers.findIndex((l) => RUNWAY_LAYERS.includes(l.id));
  if (earth?.type !== "fill" || at < 0) return;
  style.layers.splice(at, 0, {
    id: "landuse_aerodrome", type: "fill", source: SOURCE, "source-layer": "landuse",
    filter: ["==", "kind", "aerodrome"], paint: { "fill-color": earth.paint?.["fill-color"] },
  });
  for (const layer of style.layers) {
    if (!RUNWAY_LAYERS.includes(layer.id)) continue;
    if (layer.type === "line") layer.paint = { ...layer.paint, "line-color": POSITRON_RUNWAY };
    if (layer.type === "fill") layer.paint = { ...layer.paint, "fill-color": POSITRON_RUNWAY };
  }
}

/**
 * Mute the parks outside the city to OUTSIDE.parks of their strength, in place, as
 * quietNycRegion mutes the NYC basemap's. The file marks the roads outside the city but
 * not the parks, so the land's colour is laid over the outside at the rest of that
 * strength: above the parks, cemeteries and other green, under the runways and the grey.
 * Its id has no "park" in it, or warmTint would paint it as one.
 */
function muteParksOutside(style: StyleSpecification): StyleSpecification {
  const earth = style.layers.find((l) => l.id === "earth");
  const at = style.layers.findIndex((l) => l.id === "landuse_runway");
  if (earth?.type !== "fill" || at < 0) return style;
  style.layers.splice(at, 0, {
    id: "outside_land", type: "fill", ...OUTSIDE_SHAPE,
    paint: { "fill-color": earth.paint?.["fill-color"], "fill-opacity": 1 - OUTSIDE.parks },
  });
  return style;
}

/** True for a road's part outside the city, as build/protomaps-outside.py marks it. */
const OUTSIDE_ROAD = ["==", ["get", "outside_city"], true] as ExpressionSpecification;

/**
 * Draw the roads outside the city pale and unnamed, in place, as the NYC basemap draws its
 * region roads: at OUTSIDE.streets of their opacity, with no street names, though the
 * highway shields stay. The file cuts every road at the city line and marks the part
 * outside `outside_city`, so this is a lookup on the feature, not a test of its shape.
 */
function paleRoadsOutside(style: StyleSpecification) {
  for (const layer of style.layers) {
    if (!("source-layer" in layer) || layer["source-layer"] !== "roads") continue;
    if (layer.type === "line") {
      const opacity = layer.paint?.["line-opacity"] ?? 1;
      if (typeof opacity !== "number") continue;
      layer.paint = { ...layer.paint,
        "line-opacity": ["case", OUTSIDE_ROAD, opacity * OUTSIDE.streets, opacity] };
    } else if (layer.type === "symbol" && layer.id.startsWith("roads_labels")) {
      layer.filter = and(layer.filter, ["!=", "outside_city", true]);
    }
  }
}

/**
 * Positron's colours, in Protomaps' terms. Points of interest are left out, as positron
 * leaves them out: the pins are the points on this map. The low-zoom land cover is left
 * out too; the map never shows it.
 */
function flavor(palette: Palette): Flavor {
  const land = POSITRON_LAND;
  const casing = POSITRON_ROADS.casing.color as string;
  const path = "rgb(234, 234, 234)";      // positron's paths, tunnels' fill
  const label = { halo: "#fff", place: "#000", subplace: "#333", road: "#666" };
  return {
    ...namedFlavor("light"),
    background: land, earth: land, water: palette.water,
    park_a: palette.park, park_b: palette.park, wood_a: palette.park, wood_b: palette.park,
    scrub_a: palette.park, scrub_b: palette.park,
    pier: land, runway: "#fff",
    buildings: POSITRON_BUILDING.fill,
    highway: "#fff", highway_casing_early: casing, highway_casing_late: casing,
    major: "#fff", major_casing_early: casing, major_casing_late: casing,
    link: "#fff", link_casing: casing,
    minor_b: "#fff", minor_casing: casing,
    minor_service: "#fff", minor_service_casing: casing, other: path,
    tunnel_highway: path, tunnel_major: path, tunnel_link: path, tunnel_minor: path,
    tunnel_other: path, tunnel_highway_casing: casing, tunnel_major_casing: casing,
    tunnel_link_casing: casing, tunnel_minor_casing: casing, tunnel_other_casing: casing,
    bridges_highway: "#fff", bridges_major: "#fff", bridges_link: "#fff", bridges_minor: "#fff",
    bridges_other: path, bridges_highway_casing: casing, bridges_major_casing: casing,
    bridges_link_casing: casing, bridges_minor_casing: casing, bridges_other_casing: casing,
    railway: "#dddddd", boundaries: "hsl(0, 0%, 70%)",
    city_label: label.place, city_label_halo: label.halo,
    subplace_label: label.subplace, subplace_label_halo: label.halo,
    state_label: label.subplace, state_label_halo: label.halo,
    ocean_label: "#495e91",
    roads_label_major: label.road, roads_label_major_halo: label.halo,
    roads_label_minor: label.road, roads_label_minor_halo: label.halo,
    address_label: label.road, address_label_halo: label.halo,
    pois: undefined, landcover: undefined,
  };
}

const layer = (style: StyleSpecification, id: string) =>
  style.layers.find((l) => l.id === id);

/** Land use that is green ground, drawn in the park colour. */
const GREEN_KINDS = ["national_park", "park", "protected_area", "nature_reserve", "forest",
  "golf_course", "wood", "scrub", "grassland", "grass"];

/** Land use positron gives no colour of its own. */
const UNCOLOURED_LAND_USE = ["landuse_hospital", "landuse_industrial", "landuse_school",
  "landuse_beach", "landuse_zoo", "landuse_aerodrome", "landuse_pedestrian"];

/**
 * Parks opaque at every zoom, as positron draws them, cemeteries apart from them, and
 * no other land use.
 *
 * Protomaps' park layer covers cemeteries, and military land, glaciers and sand in the
 * land colour. It fades in from z6 to z11, which at the opening zoom leaves the parks a
 * wash. It keeps only the green kinds here, in one colour: warmTint() skips park layers,
 * so a land colour inside this one would stay cool against the warmed ground. The
 * cemeteries go in a layer of their own, directly above, in the palette's greyer green.
 *
 * Schools, hospitals, industry, beaches, the zoo, airports and plazas are left out, as
 * positron leaves them out. Protomaps draws them above the parks, so in any colour they
 * cover the green inside them: a university campus covers MetroTech's Brooklyn Commons.
 */
function parkland(style: StyleSpecification, palette: Palette) {
  style.layers = style.layers.filter((l) => !UNCOLOURED_LAND_USE.includes(l.id));
  const at = style.layers.findIndex((l) => l.id === "landuse_park");
  const park = style.layers[at];
  if (park?.type !== "fill") return;
  park.filter = ["in", "kind", ...GREEN_KINDS];
  park.paint = { "fill-color": palette.park };
  style.layers.splice(at + 1, 0, {
    id: "landuse_cemetery", type: "fill", source: SOURCE, "source-layer": "landuse",
    filter: ["==", "kind", "cemetery"],
    paint: { "fill-color": palette.cemetery },
  });
  const green = layer(style, "landuse_urban_green");
  if (green?.type === "fill") green.paint = { "fill-color": palette.park };
}

/** Buildings opaque, with positron's outline, from the zoom flatBuildings sets. Protomaps
 *  draws them half-transparent, and from z13, where the tiles carry only some of the
 *  buildings, which draw as a sparse scatter. */
function protomapsBuildings(style: StyleSpecification) {
  const buildings = layer(style, "buildings");
  if (buildings?.type === "fill") flatBuildings(buildings);
}

/** Route networks that get a shield: Interstates and US routes, the two OTI's map
 *  shields. Protomaps shields every numbered road, state, county and parkway, which
 *  at z11–12 puts some thirty shields over the city and New Jersey. */
const SHIELD_NETWORKS = ["US:I", "US:US"];

/**
 * Streets in positron's widths and colours, as nycRoadsAsLines draws OTI's: side streets
 * one line that turns from grey to white at z14, major roads white on a pale casing.
 * Protomaps draws every street thinner, cased in grey, which reads as a different map at
 * street level. Highway shields wait until SHIELD_ZOOM, as positron's do, and only
 * Interstates and US routes get one.
 */
function positronRoads(style: StyleSpecification) {
  const drop = new Set(["roads_minor_casing", "roads_minor_service_casing",
    "roads_major_casing_late"]);
  style.layers = style.layers.filter((l) => !drop.has(l.id));
  for (const id of ["roads_minor", "roads_minor_service"]) {
    const minor = layer(style, id);
    if (minor?.type === "line") {
      minor.paint = { "line-color": POSITRON_ROADS.minor.color, "line-width": POSITRON_ROADS.minor.width };
    }
  }
  const major = layer(style, "roads_major");
  if (major?.type === "line") {
    major.paint = { "line-color": POSITRON_ROADS.major.color, "line-width": POSITRON_ROADS.major.width };
  }
  const casing = layer(style, "roads_major_casing_early");
  if (casing?.type === "line") {
    delete casing.maxzoom;
    casing.paint = { "line-color": POSITRON_ROADS.casing.color, "line-width": POSITRON_ROADS.casing.width };
  }
  const shields = layer(style, "roads_shields");
  if (shields?.type === "symbol") {
    shields.minzoom = SHIELD_ZOOM;
    shields.filter = and(shields.filter,
      ["in", ["get", "network"], ["literal", SHIELD_NETWORKS]]);
  }
}

/** The neighbourhood names OTI's basemap draws, written by build/neighborhoods.py. */
const NEIGHBOURHOODS = "neighborhoods.geojson";
/** Islands whose name repeats a borough's. */
const ISLANDS_NAMED_FOR_BOROUGHS = ["Manhattan", "Staten Island", "Manhattan Island"];
/** Points of interest named in the parks' green: parks, which include playgrounds in
 *  Protomaps, and cemeteries, such as Green-Wood. Community gardens, which Protomaps
 *  keeps apart as `garden`, are not named: in the Lower East Side they more than double
 *  the labels at z14. Each carries the zoom Protomaps would name it from, z15 for most
 *  parks; the big ones are named from it, and every one from PARK_NAME_ZOOM, as positron
 *  names parks, with cemeteries CEMETERY_HEAD_START sooner. */
const PARK_KINDS = ["park", "cemetery"];
/** Neighbourhood names, a point under a borough's name at the map's opening zoom on a
 *  desktop (see addBoroughLabels). Protomaps sizes places by population. */
const NEIGHBOURHOOD_SIZE = 14;
/** Positron names major roads from this zoom; Protomaps from z11. */
const POSITRON_ROAD_NAME_ZOOM = 12.2;

/**
 * The labels, balanced on the city as the other basemaps' are.
 *
 *   1. The islands named after boroughs, and "New York", are dropped. The block draws
 *      the boroughs itself, translated and anchored on open ground, until
 *      NEIGHBOURHOOD_ZOOM.
 *   2. No localities are named. Within the city OpenStreetMap files as localities New
 *      York itself, hamlets that are Todt Hill again or sections of Governors Island,
 *      and things that are not places to live, such as "Clinton Hill Historic District",
 *      an interchange and a rooftop farm. Outside the city nothing is named: the file
 *      holds no labels there but the highways' and the water's
 *      (build/protomaps-outside.py).
 *   3. Neighbourhoods are named from the names OTI's basemap draws (NEIGHBOURHOODS),
 *      not the tiles' own. OpenStreetMap leaves out neighbourhoods the City's maps
 *      name, Brooklyn Heights and Prospect Lefferts Gardens among them: its
 *      neighbourhoods that are mapped as areas never reach the tiles, which name only
 *      points. The layer keeps the tiles' layer's place and colours, at
 *      NEIGHBOURHOOD_SIZE in Noto Sans Italic, with positron's narrow collision margin.
 *      Protomaps pads neighbourhood names by up to 20 px, which at street level leaves
 *      no room for the park names below them. The names are English only, as the rest
 *      of the basemap's are.
 *   4. House numbers and one-way arrows are dropped, as positron and quietNycDetail leave
 *      them out.
 *   5. Parks and cemeteries are named in the green italic the other basemaps use for
 *      parks, above the street names and below the place names. Protomaps names more
 *      streets than positron, so below the street names, as the other basemaps put
 *      them, few park names find room.
 *   6. The Statue of Liberty and Ellis Island are named (addLandmarkLabels).
 *
 * Protomaps writes its filters in the legacy syntax, so the clauses added are legacy too.
 */
function placeLabels(style: StyleSpecification, lang: string) {
  const at = style.layers.findIndex((l) => l.id === "places_subplace");
  const subplace = style.layers[at];
  if (subplace?.type === "symbol") {
    const { "text-padding": _, "symbol-sort-key": __, ...layout } = subplace.layout ?? {};
    style.sources.neighbourhoods = { type: "geojson", data: NEIGHBOURHOODS };
    style.layers[at] = {
      id: subplace.id, type: "symbol", source: "neighbourhoods",
      minzoom: NEIGHBOURHOOD_ZOOM,
      layout: { ...layout, "text-field": ["get", "name"], "text-font": ["Noto Sans Italic"],
        "text-size": NEIGHBOURHOOD_SIZE, "text-max-width": 9 },
      paint: subplace.paint,
    };
  }
  const roadNames = layer(style, "roads_labels_major");
  if (roadNames) roadNames.minzoom = POSITRON_ROAD_NAME_ZOOM;
  style.layers = style.layers.filter((l) =>
    l.id !== "address_label" && l.id !== "roads_oneway" && l.id !== "places_locality");
  const islands = layer(style, "earth_label_islands");
  if (islands?.type === "symbol") {
    islands.filter = and(islands.filter, ["!in", "name", ...ISLANDS_NAMED_FOR_BOROUGHS]);
  }

  const parkNames: LayerSpecification = {
    id: "park_name", type: "symbol", source: SOURCE, "source-layer": "pois",
    filter: ["all", ["in", ["get", "kind"], ["literal", PARK_KINDS]],
      [">=", ["zoom"], ["min", ["-", ["get", "min_zoom"],
        ["case", ["==", ["get", "kind"], "cemetery"], CEMETERY_HEAD_START, 0]], PARK_NAME_ZOOM]]],
    layout: {
      "text-field": nameExpression(lang),
      "text-font": ["Noto Sans Italic"],
      "text-size": 12,
      "text-max-width": 7,
    },
    paint: {
      "text-color": PARK_NAME_COLOR,
      "text-halo-color": "rgba(255, 255, 255, 0.8)",
      "text-halo-width": 1,
    },
  };
  const roads = style.layers.findIndex((l) => l.id === "roads_labels_major");
  style.layers.splice(roads < 0 ? style.layers.length : roads + 1, 0, parkNames);

  addSubwayStations(style);
  addLandmarkLabels(style, lang);
  addBoroughLabels(style, lang, NEIGHBOURHOOD_ZOOM);
}
