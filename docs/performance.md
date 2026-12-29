# Cost of one simulated hour

Written by `scripts/scaling.sh`; do not edit by hand.

Calm stable night, 14 levels, 200 m cells, one source every 500 m in the middle third of the domain on each side, second hour of a run, so two hours of particles are aloft. Includes the wind solve.

AMD Ryzen 7 7700X 8-Core Processor, 16 logical CPUs, 2026-12-29, load 37.99 before the run.

Load was 37.99, at or above the 5 threads used, so other jobs were competing: the times are inflated, most of all the single-thread rows. Repeat on a quiet machine before quoting them. Memory does not depend on the load.

## Particles and threads, 150 x 120 cells

| cells | km | sources | particles per hour | threads | seconds | peak memory, MB |
|---|---|---|---|---|---|---|
| 150 x 120 | 30 x 24 | 320 | 1000 | 1 | 0.35 | 15 |
| 150 x 120 | 30 x 24 | 320 | 1000 | 5 | 2.34 | 15 |
| 150 x 120 | 30 x 24 | 320 | 10000 | 1 | 18.03 | 16 |
| 150 x 120 | 30 x 24 | 320 | 10000 | 5 | 7.74 | 16 |
| 150 x 120 | 30 x 24 | 320 | 100000 | 1 | 24.97 | 21 |
| 150 x 120 | 30 x 24 | 320 | 100000 | 5 | 7.90 | 21 |
| 150 x 120 | 30 x 24 | 320 | 1000000 | 1 | 371.79 | 108 |
| 150 x 120 | 30 x 24 | 320 | 1000000 | 5 | 126.88 | 108 |

## Domain size, 20000 particles per hour, 5 threads

| cells | km | sources | particles per hour | threads | seconds | peak memory, MB |
|---|---|---|---|---|---|---|
| 75 x 60 | 15 x 12 | 80 | 20000 | 5 | 0.92 | 7 |
| 150 x 120 | 30 x 24 | 320 | 20000 | 5 | 1.11 | 17 |
| 300 x 240 | 60 x 48 | 1280 | 20000 | 5 | 1.91 | 55 |
| 450 x 360 | 90 x 72 | 2880 | 20000 | 5 | 5.26 | 118 |
| 600 x 480 | 120 x 96 | 5120 | 20000 | 5 | 7.36 | 207 |

## What the table says

Memory grows with the cells and the particles, not with the number of sources. Time per hour grows far more slowly than the area, because most of it goes to the particles, not to the wind solve. A night of 16 hours costs 16 times the seconds of one hour, plus the spin-up hours if run cold. What limits a run is the noise from the number of particles, not the size of the domain: see `docs/sampling.md`.
