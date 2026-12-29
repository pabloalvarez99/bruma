# Data

No third-party measurements, elevation rasters, or map extracts are stored in this repository. All automated tests in `crates/` and `web/` run on synthetic or analytical inputs.

External files used for local validation or local previews live outside the repository in `~/.cache/bruma/`. Any dataset whose redistribution terms are missing or unclear is kept local and never committed or published to static builds.

## Sources used by scripts on `main`

### 1. SINCA — Sistema de Información Nacional de Calidad del Aire

- **Origin:** Ministerio del Medio Ambiente (MMA), Chile — <https://sinca.mma.gob.cl/> (official daily forecasts and health advisories: <https://airechile.mma.gob.cl/>).
- **Used in:** `web/scripts/build_episode.py` reads cached hourly $\text{PM}_{2.5}$ CSV files for three stations in Temuco and Padre Las Casas (`901` Las Encinas, `902` Padre Las Casas II, `905` Ñielol) when building a local episode directory.
- **Checked:** 2026-12-28.
- **Licence:** No open licence is published on the portal. Pages carry an *"all rights reserved"* footer and mark recent records as preliminary (*datos preliminares*) alongside validated columns.
- **Redistribution:** **Not redistributed.** Station series from SINCA are neither committed to this repository nor uploaded to public static hosting unless explicit written permission is granted by the Ministry of the Environment. When an episode directory is absent, the web page states that redistribution permission is pending and links to <https://airechile.mma.gob.cl/>.
- **Known caveats (verified 2026-12-28):**
  - Whether SINCA hourly timestamps mark the start or the end of each averaging hour has not yet been confirmed against official documentation.
  - In SINCA's map-overview JSON endpoint (`index.php/json/listadomapa2k19/`), `rows[].c[1].v` is a chart-plotting index rather than a concentration in $\mu\text{g/m}^3$ (the human-readable concentration appears inside the tooltip string `c[3].v`). `web/scripts/build_episode.py` reads per-station CSV exports instead, prioritizing validated over preliminary columns.

### 2. Copernicus DEM — GLO-30

- **Origin:** European Union Copernicus programme, hosted on AWS Open Data — <https://registry.opendata.aws/copernicus-dem/> (public S3 bucket, no API key; Temuco and Padre Las Casas lie inside tile `Copernicus_DSM_COG_10_S39_00_W073_00_DEM.tif`).
- **Used in:** `web/scripts/build_episode.py` area-averages elevation cells into `terrain.bin` (`int16` little-endian metres above sea level) for local previews.
- **Checked:** 2026-12-28.
- **Licence:** [Copernicus WorldDEM-30 Licence](https://documentation.dataspace.copernicus.eu/APIs/SentinelHub/Data/DEM/resources/license/License-COPDEM-30.pdf).
- **Redistribution:** **Allowed** (free access, adaptation, and redistribution of derived elevation grids), **provided** both notices required by Article 6 accompany any published output:

> produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved

> The organisations in charge of the Copernicus programme by law or by delegation do not incur any liability for any use of the Copernicus WorldDEM-30

- **Known caveats:** GLO-30 is a digital surface model (DSM); cell heights include building roofs and tree canopies rather than bare terrain alone.

### 3. OpenStreetMap

- **Origin:** OpenStreetMap project — <https://www.openstreetmap.org/>.
- **Used in:** `web/scripts/build_episode.py` extracts named `place` nodes inside the Temuco / Padre Las Casas bounding box into `places.json` so residents can search or tap a neighbourhood name.
- **Checked:** 2026-12-28.
- **Licence:** [Open Data Commons Open Database License (ODbL) 1.0](https://www.openstreetmap.org/copyright).
- **Redistribution:** **Allowed** with attribution (`© OpenStreetMap contributors`, linking to <https://www.openstreetmap.org/copyright>) and subject to ODbL 1.0 terms for published extracts or adapted databases. No `places.json` extract is currently committed to this repository.

### 4. Project Prairie Grass (1956 tracer experiment)

- **Origin:** Field diffusion trials conducted near O'Neill, Nebraska in 1956 (Barad, M. L., ed., 1958: *Project Prairie Grass, A Field Program in Diffusion*, Geophysical Research Papers No. 59, Air Force Cambridge Research Center). Digital tables (`PGARCS.txt`, `PGrassTTUU.txt`, `PGVertConc.txt`, `PGrassTABLE_5_4.TXT`, `PGrassTable5_1.xls`, `PGrassDaytimeZi.xls`) retrieved from John S. Irwin's archive at <https://www.harmo.org/jsirwin/>.
- **Used in:** `scripts/fetch-prairie-grass.sh` and `scripts/validate-prairie-grass.sh` (`crates/dispersion/examples/prairie_grass.rs`) to benchmark `bruma-dispersion` across 68 tracer releases.
- **Checked:** 2026-12-28.
- **Licence:** No licence file or redistribution statement is posted on `harmo.org/jsirwin/`.
- **Redistribution:** **Not redistributed.** `scripts/fetch-prairie-grass.sh` downloads the archive tables into `~/.cache/bruma/prairie-grass/` for local validation only. Only aggregate error metrics (`FAC2`, `FB`, `NMSE`) are committed in [`docs/validation/prairie-grass.md`](docs/validation/prairie-grass.md).

## Synthetic and illustrative layers

- `web/scripts/build_episode.py` is a temporary stand-in until `bruma-pipeline` is implemented. The `smoke.bin` file it writes is **synthetic** (`kind: "illustration"` in `manifest.json`), shaped from elevation and settlement density rather than computed by `bruma-dispersion`.
- On screen, any `kind: "illustration"` manifest carries an explicit warning not to make decisions from it.
- During production builds (`cd web && npm run build`), the `bruma-publish` Vite plugin (`web/vite.config.ts`) automatically deletes illustrative `smoke.bin` files and sets `smoke: null` unless `BRUMA_ILLUSTRATION=1` is set in the environment.

## User privacy

The web application collects and transmits no personal data:

- No user accounts, cookies, analytics scripts, or third-party requests.
- No GPS or geolocation prompts.
- When a user selects a neighbourhood, its name is stored only in that device's local browser storage (`localStorage["barrio"]`).

## Planned sources not yet wired on `main`

`bruma-emissions`, `bruma-pipeline`, and `bruma-assimilation` are empty crate stubs on `main`. Candidate upstream sources for meteorology, residential wood-stove density, background aerosols, open air-quality archives, and wildfire plumes (such as Open-Meteo, INE Censo 2024, CAMS, OpenAQ, and NASA FIRMS) will be documented here—with verified retrieval dates, licences, and redistribution status—before any code or output derived from them lands on `main`.
