# Vertical time scale in stable air

Rule written before the runs: `protocol.md`, addendum of 2026-12-29. Tables by
`prairie_grass <data> vertical` (odd runs, where it was chosen) and
`vertical-even` (even runs, test). Meander already on. Crosswind-integrated
concentration Cy, stable runs. "ratio" is the median predicted/observed on the
arcs at 50, 100, 200, 400, 800 m.

Chosen on the odd runs: **T_w x1.5, mixing height x1** (lowest mean squared log
ratio with arc-maximum FAC2 >= 0.75; x2 scores lower but arc-maximum FAC2 drops
to 0.67 and fails the proviso). Mixing height made no useful difference.

## Odd runs (calibration)

| T_w x | h x | Cy FAC2 | Cy FB | Cy NMSE | mean ln2 Cy | arc max FAC2 | ratio 50..800 |
|---|---|---|---|---|---|---|---|
| 1 | 1 | 0.84 | -0.44 | 1.38 | 0.555 | 0.79 | 1.01 1.10 1.25 1.42 1.64 |
| 1 | 2 | 0.84 | -0.46 | 1.48 | 0.590 | 0.79 | 1.01 1.11 1.27 1.47 1.62 |
| 1 | 4 | 0.84 | -0.46 | 1.48 | 0.594 | 0.79 | 1.00 1.13 1.26 1.44 1.59 |
| 1.25 | 1 | 0.85 | -0.38 | 1.45 | 0.496 | 0.80 | 0.94 1.01 1.13 1.24 1.30 |
| 1.25 | 2 | 0.85 | -0.41 | 1.51 | 0.524 | 0.80 | 0.95 1.02 1.12 1.29 1.30 |
| 1.25 | 4 | 0.85 | -0.41 | 1.53 | 0.529 | 0.80 | 0.94 1.03 1.14 1.30 1.30 |
| 1.5 | 1 | 0.88 | -0.31 | 1.48 | 0.452 | 0.81 | 0.91 0.95 0.95 1.07 1.13 |
| 1.5 | 2 | 0.85 | -0.35 | 1.57 | 0.490 | 0.79 | 0.91 0.95 0.95 1.14 1.14 |
| 1.5 | 4 | 0.85 | -0.36 | 1.59 | 0.498 | 0.80 | 0.91 0.94 0.96 1.13 1.13 |
| 2 | 1 | 0.88 | -0.21 | 1.57 | 0.438 | 0.67 | 0.84 0.77 0.78 0.86 0.91 |
| 2 | 2 | 0.88 | -0.25 | 1.59 | 0.472 | 0.64 | 0.84 0.77 0.81 0.90 0.95 |
| 2 | 4 | 0.88 | -0.25 | 1.58 | 0.478 | 0.61 | 0.85 0.77 0.81 0.86 0.93 |

## Even runs (test, scored once)

| T_w x | h x | Cy FAC2 | Cy FB | Cy NMSE | mean ln2 Cy | arc max FAC2 | ratio 50..800 |
|---|---|---|---|---|---|---|---|
| 1 | 1 | 0.93 | -0.13 | 0.12 | 0.149 | 0.80 | 0.98 1.09 1.26 1.38 1.52 |
| 1 | 2 | 0.93 | -0.14 | 0.15 | 0.162 | 0.82 | 0.97 1.09 1.23 1.40 1.54 |
| 1 | 4 | 0.94 | -0.14 | 0.14 | 0.162 | 0.82 | 0.98 1.09 1.23 1.40 1.52 |
| 1.25 | 1 | 0.95 | -0.05 | 0.13 | 0.103 | 0.80 | 0.90 0.98 1.14 1.20 1.24 |
| 1.25 | 2 | 0.95 | -0.07 | 0.14 | 0.112 | 0.82 | 0.90 0.98 1.12 1.22 1.30 |
| 1.25 | 4 | 0.95 | -0.07 | 0.14 | 0.116 | 0.82 | 0.90 0.97 1.13 1.21 1.27 |
| 1.5 | 1 | 0.95 | +0.02 | 0.15 | 0.092 | 0.80 | 0.88 0.90 0.97 1.04 1.12 |
| 1.5 | 2 | 0.95 | -0.00 | 0.15 | 0.099 | 0.80 | 0.86 0.89 0.99 1.06 1.13 |
| 1.5 | 4 | 0.95 | -0.00 | 0.15 | 0.100 | 0.80 | 0.87 0.89 0.98 1.07 1.16 |
| 2 | 1 | 0.98 | +0.14 | 0.22 | 0.115 | 0.68 | 0.80 0.76 0.82 0.84 0.89 |
| 2 | 2 | 0.96 | +0.11 | 0.21 | 0.117 | 0.67 | 0.79 0.76 0.82 0.88 0.93 |
| 2 | 4 | 0.97 | +0.11 | 0.21 | 0.120 | 0.68 | 0.80 0.76 0.82 0.87 0.90 |

## Reading

- Even runs agree: mean squared log ratio 0.149 to 0.092, far-downwind ratio at
  800 m 1.52 to 1.12, arc-maximum FAC2 unchanged at 0.80, FB -0.13 to +0.02.
- Physical reason: Hanna's vertical Lagrangian time scale is short near the
  ground in stable air, so particles forget their vertical velocity quickly and the
  vertical spread grows too slowly with distance. A longer scale lets them
  keep their velocity longer and spread faster. This is the reading of the measured
  effect; we did not isolate it further. x2 over-corrects (ratio < 1 and arc maximum worse).
- Green Glow (`green-glow.md`) was not used to choose it and agrees: Cy FAC2
  0.50 to 0.71, above the Gaussian's 0.61.
- It is now the default (`Config::stable_tw_factor` = 1.5). Whether it helps
  town smoke is for the 2025 bench.
