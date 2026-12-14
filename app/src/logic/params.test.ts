import { describe, expect, test, vi } from "vitest";
import { readSettings, sameOriginUrl } from "./params.ts";
import { BASEMAP_NAMES, DEFAULT_BASEMAP } from "../core/basemaps/names.ts";

const BASE = "https://cityofnewyork.github.io/nyc-map-kit/app/embed.html";
const ORIGIN = "https://cityofnewyork.github.io";

describe("readSettings", () => {
  test("defaults", () => {
    const s = readSettings("", BASE, ORIGIN);
    expect(s.data.href).toBe("https://cityofnewyork.github.io/nyc-map-kit/app/sites.geojson");
    expect(s.orgs?.href).toBe("https://cityofnewyork.github.io/nyc-map-kit/app/orgs.json");
    expect(s).toMatchObject({ list: "on", lang: null, title: null, site: null });
  });

  test("reads every parameter", () => {
    const s = readSettings("?list=off&lang=es&title=Henry&site=abc&data=one-site.geojson",
      BASE, ORIGIN);
    expect(s).toMatchObject({ list: "off", lang: "es", title: "Henry", site: "abc" });
    expect(s.data.pathname).toBe("/nyc-map-kit/app/one-site.geojson");
  });

  test("anything but list=off is on", () => {
    expect(readSettings("?list=no", BASE, ORIGIN).list).toBe("on");
  });

  test("basemap is OTI's NYC Basemap unless it names another basemap", () => {
    expect(readSettings("", BASE, ORIGIN).basemap).toBe("nyc");
    expect(readSettings("?basemap=protomaps", BASE, ORIGIN).basemap).toBe("protomaps");
    expect(readSettings("?basemap=nyc-original", BASE, ORIGIN).basemap).toBe("nyc-original");
    expect(readSettings("?basemap=constructor", BASE, ORIGIN).basemap).toBe("nyc");
    expect(readSettings("?basemap=https://evil.example/style.json", BASE, ORIGIN).basemap)
      .toBe("nyc");
  });

  test("the menus list the default basemap first", () => {
    expect(Object.keys(BASEMAP_NAMES)[0]).toBe(DEFAULT_BASEMAP);
  });
});

describe("sameOriginUrl", () => {
  test("refuses data from another origin and falls back", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const url = sameOriginUrl("https://evil.example/x.geojson", "sites.geojson", BASE, ORIGIN);
    expect(url.href).toBe("https://cityofnewyork.github.io/nyc-map-kit/app/sites.geojson");
    expect(warn).toHaveBeenCalledOnce();
    warn.mockRestore();
  });
});
