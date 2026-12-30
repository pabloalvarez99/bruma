// The map as figures, one per neighbourhood, for those who cannot read the picture.
import { decodeSmoke, type Manifest } from "./data.ts";
import type { TEXT, Lang } from "./i18n.ts";

/** Model smoke at a point, hour by hour; null outside the field, and in any hour with no figure. */
export function series(frames: Uint8Array, manifest: Manifest, lon: number, lat: number): (number | null)[] | null {
  const s = manifest.smoke!, [west, south, east, north] = manifest.bbox;
  const x = Math.floor(((lon - west) / (east - west)) * s.nx), y = Math.floor(((north - lat) / (north - south)) * s.ny);
  if (x < 0 || y < 0 || x >= s.nx || y >= s.ny) return null;
  return manifest.times.map((_, t) => decodeSmoke(frames[(t * s.ny + y) * s.nx + x]!, s.max_ugm3));
}

/** As typed on a phone: without accents, capitals or stray spaces. */
const plain = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/\s+/g, " ").trim();

/** The place of that name, or else the names that hold what was typed. None is chosen by guessing. */
export function findPlace<T extends { name: string }>(places: T[], typed: string): { place: T | null; like: string[] } {
  const q = plain(typed);
  const place = places.find((p) => p.name === typed) ?? places.find((p) => plain(p.name) === q) ?? null;
  const like = place || q.length < 3 ? [] : [...new Set(places.filter((p) => plain(p.name).includes(q)).map((p) => p.name))];
  return { place, like: like.sort((a, b) => a.localeCompare(b, "es")) };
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

/** A row beside a station. `invented` is the mark of the made-up night, where no station measured anything. */
export function rowSaid(v: number | null, station: string, tx: (typeof TEXT)[Lang], invented = "") {
  if (v == null) return invented ? tx.noData : tx.rowGap(station);
  return invented ? `${Math.round(v)} (${invented})` : tx.rowRead(Math.round(v), station);
}
