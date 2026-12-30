# Changelog

## Unreleased

### Rescue before any order to move, on the page and on the six sheets

Whoever is trapped, or must evacuate and cannot do so safely or without help, is
told to call the 132 from where they are before anything says to leave, move or
look for open ground. A fire at home and smoke of unknown origin in a hallway are
told apart. The line that sends people out of a wildfire asks for a safe route
and names the danger near the reader, stinging eyes alone no longer send anybody
out, and the carbon monoxide order says to get into open air away from the engine
and its exhaust. The English guide says the same.

### A house on fire, carbon monoxide and a smoky way out

The guide opens with the 132 for whoever is trapped by fire or smoke, before the
131. A door is felt with the back of the hand before it is opened, in SENAPRED's
words. The carbon monoxide order says to help out only whoever can be taken along,
and to go in for nobody. Beside the order to leave, part B says what to do when
the way out has smoke and how to ask for help, and gives the 131 before masks.
No call waits for whoever cannot get out: they call from where they are, the 132,
and the 131 if someone is badly off.

### The first screen says the map is no ground for leaving

The page now says, before the three steps and above the map, that the map cannot
be used to decide on an evacuation, with the wildfire guide beside it. With large
text on a phone the title "Tonight" is left to screen readers to make room. The
warning that the model forecasts no better than simple methods, and the links of
the trust page, are there without the script too. A row of the list names the
station that measured its figure.

### Wildfire smoke: leaving comes first, on the page and on the printed sheets

The guide told people to stay at home in smoke without saying when to leave. Now
one sign is enough to leave, and staying in is only for whoever cannot leave, has
not been told to and sees none of the signs. Texts that could still be
read the wrong way were changed, and gaps closed:

- the SENAPRED sentence «En caso de que no haya un riesgo … o una indicación de
  evacuación …» is no longer quoted: its «o» can be read as leave to stay when
  there is an order to evacuate;
- stinging eyes or throat, or ash, embers or burning fragments seen in the air, is
  enough to leave, also on the first side of sheet A. With smoke alone the wind
  has to be strong or to change suddenly, as SENAPRED says: all smoke comes on
  some wind, and part B, for distant smoke, applied to nobody;
- the carbon monoxide line says what to do when somebody cannot get out: leave all
  the same and ask the fire brigade (132) for a rescue from outside;
- chest pain, great trouble breathing, blue lips, confusion or fainting get the 131
  before any line that sends somebody to a health service on their own;
- the steps say they are for the smoke of a wildfire, and that a house or building on
  fire is another matter: out now, and the 132. So does each side of sheets A and B;
- dense smoke is enough by itself, whether or not it is low or coming closer;
- the front of sheet A says what to do when the way out has smoke on it;
- part B sends people out of the smoke only if they can go without passing through
  more of it, and says that a surgical mask or a cloth does little for an adult
  (US EPA, 2026 guide, p. 78);
- the carbon monoxide line does not wait for symptoms (the detector, a suspicion or
  somebody who passes out is enough), still holds after the fire is out, keeps nobody
  behind to put it out or air the room, and says when to go back in;
- where to go with trouble breathing or chest pain is beside the 131, not only in
  part B, and the symptoms of smoke are in part A too;
- nobody goes back for a pet, and a damp cloth is not said to protect a child;
- the map gives the 131 before the number for questions;
- the wildfire link opens on the 131, and in English on the English part;
- the carbon monoxide line also covers an engine or generator, outdoors too
  when it is near a door or window (EPA, espanol.epa.gov/cai/monoxido-de-carbono);
- beside the masks, the EPA's warning that they are not made to fit children;
- each side of the printed sheets can be read alone: the first of A says to ask
  for help, the second of B has the order to leave and the 131.
- on the page and on each side of the sheets, a house or building on fire is read
  before the 131; getting out depends on having a safe way, and a hot door stays shut even
  with no smoke in sight (SENAPRED, incendios estructurales);
- trouble breathing that is not grave has its own line, and before the milder signs
  the page says that the grave ones rule, asthma included;
- the back of the wood sheet gives the whole carbon monoxide order, for any fire,
  including somebody who passes out for no known reason.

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
