# Sampling error of one run

Written by `scripts/sampling.sh`; do not edit by hand.

75 x 60 cells of 200 m, calm stable night, second hour. Independent runs differ only in the random seed; their mean is the reference, so the reference itself has an error of about 1/sqrt(runs) of the single-run error (cells above 10 % of the peak only). `sampling_error` is the model's one-standard-error bar. This covers only the finite number of particles, not errors in wind or emissions.

| particles per hour | runs | cell-runs | median error of one run | inside 80 % bar | inside 95 % bar |
|---|---|---|---|---|---|
| 2000 | 20 | 16940 | 14 % | 79 % | 93 % |
| 5000 | 20 | 16800 | 8 % | 80 % | 94 % |
| 20000 | 20 | 16820 | 4 % | 80 % | 94 % |

## Reading

- The model's one-standard-error bar is honest for what it covers: the 80 % and
  95 % ranges contain the reference about 80 % and 94 % of the time at every
  particle count.
- The error of one run is 14 %, 8 % and 4 % at 2000, 5000 and 20000 particles
  here. The figures I quoted before (21 % at 5000) came from an unrecorded run on
  a larger domain with a different measure and should not be used; this table
  has a script.
- The bar says nothing about wind, emissions or the model's physics; those are
  what the winter bench measures.
