# Architecture and numerical methods (`main`)

This document describes the physics, numerical methods, determinism guarantees, and web architecture currently implemented and tested on `main`. `bruma-assimilation` is still an empty crate; the others below have code. Claims of accuracy rest only on what `docs/` shows with its method, never on a crate merely existing.

## Workspace layout

| Path | Status on `main` | Purpose |
| --- | --- | --- |
| `crates/wind` (`bruma-wind`) | Working, tested | Surface-layer stability, nocturnal drainage, mass-consistent 3D valley wind via geometric multigrid |
| `crates/dispersion` (`bruma-dispersion`) | Working, tested | 3D Langevin particle dispersion (Thomson well-mixed vertical drift), Philox RNG, Prairie Grass validation |
| `web` | Working, tested | Static Vite + strict TypeScript viewer, Web Worker rendering, hindsight station advice, offline Service Worker |
| `crates/emissions` (`bruma-emissions`) | Working, tested | Wood-smoke sources: official inventory shared by census blocks, days (heating degrees) and hours |
| `crates/pipeline` (`bruma-pipeline`) | Working, tested | Turns cached public data into the page's static files; the evaluation bench and the bad-nights measure (`bruma-eval`), the winter hindcast (`bruma-hindcast`) |
| `crates/bindings` (`bruma-bindings`) | Working, tested | WebAssembly interface of the model for the page (the wind exercise), through one shared `f32` buffer |
| `crates/assimilation` | Empty | Ensemble estimation from public monitors (a doc comment only) |

The workspace denies `unsafe` (`unsafe_code = "deny"`); only `bruma-bindings` lifts it (`#![allow(unsafe_code)]`) because it exports symbols to WebAssembly. The two physics crates, `bruma-wind` and `bruma-dispersion`, depend solely on `libm = "0.2"` (and the second on the first).

---

## 1. Valley wind adjustment (`bruma-wind`)

### Terrain-following coordinates with unit Jacobian

Points in the domain are represented by $(x, y, \zeta)$, where $h(x, y)$ is terrain elevation above sea level and $\zeta = z - h(x, y) \ge 0$ is height above local ground. Because $\partial z / \partial \zeta = 1$, the transformation Jacobian is identically $1$.

Defining the contravariant vertical velocity through terrain-parallel surfaces as

$$\omega = w - u \frac{\partial h}{\partial x} - v \frac{\partial h}{\partial y},$$

incompressible mass conservation in physical space ($\nabla \cdot \mathbf{u} = 0$) is equivalent to

$$\frac{\partial u}{\partial x} + \frac{\partial v}{\partial y} + \frac{\partial \omega}{\partial \zeta} = 0.$$

Velocities live on a staggered Arakawa C-grid over stretched vertical layers (`Levels::stretched`, default 14 layers starting at $8\text{ m}$ thickness with geometric ratio $1.25$): $u$ on east–west faces, $v$ on south–north faces, and $\omega$ on horizontal layer interfaces, with $\omega = 0$ enforced at the ground ($\zeta = 0$).

### Stability and first-guess flow (`met.rs`)

From a single coarse hourly record (`HourlyMet`: $10\text{ m}$ wind, ~925 hPa wind and altitude, $2\text{ m}$ and ~925 hPa temperatures, cloud fraction, incoming shortwave radiation, and boundary-layer height):

1. **Pasquill–Golder stability:** wind speed, solar radiation, and cloud cover select a Pasquill class (`A`–`F`), mapped to inverse Obukhov length $1/L$ via Golder's (1972) roughness-dependent fit. Friction velocity $u_*$ follows from the Monin–Obukhov surface-layer wind profile at $10\text{ m}$, and convective velocity scale $w_*$ is diagnosed in unstable air ($1/L < 0$). Very shallow nocturnal layers are clamped to a $20\text{ m}$ minimum ($100\text{ m}$ in neutral or unstable air) rather than collapsing to zero volume.
2. **Vertical wind profile and nocturnal drainage:** the background profile interpolates surface similarity flow into the upper-level (~925 hPa) wind. On calm, clear, stable nights (zero shortwave radiation, weak aloft wind, low cloud cover), a shallow katabatic drainage jet proportional to $-\nabla h$ is added near the ground (`Drainage`), causing cold air to slide down valley walls and converge over the valley floor. Note: drainage constants are textbook defaults and have not yet been calibrated against valley stations.

