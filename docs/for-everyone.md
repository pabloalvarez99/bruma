# bruma, in plain words

> **For health alerts, environmental emergencies, and today's official air-quality rules in Chile, always follow the Ministry of the Environment:** <https://airechile.mma.gob.cl/>. `bruma` does not replace official warnings.

## In ten seconds

In southern Chilean cities such as Temuco and Padre Las Casas, cold winter nights trap smoke from thousands of wood stoves near the valley floor.

- Open a window at the wrong hour and thick smoke comes indoors.
- Keep every window shut all day and indoor air grows damp and stale.

`bruma` is a free, open-source tool being built to show **how wood smoke moves hour by hour** and **which afternoon hours are cleanest to air out your home ("Open up" / *Ventila*) and when to close windows again ("Shut" / *Cierra*)**.

## What works today — and what does not yet

We never pretend a number is more accurate than it really is. Here is the exact state of the project today:

1. **Past winter nights, not today's forecast.**
   Right now the web page replays a **past winter day** so you can see how measured smoke rose and fell hour by hour. It clearly warns at the top that you are looking at the past, not a live forecast for today.
2. **City-wide hours come strictly from real sensors.**
   The **"Open up"** and **"Shut"** hours at the top of the page are calculated afterwards from actual readings at Temuco and Padre Las Casas monitoring stations:
   - **Open up (*Ventila*):** the two cleanest back-to-back afternoon hours (between 12:00 and 19:59).
   - **Shut (*Cierra*):** the first later hour when smoke doubles from that afternoon level and reaches at least $50\ \mu\text{g/m}^3$.
   - If even the cleanest hours of a bad winter day never dropped to $50\ \mu\text{g/m}^3$, the page tells you plainly that the air stayed dirty all day and that this window was simply the least bad time to air out briefly.
3. **No neighbourhood-by-neighbourhood advice yet.**
   You can tap your neighbourhood on the map to see how far away the nearest official station is and what it measured at that hour (or whether a reading is missing). However, **the page refuses to give neighbourhood-specific advice yet**.
   Why? Because although our physics engine already simulates valley winds and drifting smoke particles, **we have not yet proven on full winter records that it predicts a neighbourhood's air better than simpler methods**. Until it passes that test and can show an honest margin of error, we do not guess on your behalf.
4. **Why episode data may not appear in every copy.**
   Chile's official air-monitoring network (SINCA) does not yet publish an open licence allowing others to redistribute its raw station series. Rather than republish data without permission, public builds omit those files and explain why on screen.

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
