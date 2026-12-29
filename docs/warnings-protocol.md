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
