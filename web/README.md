# bruma web

Static page: Vite and strict TypeScript, data decoding and drawing in a Worker, offline after the first visit.

    python3 -I scripts/build_episode.py ~/.cache/bruma public/data/temuco/2025-07-03
    npm ci && npm run dev

`build_episode.py` needs NumPy and Pillow and reads an existing download cache. It is a stand-in for
`pipeline`. Its smoke layer is synthetic, labelled on screen, and removed by `npm run build` unless
`BRUMA_ILLUSTRATION=1` is set.
