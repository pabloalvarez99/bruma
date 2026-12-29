# Warning the bad nights: the main measure, rule written before computing

Written on 2026-12-29 by `motor`, before this measure was computed on any night
beyond what `where-it-helps-protocol.md` (test 3) already fixed. `motor` has read
no scored figure of test 3. The 2025 report weeks were seen by others, so on them
this is calibration, not a test. 2026 stays closed.

For a family the useful thing is not an RMSE 3 points lower. It is being told on
the nights that are bad, and not being told on the nights that are not. This
measure becomes the main one on the page. RMSE stays on the trust page.

## What is counted

- **Unit:** a station-night with at least 13 of its 17 hours (18:00 to 10:59)
  valid. Resampling always draws whole nights, all stations together.
- **Bad:** the mean of those hours reaches a level: 50, 80, 110, 170 µg/m³. The
  official levels are 24-hour means; applying them to the 18:00 to 10:59 mean is
  our decision, and the page says so. Headline level: **80** (alert), fixed here;
  the others are shown beside it.
- **Methods, issued at noon for the coming night:** model plus floor (ours, as in
  `background-protocol.md`), model alone, yesterday's night, hourly mean, CAMS x
  factor, CAMS x hour factor, last hour. Every factor and coefficient is the one
  fitted on the choosing weeks, nothing refitted. A method **warns** when its
  forecast night mean reaches the level.
- **Counts per method and level:** bad nights, warned bad nights (hits), missed
  bad nights, warnings given, false alarms (warned, not bad), and the share of
  warnings that were right.

## Verdict against each rival

A method that warns every night never misses, so counts alone are not enough.
For ours against each rival, on the same station-nights, at the official level:

1. The difference in **missed** nights and the difference in **false alarms**
   (ours minus rival), each with a 95 % interval from 10 000 draws of whole
   nights (fixed seed) and from whole weeks.
2. **Ours wins** if one of the two is lower with both intervals excluding zero and
   the other is not higher in its point estimate. **Ours loses** if the rival wins
   by the same rule. Anything else is a **tie**.
3. **Equal warnings, as a check:** each rival is also given the same number of
   warnings as ours, taking its highest forecasts first, and the misses are
   compared. If that comparison points the other way from rule 2, the verdict is
   a tie and the page says it depends on how often a method warns.
4. A level with fewer than 10 bad nights (nights on which at least one station is
   bad) gets counts and no verdict.

## Which nights

1. The 90 report nights of 2025 (calibration: already seen).
2. Then 2023 and 2024 by `more-winters-protocol.md`: same rule, pooled, with the
   same sign of the difference in both winters or else a tie. This is the test.

## What the page shows

- Per level, for the method: bad nights, warned, missed, false alarms, in plain
  words, with the hours used and the note about the official 24-hour levels.
- Against each rival: the verdict only. Counts of rivals, built from SINCA
  readings, stay on the bench. No SINCA reading goes to git or to the page.
- `advice_allowed` stays false unless, at level 80, the verdict is a win against
  yesterday, the hourly mean and both CAMS forms, on 2023 and 2024.
- Nights without enough valid hours, or without CAMS for the floor, are counted
  and said, not filled in.

## What it does not do

It warns from a point forecast. Warning from the upper end of the range is a
different method and would need its own rule. A warning here is a statement
about the night's mean, not about any hour.

## Closed on 2026-12-29 at the request of `datos`, before anything runs

- **Same hours.** A method's forecast night mean is taken over the same valid
  hours as the observed one. A station-night that lacks any method (no CAMS, no
  floor, no last hour, no yesterday) is out for every method, and the number left
  out is printed.
- **Equal warnings, which forecasts rank.** For this check only, the hourly mean
  is the mean of the choosing weeks, the same for every night of a winter. Its
  forecasts then tie within a station, and a tie is not broken by looking at the
  measurement: the misses of that rival are the expected ones for a random choice
  among the tied forecasts. The other rivals rank by their own forecasts. (A
  leave-one-night-out mean would rank the cleanest nights highest, because the
  night itself is left out of its own mean.) The verdict of rule 2 keeps the
  hourly mean as the bench computes it for the main table.

## Amendment: levels, hour, which error is worse, and the official forecast

Written on 2026-12-29 by `datos` at the orchestrator's request, before any run
on 2021 to 2024. The 2025 calibration differences had been seen. Nothing below
changes how a night is counted or how rule 2 decides.

