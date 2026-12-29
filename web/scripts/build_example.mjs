// Writes the public example night: real terrain and neighbourhood names, everything
// else made up, smoke computed by our model. No measurement goes in.
//   node scripts/build_example.mjs MEASURED_EPISODE_DIR public/data/temuco/example
// Only the terrain and the place names are copied from the first directory.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { modelSources, modelTerrain } from "../src/whatif.ts";
import { packSmoke, resample } from "./smoke.mjs";

const [from, out] = process.argv.slice(2);
const NX = 96, NY = 78, SPINUP = 6, HOURS = 25, MAX = 800;
const bbox = [-72.72, -38.81, -72.5, -38.67];
const places = JSON.parse(readFileSync(join(from, "places.json"), "utf8"));
const inside = places.filter((p) => p.lon > bbox[0] && p.lon < bbox[2] && p.lat > bbox[1] && p.lat < bbox[3]);
const sources = inside.map((p) => [p.lon, p.lat, 6, Number((55 / inside.length).toFixed(4)), 400]);

// Local hour of day -> how hard the stoves burn, and the weather. All invented.
const BURN = [0.7, 0.5, 0.4, 0.4, 0.4, 0.5, 0.9, 1.4, 1.2, 0.8, 0.6, 0.5, 0.5, 0.5, 0.4, 0.4, 0.5, 0.8, 1.5, 2.2, 2.6, 2.6, 2, 1.2];
const night = { mixing_height_m: 30, shortwave_w_m2: 0, u10: 0.5, v10: -0.2, t2m_c: 3, t_top_c: 5 };
const day = { mixing_height_m: 600, shortwave_w_m2: 300, u10: 2.2, v10: 0.4, t2m_c: 11, t_top_c: 4 };
const sunny = (h) => Math.max(0, Math.min(1, Math.min(h - 8, 18 - h) / 3));
function weather(h) {
  const f = sunny(h), m = Object.fromEntries(Object.keys(day).map((k) => [k, night[k] + (day[k] - night[k]) * f]));
  return { ...m, u_top: 1.5 * m.u10, v_top: 1.5 * m.v10, z_top_m: 800, cloud_cover: 0.2 };
}
const hourOfDay = (i) => (12 + i + 48) % 24;

const { instance } = await WebAssembly.instantiate(readFileSync("public/bruma.wasm"), {});
const w = instance.exports;
const put = (values) => {
  const at = w.input(values.length);
  new Float32Array(w.memory.buffer, at, values.length).set(values);
};
const height = new Int16Array(new Uint8Array(readFileSync(join(from, "terrain.bin"))).buffer);
put(modelTerrain(height, 240, 196, NX, NY));
const widthM = (bbox[2] - bbox[0]) * 111_320 * Math.cos((-38.74 * Math.PI) / 180);
if (!w.domain(NX, NY, widthM / NX, 20000)) throw new Error("bad domain");
put(modelSources(sources, bbox));
if (!w.sources()) throw new Error("bad sources");

const frames = [];
for (let i = -SPINUP; i < HOURS; i++) {
  const m = weather(hourOfDay(i));
  put([m.u10, m.v10, m.u_top, m.v_top, m.z_top_m, m.t2m_c, m.t_top_c, m.cloud_cover, m.shortwave_w_m2, m.mixing_height_m]);
  if (!w.hour(BURN[hourOfDay(i)])) throw new Error("the model refused its input");
  if (i < 0) continue;
  // North-first rows on the page, south-first in the model.
  const c = new Float32Array(w.memory.buffer, w.output(), NX * NY), north = new Float32Array(NX * NY);
  for (let j = 0; j < NY; j++) north.set(c.subarray(j * NX, (j + 1) * NX), (NY - 1 - j) * NX);
  frames.push(resample(north, NX, NY, 48, 39));
}

const at = (frame, lon, lat) =>
  frame[Math.floor(((bbox[3] - lat) / (bbox[3] - bbox[1])) * 39) * 48 + Math.floor(((lon - bbox[0]) / (bbox[2] - bbox[0])) * 48)];
const points = [["A", -72.625, -38.745], ["B", -72.595, -38.765], ["C", -72.562, -38.743]];
const times = Array.from({ length: HOURS }, (_, i) => new Date(Date.UTC(2000, 6, 1, 16 + i)).toISOString().replace(".000", ""));

mkdirSync(out, { recursive: true });
for (const file of ["terrain.bin", "places.json"]) copyFileSync(join(from, file), join(out, file));
writeFileSync(join(out, "smoke.gz"), packSmoke(frames, MAX));
writeFileSync(join(out, "whatif.json"), JSON.stringify({
  invented: true, sources,
  hourly_factor: times.map((_, i) => BURN[hourOfDay(i)]),
  met: times.map((_, i) => { const { u10, v10, u_top, v_top, ...rest } = weather(hourOfDay(i)); return rest; }),
}));
writeFileSync(join(out, "manifest.json"), JSON.stringify({
  version: 1, city: "temuco", episode: "example", kind: "example", generated_at: new Date().toISOString(),
  advice_allowed: false, utc_offset_minutes: -240, times, bbox,
  terrain: { file: "terrain.bin", nx: 240, ny: 196 },
  smoke: { file: "smoke.gz", nx: 48, ny: 39, max_ugm3: MAX, encoding: "delta-gzip" },
  uncertainty: null, wind: null,
  stations: points.map(([id, lon, lat]) => ({ id, name: id, lon, lat, pm25: frames.map((f) => Math.round(at(f, lon, lat))) })),
  sources: [
    { name: "Terrain produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved. The organisations in charge of the Copernicus programme by law or by delegation do not incur any liability for any use of the Copernicus WorldDEM-30",
      url: "https://registry.opendata.aws/copernicus-dem/", license: "Copernicus DEM licence", retrieved: "2026-12-28" },
    { name: "Neighbourhood names © OpenStreetMap contributors", url: "https://www.openstreetmap.org/copyright", license: "ODbL 1.0", retrieved: "2026-12-28" },
  ],
}));
console.log(points.map(([id, lon, lat]) => `${id}: ${frames.map((f) => Math.round(at(f, lon, lat))).join(" ")}`).join("\n"));
