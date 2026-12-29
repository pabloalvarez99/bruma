// Turns pipeline's output into the page's copy of an episode:
//   node scripts/import_episode.mjs CACHE_DIR EPISODE OUT_DIR
// The smoke is averaged onto a coarser grid to stay under 30 kB.
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { placesFrom } from "./places.mjs";
import { packSmoke, resample, unpackSmoke } from "./smoke.mjs";

const [cache, episode, out] = process.argv.slice(2);
const from = join(cache, "out", episode);
const manifest = JSON.parse(readFileSync(join(from, "manifest.json"), "utf8"));
const { nx, ny, max_ugm3: max } = manifest.smoke, NX = 48, NY = 39;
const frames = unpackSmoke(readFileSync(join(from, manifest.smoke.file)), nx * ny, max)
  .map((c) => resample(c, nx, ny, NX, NY));

mkdirSync(out, { recursive: true });
writeFileSync(join(out, "smoke.gz"), packSmoke(frames, max));
manifest.smoke = { file: "smoke.gz", nx: NX, ny: NY, max_ugm3: max, encoding: "delta-gzip" };
writeFileSync(join(out, "manifest.json"), JSON.stringify(manifest));
// The smoke and the stoves come from the census and keep its share-alike licence.
for (const file of [manifest.terrain.file, "whatif.json", "LICENSE-smoke.txt"]) copyFileSync(join(from, file), join(out, file));
// No script downloads the OpenStreetMap query: without it, the list kept in the repository.
const places = existsSync(join(cache, "licenses/osm_temuco_places.json"))
  ? JSON.stringify(placesFrom(cache))
  : readFileSync(new URL("../public/data/temuco/example/places.json", import.meta.url));
writeFileSync(join(out, "places.json"), places);
