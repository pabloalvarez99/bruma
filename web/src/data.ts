// Page data format: see "Page data" in CONTRATO.md.
export interface Station { id: string; name: string; lon: number; lat: number; pm25: (number | null)[] }
export interface Source { name: string; url: string; license: string; retrieved: string }
export interface Grid { file: string; nx: number; ny: number }
export interface Manifest {
  version: 1;
  city: string;
  episode: string;
  kind: "reconstruction" | "forecast" | "illustration" | "example";
  generated_at: string;
  advice_allowed: boolean;
  utc_offset_minutes: number;
  times: string[];
  bbox: [number, number, number, number];
  terrain: Grid & { encoding?: "plane" };
  smoke: (Grid & { max_ugm3: number; encoding?: "delta-gzip"; sha256?: string }) | null;
  uncertainty: { lo: number; hi: number }[] | null;
  stations: Station[];
  sources: Source[];
}
export interface Place { name: string; lon: number; lat: number }

export function checkManifest(m: Manifest): Manifest {
  if (m.version !== 1) throw new Error(`unsupported data version ${m.version}`);
  for (const s of m.stations) {
    if (s.pm25.length !== m.times.length) throw new Error(`station ${s.id}: wrong series length`);
    // A negative or non-numeric reading is a gap, never clean air.
    s.pm25 = s.pm25.map((v) => (Number.isFinite(v) && v! >= 0 ? v : null));
  }
  if (m.uncertainty && m.uncertainty.length !== m.times.length) throw new Error("wrong uncertainty length");
  return m;
}

/** A forecast older than this is not shown, nor one that does not say when it was made. */
export const MAX_AGE_HOURS = 6;
/** How far ahead of this phone's clock a forecast may say it was made. */
const CLOCK_SLACK_MINUTES = 10;

/** Why data that reads well must still not be shown: another city's, or a forecast that is old or past. */
export function unusable(m: Manifest, city: string, now: number): "city" | "stale" | null {
  if (m.city !== city) return "city";
  if (m.kind !== "forecast") return null;
  const age = now - Date.parse(m.generated_at);
  // Made later than now is a wrong clock or a typo: its age is not known either.
  const current = age >= -CLOCK_SLACK_MINUTES * 60_000 && age <= MAX_AGE_HOURS * 3_600_000 && now < Date.parse(m.times.at(-1)!) + 3_600_000;
  return current ? null : "stale";
}

/** Smoke byte of a cell the model has no figure for; no concentration is encoded as it. */
export const NO_DATA = 255;

/** Inverse of round(255 * ln(1 + c) / ln(1 + max)); null where there is no figure. */
export const decodeSmoke = (byte: number, max: number): number | null =>
  byte === NO_DATA ? null : Math.expm1((byte / 255) * Math.log1p(max));

/** Distance in km, flat-earth; fine inside one city. */
export function km(lon1: number, lat1: number, lon2: number, lat2: number): number {
  const x = (lon2 - lon1) * 111.32 * Math.cos((((lat1 + lat2) / 2) * Math.PI) / 180);
  return Math.hypot(x, (lat2 - lat1) * 111.2);
}

export function nearest<T extends { lon: number; lat: number }>(items: T[], lon: number, lat: number):
  { item: T; km: number } | null {
  let best: { item: T; km: number } | null = null;
  for (const item of items) {
    const d = km(lon, lat, item.lon, item.lat);
    if (!best || d < best.km) best = { item, km: d };
  }
  return best;
}

/** Local clock hour and minute for an ISO time, independent of the phone's time zone. */
export function clock(iso: string, offsetMinutes: number): { day: number; month: number; hour: number } {
  const d = new Date(Date.parse(iso) + offsetMinutes * 60_000);
  return { day: d.getUTCDate(), month: d.getUTCMonth() + 1, hour: d.getUTCHours() };
}

/** Highest reading of any station, for the chart. */
export function peak(stations: Station[]): { t: number; value: number } | null {
  let best: { t: number; value: number } | null = null;
  for (const s of stations)
    s.pm25.forEach((value, t) => {
      if (value != null && (!best || value > best.value)) best = { t, value };
    });
  return best;
}

/** Undoes the per-cell time differences of the "delta-gzip" smoke encoding, in place. */
export function undelta(frames: Uint8Array, cells: number): Uint8Array {
  for (let i = cells; i < frames.length; i++) frames[i] = (frames[i]! + frames[i - cells]!) & 255;
  return frames;
}

/** What the cells to the west, the north and the north-west say this one is worth: hills change slowly. */
const plane = (h: Int16Array, i: number, nx: number): number => {
  const west = i % nx > 0, north = i >= nx;
  return (west ? h[i - 1]! : 0) + (north ? h[i - nx]! : 0) - (west && north ? h[i - nx - 1]! : 0);
};

/** Heights as their difference from that plane, to the metre: gzip takes a third off them. For the published copy. */
export const toPlane = (h: Int16Array, nx: number): Int16Array => h.map((v, i) => v - plane(h, i, nx));

/** Undoes `toPlane`, in place. */
export function fromPlane(h: Int16Array, nx: number): Int16Array {
  for (let i = 0; i < h.length; i++) h[i] = h[i]! + plane(h, i, nx);
  return h;
}
