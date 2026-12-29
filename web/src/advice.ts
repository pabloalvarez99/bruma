// City-wide advice from measured station data only. No model output goes in here.
import { clock, type Station } from "./data.ts";

/** D.S. 12/2011 MMA: PM2.5 standard, 24 h mean. Used here as a reference for single hours. */
export const NORM_UGM3 = 50;

export function cityMean(stations: Station[], t: number): number | null {
  const seen = stations.map((s) => s.pm25[t]).filter((v): v is number => v != null);
  return seen.length ? seen.reduce((a, b) => a + b, 0) / seen.length : null;
}

export interface Advice {
  /** Index of the first of the two cleanest consecutive hours of the first afternoon. */
  open: number;
  openMean: number;
  /** Lowest and highest single-station reading inside that window. */
  openRange: [number, number];
  /** First later hour at twice that level, if it happens. */
  close: number | null;
  everClean: boolean;
}

export function advise(stations: Station[], times: string[], offset: number): Advice | null {
  const mean = times.map((_, t) => cityMean(stations, t));
  let best: { open: number; openMean: number } | null = null;
  for (let t = 0; t + 1 < times.length; t++) {
    const { day, hour } = clock(times[t]!, offset);
    const a = mean[t], b = mean[t + 1];
    if (day !== clock(times[0]!, offset).day || hour < 12 || hour > 18 || a == null || b == null) continue;
    const m = (a + b) / 2;
    if (!best || m < best.openMean) best = { open: t, openMean: m };
  }
  if (!best) return null;
  const limit = Math.max(best.openMean * 2, NORM_UGM3);
  const close = mean.findIndex((v, t) => t > best.open + 1 && v != null && v >= limit);
  const seen = stations.flatMap((s) => [s.pm25[best.open], s.pm25[best.open + 1]]).filter((v): v is number => v != null);
  const openRange: [number, number] = [Math.min(...seen), Math.max(...seen)];
  return { ...best, openRange, close: close < 0 ? null : close, everClean: mean.some((v) => v != null && v <= NORM_UGM3) };
}
