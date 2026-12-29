# Green Glow: a test nothing was chosen on

Written by `green_glow <data>`; do not edit by hand.

26 stable-night experiments at 200, 800 and 1600 m. The tracer deposited and neither model includes that, so both are expected to run high (negative FB). Friction velocity and Obukhov length are the experiment's own. Meander: sigma_v >= 0.2 m/s, time scale >= 30 s, as chosen on Prairie Grass.

## Crosswind-integrated dose per gram

| model | n | FAC2 | FB | NMSE |
|---|---|---|---|---|
| particles, before | 76 | 0.51 | -0.75 | 1.98 |
| particles, meander | 76 | 0.50 | -0.75 | 1.98 |
| particles, meander + T_w x1.5 | 76 | 0.71 | -0.57 | 1.43 |
| Gaussian (Briggs) | 76 | 0.61 | -0.72 | 1.89 |

## Lateral spread sigma_y

| model | n | FAC2 | FB | NMSE |
|---|---|---|---|---|
| particles, before | 76 | 0.11 | +1.40 | 7.35 |
| particles, meander | 76 | 0.57 | +0.76 | 1.87 |
| particles, meander + T_w x1.5 | 76 | 0.57 | +0.79 | 1.98 |
| Gaussian (Briggs) | 76 | 0.62 | +0.52 | 1.17 |

## Arc maximum

| model | n | FAC2 | FB | NMSE |
|---|---|---|---|---|
| particles, before | 76 | 0.01 | -1.68 | 44.43 |
| particles, meander | 76 | 0.26 | -1.07 | 5.84 |
| particles, meander + T_w x1.5 | 76 | 0.34 | -0.94 | 4.63 |
| Gaussian (Briggs) | 76 | 0.33 | -1.38 | 20.40 |

## Reading

- The meander chosen on Prairie Grass carries over: sigma_y FAC2 0.11 to 0.57, arc maximum 0.01 to 0.26, on a site, tracer and roughness it was not chosen on.
- With the vertical time scale x1.5 (chosen on the odd Prairie Grass runs, not here) the crosswind-integrated dose FAC2 goes from 0.50 to 0.71 and the arc maximum from 0.26 to 0.34: both above the Gaussian (0.61, 0.33). The lateral spread FAC2 is still higher for the Gaussian (0.62 against 0.57).
- Both are high by a factor of about 3 in dose (FB -0.75): the tracer settled out and neither model removes it. This test cannot say which model handles the vertical mixing better. Receptors on arcs of 3 km or more were not used.
