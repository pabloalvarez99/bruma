# Changelog

## Unreleased

### The example night was remade with the current model

The page has to show what today's model computes. The inventions behind the
night (stoves, weather, three points) did not change; the model did. Two changes
to how smoke mixes in stable air came after the example was first made:

- `f64286f` slow horizontal meander (`min_tl_h`);
- `60b5016` vertical time scale 1.5 times longer (`stable_tw_factor`).

Checked by switching both off in a scratch copy: the current code then produces
the old smoke file byte for byte, so nothing else moved these figures.

Highest hour at each invented point, µg/m³ (not measurements):

| Point | Before | After |
|---|---|---|
| A | 610 | 558 |
| B | 394 | 371 |
| C | 123 | 137 |

Hours above 50 µg/m³: unchanged (A 16, B 16, C 10).

Advice computed for the example: unchanged (open the window 14:00 to 16:00,
range 4 to 8 µg/m³, close it at 18:00). The page does not show advice for real
days.

Scores: unchanged. `scores.json` compares the model with station readings and is
not computed from the example.
