# Protocol for improving the stable-night plume

Written before any change to the model and before opening the Green Glow data.

**Problem.** On stable nights the plain Gaussian plume (Briggs widths) scores as
well as or better than the particle model, and the particle plume is too narrow.

**Calibration set.** Prairie Grass runs with an odd run number. Any constant of
the particle model is chosen on these only.

**Test set A.** Prairie Grass runs with an even run number. Not blind: scores over
all runs had already been seen. The Briggs curves also descend in part from
Prairie Grass, which favours the rival here.

**Test set B.** Green Glow (Hanford, 1959), a different site and tracer, not used
to choose anything. Stable runs, arcs 200, 800 and 1600 m. Its zinc sulphide
tracer deposits, which neither model includes, so both should run high.

**Scores.** FAC2, fractional bias and NMSE of the crosswind-integrated
concentration, the lateral spread and the arc maximum, as before.

**Rule.** Test sets are scored once the model is frozen. Whatever comes out is
published, including a loss.

## Addendum, 2026-12-29: vertical mixing in stable air

Written before the runs. Same split. With the meander fixed (`CALIBRATED`),
the grid `T_w` factor in {1, 1.25, 1.5, 2} (vertical time scale) times
mixing-height factor in {1, 2, 4} is scored on the odd stable Prairie Grass
runs only. Rule: smallest mean squared log ratio of the crosswind-integrated
concentration, provided the arc-maximum FAC2 stays at 0.75 or more. The winner
is scored once on the even runs and once on Green Glow, and published whether or
not it beats the Gaussian rival. If nothing passes the proviso, nothing changes.
Before this grid the odd-run medians of predicted/observed were 1.0, 1.1, 1.25,
1.4, 1.6 on the arcs at 50 to 800 m.
