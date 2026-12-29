# Cost of one simulated hour

Written by `scripts/scaling.sh`; do not edit by hand.

Calm stable night, 14 levels, 200 m cells, one source every 500 m in the middle third of the domain on each side, second hour of a run, so two hours of particles are aloft. Includes the wind solve.

AMD Ryzen 7 7700X 8-Core Processor, 16 logical CPUs, 2026-12-29, load 37.99 before the run.

Times are only trustworthy when the load printed above is below the number of threads used. This run had a load of 38 because other jobs of the team were running, so the single-thread rows are inflated several times over (compare 10000 particles, 1 thread: 2.2 s on a quiet machine, 18 s here). Memory does not depend on the load. A night of 16 hours costs 16 times the seconds of one hour, plus the same again for the 8 hours of spin-up if run cold.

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

## What fits

Memory grows with the cells (about 0.4 MB per 1000 cells) and the particles,
not with the number of sources: a 120 x 96 km domain with 5000 sources needs
about 210 MB. Time per hour grew 8x from 15 x 12 km to 120 x 96 km (64x the
area) at 20000 particles per hour, since the cost is mostly in the particles
and the wind solve is a minor part. On a quiet machine, a city of 120 x 96 km
simulates a 16-hour night in about two minutes at 5 threads (7.4 s per hour,
measured under load: an upper bound). Size is not the limit on the test machine; noise
from the number of particles is the limit; its script is still to be written.
