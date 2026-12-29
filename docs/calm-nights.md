# Calm nights over a town

On the first real episode the model was far too high just after dawn. The cause
shows up without any station data: `cargo run --release --example calm_box`
(flat ground, almost no wind, the same source everywhere, 4 h).

| least u*, m/s | most 1/L, 1/m | lid 20 m | lid 100 m | lid 200 m |
|---|---|---|---|---|
| 0.05 (default) | none | 835 | 489 | 505 |
| 0.20 | none | 840 | 350 | 297 |
| 0.20 | 0.01 | 840 | 332 | 255 |
| box filled to the lid, no losses | | 1575 | 315 | 157 |

µg/m³ at the centre, fourth hour.

Two things combine:

1. **The lid follows the stability class.** Its floor is 20 m on a clear night
   and 100 m under overcast, which the forecast's own mixing height (15 to 40 m
   all night in the episode) does not override. When the sky clears, the lid
   drops and new smoke is squeezed into a shallow layer.
2. **Smoke stays near the ground anyway.** With friction velocity at its floor
   the particles never reach a 100 m lid: raising it to 200 m changes nothing.

Ruled out: growth of the mixed layer after sunrise (the excess starts before the
sun is up).

`Config` now has `min_ustar`, `min_mixing_m` and `max_inv_l`. Their defaults
leave the model as it was. Values are to be chosen on calibration nights of 2025
and scored on other nights; none has been chosen on the episode night. More
mixing lowers every hour, including evening hours the model already
underestimates, so it has to be fitted together with the emission scale.
