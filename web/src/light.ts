import { opacity } from "./draw.ts";

// The map shows the light of its own hour, whatever theme the phone uses.

/** Sun elevation in degrees, to within about a degree (no equation of time). */
export function sunElevation(utc: number, lon: number, lat: number): number {
  const rad = Math.PI / 180, date = new Date(utc);
  const day = (utc - Date.UTC(date.getUTCFullYear(), 0, 1)) / 86_400_000;
  const tilt = -23.44 * rad * Math.cos((2 * Math.PI * (day + 10)) / 365);
  const hour = (date.getUTCHours() + date.getUTCMinutes() / 60 + lon / 15 - 12) * 15 * rad;
  return Math.asin(Math.sin(lat * rad) * Math.sin(tilt) + Math.cos(lat * rad) * Math.cos(tilt) * Math.cos(hour)) / rad;
}

/** 0 in full day, 1 once civil twilight is over. */
export const nightness = (elevation: number): number => Math.min(Math.max((8 - elevation) / 14, 0), 1);

export const DAY = { low: [195, 207, 214], high: [238, 241, 242], line: [102, 117, 127], smoke: [93, 80, 73], ink: "#1c2630", halo: "#dde3e8" };
export const NIGHT = { low: [23, 34, 44], high: [52, 69, 79], line: [109, 129, 143], smoke: [205, 191, 178], ink: "#e3e9ee", halo: "#121a22" };

/** Ground between stations: a neutral grey, striped, so it is no shade of clean or dirty air. */
export const HATCH = { ground: "#a8a8a8", stripe: "#5a5a5a" };
/** The same for a phone in dark mode, so the map does not glare at night. Still a neutral grey. */
export const HATCH_DARK = { ground: "#4c4c4c", stripe: "#2a2a2a" };

/** The colour of a reading: pale when clean, dark brown when thick. Never a neutral grey. */
export function fill(ugm3: number): string {
  const f = opacity(ugm3) / 0.9;
  return `rgb(${[238, 241, 242].map((c, i) => Math.round(c + ([93, 80, 73][i]! - c) * f)).join(", ")})`;
}

/** Smoke and lettering turn pale over a short stretch of dusk, so neither sinks into a mid grey. */
export const paleness = (night: number): number => Math.min(Math.max((night - 0.3) / 0.1, 0), 1);
export const smokeColor = (night: number): number[] =>
  DAY.smoke.map((d, i) => Math.round(d + (NIGHT.smoke[i]! - d) * paleness(night)));
