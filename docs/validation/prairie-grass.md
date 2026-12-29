# Prairie Grass validation

Written by `scripts/validate-prairie-grass.sh`; do not edit by hand.

68 of 68 runs have a usable tracer and wind/temperature profile. Each arc of each run is one pair. FAC2 is the fraction within a factor of two (1 is best), FB the fractional bias (0 is best; positive means the model is low), NMSE the normalised mean square error (0 is best). Nothing is fitted to the tracer.

Read with care. This is not a blind test: after a first comparison the vertical time scale near the ground was changed from Hanna's to the one implied by Monin-Obukhov diffusivity (theory, no constant tuned to these data). The plain Gaussian plume is still as good or better on many scores, above all on stable nights, where the particle plume is too narrow across the wind: real light winds meander in ways this turbulence scheme does not have.

## Crosswind-integrated concentration

| runs | model | n | FAC2 | FB | NMSE |
|---|---|---|---|---|---|
| all | bruma particles | 340 | 0.85 | -0.20 | 0.65 |
| all | Gaussian (Briggs) | 340 | 0.88 | +0.21 | 0.52 |
| stable | bruma particles | 170 | 0.89 | -0.27 | 0.74 |
| stable | Gaussian (Briggs) | 170 | 0.92 | +0.14 | 0.47 |
| unstable | bruma particles | 170 | 0.82 | -0.07 | 0.10 |
| unstable | Gaussian (Briggs) | 170 | 0.84 | +0.34 | 0.52 |

## Lateral spread sigma_y

| runs | model | n | FAC2 | FB | NMSE |
|---|---|---|---|---|---|
| all | bruma particles | 340 | 0.71 | +0.04 | 0.99 |
| all | Gaussian (Briggs) | 340 | 0.81 | +0.20 | 0.94 |
| stable | bruma particles | 170 | 0.53 | +1.10 | 11.16 |
| stable | Gaussian (Briggs) | 170 | 0.74 | +0.13 | 3.01 |
| unstable | bruma particles | 170 | 0.89 | -0.24 | 0.28 |
| unstable | Gaussian (Briggs) | 170 | 0.89 | +0.24 | 0.34 |

## Arc maximum (Gaussian across the wind)

| runs | model | n | FAC2 | FB | NMSE |
|---|---|---|---|---|---|
| all | bruma particles | 340 | 0.56 | -0.93 | 13.48 |
| all | Gaussian (Briggs) | 340 | 0.68 | -0.25 | 2.89 |
| stable | bruma particles | 170 | 0.36 | -1.10 | 9.66 |
| stable | Gaussian (Briggs) | 170 | 0.60 | -0.31 | 2.43 |
| unstable | bruma particles | 170 | 0.76 | +0.37 | 0.90 |
| unstable | Gaussian (Briggs) | 170 | 0.76 | -0.07 | 0.45 |

## Median predicted / observed crosswind-integrated concentration by arc

| arc | bruma stable | bruma unstable |
|---|---|---|
| 50 m | 0.99 | 0.90 |
| 100 m | 1.10 | 1.09 |
| 200 m | 1.25 | 1.27 |
| 400 m | 1.40 | 1.59 |
| 800 m | 1.58 | 2.21 |
