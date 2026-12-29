# Range instead of a number: protocol

Written on 2026-12-29, before any range was scored. Not looking at 2026.

**Range.** For a station-hour, the model's value (with its factor) times the
10th and the 90th percentile of obs/model taken over the choosing weeks of 2025
and over the same hour of the night (18 to 10 h; ratios of hours with model
value above 5 ug/m3 only). Percentiles are fixed here; nothing else is tuned.

**Measure.** On the other weeks, the share of station-hours where the
measurement falls inside the range. The target is 80 %. Also the width: median
of upper/lower. Published per station and for the three together, with the same
count for the rival that gives a range from the data alone (the 10th to 90th
percentile of the same hour of the night on the choosing nights).

**Rule.** If the model's range contains the measurement less often than 70 %
or is not narrower than the rival's at similar coverage, the page shows no range
for the model and says so. The "data only" rival is scored on the bench and
never shown on the page: it is built from SINCA values, which are not published
(no open licence), so neither it nor any average of them leaves the bench.

**Limit.** The range comes from the same winter's errors, so it is an honest
estimate of this winter's spread only if next winter errs alike. The particle
sampling bar (`sampling.md`) is a smaller part of it.
