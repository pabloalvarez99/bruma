// How the model did against simple methods. The pipeline writes scores.json
// (CONTRATO.md); nothing here computes a score, it only reads and judges them.

export const RIVALS = ["persistence", "hourly mean", "CAMS"] as const;

/** Which way our model errs, in words only: no figure to work readings back from. */
export const LEANS = ["over", "under", "mixed"] as const;
export type Lean = (typeof LEANS)[number];

export const VERDICTS = ["win", "tie", "lose"] as const;
export type Verdict = (typeof VERDICTS)[number];
const rival = (name: string) => !name.startsWith("bruma");

export interface Row {
  name: string;
  rmse: number;
  /** Shares from 0 to 1; null when there was nothing to count. */
  hit_rate: number | null;
  false_alarms: number | null;
  /** On rivals only, seen from our side. The pipeline decides it by resampling whole nights. */
  verdict?: Verdict;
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
    only(r, ["name", "rmse", "hit_rate", "false_alarms", "verdict"]);
    if (rival(r.name) ? !VERDICTS.includes(r.verdict!) : "verdict" in r) throw new Error(`bad verdict: ${r.name}`);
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

/** Never judged from the errors printed here: 56.7 against 56.8 is not a win. */
export function outcome(s: Extract<Scores, { rows: Row[] }>): Verdict {
  const said = s.rows.filter((r) => rival(r.name)).map((r) => r.verdict);
  return said.includes("lose") ? "lose" : said.every((v) => v === "win") ? "win" : "tie";
}

/** True only for a win on nights nobody had seen. Until then the page says ours is no better. */
export function provenBetter(s: Scores): boolean {
  return s.status === "test" && outcome(s) === "win";
}
