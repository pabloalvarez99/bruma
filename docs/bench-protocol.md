# Protocol for choosing the calm-air settings

Written on 2026-12-28, before any candidate was scored on the bench.

**Candidates.** Five, fixed by `motor` (`bench::CANDIDATES`); A is the model as
it was. See `calm-nights.md`.

**Data.** Calibration winter 2025 only. The 2026 winter is scored once, after
everything is frozen.

**Split.** Nights of 2025 in alternate weeks, counted from 2 April. The first,
third, fifth week and so on choose; the others are only reported.

**One emission factor** per candidate, the least-squares multiplier on the
choosing weeks. The model is proportional to what the stoves emit.

**Rule.** The candidate with the lowest RMSE, factor applied, over whole nights
(18:00 to 10:00) of the choosing weeks. Both halves are published, with and
without the factor, next to the rivals. If a rival does better, we say so.

**Known limits.** The emissions, the hourly profile and the diagnosis that led
to the candidates were all seen on winter 2025, including 3 July. The rival
"CAMS x hour factor" and the hourly mean use every other night of the winter,
more than the model's factor gets. The bench runs 5,000 particles per hour,
fewer than the page. Both halves come from the same winter and neighbouring
nights look alike, so the reported half is not an independent test.

**Added on 2026-12-28, before any score was seen.** `motor` proposed a minimum
Lagrangian time scale of 30 s (meander in stable air; see their notes). A to E
run without it. After one of them is chosen, a sixth run F, the same settings
plus the 30 s floor, is scored on the choosing weeks and replaces the chosen one
only if its RMSE there is lower. Both are published.

**Added on 2026-12-29, before any score was seen.** `motor` proposed a larger
vertical time scale in stable air (`stable_tw_factor` 1.5, chosen and tested on
field experiments, not on this winter). A to F run at 1.0, the model as it was.
A seventh run G is the chosen settings plus the 30 s floor plus the factor 1.5.
It is compared on the choosing weeks with whichever of the chosen setting and F
has the lower RMSE there, and replaces it only if lower. All are published.

**Found on 2026-12-29, before any score was seen.** The cached meteorology ends
on 30 September GMT, so the model stops at the local midnight that starts that
day: the last night (29 September) has no hours from 00:00 to 10:00, for any
method, in either winter. That night is not in a choosing week.
