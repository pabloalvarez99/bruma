# Why the Gaussian plume used to tie, and what is left

Written by `prairie_grass <data> decompose`; the data are not in the repo
(no licence stated), so this is a record of a run, not a test CI can repeat.
All 34 stable Prairie Grass runs; this diagnoses, nothing was chosen from it.
Particle model: meander and vertical time scale x1.5 as now defaulted. Cy is the
concentration integrated across the wind.

| model | wind taken at | source height | n | FAC2 | FB | NMSE |
|---|---|---|---|---|---|---|
| Gaussian | 1 m | as released | 170 | 0.91 | -0.10 | 0.57 |
| Gaussian | 1 m | at the ground | 170 | 0.91 | -0.06 | 0.51 |
| Gaussian | 2 m | as released | 170 | 0.92 | +0.14 | 0.47 |
| Gaussian | 2 m | at the ground | 170 | 0.89 | +0.18 | 0.48 |
| Gaussian | 4 m | as released | 170 | 0.86 | +0.29 | 0.61 |
| Gaussian | 4 m | at the ground | 170 | 0.86 | +0.32 | 0.63 |
| particles | profile | as released | 170 | 0.92 | -0.14 | 0.80 |
| particles | profile | at the ground | 170 | 0.91 | -0.15 | 0.77 |
| particles | profile | 4 x higher | 170 | 0.89 | +0.08 | 0.87 |

## Reading

- **Source height** (0.46 m in the experiment) does not matter: ground or as
  released changes FAC2 by 0.01 for both models. Raising the particle source four
  times moves the bias from -0.14 to +0.08, so the height only matters above a
  few metres, which is where town chimneys sit, not the experiment.
- **Wind height** matters for the Gaussian, not much for FAC2: moving the wind
  from 1 m to 4 m moves its bias from -0.10 to +0.29. The particle model takes
  the profile and has no such choice, which is an advantage in a town where
  nobody knows which height to use.
- **Turbulence** was what the Gaussian won on: before the meander and the longer
  vertical time scale the particle model had FAC2 0.84 on Cy and arcs too high far
  away (`vertical-mixing.md`). Now both sit near FAC2 0.92.
- What is left: the Gaussian's NMSE is lower (0.47 against 0.80); a few runs where
  the particle model is far too high weigh in the squared error. They are the
  strongest stable cases, the same ones the Green Glow test has trouble with. No
  isolated cause yet.
