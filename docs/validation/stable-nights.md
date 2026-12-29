# Stable nights: calibration and test on Prairie Grass

Written by `prairie_grass <data> split`; do not edit by hand.

The lateral meander of `CALIBRATED` was chosen on the odd runs only. Even runs were scored afterwards, once. Not blind: the all-run scores of the unchanged model had been seen, and the Briggs curves of the Gaussian rival descend in part from this experiment, which favours the rival.

## Crosswind-integrated concentration

| set | model | n | FAC2 | FB | NMSE |
|---|---|---|---|---|---|
| odd (calibration) | particles, before | 75 | 0.84 | -0.44 | 1.41 |
| odd (calibration) | particles, meander | 75 | 0.84 | -0.44 | 1.38 |
| odd (calibration) | Gaussian (Briggs) | 75 | 0.89 | +0.02 | 0.68 |
| even (test) | particles, before | 95 | 0.93 | -0.13 | 0.12 |
| even (test) | particles, meander | 95 | 0.93 | -0.13 | 0.12 |
| even (test) | Gaussian (Briggs) | 95 | 0.95 | +0.24 | 0.30 |

## Lateral spread sigma_y

| set | model | n | FAC2 | FB | NMSE |
|---|---|---|---|---|---|
| odd (calibration) | particles, before | 75 | 0.55 | +1.15 | 14.77 |
| odd (calibration) | particles, meander | 75 | 0.83 | +0.18 | 3.25 |
| odd (calibration) | Gaussian (Briggs) | 75 | 0.68 | +0.19 | 4.03 |
| even (test) | particles, before | 95 | 0.52 | +1.06 | 8.07 |
| even (test) | particles, meander | 95 | 0.88 | +0.12 | 1.76 |
| even (test) | Gaussian (Briggs) | 95 | 0.78 | +0.07 | 2.13 |

## Arc maximum

| set | model | n | FAC2 | FB | NMSE |
|---|---|---|---|---|---|
| odd (calibration) | particles, before | 75 | 0.35 | -1.26 | 14.51 |
| odd (calibration) | particles, meander | 75 | 0.79 | -0.01 | 1.07 |
| odd (calibration) | Gaussian (Briggs) | 75 | 0.56 | -0.46 | 4.19 |
| even (test) | particles, before | 95 | 0.37 | -0.94 | 4.95 |
| even (test) | particles, meander | 95 | 0.80 | +0.17 | 0.57 |
| even (test) | Gaussian (Briggs) | 95 | 0.63 | -0.18 | 0.95 |

## Reading

- Why the particle plume lost on stable nights: it was too narrow across the wind
  (sigma_y FAC2 0.52 to 0.55, bias +1.1). Hanna's horizontal time scale near the
  ground is a few seconds, so eddies decorrelate long before the wind direction
  has swung. A floor of 30 s with sigma_v of at least 0.2 m/s (`Config::min_tl_h`)
  was the best of 16 combinations on the odd runs, and it did the same on the
  even runs, which were scored once afterwards.
- With it the particle model beats the Gaussian rival on the spread and on the
  arc maximum in both sets.
- Not fixed: the crosswind-integrated concentration is too high far downwind
  (median predicted/observed 1.6 at 800 m, odd runs). Neither the mixing height,
  the vertical time scale nor deposition removed this without breaking
  something else (see `prairie_grass <data> diagnose`). On odd runs the Gaussian
  still wins this score; on even runs the particle model does. It is a tie, not
  a win.
- Independent test on Green Glow (Hanford 1959, stable nights, other site and tracer): `green-glow.md`. The meander carries over; the Gaussian rival is not beaten clearly.
