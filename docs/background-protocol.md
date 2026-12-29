# Model plus background: rule written before it is scored

Written on 2026-12-29 by `motor`, in git before any "model plus background"
score of ours exists. `sol` found that the model carries wood smoke only while
SINCA measures all PM2.5, and that adding CAMS's background lowers the whole-night
error from 56.7 to 52.7. **That number was seen on the 2025 report weeks, so it
cannot be this rule's test.** There is no intact 2025 test left, and 2026 stays
closed until the orchestrator authorizes it. Everything below is a calibration
result and says so.

**The forecast.** `a x model(t) + b x B(t)`. `model` is the wood smoke of the
model, `B` the background. `a` and `b` are one pair for the whole winter,
non-negative, fitted by least squares on the choosing weeks of 2025 (the split of
`bench-protocol.md`), never on the weeks they are scored on.

**The background `B`, two forms, both decided now.**
1. *Floor (main).* The lowest CAMS PM2.5 of the 24 hours before the noon the
   forecast is issued. It cannot contain the evening's wood smoke, so it cannot
   count it twice, and it is known at issue time.
2. *Fitted CAMS.* `B(t)` = CAMS at hour t itself. This one can contain smoke that
   the model also produces. It is scored only to show how much double counting
   would cost, never published as the method.

**Double counting.** CAMS's total PM2.5 already includes residential burning at
its own coarse scale. The fit is checked three ways, all published: (i) `b` for
form 2 must come out well below 1, or it is adding CAMS's smoke to ours; (ii) the
night mean of `a x model + b x B` must not exceed the measured night mean by more
than 10 % on the choosing weeks; (iii) form 1 must not do worse than form 2 on the
evening hours (18:00 to 23:59), where smoke dominates. If (i) or (ii) fails, form 2
is dropped. If form 1 is not better than `a x model` alone, the background adds
nothing and we say so.

**Rivals.** The five of the bench: yesterday, hourly mean, CAMS x hour factor,
CAMS x factor, last hour (as used in `where-it-helps-protocol.md`), plus the model
alone.

**Verdict, by the orchestrator's rule.** Against each rival, resampling whole
nights 10,000 times with a fixed seed: if the 95 % interval of the difference
of the RMSEs includes zero, it is a tie. We also give the interval resampling
whole weeks (neighbouring nights are alike, so the night interval is the
narrower); a win is declared only if **both** exclude zero.

**Splits.** Night 18:00 to 05:59 and morning 06:00 to 10:59, with the whole
18:00 to 10:59, as the bench does.

**What does not change.** The model's settings are the ones the A to G runs
leave. Nothing is tuned on the scored weeks. The page shows verdicts only, never
SINCA values or rivals made from them.
