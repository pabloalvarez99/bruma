---
name: protective-warning
description: Add or change a text that protects people (a warning, a limit of what the page knows, where to go for help), or a default the page assumes.
---

# What protects people

`web/scripts/safety.json` is a copy, on purpose, of the words that protect
people: each with its page, both languages and what it must not sit below
(`over`). `web/scripts/safety.mjs` checks them on phone and desktop, and fails if
the list loses texts of any kind.

## Steps

1. Quote an official authority word for word, with its link and the date read.
   Never paraphrase medical or combustion advice (`CONTRIBUTING.md`).
2. Change the page and its row in the list, in both languages.
3. A warning, the emergency contact and what to do tonight must be readable
   before the script arrives: write them in `web/index.html`;
   `web/test/first-screen.test.ts` holds them to the script's words.
4. `./ci.sh web` and `./ci.sh "check safety"`, after seeing one fail with the
   text removed.

The page gives no advice for today: `advice_allowed` stays false until the model
beats every simple rival on an unseen winter (`CONTRIBUTING.md`).

## Also

- Say what to do in words a person can follow today.
- Whatever the page assumes while something is unanswered must protect at least
  as much as "I don't know".
- Hide no warning to fix a layout. Fix the layout.
