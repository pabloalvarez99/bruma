// How the model did against simple methods. The pipeline writes scores.json
// (CONTRATO.md); nothing here computes a score, it only reads and judges them.

export const RIVALS = ["persistence", "hourly mean", "CAMS"] as const;

export interface Row {
  name: string;
  rmse: number;
  bias: number;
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
  station_hours: number;
  bad_ugm3: number;
  /** The row that is our model. */
  ours: string;
  rows: Row[];
};

export function checkScores(x: unknown): Scores {
  const s = x as Scores;
  if (s?.version !== 1) throw new Error("unknown scores version");
  if (s.status === "pending") return s;
  if (s.status !== "test" && s.status !== "calibration") throw new Error("unknown scores status");
  const share = (v: number | null) => v === null || (v >= 0 && v <= 1);
  for (const r of s.rows)
    if (!(Number.isFinite(r.rmse) && Number.isFinite(r.bias) && share(r.hit_rate) && share(r.false_alarms)))
      throw new Error(`bad score row: ${r.name}`);
  // A result that leaves a rival out is not shown at all.
  for (const name of [...RIVALS, s.ours])
    if (!s.rows.some((r) => r.name === name)) throw new Error(`scores without ${name}`);
  if (!(s.station_hours > 0 && s.winter > 2000 && s.generated_at)) throw new Error("scores without their context");
  return s;
}

/** The rows that did at least as well as ours, by typical error. A tie is not a win. */
export function beatenBy(s: Extract<Scores, { rows: Row[] }>): string[] {
  const ours = s.rows.find((r) => r.name === s.ours)!;
  return s.rows.filter((r) => !r.name.startsWith("bruma") && r.rmse <= ours.rmse).map((r) => r.name);
}