### Variational mass consistency and column-relaxed multigrid (`field.rs`, `poisson.rs`)

To remove discrete divergence $D = \nabla_\zeta \cdot \mathbf{u}_0$ from the first-guess field $\mathbf{u}_0 = (u_0, v_0, \omega_0)$ while penalising vertical displacement more heavily in stable stratification, `mass_consistent` solves the anisotropic cell-centred finite-volume Poisson equation

$$a_h \left( \frac{\partial^2 p}{\partial x^2} + \frac{\partial^2 p}{\partial y^2} \right) + a_v \frac{\partial^2 p}{\partial \zeta^2} = D,$$

with homogeneous Dirichlet conditions ($p = 0$, open flow) on the four lateral sides and top boundary, and homogeneous Neumann conditions ($\partial p / \partial \zeta = 0$, impermeability) at the ground. In `bruma-dispersion::Model::hour`, the vertical weight $a_v$ (`vertical_ease`) is reduced to $0.2$ when $1/L > 0$ (versus $1.0$ otherwise) so stratified air deflects horizontally around hills instead of lifting freely over them.

Because valley cells are much wider than tall ($\Delta x \sim 100\text{--}200\text{ m}$ vs $\Delta \zeta \sim 8\text{ m}$ near the ground), point smoothers stall on vertical coupling. `Multigrid` (`poisson.rs`) therefore combines:

- **Exact tridiagonal column line relaxation** in red–black horizontal checkerboard order (giving deterministic results regardless of scheduling), and
- **2D horizontal semi-coarsening** (aggregating $2 \times 2$ horizontal cells while keeping all vertical layers intact) in a V-cycle hierarchy.

In `crates/wind/tests/mass_consistent.rs`, this solver verifies second-order spatial accuracy on a 3D manufactured solution, matches an independent 6000-sweep dense Gauss–Seidel solver to $10^{-6}$ relative scale, converges to $10^{-8}$ relative residual in $\le 14$ V-cycles across grid sizes $N \in \{32, 64, 97, 128\}$, and reduces maximum divergence over a $150\text{ m}$ Gaussian hill below $2 \times 10^{-6}$ of its initial value.

---

## 2. Lagrangian particle dispersion (`bruma-dispersion`)

### Langevin dynamics and Thomson's well-mixed condition (`plume.rs`)

Each released computational particle carries a smoke mass $m_p$ (grams of $\text{PM}_{2.5}$) and evolves over adaptive sub-steps $\Delta t = \operatorname{clamp}(0.2\,T_{L,w},\, \Delta t_{\min},\, \Delta t_{\max})$.

Horizontal turbulent fluctuations $(u'_{\parallel}, u'_{\perp})$ along and across the local horizontal mean wind evolve by exact Ornstein–Uhlenbeck updates:

$$u'_{\parallel}(t + \Delta t) = a_u u'_{\parallel}(t) + \sigma_u \sqrt{1 - a_u^2}\,\xi_0, \qquad a_u = e^{-\Delta t / T_{L,u}},$$

and similarly for $u'_{\perp}$ with $(a_v, \sigma_v, \xi_1)$.

In the vertical, turbulence $\sigma_w(\zeta)$ varies strongly with height. Tracking the normalised fluctuation $r = w' / \sigma_w$ with exact Ornstein–Uhlenbeck decay $a_w = e^{-\Delta t / T_{L,w}}$ and drift

