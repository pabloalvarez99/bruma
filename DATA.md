# Data

The licence of this repository's code is MIT. **Data is not automatically MIT:**
each file and source keeps the licence given here. In particular, neighbourhood
names and positions come from OpenStreetMap under the
[ODbL](https://www.openstreetmap.org/copyright).

No air-quality measurement and no census data is committed or published.
`scripts/fetch-data.sh CACHE` downloads the inputs of the Temuco episode once,
into a directory outside the repository.

`scripts/third_party.py` copies the two tables below into `THIRD_PARTY.md` and
fails if a committed data file has no row.

## Files in this repository

| File | Origin | Date | Licence | Redistribute | Attribution |
|---|---|---|---|---|---|
| `web/public/data/temuco/example/places.json` | OpenStreetMap place names, via `web/scripts/places.mjs` | retrieved 2026-12-28 | ODbL 1.0 | Yes, same licence for the database | Neighbourhood names © OpenStreetMap contributors |
| `web/public/data/temuco/example/terrain.bin` | Copernicus DEM GLO-30, averaged to 240 × 196 | retrieved 2026-12-28 | Copernicus DEM licence | Yes, with the notice below | Copernicus notice below |
| `web/public/data/temuco/example/whatif.json` | Made-up stoves and weather; stove positions are the OpenStreetMap places | made 2026-12-28 | ODbL 1.0 (positions); the rest MIT | Yes | © OpenStreetMap contributors |
| `web/public/data/temuco/example/smoke.gz` | Computed by the model from `whatif.json` and the terrain | made 2026-12-29 | MIT | Yes | Made with OpenStreetMap (ODbL) and Copernicus DEM data |
| `web/public/data/temuco/example/manifest.json` | Metadata; station series read from `smoke.gz`, not measured | made 2026-12-29 | MIT | Yes, keep its `sources` list | The `sources` it lists |
| `web/scripts/safety.json` | This project: the protective texts the pages must show, with short official quotes (MMA, MINSAL, SEC) and their links | 2026-12-29 | MIT for the list; the quotes belong to their sources | Only short quotes, with their source | Ministerio del Medio Ambiente, MINSAL, SEC |
| `web/scripts/phrases.json` | This project: safety sentences the pages must show letter for letter, in Spanish and English; bruma's words but for one SENAPRED sentence | 2026-12-31 | MIT for the list; SENAPRED words belong to their source, no open licence stated for them | Only short sentences | SENAPRED |
| `docs/quoted-pages.json` | This project: the sentences bruma quotes from official pages and each page's link, for the weekly check (MMA, SEC, MINSAL, SENAPRED, Salud Responde) | 2026-12-29 | MIT for the list; the quotes belong to their sources, no open licence stated for them | Only short quotes, with their source | MMA, SEC, MINSAL, SENAPRED, Salud Responde |
| `web/public/data/temuco/scores.json` | This project: whole-winter errors of the model and its rivals against SINCA readings; no readings, nor anything they could be recovered from (a test enforces it). Now: 90 nights of 2025 that chose nothing | 2026-12-29 | MIT | Yes | Measurements: SINCA, Ministerio del Medio Ambiente |
| `web/test/scores-2025.json` | This project: copy of the 2025 `scores.json`, so a test holds the reader to reading it as a tie | 2026-12-29 | MIT | Yes | Measurements: SINCA, Ministerio del Medio Ambiente |
| `web/public/data/temuco/example/LICENSE.txt` | This project | 2026-12-28 | MIT | Yes | None |
| `docs/screenshot.png` | Screenshot of the built `web/` page showing the synthetic `example` night | made 2026-12-29 | MIT (code and layout); rendered terrain from Copernicus DEM, neighbourhood names ODbL 1.0 | Yes, keep the attributions | © OpenStreetMap contributors; Copernicus notice below |
| `crates/terreno/crates/cog/tests/data/*.tif` | Synthetic, written by `crates/terreno/scripts/make_fixtures.py` with GDAL | made 2026-12-28 | MIT | Yes | None |
| `data/sealed-2026.sha256` | SHA-256 of the sealed test files (no values) | 2026-12-28 | MIT | Yes | None |
| `data/LICENSE-smoke.txt` | This project; licence note for census-derived smoke | 2026-12-28 | MIT | Yes | None |
| `crates/emissions/src/inventory.rs` | 21 district totals quoted from table 35 of the emission inventory | base year 2020 | No licence stated | Only these figures are quoted | SICAM for Ministerio del Medio Ambiente |
| `crates/pipeline/src/scene.rs` | Names and positions of three SINCA stations (no readings) | retrieved 2026-12-28 | No licence stated | Only names and positions are quoted | SINCA, Ministerio del Medio Ambiente |
| `web/src/barrios.ts` | Names, positions and SINCA page numbers of the same three stations (no readings) | retrieved 2026-12-29 | No licence stated | Only names and positions are quoted | SINCA, Ministerio del Medio Ambiente |

## External sources (downloaded, not committed)

| Source | Used for | Date | Licence | Redistribute | Attribution |
|---|---|---|---|---|---|
| [SINCA](https://sinca.mma.gob.cl/), Ministerio del Medio Ambiente: hourly PM2.5 at stations 901, 902, 905 | Comparison with the model | retrieved 2026-12-28 (2025, 2026) and 2026-12-29 (2021 to 2024); winters 2021 to 2026 | No open licence found; the site reserves all rights. Values are preliminary | **No** | SINCA, Ministerio del Medio Ambiente |
| [Census 2024 by block](https://www.ine.gob.cl/), INE, copy served by Esri Chile | Households burning wood | census 2024, retrieved 2026-12-28 | CC BY-SA 4.0 | Yes, same licence | Fuente: INE, Censo de Población y Vivienda 2024 |
| [CAMS global](https://atmosphere.copernicus.eu/) PM2.5, served by [Open-Meteo](https://open-meteo.com/) | Rival in the evaluation bench | retrieved 2026-12-28 and 2026-12-29 | Copernicus licence; Open-Meteo serves it as CC BY 4.0 | Yes | Contains modified Copernicus Atmosphere Monitoring Service information |
| [Open-Meteo](https://open-meteo.com/) historical forecast and archive | Hourly weather, 2020 daily temperature | retrieved 2026-12-28 and 2026-12-29 (the archive is ERA5, also asked for the 2023 to 2025 mixing height) | CC BY 4.0; the free API is for non-commercial use | Yes | Weather data by Open-Meteo.com |
| [ERA5](https://gdex.ucar.edu/datasets/d633000/) boundary layer height, ECMWF, NSF NCAR copy | Mixing height for winters 2021 to 2025 in the evaluation bench | retrieved 2026-12-29 | CC BY 4.0; no account or key | Yes | Contains modified Copernicus Climate Change Service information; ERA5 copy by NSF NCAR |
| [Copernicus DEM GLO-30](https://registry.opendata.aws/copernicus-dem/) | Terrain | retrieved 2026-12-28 | [Copernicus DEM licence](https://documentation.dataspace.copernicus.eu/APIs/SentinelHub/Data/DEM/resources/license/License-COPDEM-30.pdf) | Yes, with the notice below | Copernicus notice below |
| [OpenStreetMap](https://www.openstreetmap.org/copyright) | Neighbourhood names | retrieved 2026-12-28 | ODbL 1.0 | Yes, same licence for the database | © OpenStreetMap contributors |
| [Emission inventory, Temuco and Padre Las Casas](https://planesynormas.mma.gob.cl/archivos/2024/proyectos/6fc_Folio_996_al_1173_Informe_Final_Inv._Emisiones_Tco_y_PLC_2020.pdf), SICAM for MMA | Tonnes of PM2.5 per district | base year 2020, retrieved 2026-12-28 | Public report, no licence stated | Only the totals quoted above | SICAM for Ministerio del Medio Ambiente |
| [Project Prairie Grass](https://www.harmo.org/jsirwin/), archive of John S. Irwin | Validating dispersion | 1956 experiment, retrieved 2026-12-28 | No licence stated | **No**; only our error scores are published | Barad (ed.), 1958, Project Prairie Grass |
| [OpenAQ](https://openaq.org/) public archive | Looked at as an open copy of SINCA; location ids 1–6000, day 2025-07-03: 37 locations in Chile, none in Temuco or Padre Las Casas (higher ids not checked) | checked 2026-12-29 | No licence found for this provider | Not used | — |

## Copernicus DEM notices

Both are required with anything published from the terrain:

> produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus
> Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European
> Union and ESA; all rights reserved

> The organisations in charge of the Copernicus programme by law or by
> delegation do not incur any liability for any use of the Copernicus
> WorldDEM-30

It is a surface model: roofs and tree tops are included.

## Census licence, and what it means for the smoke

We read the [terms of INE](https://www.ine.gob.cl/terminos-de-uso-y-licencia-de-datos-abiertos)
on 2026-12-28: the content of its site is CC BY-SA 4.0. INE publishes the
block-level base and cartography of the 2024 census
([announcement](https://www.ine.gob.cl/sala-de-prensa/prensa/general/noticia/2025/12/16/ine-publica-bases-de-datos-a-nivel-de-manzana-y-cartograf%C3%ADa-del-censo-de-poblaci%C3%B3n-y-vivienda-2024)),
so downloading from INE instead of Esri's copy would not remove share-alike.
The terms also forbid using the data to identify people.

The smoke field is computed from where the census says wood is burned. We treat
it, and the sources in `whatif.json`, as adapted material: **publish `smoke.gz`,
`whatif.json` and anything else derived from the census under CC BY-SA 4.0**,
crediting "Fuente: INE, Censo de Población y Vivienda 2024" and saying it was
modified, not by INE. The code stays MIT. Whether a model output is legally an
adaptation is open to argument; this is the cautious reading. The
census download page (censo2024.ine.gob.cl/resultados) links to those same
terms: we found no freer licence for the direct download.

The pipeline writes `LICENSE-smoke.txt` (from `data/LICENSE-smoke.txt`) beside
`smoke.gz` and `whatif.json`; keep it with them wherever they are copied. Removing
share-alike would need another way to place the stoves, from a source under a
different licence.

## The test winter

The 2026 files are sealed: see `docs/test-winter.md`.

## Outputs that must not be published yet

**There is no permission to redistribute SINCA's measurements.** The repository
is public, so a commit is a publication: commit no SINCA reading, nor anything it
can be computed from, until SINCA gives permission in writing.
What may be shown meanwhile is how each method did against them, pooled over a
whole winter: its error, how often it was right and over how many nights, naming
SINCA as the source of the comparison. No series, no value of an hour or a day,
no concentration average of a station, and nothing they can be computed from.

`manifest.json` carries the SINCA series of the three stations. Until there is
permission or an openly licensed copy, do not commit or publish it with those
values.

## Assumptions in the emissions and the episode

None of these comes from a measurement. All of them change the result.

- Each district's annual total is shared equally among its wood-burning
  households. Rural blocks use their commune's mean per household, which is why
  the model domain holds more than the urban total of the inventory.
- Emission follows heating degrees below 15 °C (daily mean, 2020 as the year of
  reference) and a fixed hourly profile declared in
  `crates/emissions/src/lib.rs`. We found no published hourly profile to use.
- Smoke is released 7 m above ground.
- Restrictions on wood burning on episode days are not modelled.
- Only wood stoves: no traffic, industry, burns or background.
- SINCA timestamps are read as UTC-4. Whether an hour is labelled by its start
  or its end is not known.

**Pending:** there is no permission to redistribute SINCA's readings, so none are published. The repository is public, so a commit is a publication: no SINCA reading, nor anything it can be computed from, may be committed until SINCA gives permission in writing. What may be shown is only whole-winter errors, how often each method was right and over how many nights, naming SINCA.
