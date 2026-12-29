# Rule: no current reading without saying what it is not

Decided by the orchestrator on 2026-12-29.

Wherever the public page shows a reading of the present moment (map, list,
neighbourhood panel, chart, shared card, notification, or anything added later),
the same block says, in the reader's language:

- es: «esta cifra no dice nada de la noche que viene»
- en: "this figure says nothing about the coming night"

It holds even while the page shows no reading of the day, and a test has to cover
it: with a reading on screen and no sentence beside it, the checks fail.

Why: on the 36 nights of the 2025 winter on which some station averaged 80 µg/m³
or more from 18:00 to 10:59, 15 of the 82 bad station-nights read 50 µg/m³ or
less at 18:00 (`page-bad-nights-criterion.md`, limit C, not met).

## How it is checked

An element that shows a reading of the present moment carries `data-reading`.
`web/scripts/safety.mjs` fails if a visible one lacks the sentence, on every
page it opens, and tries itself on a made-up reading. The sentence is
`notTonight` in `web/src/i18n.ts`.

Limit: a reading added without the attribute is not seen, and neither the shared
card nor the notification is covered (both show the invented night only).
