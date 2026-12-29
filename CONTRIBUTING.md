# Contributing to bruma

Thank you for helping make `bruma` clearer, safer, and more honest.

## Build and run every check with one command

You need:

- Rust stable (`edition = "2024"`) with `rustfmt`, `clippy`, and the WebAssembly target (`rustup target add wasm32-unknown-unknown`)
- Python 3
- Node.js 22+
- Chromium (headless, software rendering; used by `cd web && npm run check`)

From the repository root, run the exact check suite used by continuous integration:

```sh
BRUMA_WITHOUT_READINGS=1 ./ci.sh
```

The variable skips the search for copied SINCA readings, which needs files you may not have; without it that step fails. Do not set it on a machine that publishes: there, set `BRUMA_CACHE` instead (see [`docs/guide.md`](docs/guide.md)).

To open the web page locally while editing:

```sh
cd web
npm ci
npm run dev
```

Vite serves the bundled synthetic example night at `http://127.0.0.1:5173/`.

## Before anything enters main

Real readings (SINCA, or the Coquimbo network) must never be published. Besides `./ci.sh`, every entry to main needs `scripts/no_real_readings.py --before-main` with the reference files present, in the order written in [docs/before-main.md](docs/before-main.md). The GitHub self-test does not replace it.

## Where to start

See [`docs/first-tasks.md`](docs/first-tasks.md) for five concrete, self-contained starter tasks.

## Rules for every change

1. **People and honesty first.** Never make the page claim more accuracy than the evidence supports. Negative or tie results stay just as visible as positive ones.
2. **No personal data, emails, or machine paths.** Do not commit email addresses, personal identifiers, cookies, analytics, third-party trackers, or local filesystem paths (including `~/` or `$HOME/`).
3. **Every test must be able to fail.** Break the code under test on purpose first and confirm the test catches it before committing.
4. **Data and licences.** Code is MIT, but data keeps its upstream licence (see [`DATA.md`](DATA.md)). Never commit third-party measurements whose licence does not explicitly allow redistribution (in particular, never commit or quote individual SINCA station readings). If you add or remove a tracked binary, JSON, CSV, TIFF, or PNG file, add its row to [`DATA.md`](DATA.md) and run `python3 -I scripts/third_party.py` so `THIRD_PARTY.md` stays in sync.
5. **Determinism.** `bruma-wind` and `bruma-dispersion` forbid `unsafe` and ban platform `f32`/`f64` transcendental methods (`clippy.toml`) in favour of `libm` so native and `wasm32-unknown-unknown` builds produce identical bits (`scripts/check-wasm-determinism.sh`).

## Extra rules for physics, scores, or health and safety text

- **Physics, emissions, or scoring changes** must come with:
  - an automated test or reproducible script under `scripts/` and its generated report under `docs/`,
  - a rule written *before* scoring hold-out data (see [`docs/bench-protocol.md`](docs/bench-protocol.md) and [`docs/validation/protocol.md`](docs/validation/protocol.md)),
  - **no peeks at the sealed 2026 test winter** (`data/sealed-2026.sha256`; see [`docs/test-winter.md`](docs/test-winter.md)).
- **Protective warnings and health guidance (`web/humo.html`, `web/hoja.html`, `web/scripts/safety.json`)** must:
  - quote an official public authority verbatim (such as MMA, MINSAL, or SEC) with its exact URL and retrieval date—never paraphrase or invent medical or combustion advice,
  - keep `advice_allowed: false` until the model beats every simple rival on an unseen winter,
  - pass `cd web && npm run check` (including `scripts/safety.mjs`, `scripts/lost.mjs`, and `scripts/tonight.mjs`).

## Proposing a change

1. Work on a branch with small, focused commits written in plain English.
2. Run `./ci.sh` (as above) and confirm every check passes.
3. Open a pull request stating **who the change helps and to do what**, what you measured or tested, and any limitation left open.

By contributing code to this repository, you agree that your code contributions are licensed under the [MIT License](LICENSE).

## How-tos

Short guides, for people and for coding assistants:

- [A linear branch](.agents/skills/linear-branch/SKILL.md)
- [Test on GitHub](.agents/skills/test-on-github/SKILL.md)
- [Add a test without leaving a hole](.agents/skills/add-a-test/SKILL.md)
- [A wait that runs out is a failure](.agents/skills/timeouts-fail/SKILL.md)
- [What protects people](.agents/skills/protective-warning/SKILL.md)
- [Not knowing is not clean air](.agents/skills/not-found-is-a-claim/SKILL.md)
- [Blind review](.agents/skills/blind-review/SKILL.md)
