// How the model did against simple methods. The pipeline writes scores.json
// (CONTRATO.md); nothing here computes a score, it only reads and judges them.

export const RIVALS = ["persistence", "hourly mean", "CAMS"] as const;

/** Which way our model errs, in words only: no figure to work readings back from. */
export const LEANS = ["over", "under", "mixed"] as const;
export type Lean = (typeof LEANS)[number];

export interface Row {
  name: string;
  rmse: number;
  /** Shares from 0 to 1; null when there was nothing to count. */
  hit_rate: number | null;
  false_alarms: number | null;
}

export type Scores = { version: 1; status: "pending" } | {
  version: 1;
  /** Only "test" is evidence: calibration nights also chose the model's settings. */
  status: "test" | "calibration";
  winter: number;
  generated_at: string;
  nights: number;
  bad_ugm3: number;
  /** The row that is our model. */
  ours: string;
  /** `night` is 18:00 to 05:59, `morning` 06:00 to 10:00. */
  tendency: { night: Lean; morning: Lean };
  rows: Row[];
};

// SINCA's readings carry no licence to redistribute them: only whole-winter
// errors may be published, so anything not listed here is refused.
const NAMES = [...RIVALS, "CAMS x hour factor", "bruma", "bruma x hour factor"];
const only = (x: object, keys: string[]) => {
  const extra = Object.keys(x).filter((k) => !keys.includes(k));
  if (extra.length) throw new Error(`scores may not carry: ${extra.join(", ")}`);
};

export function checkScores(x: unknown): Scores {
  const s = x as Scores;
  if (s?.version !== 1) throw new Error("unknown scores version");
  if (s.status === "pending") {
    only(s, ["version", "status"]);
    return s;
  }
  if (s.status !== "test" && s.status !== "calibration") throw new Error("unknown scores status");
  only(s, ["version", "status", "winter", "generated_at", "nights", "bad_ugm3", "ours", "tendency", "rows"]);
  only(s.tendency ?? {}, ["night", "morning"]);
  if (![s.tendency?.night, s.tendency?.morning].every((t) => LEANS.includes(t!)))
    throw new Error("scores without the tendency");
  const share = (v: number | null) => v === null || (typeof v === "number" && v >= 0 && v <= 1);
  for (const r of s.rows) {
    only(r, ["name", "rmse", "hit_rate", "false_alarms"]);
    if (!(NAMES.includes(r.name) && Number.isFinite(r.rmse) && share(r.hit_rate) && share(r.false_alarms)))
      throw new Error(`bad score row: ${r.name}`);
  }
  if (new Set(s.rows.map((r) => r.name)).size !== s.rows.length) throw new Error("a method is scored twice");
  // A result that leaves a rival out is not shown at all.
  for (const name of [...RIVALS, s.ours])
    if (!s.rows.some((r) => r.name === name)) throw new Error(`scores without ${name}`);
  // A winter, not a night or a week: a short span would give readings away.
  if (!(Number.isInteger(s.nights) && s.nights >= 90 && s.winter > 2000 && s.bad_ugm3 === 80 &&
    /^\d{4}-\d{2}-\d{2}$/.test(s.generated_at))) throw new Error("scores without their context");
  return s;
}

/** The rows that did at least as well as ours, by typical error. A tie is not a win. */
export function beatenBy(s: Extract<Scores, { rows: Row[] }>): string[] {
  const ours = s.rows.find((r) => r.name === s.ours)!;
  return s.rows.filter((r) => !r.name.startsWith("bruma") && r.rmse <= ours.rmse).map((r) => r.name);
}

/** What to say in large type when a rival does as well as us or better; null otherwise. */
export function lostTo(s: Scores): "persistence" | "other" | null {
  if (s.status === "pending") return null;
  const worse = beatenBy(s);
  return worse.includes("persistence") ? "persistence" : worse.length ? "other" : null;
}
