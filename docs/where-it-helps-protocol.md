# Where a physical model can help: rules written before scoring

Written on 2026-12-29 by `motor`, in git before `motor` has seen any of the
report nights, and before any of these four tests was scored. Winter 2025 and
the split of `bench-protocol.md` (factors and any fitted number on the choosing
weeks, scores on the other weeks and on the choosing ones, both published). Not
2026. The rivals use SINCA values, so everything below is scored on the bench
and only verdicts reach the page.

**Test 1: a neighbourhood without a station.** Hide one station for the whole
winter, predict it from the other two and the model, for each of the three
stations in turn. Methods, same station-hours:
(a) the nearest of the other stations, as measured at that hour;
(b) the mean of the other stations at that hour;
(c) the model with its one factor;
(d) model corrected by the others: `model(t) x clamp(r, 1/3, 3)` with r the sum of
the others' measurements over the same hour and the two before, divided by the
model at those stations and hours (at least two valid hours, else the plain model).
Score: RMSE over the hidden station's hours, and the share of bad hours caught.
Rule: if (d) and (c) do not both beat (a) and (b) on the hidden station, a map by
neighbourhood is not justified; the page says "no map by neighbourhood" and gives
the nearest station's reading with its distance. With only three stations the
test has three cases: we say so.

**Test 2: the next 1 to 6 hours.** Issue at hour t0 from what the station
measured up to t0 (inclusive). Forecast for t0+h, h = 1..6: `model(t0+h) x
clamp(r, 1/3, 3)`, r from the measurements and model of t0-2..t0 at the same
station (fewer than two valid hours: plain model). Rival: "stays as now",
`obs(t0)`. Also the plain model and CAMS x hour factor. Issue hours 18, 20, 22, 0,
2, 4 local. RMSE by horizon. Rule: the correction is used on the page at the
horizons where it beats "stays as now" on the non-choosing weeks, and not at
the others.

**Test 3: is the night going to be bad?** A night is bad at a station when the
mean of its 18:00 to 10:00 hours is at least 50 ug/m3 (Chile's daily norm), and
"alert" when at least 80 (the bench's bad-hour level, the alert threshold of the
daily norm). Forecasts issued at noon for the night: model x factor, yesterday's
night, the mean of the choosing nights, CAMS x factor. For each method and level:
nights warned correctly, nights missed, false alarms, and the share of warnings that
were right. The method warns when its forecast night mean reaches the level.
Rule: if the model does not warn more of the bad nights than the best rival at
equal or fewer false alarms, the page says it adds nothing to those rivals.

**Test 4: night and morning separately.** Every RMSE above is given for evening
(18:00 to 23:59) and for small hours and morning (00:00 to 10:00), as well as for
the whole night. The morning excess was the reason for the calm-air settings, so
if the chosen setting gives a worse evening, that is shown.

**What does not change.** Settings of the model are those at the end of the A to G
runs, fixed before these tests. Nothing is tuned on the scored weeks. A tie or a
loss is published as it comes out.
