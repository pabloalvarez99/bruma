// The map as figures, one per neighbourhood, for those who cannot read the picture.
import { decodeSmoke, type Manifest } from "./data.ts";

/** Model smoke at a point, hour by hour; null outside the field, and in any hour with no figure. */
export function series(frames: Uint8Array, manifest: Manifest, lon: number, lat: number): (number | null)[] | null {
  const s = manifest.smoke!, [west, south, east, north] = manifest.bbox;
  const x = Math.floor(((lon - west) / (east - west)) * s.nx), y = Math.floor(((north - lat) / (north - south)) * s.ny);
  if (x < 0 || y < 0 || x >= s.nx || y >= s.ny) return null;
  return manifest.times.map((_, t) => decodeSmoke(frames[(t * s.ny + y) * s.nx + x]!, s.max_ugm3));
}

/** Alphabetical, one row per name. Some are mapped as two points: the worse one is shown, and none if either lacks a figure. */
export function byName(places: { name: string }[], values: (number | null)[], lang: string) {
  const worst = new Map<string, number | null>();
  places.forEach(({ name }, i) => {
    const v = values[i] ?? null, old = worst.get(name);
    // A point with no figure could be the worse one.
    worst.set(name, old === undefined ? v : old == null || v == null ? null : Math.max(old, v));
  });
  return [...worst].map(([name, v]) => ({ name, v })).sort((a, b) => a.name.localeCompare(b.name, lang));
}
