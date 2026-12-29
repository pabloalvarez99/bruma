# Model plus background, 2025 winter: a tie over the whole night

Scored on 2026-12-29 with `bruma-eval`, by the rule of
`background-protocol.md`. Calibration, not a test: the report weeks had been
seen. The model runs with setting F, chosen by `bench-protocol.md` once F and G
had finished; the earlier figures with B differ by 0.1 at most.

90 report nights, 4332 station-hours; factors fitted on 91 choosing nights.
RMSE in µg/m³, lower is better.

| Forecast | Whole night | Night | Morning |
|---|---|---|---|
| Yesterday | 57.2 | 65.9 | 25.3 |
| Hourly mean | 58.5 | 67.4 | 26.1 |
| CAMS x hour factor | 56.8 | 65.1 | 27.0 |
| CAMS x factor | 59.3 | 67.5 | 30.6 |
| Last hour (11:00) | 56.4 | 62.7 | 36.3 |
| Model alone | 56.5 | 63.7 | 32.8 |
| **Model + floor (the method)** | **54.2** | **60.6** | **33.7** |
| Model + fitted CAMS (dropped) | 52.7 | 59.1 | 31.8 |

The model-alone figure differs from `scores.json` (56.7) because this table
uses only the station-hours that also have a last hour.

## Verdicts for the method

- **Whole night: a tie with all five rivals.** It is not shown to be better than
  the model alone either: resampling nights the difference excludes zero,
  resampling weeks it does not, and a win needs both.
- **Night (18:00 to 05:59):** wins against yesterday, CAMS x factor and the model
  alone; a tie with the hourly mean, CAMS x hour factor and the last hour.
- **Morning (06:00 to 10:59):** loses to yesterday and to the hourly mean; a tie
  with the other rivals.

## Double counting

- The fitted CAMS form fails check (i): `b` is 1.28, not under 0.5, so it adds
  CAMS's smoke to ours. It is dropped, and its 52.7 is not a result of ours.
- Check (ii) passes for both forms: the night mean is 0.82 (floor) and 0.88
  (fitted CAMS) of the measured one.
- Check (iii): on evening hours the floor does worse than the fitted CAMS (73.4
  against 71.8 on the report weeks, 49.6 against 48.4 on the choosing ones).

## What follows

`scores.json` and the page stay as they are: the model without background, a tie.
