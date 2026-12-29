# Model corrected with the station: protocol

Written on 2026-12-29, before any corrected forecast was scored. Nothing here
looks at the 2026 winter.

**What is tested.** The physical model, with its single emission factor, is
corrected one hour ahead with what the same station measured in the hours just
before. This is a different kind of forecast from the one issued at noon: it
needs a station reading from an hour ago, so it can only help where there is a
station.

**The correction, fixed now and not tuned.** For hour t at a station, let
r = (sum of measurements in hours t-3, t-2, t-1) / (sum of the model, same
hours, same station), using hours where both exist and at least two of them.
The corrected value is `model(t) x clamp(r, 1/3, 3)`. With fewer than two valid
hours it is `model(t)` unchanged. Window and limits are round numbers chosen
here, not scored candidates.

**Rivals, all scored on the same station-hours.**
1. yesterday (what the bench already has),
2. the hourly mean of the choosing nights,
3. CAMS x hour factor,
4. **last hour's measurement** (`obs(t-1)`): the correction uses the same
   information, so if it does not beat this, it is only persistence with extra
   steps and we say so,
5. the model with its factor and no correction.

**Rivals 1 to 4 are bench-only.** They are built from SINCA values, which are
not published; the page shows none of them, only the verdict.

**Data and split.** Winter 2025, the split of `bench-protocol.md`: the factor of
the model and of CAMS are fitted on the choosing weeks; every method is scored
on the other weeks and, separately, on the choosing weeks.

**Scores.** RMSE over whole nights, and the bad-hour alert (>= 80 ug/m3):
hits, misses, false alarms. Both halves and all five rivals are published
whatever comes out. If the last-hour persistence or the plain model does better
than the correction, the page does not use the correction.

**Known limits.** One winter. Emissions and the model settings were seen on
2025. The correction is only possible at the three stations.
