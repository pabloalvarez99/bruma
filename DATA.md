# Data

Nothing downloaded is committed to this repository. `scripts/fetch-data.sh`
downloads the inputs of the Temuco episode into a local cache, once.

| Source | Used for | Licence | Raw data redistributable |
|---|---|---|---|
| [SINCA](https://sinca.mma.gob.cl/), Ministerio del Medio Ambiente: hourly PM2.5 at Las Encinas (901), Padre Las Casas II (902), Ñielol (905) | Comparison with the model | No open licence found; the site reserves all rights. Values are preliminary | **No.** Not published |
| [Census 2024 by block](https://www.ine.gob.cl/), INE, served by Esri Chile | Households burning wood | CC BY-SA 4.0 | Yes, with attribution, same licence |
| [CAMS global](https://atmosphere.copernicus.eu/) PM2.5, served by Open-Meteo | Rival in the evaluation bench | Copernicus licence; Open-Meteo serves it as CC BY 4.0. Cite "Contains modified Copernicus Atmosphere Monitoring Service information" | Yes, with attribution |
| [OpenStreetMap](https://www.openstreetmap.org/copyright) | Neighbourhood names (`web`) | ODbL 1.0, © OpenStreetMap contributors | Yes, with attribution, same licence for the database |
| [Emission inventory, Temuco and Padre Las Casas, base year 2020](https://planesynormas.mma.gob.cl/archivos/2024/proyectos/6fc_Folio_996_al_1173_Informe_Final_Inv._Emisiones_Tco_y_PLC_2020.pdf), SICAM for MMA | Tonnes of PM2.5 per district (table 35) | Public report, no licence stated | Only the 21 district totals are quoted, with their source |
| [Open-Meteo](https://open-meteo.com/) (historical forecast and archive) | Hourly meteorology, 2020 daily temperature | CC BY 4.0, "Weather data by Open-Meteo.com". The free API is for non-commercial use | Yes, with attribution |
| [Copernicus DEM GLO-30](https://registry.opendata.aws/copernicus-dem/) | Terrain | Copernicus DEM licence | Yes, with the notice below |

Terrain produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and
© Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the
European Union and ESA; all rights reserved. The organisations in charge of the
Copernicus programme by law or by delegation do not incur any liability for any
use of the Copernicus WorldDEM-30.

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

## The public example night

`web/public/data/temuco/example/`, built by `web`, holds no measurement and no
census data: real terrain (Copernicus notice below) and neighbourhood names
(OpenStreetMap), with stoves, weather and station readings made up and smoke
computed from them.

## The test winter

The 2026 files are sealed: see `docs/test-winter.md`.

## Outputs that must not be published yet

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
