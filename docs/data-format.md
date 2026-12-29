# Static episode data format (`v1`)

The web viewer (`web/`) reads static files from `data/<city>/<episode>/` with no backend server. This document specifies version `1` of that format as validated by [`web/src/data.ts`](../web/src/data.ts), [`web/src/worker.ts`](../web/src/worker.ts), and [`web/vite.config.ts`](../web/vite.config.ts) on `main`.

## Files in an episode directory

| File | Required | Type | Contents |
| --- | --- | --- | --- |
| `manifest.json` | Yes | UTF-8 JSON | Episode metadata, hourly timestamps, station readings, grid dimensions, and source attributions |
| `places.json` | Yes | UTF-8 JSON | Named neighbourhoods/places (`[{"name": string, "lat": number, "lon": number}, ...]`) |
| `terrain.bin` | Yes (`manifest.terrain.file`) | Binary (`int16` LE) | Area-averaged elevation in metres above sea level, `nx * ny` cells |
| `smoke.bin` | Only when `manifest.smoke !== null` | Binary (`uint8`) | Log-encoded hourly ground-level $\text{PM}_{2.5}$ frames, `T * ny * nx` bytes |

---

## `manifest.json`

```json
{
  "version": 1,
  "city": "temuco",
  "episode": "2025-07-03",
  "kind": "reconstruction",
  "generated_at": "2026-12-28T00:00:00Z",
  "advice_allowed": false,
  "utc_offset_minutes": -240,
  "times": ["2025-07-03T16:00:00Z", "2025-07-03T17:00:00Z"],
  "bbox": [-72.72, -38.81, -72.50, -38.67],
  "terrain": { "file": "terrain.bin", "nx": 240, "ny": 196 },
  "smoke": { "file": "smoke.bin", "nx": 64, "ny": 52, "max_ugm3": 800 },
  "uncertainty": null,
  "stations": [
    {
      "id": "901",
      "name": "Las Encinas",
      "lon": -72.619012,
      "lat": -38.748651,
      "pm25": [28.0, null]
    }
  ],
  "sources": [
    {
      "name": "© OpenStreetMap contributors",
      "url": "https://www.openstreetmap.org/copyright",
      "license": "ODbL 1.0",
      "retrieved": "2026-12-28"
    }
  ]
}
```

### Field rules and invariants

- **`version`:** must equal `1` (`checkManifest` rejects any other integer).
- **`kind`:** one of:
  - `"reconstruction"` — historical episode with measured station series.
  - `"forecast"` — forward run (note: forecast generation is not yet implemented on `main`).
  - `"illustration"` — contains a synthetic smoke raster for local UI inspection. Labelled on screen as non-model output, and automatically stripped (`smoke` set to `null`, file deleted, `kind` converted to `"reconstruction"`) by `npm run build` unless `BRUMA_ILLUSTRATION=1` is set.
- **`advice_allowed`:** boolean gate. Must remain `false` until the dispersion model is calibrated and beats persistence, hourly climatology, and CAMS on full winter station hold-outs. While `false`, the UI suppresses neighbourhood advice and warns whenever `smoke !== null`.
- **`utc_offset_minutes`:** fixed local offset from UTC for the episode (e.g. `-240` for Chile continental winter time, UTC−4). Display clocks use this offset rather than the visitor's browser time zone (`clock()` in `web/src/data.ts`).
- **`times`:** array of $T$ hourly ISO-8601 UTC timestamps.
- **`bbox`:** `[west, south, east, north]` in WGS84 decimal degrees. Both `terrain` and `smoke` grids span this bounding box uniformly in longitude and latitude.
- **`stations[].pm25`:** array of length $T$ (enforced by `checkManifest`). Each entry is either a finite number in $\mu\text{g/m}^3$ or `null`. **Missing readings must be `null`, never `0` and never interpolated.**
- **`uncertainty`:** either `null` or an array of length $T$ of `{"lo": number, "hi": number}` multiplicative range factors (enforced by `checkManifest`). When `null` alongside a modelled smoke layer, the UI states that no error margin is available yet.
- **`sources`:** array of attribution records rendered verbatim in the *"How this was made and where the data comes from"* (`<details>`) disclosure, including source URL, licence name, and `YYYY-MM-DD` retrieval date.

---

## Binary grids

Unlike the internal Rust physics grids (`bruma-wind` and `bruma-dispersion`, which use metric coordinates with row `0` at the **south** edge), web binary rasters are regular in longitude/latitude over `bbox` with **row `0` at the north edge** (`lat` decreasing with row index `j`, `lon` increasing with column index `i`, cell-centred).

### `terrain.bin`

- **Element type:** signed 16-bit little-endian integer (`Int16Array` on little-endian hosts), metres above mean sea level.
- **Byte length:** `2 * terrain.nx * terrain.ny` (checked on load by `web/src/worker.ts`).
- **Layout:** row-major, index `j * terrain.nx + i`, `j = 0` at `north`, `i = 0` at `west`.

### `smoke.bin`

- **Element type:** unsigned 8-bit integer (`Uint8Array`).
- **Byte length:** `times.length * smoke.ny * smoke.nx` (checked on load by `web/src/worker.ts`).
- **Layout:** time-major `(t * smoke.ny + j) * smoke.nx + i`.
- **Encoding:** a ground-level concentration $c \ge 0$ ($\mu\text{g/m}^3$ from modelled sources) is stored with logarithmic compression up to `max_ugm3` ($c_{\max}$):

  $$b = \min\!\left(255,\ \operatorname{round}\!\left(255 \frac{\ln(1 + c)}{\ln(1 + c_{\max})}\right)\right).$$

  `decodeSmoke(b, max_ugm3)` in `web/src/data.ts` recovers $c$ via:

  $$c = \exp\!\left(\frac{b}{255}\ln(1 + c_{\max})\right) - 1.$$

  At $c_{\max} = 500\ \mu\text{g/m}^3$, quantisation error stays within $2\% + 0.01\ \mu\text{g/m}^3$ across $[0, 500]$ (`web/test/core.test.ts`). Byte `255` indicates saturation ($c \ge c_{\max}$).
