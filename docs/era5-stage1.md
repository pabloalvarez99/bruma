# Stage 1: 2025 again with ERA5 mixing height. The tie holds

`datos`, 2026-12-29. Point 1 of the first amendment of
`more-winters-protocol.md`: before 2023 or 2024 is run, 2025 is run once with
the same source of mixing height as theirs, the factors and coefficients are
fitted again on its choosing weeks, and its report weeks are read. If that
change alone loses the tie with the model of the main table, stage 2 stops.

It does not. Stage 2 may run.

Calibration, not a test: these weeks had been seen. Setting F, model plus floor,
90 report nights, 4332 station-hours. No setting was changed.

| RMSE, µg/m³ | Whole night | Night | Morning |
|---|---|---|---|
| Weather service's mixing height (main table) | 54.2 | 60.6 | 33.7 |
| ERA5 mixing height | 54.2 | 60.6 | 33.8 |

ERA5 minus the main table, same station-hours, 95 % intervals (10 000
resamples, fixed seed):

| | Resampling nights | Resampling weeks | Verdict |
|---|---|---|---|
| Whole night | −0.14 to +0.10 | −0.16 to +0.12 | tie |
| Night | −0.21 to +0.09 | −0.24 to +0.12 | tie |
| Morning | −0.01 to +0.30 | +0.01 to +0.30 | tie |

(A loss is judged on nights, so the morning is a tie by the rule; by weeks alone
ERA5 is worse there, by at most 0.3.)

Against the five rivals the whole night is still a tie with each. One part of one
verdict moves: at night against the hourly mean, a tie becomes a win, because
the upper end of the weekly interval goes from +0.1 to −0.0. That is a change in
the last decimal, not a gain, and the main table is not changed by it.

The night mean over the measured one stays at 0.82 (limit 1.10).

The nights needed for the main measure (point 7) are already written in
`more-winters-protocol.md`, before any run on 2021 to 2024.

To repeat: `scripts/bad-nights-run.sh --run 1`; then `bruma-eval CACHE --model
2025-F-era5` and `--model 2025-F` for the tables; `git apply
scripts/power/era5-compare.patch` and `bruma-eval CACHE --compare
2025-F-era5,2025-F` for the differences. Nothing here holds a station reading.
