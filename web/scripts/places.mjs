// Neighbourhood names from the cached OpenStreetMap query.
import { readFileSync } from "node:fs";
import { join } from "node:path";

export const placesFrom = (cache) =>
  JSON.parse(readFileSync(join(cache, "licenses/osm_temuco_places.json"), "utf8")).elements
    .filter((e) => e.tags.name)
    .map((e) => ({ name: e.tags.name, lat: Number(e.lat.toFixed(5)), lon: Number(e.lon.toFixed(5)) }));
