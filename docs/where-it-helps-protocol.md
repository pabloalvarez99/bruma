# Where a physical model can help: rules written before scoring

Written on 2026-12-29 by `motor`, in git before any score of these four tests
exists. The A to E scores of the report weeks were already committed, so those
weeks were seen by the team. `motor` had not opened that table when writing
the rules, but it was in git, so this is a statement of fact, not of proof. Winter 2025 and
the split of `bench-protocol.md` (factors and any fitted number on the choosing
weeks, scores on the other weeks and on the choosing ones, both published). Not
2026. The rivals use SINCA values, so everything below is scored on the bench
and only verdicts reach the page.

**Amendment of 2026-12-29, before anything was scored** (from `datos`'s
reading of the data and the thresholds; still nothing computed). Changes are in
the tests below. Two general rules: (i) "wins" needs a margin: a method beats
the best rival only if the 95 % interval of the paired difference of their
errors, resampling whole report weeks 10,000 times with a fixed seed, lies
entirely on its side; otherwise it is a tie and is published as a tie. (ii) The
report weeks were already seen in the A to E table: they cannot choose anything,
but they are not an intact test either, and every table says so.

**Test 1: a neighbourhood without a station.** Hide one station for the whole
winter, predict it from the other two and the model, for each of the three
stations in turn. Methods, same station-hours:
(a) the nearest of the other stations, as measured at that hour;
(b) the mean of the other stations at that hour;
(c) the model with its one factor;
(d) model corrected by the others: `model(t) x clamp(r, 1/3, 3)` with r the sum of
the others' measurements over the same hour and the two before, divided by the
model at those stations and hours (at least two valid hours, else the plain model).
Score: RMSE over the hidden station's hours, and the share of bad hours caught. The emission factor is fitted with the
two visible stations only; the verdict pools the three hidden-station cases.
Rule (by rule (i)): if (d) and (c) do not both beat (a) and (b) on the hidden stations, a map by
neighbourhood is not justified; the page says "no map by neighbourhood" and gives
the nearest station's reading with its distance. With only three stations the
test has three cases: we say so.

**Test 2: the next 1 to 6 hours.** Issue at hour t0 from what the station
measured up to t0 (inclusive). Forecast for t0+h, h = 1..6: `model(t0+h) x
clamp(r, 1/3, 3)`, r from the measurements and model of t0-2..t0 at the same
station (fewer than two valid hours: plain model). Rivals: "stays as now",
`obs(t0)`; "as now, with the hourly shape", `obs(t0) x mean(hour t0+h) /
mean(hour t0)` over the choosing weeks (without it, beating "stays as now" may
only be the daily cycle); the plain model; CAMS x hour factor. Issue hours 18, 20, 22, 0,
2, 4 local. RMSE by horizon. Rule: the correction is used on the page at the
horizons where it beats "stays as now" on the non-choosing weeks, and not at
the others.

**Test 3: is the night going to be bad?** A night counts if at least 13 of its 17
hours (18:00 to 10:59) are valid. It is bad at a station when the mean of those
hours reaches a level: 50 ug/m3 (the daily norm), 80 (alert), 110
(preemergency), 170 (emergency). The official PM2.5 levels (GEC 2026) are 24-hour
averages; applying them to the 18:00 to 10:59 mean is our decision, and the page
says so. A level with fewer than 10 nights above it gets counts and no verdict. Forecasts issued at noon for the night: model x factor, yesterday's
night, the mean of the choosing nights, CAMS x factor. For each method and level:
nights warned correctly, nights missed, false alarms, and the share of warnings that
were right. The method warns when its forecast night mean reaches the level.
The best rival is the one that warns the most bad nights, and among ties the
one with fewer false alarms. Rule: if the model does not warn more of the bad
nights than the best rival at equal or fewer false alarms (by rule (i)), the page
says it adds nothing to those rivals.

**Test 4: night and morning separately.** Every RMSE above is given for the
night (18:00 to 05:59) and the morning (06:00 to 10:59), as the bench and
`scores.json` do, as well as for the whole 18:00 to 10:59. The morning excess was the reason for the calm-air settings, so
if the chosen setting gives a worse night, that is shown.

**What does not change.** Settings of the model are those at the end of the A to G
runs, fixed before these tests. Nothing is tuned on the scored weeks. A tie or a
loss is published as it comes out.

## Test 1b: one more attempt, and the last one

Written after test 1 was scored (the model lost to the nearest station), and
committed before this method is computed. Decided by the project's orchestrator:
one attempt, then the subject is closed if it does not win.

Method: the nearest station's reading at that hour, moved by the model's spatial
pattern:

    obs(n, t) x clamp(p(s, h) / p(n, h), 1/3, 3)

`s` is the hidden station, `n` the nearest of the others, `h` the hour of day of
`t`, and `p(x, h)` the sum of the model's concentration at `x` at hour `h` over
the choosing nights. No measurement enters the ratio and the emission factor
cancels. Where `p(n, h)` is zero the ratio is 1. Model setting F, winter 2025,
the same station-hours as test 1, the three hidden cases pooled.

Rule: it wins if the 95 % interval of its RMSE minus that of the nearest station
alone, on the whole night (18:00 to 10:59) of the report weeks, resampling whole
weeks 10,000 times with the same seed, lies entirely below zero. Night and
morning are shown beside it. A tie or a loss closes the subject, and is said.
The report weeks were already seen, so a win would be calibration, not proof,
and would not by itself put any model value on the map. No other variant of
this ratio or of this method is tried.
