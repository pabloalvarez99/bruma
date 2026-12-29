# One last attempt: the nearest station, corrected with the model's pattern

Written before computing anything. The model loses to the nearest station for a
place without one (57.0 against 41.4, `where-it-helps-results-2025.md`). This is
the only further try; if it does not beat the nearest station alone, the subject
is closed and the page and README say so.

## Method

For a hidden station H and the nearest other station N, at hour t:

    estimate(t) = obs_N(t) x clamp(model_H(t) / model_N(t), 1/3, 3)

The ratio is the model's own pattern between the two places; the level comes
from the measurement. Nothing is fitted: the clamp is fixed here, there is no
factor, no choice among variants and no second form. If `obs_N(t)` or either
model value is missing or `model_N(t)` is not positive, that hour is left out for
every method.

## Test

Same as test 1 of `where-it-helps-protocol.md`: each of the three stations
hidden in turn, same station-hours for all methods, model setting F, the report
weeks of 2025, whole night (18:00 to 10:59, as in test 1) as the main figure, night and
morning shown. Rivals: the nearest station alone and the mean of the other two.

## Verdict

Difference in RMSE (ours minus the nearest station), resampling nights and
resampling weeks as in `bench-protocol.md` (10,000 draws, seed 2025, 95 % middle
interval). It wins only if both intervals are below zero. It loses if both are
above zero. Otherwise it is a tie, and a tie closes the subject like a loss,
since a more complicated method that does not do better is not published.

If it wins on 2025, it must win again with the same sign, on its own, on the
pooled winters 2021 to 2024 once their hours are counted (`more-winters-protocol.md`),
before the page uses it. The page would then say what it is: the nearest
station's measurement scaled by the model, with the distance.

## What may be published

Verdicts and our own counts only. No station value, as everywhere.
Only three places, all urban, are tested; we say so.

Corrected before anything was computed: the text said the whole night ends at
05:59; test 1, and the 57.0 against 41.4 above, use 18:00 to 10:59.
