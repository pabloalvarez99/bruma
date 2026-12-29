# bruma, in plain words

> **For health alerts, environmental emergencies, and today's official air-quality rules in Chile, always follow the Ministry of the Environment:** <https://airechile.mma.gob.cl/>. `bruma` does not replace official warnings.

## In ten seconds

In southern Chilean cities such as Temuco and Padre Las Casas, cold winter nights trap smoke from thousands of wood stoves near the valley floor.

- Open a window at the wrong hour and thick smoke comes indoors.
- Keep every window shut all day and indoor air grows damp and stale.

`bruma` is a free, open-source tool being built to show **how wood smoke moves hour by hour** and **which afternoon hours are cleanest to air out your home ("Open up" / *Ventila*) and when to close windows again ("Shut" / *Cierra*)**.

## What works today — and what does not yet

We never pretend a number is more accurate than it really is. Here is the exact state of the project today:

1. **A made-up example night, not a real day and not a forecast.**
   The published page shows an **example night**: real terrain and real neighbourhood names, but invented stoves, invented weather and three invented points. The page draws **no smoke on the map** (that layer is switched off until the model is validated): you see the terrain in hatched grey and three example points with their figures, which our model computes from those inventions, so they are not the air of any real day. Every figure on the page is marked "example, not today's air". The page puts the **official notice of the Ministry of the Environment first**, with a link to today's real situation.
2. **The "Open up" and "Shut" hours are only a demonstration.**
   They are calculated from the three example points, with the same rule that a real night would get from real readings (the page says so beside the big words):
   - **Open up (*Ventila*):** the two cleanest back-to-back afternoon hours (between 12:00 and 19:59).
   - **Shut (*Cierra*):** the first later hour when smoke doubles from that afternoon level and reaches at least $50\ \mu\text{g/m}^3$.
   - If even the cleanest hours never dropped to $50\ \mu\text{g/m}^3$, the page says plainly that the air stayed dirty all day and that this window was simply the least bad time to air out briefly.
   Only a private build that holds the measured night of 3 July 2025 calculates them from monitoring-station readings; that night is not published (see point 4).
3. **No neighbourhood-by-neighbourhood advice yet.**
   Tap your neighbourhood on the map. Farther than 1 km from a station, the page does **not** show a number (on the example night the figure appears within 1 km of an *example point*, and those points are not where the real stations are; the distance the page reports is to the real official station): it says "not known", tells you how far the nearest official station is and links to SINCA, where that station publishes its readings. It copies none of them.
   Why? Because although our physics engine already simulates valley winds and drifting smoke particles, **we have not shown on full winter records that it predicts a neighbourhood's air better than simpler methods**. In our tests, for a place without a station, the nearest station beat the model. Until the model passes that test and can show an honest margin of error, we do not guess on your behalf.
4. **Why episode data may not appear in every copy.**
   Chile's official air-monitoring network (SINCA) does not yet publish an open licence allowing others to redistribute its raw station series. Rather than republish data without permission, public builds leave those files out and show the made-up example night instead, labelled as such.

## What the numbers on the page mean

- **$\text{PM}_{2.5}$ (*MP2,5* in Spanish):** tiny smoke particles smaller than 2.5 thousandths of a millimetre—thin enough to stay suspended in indoor and outdoor air and enter deep into the lungs. You do not always see or smell them at moderate levels.
- **$\mu\text{g/m}^3$ (micrograms per cubic metre):** how much weight of those tiny particles floats in one cubic metre of air (a box one metre wide, one metre deep, and one metre tall). Smaller numbers mean cleaner air.
- **The line at $50$:** Chile's primary air-quality standard for $\text{PM}_{2.5}$ (D.S. 12/2011 MMA) sets $50\ \mu\text{g/m}^3$ for a **24-hour average**. On the hourly chart it appears only as a familiar yardstick so you can tell calm afternoon air apart from heavy evening smoke (which on critical winter nights in Temuco can climb several times higher).
- **A dash (`–`):** if a station failed to report an hour, the page shows a dash and says the reading is missing. It never fills a gap with zero or a made-up value.

## Built for everyday phones, bad signal, and total privacy

- **Works offline after your first visit:** once the page loads, it keeps working on your phone even if your connection drops.
- **Fast on inexpensive phones:** heavy map drawing runs in the background so buttons and sliders stay responsive, with both light and dark modes and an option that respects reduced-motion settings.
- **Zero personal data leaves your phone:** no accounts, no cookies, no tracking, and no GPS permission. If you type or tap your neighbourhood, its name is saved only inside your own phone so you do not have to search again next time.

---

*¿Prefieres leer esto en español claro? Ve a [Explicación simple en español](en-simple.md).*
