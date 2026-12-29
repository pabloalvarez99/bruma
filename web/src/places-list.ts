// The map's smoke as numbers, one per neighbourhood, for those who cannot read the picture.
import { decodeSmoke, type Manifest } from "./data.ts";

/** Model smoke at a point, hour by hour; null outside the field. */
export function series(frames: Uint8Array, manifest: Manifest, lon: number, lat: number): number[] | null {
  const s = manifest.smoke!, [west, south, east, north] = manifest.bbox;
  const x = Math.floor(((lon - west) / (east - west)) * s.nx), y = Math.floor(((north - lat) / (north - south)) * s.ny);
  if (x < 0 || y < 0 || x >= s.nx || y >= s.ny) return null;
  return manifest.times.map((_, t) => decodeSmoke(frames[(t * s.ny + y) * s.nx + x]!, s.max_ugm3));
}

export type Amount = { below: number } | { atLeast: number } | { about: number };

/** Tens, no finer: the model is not validated. The field saturates at its maximum. */
export function amount(ugm3: number, max: number): Amount {
  if (ugm3 >= max) return { atLeast: max };
  if (ugm3 < 10) return { below: 10 };
  return { about: Math.round(ugm3 / 10) * 10 };
}

/** Alphabetical, one row per name. Some are mapped as two points: the worse one is shown. */
export function byName(places: { name: string }[], values: (number | null)[], lang: string) {
  const worst = new Map<string, number | null>();
  places.forEach(({ name }, i) => {
    const v = values[i] ?? null, old = worst.get(name);
    worst.set(name, old == null ? v : v == null ? old : Math.max(old, v));
  });
  return [...worst].map(([name, v]) => ({ name, v })).sort((a, b) => a.name.localeCompare(b.name, lang));
}
