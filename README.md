# nyc-map-kit

Infrastructure and best practices to create delightful, accessible and very useful digital maps for New Yorkers.

It works on several priorities City maps share:

1. **Performance:** a map that draws quickly, even on a budget phone.
2. **Accessibility:** WCAG 2.2 AA, usable by keyboard and screen reader.
3. **Usability:** a modern UI, with search by address, neighborhood or ZIP code beside the list and the map.
4. **Reuse:** a new map from a config file and a data file, with every layer swappable.

The kit is a small, fast map that runs as static files: OTI's NYC Basemap, data from any source, City geocoding for search, and an interface in English and New York State's 12 most common other languages.

**Example maps**, published from `main` to GitHub Pages (prototypes only):

- [Public computer centers](https://cityofnewyork.github.io/nyc-map-kit/app/)
- [SNAP volunteer opportunities](https://cityofnewyork.github.io/nyc-map-kit/app/snap.html)
- [Wheelchair friendly restaurants](https://cityofnewyork.github.io/nyc-map-kit/app/wheelchair-friendly.html)
- [Warming centers](https://cityofnewyork.github.io/nyc-map-kit/app/warming.html)
- [Trick-or-Streets](https://cityofnewyork.github.io/nyc-map-kit/app/trick-or-streets.html)
- [The map embedded at several sizes](https://cityofnewyork.github.io/nyc-map-kit/app/examples.html), and [two basemaps side by side](https://cityofnewyork.github.io/nyc-map-kit/app/compare.html)

## Quick start

Needs Node.js 22 (see `.nvmrc`).

```sh
npm ci          # install
npm run dev     # local server that reloads on save: http://localhost:5173/
npm test        # unit tests
npm run lint
npm run build   # type-check, then build the static site into dist/
```

The default basemap, OTI's NYC Basemap, loads from ArcGIS Online, so a fresh clone draws the map straight away. The Protomaps alternative (`?basemap=protomaps`) reads `app/public/nyc.pmtiles`, which is too large for git (about 95 MB). To draw it locally, put the [pmtiles CLI](https://github.com/protomaps/go-pmtiles/releases) on your `PATH` and run `build/protomaps.sh` once (about five minutes); CI runs it before each deploy.

Pushing to `main` runs lint, the tests with coverage and the build, then publishes to GitHub Pages (`.github/workflows/pages.yml`).

## The maps here

The maps come in two kinds. Most are **one shared map page** (`src/main.tsx` and `src/ui/`) that each map points at its own files: the HTML page names a config and a data file on `<body>`. The warming and Trick-or-Streets maps are **full apps** with their own screens, built on the same map core and data logic.

| Map | Page | Code | Data |
| --- | --- | --- | --- |
| Public computer centers | `app/index.html` (copy: `computer-centers.html`) | shared page | `build/computer-centers.py` |
| SNAP volunteer opportunities | `app/snap.html` | shared page | `build/build.py` |
| Wheelchair friendly restaurants | `app/wheelchair-friendly.html` | shared page | `build/wheelchair-friendly.py` |
| Warming centers | `app/warming.html` | `src/warming/` | sample files in `app/public/warming/`; `?dataset=layer` reads an ArcGIS Online layer |
| Trick-or-Streets | `app/trick-or-streets.html` | `src/trick-or-streets/` | `build/trick-or-streets.py` |

Each map's files sit in its own folder under `app/public/`. The types they follow (config, point data) are in `app/src/logic/types.ts`; `app/public/config.json` explains every config field. A new page also needs a line in `vite.config.ts`.

## The stack, layer by layer

Each layer can be swapped without touching the others. The reasons behind each choice are written in the comments at the top of the files named here.

**Map engine.** [MapLibre GL JS](https://maplibre.org/): open source, vector tiles, every color and label styleable, no API key. `app/src/core/map-core.ts` wraps it as `createMap`, which knows points, clusters and selection and nothing outside its own container, so any page or framework can use it.

**Basemap.** OTI's NYC Basemap, the City's own, served from ArcGIS Online: nothing to host or refresh, and its street labels are in English. [Protomaps](https://protomaps.com/) is the self-hosted alternative (`?basemap=protomaps`): OpenStreetMap data cut to the city into one PMTiles file served beside the app (`build/protomaps.sh`), with no tile server or key, and street labels in the page's language. `app/src/core/basemap-style.ts` styles both alike; each is defined in `app/src/core/basemaps/`.

**Search.** Boroughs, neighborhoods and ZIP codes are answered instantly in the page, from `app/public/places.json` (built from City Planning and Health Department boundaries by `build/places.py`). Addresses, intersections and named places go to [NYC Geoclient](https://api-portal.nyc.gov), the City's geocoder on Geosupport. Code: `app/src/logic/places.ts`, `geocode.ts`, `app/src/ui/Search.tsx`.

**Data.** The map reads GeoJSON points in the shape `app/src/logic/types.ts` describes, so it works with any source that can produce them. Examples here: a dataset kept in the repo (`app/public/warming/sample-centers.geojson`); an ArcGIS feature layer, read at build time (`build/computer-centers.py`) or live in the browser (the warming map's `?dataset=layer`); and [NYC Open Data](https://opendata.cityofnewyork.us/) (`build/places.py`).

**Interface.** React and Vite, in TypeScript. Data rules are plain, unit-tested functions in `app/src/logic/`; components are in `app/src/ui/`. On a phone the list is a bottom sheet over the map; on a desktop it is a side panel. Colors and tap targets are set to WCAG 2.2 AA, with the reasoning in `app/src/style.css`.

**Translations.** English plus New York State's 12 most common other languages, with Chinese in both scripts. The translations are hard-coded here, in `app/src/i18n/<code>.json`, keyed by their English text; the language comes from `?lang=`, or from an embedding nyc.gov page's path (`app/src/logic/i18n.ts`). nyc.gov is translated through [Smartling](https://www.smartling.com/); this repo is not connected to it, so a team using the kit needs its own translation process.

**Analytics.** The map pages load a Google Tag Manager container, and `app/src/logic/analytics.ts` defines the events it receives. No event carries text a person typed or a full address. In a copy of this repo, replace `GTM_ID`, `GA_ID` and the snippet in each page with your own, or remove them.

**Hosting.** The build is static files with relative paths, so it runs at any address without a rebuild. This repo publishes to GitHub Pages; `deploy/` holds a container image (nginx), Kubernetes manifests and an Azure Pipelines definition, described in `deploy/README.md`.

## Make a new map

The wheelchair friendly restaurants map is the simplest one to copy.

1. **Data.** Copy `build/wheelchair-friendly.py` to `build/<map>.py`. Point it at your source and write `app/public/<map>/sites.geojson` in the shape `app/src/logic/types.ts` describes.
2. **Config.** Copy `app/public/wheelchair-friendly/config.json` to `app/public/<map>/config.json` and set the title, labels and the facts each card shows. `app/public/config.json` explains every field.
3. **Page.** Copy `app/wheelchair-friendly.html` to `app/<map>.html`. Point `data-config` and `data-data` on `<body>` at your files (an empty `data-orgs` means the map has no organizations file), and change the title.
4. **Build.** Add the page to `rolldownOptions.input` in `vite.config.ts`, run `npm run dev`, and open `http://localhost:5173/<map>.html`.

A map that needs screens of its own, beyond a list, card and filters, can start from `app/src/warming/` instead.

## Conventions

- Each change comes with tests for what it changes. Before pushing, run what CI runs: `npm run lint`, `npm run test:coverage` (the data logic has coverage minimums, set in `vite.config.ts`) and `npm run build`.
- Work that can happen before the page loads happens at build time, in `build/`, so the map stays fast.
- Comments explain why, at the top of each file. Commit messages and comments describe what the code does, for a reader who has only the repo.
- Keys stay out of git: `.env.local` is ignored.

## Search

Geoclient needs a subscription key from the [NYC API Portal](https://api-portal.nyc.gov). Copy `app/.env.example` to `app/.env.local` and put the key in `VITE_GEOCLIENT_KEY`. The key is compiled into the JavaScript, so anyone can read it from the published site. Without a key, the search box still finds boroughs, neighborhoods and ZIP codes, and says that is all it finds. The Pages build reads the key from the repository's Actions secret `VITE_GEOCLIENT_KEY`.

A search marks the place, frames it with the nearest sites, and orders the list nearest-first; no site is ever hidden.

## Attribution

Basemap: OTI's NYC Basemap (the default); or data © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, in tiles built by [Protomaps](https://protomaps.com/) (`?basemap=protomaps`). Map rendering by [MapLibre GL JS](https://maplibre.org/). Site locations geocoded by [NYC GeoSearch](https://geosearch.planninglabs.nyc/); search by NYC Geoclient. Neighborhood and borough boundaries from NYC Department of City Planning; ZIP code areas from NYC Department of Health and Mental Hygiene (MODZCTA), via NYC Open Data.
