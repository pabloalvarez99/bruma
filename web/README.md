# bruma web

Static page: Vite and strict TypeScript, data decoding and drawing in a Worker, the wind exercise
running our Rust model as WebAssembly (both off for now, see below), offline after the first visit.

    npm ci && npm run dev

That serves the example night in `public/data/temuco/example`: real terrain and neighbourhood
names, made-up stoves, weather and points, smoke computed by our model. It is what gets published.

The measured night of 3 July 2025 is not published, because SINCA publishes no open licence.
`CACHE` is the directory filled by `scripts/fetch-data.sh`:

    node scripts/import_episode.mjs "$CACHE" 2025-07-03 public/data/temuco/2025-07-03
    node scripts/build_example.mjs public/data/temuco/2025-07-03 public/data/temuco/example   # to remake the example

`npm run dev` shows it when it is there. `npm run build` leaves it out unless `BRUMA_MEASURED=1`.

`humo.html` ("what to do about smoke") holds only sentences copied from the Environment Ministry
and MINSAL, each with its link and the date they were read. Do not paraphrase or add advice there.

`npm run check` (after a build, needs Chromium; `ci.sh` runs each of its scripts) fails if a 320 px phone with
text at 200 % scrolls sideways, if the page does not reload offline, or if the first visit on slow
3G passes 150 kB, 4 s to the advice or 9 s to the map. By hand, against a
served build: `scripts/shot.mjs` (screenshots), `scripts/drag.mjs` (wind exercise timing with a
slowed CPU; only with the exercises on).

`confianza.html` shows `public/data/temuco/scores.json` (format in the contract). It refuses a result that lacks any of the three rivals, and says so when one of them beats the model.

`scripts/safety.json` lists the words that protect people (example, not validated, limits, carbon monoxide, whom to call). `scripts/safety.mjs` fails if one is missing or hidden in Spanish or English, on a phone or a desktop, or sits below what it warns about.
`scripts/lost.mjs` tries, with invented scores, that the page says the model is no better until it has clearly won (the verdict against each rival comes in the file; the page never judges from the errors). `scripts/sheet.mjs` checks that `hoja.html`, the page to print and pin up, fits one sheet (carta and A4).
`scripts/blocked.mjs` runs the page with the browser storage blocked.
`scripts/tonight.mjs` checks that the three steps for tonight come first. Its screen reader check reads
Chromium's accessibility tree only: it has not been tried with TalkBack or VoiceOver, nor on a real phone.
A forecast made more than six hours ago, or that does not say when, is not shown.
The map is coloured only within 1 km of a station (of an example point, in the example), with that
reading; everywhere else it is hatched grey and the neighbourhood is told "not known", how far the
nearest official station is, with a link to that station's page at SINCA (positions only, none of
its readings).
`scripts/cover.mjs` fails if the map and the words disagree on any neighbourhood.
Nothing the model computes between stations is drawn: the smoke layer and the wind and stove
exercises stay off (`MODEL_BETWEEN_STATIONS` in `src/barrios.ts`) until the hide-one-station test of
`docs/where-it-helps-protocol.md` is passed and its error is shown.