### Official levels

In force: D.S. 12/2011, on the 24-hour mean of PM2.5: alert 80 to 109,
pre-emergency 110 to 169, emergency 170 or more; the daily norm is 50
([MMA](https://normasaire.mma.gob.cl/nambientales/normas-de-calidad-del-aire/norma-primaria-de-calidad-del-aire-para-material-particulado-fino-mp25/)).
The headline stays **80**, the first level at which the authority declares an
episode. A new standard is going through signature: its
[final draft](https://planesynormas.mma.gob.cl/archivos/2025/proyectos/_122__RES._EX._N_7294_Aprueba_proyecto_definitivo_de_la_NPCA_MP2_5.pdf)
moves the levels to 68, 98 and 158, from the third year after it takes effect. We
found no publication of it; the levels do not change here. Our figure is a mean
of 18:00 to 10:59, not the official 24-hour one, and a warning of ours is not an
official episode.

### Hour

The regional office proposes the next day's condition at about 17:15 to 17:45,
and it is made public from 18:00
([2025 operational report](https://ppda.mma.gob.cl/wp-content/uploads/2025/10/INFORME-FINAL-PLAN-OPERACIONAL-GEC-2025.pdf)).
Ours stays **noon for the coming night**, so a family has it before lighting the
stove. It therefore knows five or six hours less than the official one, and any
comparison says so.

### Which error is worse

Missing a bad night. Those exposed without knowing include the people the
official advice names: older adults, children, pregnant and chronically ill
people ([MMA](https://airechile.mma.gob.cl/recomendaciones)). A false alarm
costs trouble and trust, and a house shut with a fire inside has its own danger,
so it is counted too. We found no official weight between the two and we do not
invent one. Two stricter conditions are added:

1. For `advice_allowed`, the win against each rival named above has to be in
   **missed** nights. Winning only by fewer false alarms does not allow advice.
2. The page never says a night will be clean or safe. No warning is shown as "we
   are not warning", next to how many bad nights the method missed.

### The official forecast as a rival

It is the rival a neighbour actually has. What is public is a season table in the
annual operational report: days, not station-nights; an episode is a calendar
day at the worst station; and the report leaves out days it attributes to the
previous day's 24-hour mean (9 in 2024, 5 in 2025).

| Season | Days scored | Episode days | Warned | Missed | False alarms | Source |
|---|---|---|---|---|---|---|
| 2024 | 174 | 34 | 28 | 6 (18 %) | 11 of 39 warnings | [report](https://ppda.mma.gob.cl/wp-content/uploads/2024/10/INFORME-FINAL-PLAN-OPERACIONAL-GEC-2024.pdf) |
| 2025 | 163 | 30 | 20 | 10 (33 %) | 10 of 30 warnings | [report](https://ppda.mma.gob.cl/wp-content/uploads/2025/10/INFORME-FINAL-PLAN-OPERACIONAL-GEC-2025.pdf) |

The 2021 and 2023 reports give the number of declarations and no such table; the
2022 report was not at the same address. Each declared episode is also a public
resolution, which would give a day-by-day record; it has not been collected.

So there is **no verdict** against the official forecast: unit, days and hour
differ. Our figures may be shown beside its table only with those differences
written there. **The official notice is linked first**, and stays first unless a
paired comparison, on the same days and unit and under a rule committed before
it, shows ours does better.

A search for these sources also returned the official summary of the 2026
season. Nothing here uses it, and the 2026 readings stay unread.

## How it is run (`bruma-eval CACHE --warnings YEARS`, written before it ran)

- Every factor, the floor's two coefficients and the hourly means are fitted on
  the choosing weeks of the ERA5 run of 2025 (setting F) and used unchanged on
  every other winter (`background::with_background_for`).
- The 2025 report weeks are printed apart, as calibration. The winters given are
  pooled; their nights and weeks are numbered so that none is shared.
- Rivals: yesterday, hourly mean, CAMS x hour factor, CAMS x factor, last hour and
  the model alone. The fitted-CAMS form was dropped by `background-results-2025.md`.
- Over pooled winters a win or a loss stands only if, in every winter, the count
  that decided it points the same way and the other is not against it (rule 4 of
  `more-winters-protocol.md`); otherwise a tie, and the output says the winters
  do not agree.
- Printed too: station-nights left out for too few hours, nights without a floor,
  and the ratio of our night forecast to the measured one in each winter.
