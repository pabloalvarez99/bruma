# Five starter tasks

Each task below is self-contained, needs no private or sealed data, and can be
verified locally with `./ci.sh`. Before starting, read
[`CONTRIBUTING.md`](../CONTRIBUTING.md).

## 1. Remember the chosen language across reloads and sub-pages

- **Who it helps:** someone reading in English (or switching back to Spanish) so
  they do not have to press the language button again on reload or when moving
  between `index.html` and `confianza.html`.
- **Where to look:** `web/src/i18n.ts` (`startLang`), `web/src/store.ts` (safe
  wrapper when browser storage is blocked), `web/src/main.ts`, and
  `web/src/confianza.ts`.
- **How to verify:** add a check in `web/test/` and confirm `web/scripts/blocked.mjs`
  still passes when `localStorage` throws.

## 2. Keyboard navigation for picking a point on the map

- **Who it helps:** keyboard-only users who want to inspect points across the
  valley map directly, in addition to the neighbourhood search box.
- **Where to look:** `web/index.html` (`#canvas`), `web/src/main.ts` (`picked`,
  `drawPlace`, `drawMap`), and `web/src/style.css` (`:focus-visible`).
- **How to verify:** make `#canvas` operable with arrow keys when not in wind-drag
  mode, keep visible focus meeting WCAG AA, and add a headless check under
  `web/scripts/`.

## 3. Visible smoke legend on the map

- **Who it helps:** any visitor looking at the map for ten seconds so they can
  tell light haze apart from heavy smoke without guessing what the shading
  means.
- **Where to look:** `web/src/draw.ts` (`opacity`, `smoke`), `web/index.html`,
  `web/src/i18n.ts`, and `web/src/style.css`.
- **How to verify:** check that the legend fits at 320 px width and 200 % font
  size (`node scripts/narrow.mjs`), meets AA contrast (`npm test`), and clearly
  marks the example night as synthetic.

## 4. Strict HTTP Content-Security-Policy meta tag on all four HTML pages

- **Who it helps:** visitors opening static copies or mirrors of `bruma`, by
  ensuring the browser itself blocks any unexpected external script, frame, or
  network connection.
- **Where to look:** `web/index.html`, `web/humo.html`, `web/confianza.html`,
  `web/hoja.html`, and `web/vite.config.ts`. Note that `model.worker.ts`
  instantiates `bruma.wasm` (`'wasm-unsafe-eval'`).
- **How to verify:** run `cd web && npm run build && npm run check` to confirm
  the WebAssembly wind exercise, Workers, and offline Service Worker all keep
  working with zero console violations.

## 5. Remove or document the empty `bruma-assimilation` crate stub

- **Who it helps:** contributors browsing the Cargo workspace so every crate in
  `crates/` has real code and tests rather than a one-line placeholder.
- **Where to look:** `Cargo.toml`, `crates/assimilation/`, and
  `scripts/third_party.py`.
- **How to verify:** remove `crates/assimilation` from the workspace until
  ensemble assimilation is ready (or implement its tested core under a
  pre-registered protocol) and confirm `./ci.sh` passes.
