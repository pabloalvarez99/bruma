# Where a model could help, 2025 winter: simple methods are as good or better

Scored on 2026-12-29 with `bruma-eval`, model setting F, by the rules of
`where-it-helps-protocol.md`. Calibration, not a test: the report weeks had been
seen. Errors are whole-winter figures against readings of SINCA (Ministerio del
Medio Ambiente). RMSE in µg/m³ on the report weeks, lower is better.

## A neighbourhood without a station

Each of the three stations hidden in turn.

| Estimate | Whole night | Night | Morning |
|---|---|---|---|
| Nearest station | 41.4 | 48.4 | 13.1 |
| Mean of the other two | 41.7 | 48.8 | 12.4 |
| Model | 57.0 | 64.2 | 33.2 |
| Model + other stations | 55.7 | 62.6 | 33.5 |

**The model loses**, whole night, night and morning. On this evidence a map by
neighbourhood from the model is not justified: the nearest station says more
about a place than the model does. The test has only three places, all urban.

## The last attempt: the nearest station moved by the model's pattern

Rule in `nearest-station-protocol.md`, committed before this was computed. Its
station-hours are those where both model values exist, a few less than above.

| Estimate | Whole night | Night | Morning |
|---|---|---|---|
| Nearest station | 41.4 | 48.5 | 13.1 |
| Mean of the other two | 41.7 | 48.9 | 12.4 |
| Nearest station x model ratio | 58.7 | 67.9 | 25.2 |

**It loses**, whole night, night and morning, resampling nights and resampling
weeks. The subject is closed: no other form of it is tried.

## The next 1 to 6 hours

Model corrected with the station against "as now", on the whole night.

| Hours ahead | Against "as now" | Against the best simple method |
|---|---|---|
| 1, 2 | loses | loses ("as now" with the hourly shape) |
| 3, 4 | tie | loses (the same) |
| 5 | wins | loses (the same) |
| 6 | wins | tie (CAMS x hour factor) |

**At no horizon does it beat the best simple method.** A short-range forecast
from the model is not justified either.

## Warning bad nights

Superseded by `warnings-protocol.md`, which fixes the main measure; its results
are to be written separately.
