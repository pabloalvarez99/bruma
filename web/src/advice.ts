// City-wide advice from measured station data only. No model output goes in here.
import { clock, type Station } from "./data.ts";

/** D.S. 12/2011 MMA: PM2.5 standard, 24 h mean. Used here as a reference for single hours. */
export const NORM_UGM3 = 50;

/** A reading that is missing, not a number or negative (sensors write -999) is not a reading. */
const read = (v: number | null | undefined): v is number => Number.isFinite(v) && v! >= 0;

export function cityMean(stations: Station[], t: number): number | null {
  const seen = stations.map((s) => s.pm25[t]).filter(read);
  return seen.length ? seen.reduce((a, b) => a + b, 0) / seen.length : null;
}

export interface Advice {
  /** Index of the first of the two cleanest consecutive hours of the first afternoon. */
  open: number;
  openMean: number;
  /** Lowest and highest single-station reading inside that window. */
  openRange: [number, number];
  /** First later hour at twice that level, if the readings show one. */
  close: number | null;
  /** No rise was seen, but hours are missing where there could have been one: not known. */
  closeUnknown: boolean;
  everClean: boolean;
  /** What to warn about: no hour of the data was clean, or only the window is over the norm. */
  dirty: "day" | "window" | null;
}

export function advise(stations: Station[], times: string[], offset: number): Advice | null {
  const mean = times.map((_, t) => cityMean(stations, t));
  // With a station silent, the dirtiest one may be the one that is missing.
  const complete = times.map((_, t) => stations.every((s) => read(s.pm25[t])));
  let best: { open: number; openMean: number } | null = null;
  for (let t = 0; t + 1 < times.length; t++) {
    const { day, hour } = clock(times[t]!, offset);
    const a = mean[t], b = mean[t + 1];
    if (day !== clock(times[0]!, offset).day || hour < 12 || hour > 18 || a == null || b == null || !complete[t] || !complete[t + 1]) continue;
    const m = (a + b) / 2;
    if (!best || m < best.openMean) best = { open: t, openMean: m };
  }
  if (!best) return null;
  const limit = Math.max(best.openMean * 2, NORM_UGM3);
  // The first later hour that either shows the rise or could be hiding it.
  const end = mean.findIndex((v, t) => t > best.open + 1 && (!complete[t] || v! >= limit));
  const rose = end >= 0 && mean[end] != null && mean[end]! >= limit;
  const closeUnknown = !rose && (end >= 0 || best.open + 2 >= times.length);
  const seen = stations.flatMap((s) => [s.pm25[best.open], s.pm25[best.open + 1]]).filter(read);
  const openRange: [number, number] = [Math.min(...seen), Math.max(...seen)];
  const everClean = mean.some((v) => v != null && v <= NORM_UGM3);
  const dirty = best.openMean <= NORM_UGM3 ? null : everClean ? "window" : "day";
  return { ...best, openRange, close: rose ? end : null, closeUnknown, everClean, dirty };
}
