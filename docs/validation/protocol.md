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
