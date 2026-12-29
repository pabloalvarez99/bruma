# Developer and reproduction guide

This guide covers everything required to build, verify, and run what currently works on `main`.

## Prerequisites

- **Rust** toolchain supporting edition 2024 (`cargo`, `rustfmt`, `clippy`) plus the WebAssembly target:
  ```sh
  rustup target add wasm32-unknown-unknown
  ```
- **Node.js** 22 or newer (`node --test` on TypeScript files and `WebAssembly`; `web/package.json` uses TypeScript 7 and Vite 8).
- **Python 3**, for the repository checks and the data scripts.
- **`chromium`** on the `PATH`, for the browser checks at the end of `ci.sh` and for `web/scripts/offline.mjs` and `shot.mjs` (headless, `--disable-gpu`, software rasterisation only).
- **`curl`**, for the download scripts.
- **Optional, for the measured night in a private build:** a data cache directory, filled as described [below](#with-the-measured-night-private-build-only).
- **Optional, for Prairie Grass daytime mixing-height spreadsheet conversion:** `libreoffice` (if absent, `scripts/fetch-prairie-grass.sh` leaves `PGrassDaytimeZi.xls` unconverted and the validation benchmark falls back to a 1000 m convective lid).

## Run the full check suite

`ci.sh` is the single verification entry point used locally and in GitHub Actions:

```sh
./ci.sh
```

It runs, in order:

1. `cargo fmt --all --check`
2. `python3 -I scripts/third_party.py --check` (`THIRD_PARTY.md` is current and every committed data file has a row in `DATA.md`) and `python3 -I scripts/no_real_readings.py` (fails if a copy of real SINCA readings is in the tree; it fails if it cannot find the SINCA station files of 2021 to 2025, so set `BRUMA_CACHE` to the cache of `scripts/fetch-data.sh`, or `BRUMA_WITHOUT_READINGS=1` on a machine that publishes nothing, which skips the scan and says so)
3. `cargo clippy --locked --workspace --all-targets -- -D warnings` (enforcing `#![deny(unsafe_code)]` and `clippy.toml` rules forbidding platform `f32`/`f64` transcendental methods in favour of `libm`)
4. `cargo test --locked --workspace`
5. `cargo build --locked --workspace --lib --target wasm32-unknown-unknown`
6. `scripts/check-wasm-determinism.sh` (verifies identical 64-bit output fingerprint between native and `wasm32-unknown-unknown`)
7. Inside `web/`: `npm ci`, `npm run lint` (`tsc --noEmit`), `npm test`, `npm run build`, and `npm run check` (browser checks on the built page: narrow phone, offline reload, broken data, safety words, first-visit weight; needs Chromium)

On a shared machine, limit build parallelism and lower priority:

```sh
CARGO_BUILD_JOBS=3 nice -n 15 ./ci.sh
```

## Reproduce native vs WebAssembly determinism

```sh
scripts/check-wasm-determinism.sh
```

This runs the two-hour valley scenario (one stable night hour and one convective daytime hour on a $24 \times 20$ terrain grid with 1500 particles/hour) in `crates/dispersion/tests/fingerprint/mod.rs` natively via `cargo test` and inside Node's WebAssembly VM via `fingerprint_wasm.wasm`, hashing all concentration and wind-flux `f32` bit patterns with 64-bit FNV-1a and requiring exact equality.

## Reproduce the Project Prairie Grass benchmark

```sh
scripts/validate-prairie-grass.sh
```

What this script does:

1. Calls `scripts/fetch-prairie-grass.sh`, downloading the six 1956 Project Prairie Grass tables from `https://www.harmo.org/jsirwin/` into `${BRUMA_PRAIRIE_GRASS:-${XDG_CACHE_HOME:-$HOME/.cache}/bruma/prairie-grass}` if not already cached. Because the archive states no redistribution licence, those files stay outside the repository (see [`DATA.md`](../DATA.md)).
2. Runs `cargo run --quiet --release -p bruma-dispersion --example prairie_grass` across all 68 tracer releases and 5 sampling arcs ($50\text{ m}$ to $800\text{ m}$, $n = 340$ pairs), comparing `bruma-dispersion` against an analytical Briggs Gaussian plume.
3. Writes the resulting Markdown report to [`docs/validation/prairie-grass.md`](validation/prairie-grass.md).

## Run and inspect the web page locally

The repository does not ship raw SINCA station files (see [`DATA.md`](../DATA.md)).

### Without a local data cache

```sh
cd web
npm ci
npm run dev
```

Opening `http://127.0.0.1:5173/` shows the **example night** from `public/data/temuco/example`: real terrain and neighbourhood names, invented stoves and weather, and three example points whose figures our model computes from those inventions. The page draws no smoke layer and no wind or stove exercises (they are switched off: `MODEL_BETWEEN_STATIONS = false` in `web/src/barrios.ts`). Every figure on it is marked "example, not today's air". This is also what the published page shows. If neither the example nor a measured night is found, the page says so and links to the official Ministry of the Environment portal (<https://airechile.mma.gob.cl/>).

### With the measured night (private build only)

Download the inputs into a cache directory outside the repository (several public services; files already there are kept), reconstruct the night of 3 July 2025, and copy it into the page:

```sh
export BRUMA_CACHE="$HOME/.cache/bruma"   # or any directory outside the repository
scripts/fetch-data.sh "$BRUMA_CACHE"      # takes the directory as its argument
cargo run --release -p bruma-pipeline --bin bruma-pipeline -- "$BRUMA_CACHE" "$BRUMA_CACHE/out/2025-07-03"
cd web
node scripts/import_episode.mjs "$BRUMA_CACHE" 2025-07-03 public/data/temuco/2025-07-03
npm ci
npm run dev
```

`import_episode.mjs` averages the smoke onto the page's 48 x 39 grid and writes `manifest.json`, `smoke.gz` (`delta-gzip`), `terrain.bin`, `whatif.json` and `places.json`. `npm run build` leaves that night out of `dist/` unless `BRUMA_MEASURED=1`, because SINCA publishes no open licence for its readings. No script downloads the OpenStreetMap place names, so unless the cache already has them the list kept with the example is used.

To remake the public example from the measured night, after `npm run dev` or `npm run build` has compiled `public/bruma.wasm`: `node scripts/build_example.mjs public/data/temuco/2025-07-03 public/data/temuco/example`. Only the terrain and the place names are copied, no measurement goes in. `kind: "illustration"` (synthetic smoke for interface work) is stripped from builds unless `BRUMA_ILLUSTRATION=1`.

### Verify offline reload and headless screenshots

From a fresh clone, install and build first:

```sh
cd web
npm ci
npm run build
node scripts/offline.mjs
```

`offline.mjs` boots a local `127.0.0.1` Vite preview server, loads the page in headless Chromium (`--disable-gpu`) until `sw.js` activates, shuts down the HTTP server completely, reloads the page offline, and verifies that the page renders.

To capture light/dark mobile ($360 \times 780$, $2\times$ DPR) and desktop ($1280 \times 800$) screenshots with software rendering, serve the built page and point the script at it (still inside `web/`). The script does not check that anything is listening: with no server it saves pictures of the browser's error page.

```sh
npm run preview -- --port 4173 --strictPort &
sleep 3
node scripts/shot.mjs http://127.0.0.1:4173 /tmp/bruma-shots
kill %1
```

## Use the Rust dispersion engine directly

`bruma-dispersion` re-exports the terrain and meteorological types from `bruma-wind`, so callers depend on a single crate.

### Coordinate and unit conventions

- **Horizontal plane:** local metric coordinates $(x, y)$ in metres, $x$ east, $y$ north, origin at the south-west corner of the domain.
- **2D grid indexing:** row-major from **south to north**, index `j * nx + i`, representing cell centres (`Terrain`, `Hour::concentration`, `Hour::sampling_error`). Note that the web tile manifest uses row `0` = north on a regular lon/lat box; flipping and reprojecting belong to the tile writer, not the physics crates.
- **Vertical coordinate:** height $\zeta$ in metres above local ground level (AGL). `HourlyMet::z_top_m` (the altitude of the ~925 hPa level) and `Terrain::height_m` are in metres above mean sea level (MSL).
- **Winds:** meteorological $(u, v)$ components in $\text{m/s}$ pointing **towards** east and north (convert from speed and "coming-from" direction beforehand).
- **Emissions and output:** `Source::rate_g_s` in $\text{g/s}$ of $\text{PM}_{2.5}$; `Hour::concentration` and `Hour::sampling_error` in $\mu\text{g/m}^3$ from the modelled sources alone (no regional background added).

### Minimal hourly loop

Start at least 6 hours before the window of interest because `Model::new` starts from clean air (`max_age_s` defaults to 6 hours):

```rust
use bruma_dispersion::{Config, HourlyMet, InputError, Model, Source, Terrain};

fn step() -> Result<(), InputError> {
    let terrain = Terrain::flat(40, 30, 200.0);
    let mut model = Model::new(
        terrain,
        Config {
            particles_per_hour: 20_000,
            threads: 4,
            ..Config::default()
        },
    );

    let met = HourlyMet {
        time: 1_751_558_400,
        u10: 0.6,
        v10: -0.3,
        u_top: 2.5,
        v_top: 0.8,
        z_top_m: 820.0,
        t2m_c: 2.5,
        t_top_c: 6.0,
        cloud_cover: 0.1,
        shortwave_w_m2: 0.0,
        mixing_height_m: 35.0,
    };

    let sources = [Source {
        x_m: 4_000.0,
        y_m: 3_000.0,
        z_m: 8.0,
        rate_g_s: 1.2,
        release_spread_m: 150.0,
    }];

    let hour = model.hour(&met, &sources)?;
    // hour.concentration: Vec<f32> (µg/m³, modelled sources only)
    // hour.sampling_error: Vec<f32> (µg/m³, 1-sigma Monte Carlo particle noise only)
    let _ = (&hour.concentration, &hour.sampling_error);
    Ok(())
}
```

If any field in `HourlyMet` or `Source` is `NaN`, infinite, or out of physical bounds (such as negative mixing height, negative emission rate, or cloud cover outside $[0, 1]$), `Model::hour` returns `Err(InputError(field_name))` without advancing the plume—never silently substituting calm air.