$$r(t + \Delta t) = a_w r(t) + \sqrt{1 - a_w^2}\,\xi_2 + \frac{\partial \sigma_w}{\partial \zeta} T_{L,w} (1 - a_w), \qquad \Delta \zeta = \bar{w}\,\Delta t + \sigma_w r(t + \Delta t)\,\Delta t,$$

satisfies Thomson's (1987) well-mixed criterion for inhomogeneous Gaussian turbulence (verified in `crates/dispersion/tests/exact.rs` across unstable, neutral, and stable columns).

Boundary reflections act symmetrically:

- **Ground ($\zeta = 0$):** elastic reflection ($\zeta \mapsto -\zeta$, $r \mapsto -r$).
- **Two-sided mixing-height lid ($\zeta = h_m$):** mean vertical motion $\bar{w}\,\Delta t$ may cross $h_m$ (for instance when the boundary layer collapses at dusk or grows past an elevated plume), whereas turbulent displacement reflects whenever it crosses $h_m$ from either below or above. Smoke stranded above a shallow nocturnal layer therefore remains aloft until daytime mixing grows past it (`the_lid_holds_from_above`).
- **Dry deposition:** below `deposition_depth_m` (default $20\text{ m}$), particle mass decays exponentially as $\exp(-v_d \Delta t / d_{\text{dep}})$ with default deposition velocity $v_d = 0.002\text{ m/s}$.

### Boundary-layer turbulence profiles (`turbulence.rs`)

Velocity standard deviations $(\sigma_u, \sigma_v, \sigma_w)$ and Lagrangian time scales $(T_{L,u}, T_{L,v}, T_{L,w})$ follow Hanna (1982) across unstable ($h_m / L < -1$), stable ($h_m / L > 1$ or $1/L > 0.005\ \text{m}^{-1}$, ensuring shallow $20\text{ m}$ inversions where $h_m / L < 1$ are still treated as stable rather than neutral), and neutral regimes.

