# bruma — valley wood smoke, hour by hour

**[Leer en español simple (`README.es.md`)](README.es.md)**

> **In environmental emergencies and health decisions, official authorities always come first:** in Chile, check today's air-quality forecast at [airechile.mma.gob.cl](https://airechile.mma.gob.cl/), live station readings at [sinca.mma.gob.cl](https://sinca.mma.gob.cl/), and medical guidance through **Salud Responde (`600 360 7777`)** or [minsal.cl](https://www.minsal.cl/). `bruma` never replaces official warnings.

![Real screenshot of bruma showing tonight's official steps first, the prominent tie warning against simple baselines, and the synthetic example night over Temuco and Padre Las Casas](docs/screenshot.png)

## What problem this solves for people

In valley cities of southern Chile such as Temuco and Padre Las Casas, cold winter nights pull chilled air down onto the valley floor and trap fine smoke from thousands of wood stoves. Opening windows at the wrong hour fills a home with smoke; keeping windows shut all day traps damp, stale indoor air.

Official forecasts cover whole cities or macro-zones, and on an inexpensive phone with weak signal it takes too many taps to reach today's official status, verbatim public-health guidance, and a single printable sheet for a clinic, school, or neighbourhood hall. `bruma` puts those official steps on the first screen—working offline after the first visit—while building an open-source valley wind and particle dispersion engine that reports its losses and ties just as prominently as its wins.

## How to use it in three steps

1. **Follow tonight's official guidance first (top of the page):** open today's official notice ([airechile.mma.gob.cl](https://airechile.mma.gob.cl/)) and live station readings ([SINCA](https://sinca.mma.gob.cl/index.php/region/index/id/IX)), read verbatim public-health and heating quotes in `humo.html` (or print the one-page sheet `hoja.html`), and call Salud Responde (`600 360 7777`) if anyone feels unwell.
2. **Explore valley smoke physics on the synthetic example night (works offline after first load):** scrub through the hours, look up a neighbourhood, drag across the map in *"Move the wind"* (running the Rust model in WebAssembly on your device), or try *"What if 1 in 10 stoves changed?"*. Every reading on that map is explicitly labelled as a **made-up example** because SINCA publishes no open redistribution licence.
3. **Check the scoreboard before trusting the model:** open *"How far to trust it"* (`confianza.html`), which compares `bruma` against simple baselines and states at the top that **today our model does not predict better than simple methods**.

To run the page locally or execute the full verification suite:

```sh
cd web && npm ci && npm run dev   # serve locally on http://127.0.0.1:5173
./ci.sh                           # run every Rust, WebAssembly, licence, and browser check
```

## How reliable it is today (bad results shown as plainly as good ones)

Today **`bruma` does not beat simple methods on winter city smoke**. The web page states this in large bold type and **gives no neighbourhood advice**. Every figure below comes verbatim from the reproducible reports in `docs/`:

- **Winter 2025 bench in Temuco and Padre Las Casas — a statistical tie, not a win ([`docs/bench-results-2025.md`](docs/bench-results-2025.md)):**
  - Across `90` evaluation nights (`4412` station-hours, after fitting one scalar multiplier per method on `91` separate choosing nights / `4549` station-hours; `2025` is the calibration winter, not a blind test), `bruma` candidate B scores **`56.7` µg/m³** RMSE (`0.25` bad-hour CSI). Resampling whole nights `10,000` times, the `95 %` interval of the RMSE difference includes zero against every rival: **CAMS × hour factor (`56.8` µg/m³)**, **persistence / repeating yesterday (`57.1` µg/m³)**, **hourly mean (`58.4` µg/m³)**, and **CAMS (`59.2` µg/m³)**.
  - **Bad result — without a fitted multiplier, simple rivals beat `bruma`:** unscaled candidate B has **`66.0` µg/m³** RMSE on those `90` nights, worse than CAMS × hour factor (**`57.4` µg/m³**), the hourly mean (**`57.9` µg/m³**), and persistence (**`62.7` µg/m³**).
  - **Bad result — bad-hour warnings are weak across the board:** no method or candidate exceeds a Critical Success Index (CSI) of **`0.34`** ([`docs/bench-results-2025.md`](docs/bench-results-2025.md)).
- **Post-dawn overprediction on calm nights ([`docs/calm-nights.md`](docs/calm-nights.md)):**
  - **Bad result:** in calm, clear-sky conditions (`4` h uniform-town box diagnosis), the clear-night stability lid floor (`20` m vs `100` or `200` m under overcast) combined with the friction-velocity floor (`0.05` m/s) traps fresh morning smoke near the ground (**`835` µg/m³** under a `20` m lid vs **`489` µg/m³** under `100` m), causing heavy morning overprediction while evening peaks run low.
- **Sealed `2026` test winter ([`docs/test-winter.md`](docs/test-winter.md)):**
  - Held back by SHA-256 to score the finished model once. **Disclosed caveat:** before the seal was set up, valid/missing counts, nightly means, and the night of `18 May 2026` were inspected while choosing an episode ([`docs/test-winter.md`](docs/test-winter.md)).
- **Flat-terrain field tracer experiments:**
  - **Project Prairie Grass (`68` runs, `340` arcs from `50` to `800` m — [`docs/validation/prairie-grass.md`](docs/validation/prairie-grass.md), [`docs/validation/stable-nights.md`](docs/validation/stable-nights.md), [`docs/validation/vertical-mixing.md`](docs/validation/vertical-mixing.md), [`docs/validation/gaussian-decomposition.md`](docs/validation/gaussian-decomposition.md)):**
    - *Good:* adding lateral meander (`30` s horizontal time-scale floor, $\sigma_v \ge 0.2$ m/s) and stable vertical time scale $\times 1.5$—chosen on the `75` odd stable arcs and scored once on the `95` even stable arcs—lifts even-run lateral spread $\sigma_y$ `FAC2` from **`0.52` to `0.88`** (Briggs Gaussian **`0.78`**), arc-maximum `FAC2` from **`0.37` to `0.80`** (Gaussian **`0.63`**), and crosswind-integrated `FAC2` to **`0.95`** (`800` m median predicted/observed ratio improves from **`1.52` to `1.12`**). Across all `170` stable arcs, `bruma` and `2` m Briggs Gaussian both reach `FAC2` **`0.92`**.
    - *Bad:* across those same `170` stable arcs ([`docs/validation/gaussian-decomposition.md`](docs/validation/gaussian-decomposition.md)), the plain `2` m Briggs Gaussian still achieves a much lower normalised mean square error (**`NMSE` `0.47` vs `0.80`** for `bruma`) due to strong-stability outliers where the particle model runs far too high.
  - **Green Glow (`26` stable-night runs, `76` arcs at `200`, `800`, and `1600` m, nothing tuned here — [`docs/validation/green-glow.md`](docs/validation/green-glow.md)):**
    - *Good:* crosswind-integrated dose `FAC2` rises from **`0.51` to `0.71`** (above Briggs Gaussian **`0.61`**) and arc-maximum `FAC2` reaches **`0.34`** (Gaussian **`0.33`**).
    - *Bad:* Briggs Gaussian still leads on lateral spread $\sigma_y$ (**`FAC2` `0.62` vs `0.57`** for `bruma`), and both models overestimate dose by roughly a factor of **`3`** (`FB` **`-0.57`** and **`-0.72`**) because tracer settling/deposition is not removed.
- **Monte Carlo sampling noise and computational scaling ([`docs/sampling.md`](docs/sampling.md), [`docs/performance.md`](docs/performance.md)):**
  - *Good:* on a `75 × 60` grid of `200` m cells (`20` seeds), single-run median particle noise drops from **`14 %`** (`2000` particles/h) to **`8 %`** (`5000`) and **`4 %`** (`20000`), with `80 %` and `95 %` error bars covering the reference **`79`–`80 %`** and **`93`–`94 %`** of the time ([`docs/sampling.md`](docs/sampling.md)). Peak memory scales from **`7` MB** (`75 × 60` cells, `15 × 12` km) to **`207` MB** (`600 × 480` cells, `120 × 96` km) at `20000` particles/h, and **`108` MB** at `1,000,000` particles/h on `150 × 120` cells ([`docs/performance.md`](docs/performance.md)).
  - *Bad:* `sampling_error` covers finite particle count **only**—it says nothing about wind, emission, or physics error ([`docs/sampling.md`](docs/sampling.md)). And the wall-clock times in [`docs/performance.md`](docs/performance.md) (**`0.92` to `7.36` s** on `5` threads) were recorded on a heavily contended machine (load **`37.99`** across `16` logical CPUs) and must be re-run on an idle host before quoting.

## What `bruma` does NOT do

- **Does not give neighbourhood-by-neighbourhood ventilation advice** or claim to know the air inside an individual house.
- **Does not show today's live forecast** or redistribute SINCA station measurements (the public build ships a clearly labelled synthetic example night over real terrain and real neighbourhood names; SINCA reserves all rights).
- **Does not replace environmental or health authorities** (MMA, MINSAL, SEC) or invent medical guidance: `humo.html` and `hoja.html` contain only verbatim official quotes with links and retrieval dates.
- **Does not model traffic, industry, agricultural burns, live wildfire plumes, episode burning bans, or regional background aerosols.**
- **Does not send scheduled push alerts** (which would require a server) **and collects zero personal data**, accounts, cookies, analytics, or GPS location.

## How to help

- Read [`CONTRIBUTING.md`](CONTRIBUTING.md) for the one-command check (`./ci.sh`) and the rules governing physics tests, data licences, and protective health text.
- Pick one of the five self-contained starter tasks in [`docs/first-tasks.md`](docs/first-tasks.md).
- Report misleading or unsafe screens via the **Wrong or dangerous advice** issue template, or privately under [`SECURITY.md`](SECURITY.md).
- Participation follows [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md) (no email addresses; private reports go through GitHub's *Security → Report a vulnerability* form). Citation metadata: [`CITATION.cff`](CITATION.cff).

## Further documentation

- Plain-language overview: [`README.es.md`](README.es.md) (Spanish) · [`docs/for-everyone.md`](docs/for-everyone.md) (English)
- Developer guide, architecture, and static tile format: [`docs/guide.md`](docs/guide.md) · [`docs/architecture.md`](docs/architecture.md) · [`docs/data-format.md`](docs/data-format.md)
- Evaluation protocols and benchmarks: [`docs/bench-protocol.md`](docs/bench-protocol.md) · [`docs/bench-results-2025.md`](docs/bench-results-2025.md) · [`docs/test-winter.md`](docs/test-winter.md) · [`docs/validation/protocol.md`](docs/validation/protocol.md)

## Licences

Code is licensed under [MIT](LICENSE). **Data is not automatically MIT** (listed file by file in [`DATA.md`](DATA.md)): neighbourhood names and positions come from OpenStreetMap under the [ODbL 1.0](https://www.openstreetmap.org/copyright) (not MIT), and terrain comes from the Copernicus DEM under its licence and mandatory notices. Software and data notices: [`THIRD_PARTY.md`](THIRD_PARTY.md).
