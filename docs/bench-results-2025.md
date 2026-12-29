# Calm-air candidates on the 2025 winter

Written on 2026-12-29 from `bruma-eval`, following `bench-protocol.md`. This is
the calibration winter: **it is not a test of the model**. 2026 was not read.
Errors are compared against readings of SINCA (Ministerio del Medio Ambiente).

```
Calm-air candidates, whole night, RMSE µg/m³ (CSI of bad hours).
Choosing weeks: 91 nights, 4549 station-hours. Other weeks: 90 nights, 4412 station-hours.
                      choose, as is      choose, x   other, as is       other, x
persistence             54.8 (0.24)    49.5 (0.19)    62.7 (0.28)    57.1 (0.24)
hourly mean             48.7 (0.13)    48.5 (0.00)    57.9 (0.14)    58.4 (0.00)
CAMS                    56.9 (0.00)    51.6 (0.10)    67.5 (0.00)    59.2 (0.13)
CAMS x hour factor      51.8 (0.18)    50.2 (0.13)    57.4 (0.27)    56.8 (0.20)
model A                 57.8 (0.34)    44.0 (0.29)    69.1 (0.31)    57.2 (0.24)
model B                 54.5 (0.34)    43.7 (0.30)    66.0 (0.31)    56.7 (0.25)
model C                 52.6 (0.34)    43.8 (0.29)    63.3 (0.31)    56.5 (0.26)
model D                 49.4 (0.33)    43.9 (0.29)    60.8 (0.31)    56.6 (0.26)
model E                 46.5 (0.30)    44.5 (0.26)    58.0 (0.31)    56.7 (0.26)
model F                 54.6 (0.34)    43.6 (0.30)    65.9 (0.32)    56.7 (0.26)
model G                 52.0 (0.34)    43.8 (0.29)    64.4 (0.31)    56.7 (0.26)
```

"x" is one factor per row, fitted on the choosing weeks only.

## Reading

- **Chosen: F** (B plus the 30 s floor on the Lagrangian time scale). B had the
  lowest error of A to E on the choosing weeks with its factor; F then lowered it
  from 43.7 to 43.6, and G (43.8) did not lower F. A to E are within 0.8 µg/m³ of
  each other: the choice barely matters.
- **Choosing weeks, with factor:** every candidate beats every rival, but the
  factor was fitted on these very weeks.
- **Verdict (what the page says): a tie with every rival.** Drawing whole nights
  of the other weeks 10,000 times, the 95 % interval of the difference in RMSE
  between F and each rival with its factor includes zero. These are the numbers
  in `web/public/data/temuco/scores.json`.
- **F and G end in a tie.** No further model (H) is looked for on these nights.
- **Other weeks, with factor:** F (56.7) is level with CAMS x hour factor (56.8)
  and persistence (57.1). A difference this small is not a win.
- **Without factor, rivals win.** On the other weeks F (65.9) does worse than the
  hourly mean (57.9), CAMS x hour factor (57.4) and repeating yesterday (62.7).
- No method is good at announcing bad hours: the highest CSI is 0.34.

The hourly mean and CAMS x hour factor learn from every other night of the
winter, both halves. The last night (29 September) has no hours after midnight.