Near the ground ($\zeta < 0.1\,h_m$, blended linearly into Hanna's profile by $0.2\,h_m$), $T_{L,w}$ is set so that the far-field eddy diffusivity $K_z = \sigma_w^2 T_{L,w}$ matches Monin–Obukhov similarity theory:

$$T_{L,w}^{\text{surface}} = \frac{\kappa u_* \zeta}{\phi_h(\zeta / L)\,\sigma_w^2}.$$

Inside `ValleyFlow`, horizontal velocity spreads are floored at `min_sigma_h` (default $0.3\text{ m/s}$) and height is clamped at `canopy_m` (default $5\text{ m}$) when evaluating roughness-sublayer profiles.

### Measured behaviour and known physical limitation on `main`

Validated across all 68 runs ($n = 340$ sampling arcs, $50\text{--}800\text{ m}$) of the 1956 Project Prairie Grass tracer experiment ([`docs/validation/prairie-grass.md`](validation/prairie-grass.md)):

- Crosswind-integrated concentration achieves $\text{FAC2} = 0.85$ overall ($0.89$ stable, $0.82$ unstable), comparable to a textbook Briggs Gaussian plume ($\text{FAC2} = 0.88$ overall).
- However, on stable nights lateral plume width $\sigma_y$ is systematically too narrow ($\text{FAC2} = 0.53$, $\text{FB} = +1.10$, versus Briggs Gaussian $\text{FAC2} = 0.74$, $\text{FB} = +0.13$). Sub-hourly low-frequency wind meandering in light stable winds is not yet represented by a single high-frequency turbulent floor; consequently, arc peak concentrations on stable nights are overestimated.
- In keeping with project rules, this limitation is reported directly and neighbourhood advice remains locked off (`advice_allowed: false`).

### Bit-for-bit determinism across threads and WebAssembly

Identical inputs and seed produce identical IEEE-754 `f32` bits on 1 to 32 threads and across native CPUs and `wasm32-unknown-unknown`:

1. **Counter-based randomness (`rng.rs`):** `Philox4x32-10` (tested against published Random123 known-answer vectors) draws normals via Box–Muller keyed solely by `(seed, particle_id, step, stream)`. A particle's trajectory never depends on thread scheduling or draw order.
2. **Software transcendentals (`clippy.toml`):** hardware/libc `sin`, `cos`, `exp`, `ln`, `powf`, `cbrt`, and related methods on `f32`/`f64` are banned by Clippy; all transcendental calls go through `libm`.
3. **Fixed-order batch reduction (`plume.rs`):** particles are partitioned into fixed batches, each accumulating residence mass-time (`f64`) into its own `Tally`. Worker threads process disjoint slices of `(batch, tally)` pairs, after which `simulate_hour` sums batch tallies in fixed batch index order—simultaneously computing the batch-to-batch standard error (`sampling_error`) without atomic float races or non-associative thread summation drift.

---

## 3. Static web viewer (`web`)

The web client is a zero-backend static application built with Vite and strict TypeScript:

- **Honesty and safety gates (`advice.ts`, `main.ts`, `vite.config.ts`):**
  - The published page shows an **example night** (`kind: "example"`, `web/public/data/temuco/example`): real terrain and neighbourhood names, invented stoves, weather and three points whose figures the model computes from the inventions. The smoke layer and the wind/stove exercises are **switched off** (`MODEL_BETWEEN_STATIONS = false` in `barrios.ts`): the page draws hatched grey, not smoke. Its values are examples, not measurements, and every figure is marked so on screen. A measured night is only in private builds (`BRUMA_MEASURED=1`), because SINCA publishes no open licence.
  - City-wide *"Ventila"* / *"Cierra"* (*Open up* / *Shut*) windows are computed by `advise()` from the `pm25` arrays of the manifest's stations, skipping `null` entries rather than treating missing data as zero. With the example they come from the three invented points and say so beside the big words; only a private build holds measured readings.
  - The official notice of the Ministry of the Environment comes first on the page, with the link to <https://airechile.mma.gob.cl/>; a past episode is marked as past.
  - A neighbourhood within 1 km of a station (`NEAR_KM` in `barrios.ts`) shows that station's reading, or says "no data" (on the example night the figure shown is that of an example point, and the points A, B, C are not where the real stations are; the distance reported is to the real official station). Farther away the page says "not known", how far the nearest official station is, and links to SINCA; it shows no reading there.
  - The model's value at a station is shown only when `kind` is neither `"example"` nor `"illustration"` (`showModel`).
  - `manifest.advice_allowed` stays `false` until validation beats the three rivals; while it is `false` the page says it gives no neighbourhood advice and that the model is not validated.
  - Production builds strip `kind: "illustration"` smoke layers automatically (`bruma-publish` plugin in `vite.config.ts`).
- **Off-main-thread rendering without `SharedArrayBuffer` (`worker.ts`, `draw.ts`):**
  - (Smoke drawing is off in the published page, see above; the worker and encoding below are what runs when `MODEL_BETWEEN_STATIONS` is turned on.) An ES module Web Worker fetches and validates `terrain.bin` (`int16` little-endian elevations) and optional smoke (`smoke.gz`, `delta-gzip`, or `smoke.bin`; `uint8` log-encoded concentrations $b = \operatorname{round}(255 \ln(1 + c) / \ln(1 + c_{\max}))$).
  - The Worker computes shaded relief contours once per theme change and interpolates smoke frames at up to 10 Hz (`setInterval(..., 100)` when visible and motion is permitted), transferring `Uint8ClampedArray` pixel buffers (`Transferable`) back to the main thread so UI controls remain responsive on low-end phones without requiring cross-origin isolation headers.
- **Offline capability:** at build time, `vite.config.ts` hashes every emitted asset with SHA-256 and generates a cache-first Service Worker (`sw.js`) verified by `web/scripts/offline.mjs`.
