# Cost of one simulated hour

Written by `scripts/scaling.sh`; do not edit by hand.

150 x 120 x 14 cells (30 x 24 km), calm stable night, second hour of a run, so two hours of particles are aloft. Includes the wind solve.

AMD Ryzen 7 7700X 8-Core Processor, 16 logical CPUs, 2026-12-29, load 8.27 before the run.

| particles per hour | threads | seconds | peak memory, MB |
|---|---|---|---|
| 1000 | 1 | 0.24 | 15 |
| 1000 | 8 | 0.38 | 15 |
| 10000 | 1 | 2.16 | 16 |
| 10000 | 8 | 0.50 | 16 |
| 100000 | 1 | 20.08 | 21 |
| 100000 | 8 | 6.82 | 21 |
| 1000000 | 1 | 232.85 | 108 |
| 1000000 | 8 | 43.88 | 105 |
