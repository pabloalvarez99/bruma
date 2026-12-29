# bruma

Wood smoke in valley cities, hour by hour: when to air out your home, and when to shut the windows.

- **In plain words (no technical background needed):** [English](docs/for-everyone.md) · [Español claro](docs/en-simple.md)
- **Official daily forecasts and health alerts (Chile):** [airechile.mma.gob.cl](https://airechile.mma.gob.cl/) — `bruma` does not replace official warnings.

## Status on `main`

`bruma` is in early development. Only parts that already work and are tested on `main` are described below:

- **`bruma-wind`** (`crates/wind`): terrain-following mass-consistent 3D valley wind adjustment in pure Rust (`#![deny(unsafe_code)]`, `libm` only). Diagnoses surface-layer Monin–Obukhov stability and nocturnal katabatic cold-air drainage from coarse hourly meteorology, then removes 3D flux divergence with a horizontal geometric multigrid solver using exact red–black tridiagonal column relaxation.
- **`bruma-dispersion`** (`crates/dispersion`): 3D Lagrangian particle dispersion with Thomson's (1987) well-mixed vertical Langevin drift, Hanna (1982) boundary-layer turbulence matched to surface-layer Monin–Obukhov diffusivity, two-sided mixing-height reflection, dry deposition, and counter-based `Philox4x32-10` randomness. Produces identical `f32` bits across thread counts (`1..32`) and between native and `wasm32-unknown-unknown`.
- **`web`** (`web/`): static Vite + strict TypeScript page (`es-CL` and `en`, light and dark themes, keyboard accessible, `prefers-reduced-motion`, offline reload via Service Worker after first visit, no `SharedArrayBuffer`, zero personal data or tracking). Draws relief and smoke inside a Web Worker and computes hindsight city-wide *"Ventila"* / *"Cierra"* (*Open up* / *Shut*) windows **strictly from measured station readings**.

### What is not ready yet

- **No neighbourhood-level advice (`advice_allowed: false`):** the wind and particle engines have not yet been calibrated or validated on winter station records in Temuco, nor tested against the three required baselines (persistence, hourly mean, and CAMS). Tapping a neighbourhood on the map reports only the nearest monitoring station and its measured reading, with an explicit warning when any unvalidated or illustrative smoke layer is shown.
- **Simple Gaussian baseline still leads on stable Prairie Grass nights:** on the 1956 Project Prairie Grass flat-terrain tracer benchmark ([`docs/validation/prairie-grass.md`](docs/validation/prairie-grass.md)), `bruma-dispersion` matches a textbook Briggs Gaussian plume on overall crosswind-integrated concentration (`FAC2` 0.85 vs 0.88 across 340 arcs), but underpredicts lateral plume spread on calm stable nights (`FAC2` 0.53 vs 0.74 on $\sigma_y$) because sub-hourly light-wind meandering is not yet modelled.
- **Stub crates:** `bruma-emissions`, `bruma-pipeline`, `bruma-assimilation`, and `bruma-bindings` are empty placeholders on `main`.
- **No bundled station episodes or scaling curves yet:** raw SINCA series carry no open redistribution licence (see [`DATA.md`](DATA.md)), and wall-time/memory scaling scripts have not landed on `main` yet.

## How it is checked

Every figure below comes from an automated test or script in this repository (`./ci.sh` and `scripts/`):

| Check | Result on `main` | Script or test |
| --- | --- | --- |
| 3D anisotropic Poisson manufactured solution | Second-order convergence (`1.8..2.2` across $16^2 \times 8$, $32^2 \times 16$, $64^2 \times 32$) | `cargo test -p bruma-wind --test mass_consistent` |
| Multigrid cycle scaling with grid size | $\le 14$ V-cycles to $10^{-8}$ relative residual for $N \in \{32, 64, 97, 128\}$ ($\times 14$ stretched levels) | `cargo test -p bruma-wind --test mass_consistent` |
| Independent dense Gauss–Seidel reference ($11 \times 9 \times 5$) | Agrees within $10^{-6}$ of solution scale | `cargo test -p bruma-wind --test mass_consistent` |
| Mass conservation over a $150\text{ m}$ hill | Max discrete divergence reduced below $2 \times 10^{-6}$ of initial; zero flux through ground | `cargo test -p bruma-wind --test mass_consistent` |
| Nocturnal katabatic drainage | Downslope flow converges and rises over valley floor on calm clear nights; $0$ at $400\text{ W/m}^2$ insolation; $< 0.01$ under $15\text{ m/s}$ wind aloft | `cargo test -p bruma-wind --test drainage` |
| Homogeneous turbulence spread (Taylor 1921) | Plume $\sigma_y, \sigma_z$ within $3\%$ of analytical curve at $t \in \{20, 100, 800\}\text{ s}$ | `cargo test -p bruma-dispersion --test exact` |
| Thomson (1987) well-mixed criterion | Uniform vertical profile stays within $8\%$ across 8 bins in unstable, neutral, and stable columns; 0 particles leak across mixing-height lid | `cargo test -p bruma-dispersion --test exact` |
| Multi-thread bitwise determinism | Identical `f32` bits for concentration and sampling error on 1, 3, 8, and 32 threads | `cargo test -p bruma-dispersion --test exact` |
| Native vs WebAssembly bitwise determinism | Identical 64-bit FNV-1a hash (`8799554625286046095`) on native and `wasm32-unknown-unknown` | `scripts/check-wasm-determinism.sh` |
| Project Prairie Grass (68 runs, 340 arcs, $50\text{--}800\text{ m}$) | Crosswind-integrated `FAC2`: `0.85` (`0.89` stable, `0.82` unstable) vs Briggs Gaussian `0.88` (`0.92` stable, `0.84` unstable); lateral $\sigma_y$ `FAC2`: `0.71` (`0.53` stable, `0.89` unstable) vs Gaussian `0.81` | `scripts/validate-prairie-grass.sh` ([report](docs/validation/prairie-grass.md)) |
| Web advice rules, missing data (`null` never `0`), contrast & offline reload | All unit, CSS accessibility, production illustration-stripping, and offline Service Worker checks pass | `cd web && npm test && npm run build && node scripts/offline.mjs` |

## Quick start

Run every formatting, lint, unit, WebAssembly determinism, and web build check:

```sh
./ci.sh
```

Reproduce the Prairie Grass validation report locally (downloads archive tables into `~/.cache/bruma/prairie-grass`):

```sh
scripts/validate-prairie-grass.sh
```

## Documentation

- **Plain-language explanations:** [`docs/for-everyone.md`](docs/for-everyone.md) (English) · [`docs/en-simple.md`](docs/en-simple.md) (Chilean Spanish)
- **Data sources, licences, and redistribution rules:** [`DATA.md`](DATA.md)
- **Developer and reproduction guide:** [`docs/guide.md`](docs/guide.md)
- **Physics, numerics, and web architecture:** [`docs/architecture.md`](docs/architecture.md)
- **Static episode data format (`v1`):** [`docs/data-format.md`](docs/data-format.md)
- **Prairie Grass tracer benchmark:** [`docs/validation/prairie-grass.md`](docs/validation/prairie-grass.md)

## The test winter

The 2026 readings are set aside to test the model once. Only the project's tools
refuse to read them; the files can be opened by other means, so the seal rests
on our word. See [docs/test-winter.md](docs/test-winter.md).

## License

Code: MIT. Data keeps its own licences, listed in [DATA.md](DATA.md):
neighbourhood names come from OpenStreetMap under the
[ODbL](https://www.openstreetmap.org/copyright) (not MIT), and terrain from the
Copernicus DEM. Dependencies: [THIRD_PARTY.md](THIRD_PARTY.md).
