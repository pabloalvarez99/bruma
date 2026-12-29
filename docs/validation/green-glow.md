# Green Glow: a test nothing was chosen on

Written by `green_glow <data>`; do not edit by hand.

26 stable-night experiments at 200, 800 and 1600 m. The tracer deposited and neither model includes that, so both are expected to run high (negative FB). Friction velocity and Obukhov length are the experiment's own. Meander: sigma_v >= 0.2 m/s, time scale >= 30 s, as chosen on Prairie Grass.

## Crosswind-integrated dose per gram

| model | n | FAC2 | FB | NMSE |
|---|---|---|---|---|
| particles, before | 76 | 0.51 | -0.75 | 1.98 |
| particles, meander | 76 | 0.50 | -0.75 | 1.98 |
| Gaussian (Briggs) | 76 | 0.61 | -0.72 | 1.89 |

## Lateral spread sigma_y

| model | n | FAC2 | FB | NMSE |
|---|---|---|---|---|
| particles, before | 76 | 0.11 | +1.40 | 7.35 |
| particles, meander | 76 | 0.57 | +0.76 | 1.87 |
| Gaussian (Briggs) | 76 | 0.62 | +0.52 | 1.17 |

## Arc maximum

| model | n | FAC2 | FB | NMSE |
|---|---|---|---|---|
| particles, before | 76 | 0.01 | -1.68 | 44.43 |
| particles, meander | 76 | 0.26 | -1.07 | 5.84 |
| Gaussian (Briggs) | 76 | 0.33 | -1.38 | 20.40 |

## Reading

- The meander chosen on Prairie Grass carries over: sigma_y FAC2 0.11 to 0.57, arc maximum 0.01 to 0.26, on a site, tracer and roughness it was not chosen on.
- The plain Gaussian plume still scores higher FAC2 than the particle model on all three quantities here (0.61, 0.62, 0.33 against 0.50, 0.57, 0.26). The particle model has the lower NMSE on the arc maximum. Neither beats the other clearly.
- Both are high by a factor of about 3 in dose (FB -0.75): the tracer settled out and neither model removes it. This test cannot say which model handles the vertical mixing better. Receptors on arcs of 3 km or more were not used.
