import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { checkScores, outcome, provenBetter } from "../src/scores.ts";

const row = (name: string, rmse: number, verdict?: string) => ({ name, rmse, hit_rate: 0.5, false_alarms: null, ...(verdict && { verdict }) });
const made = (ours: number, ...said: string[]) => checkScores({
  version: 1, status: "test", winter: 2026, generated_at: "2000-01-01", nights: 180, bad_ugm3: 80, ours: "bruma", tendency: { night: "over", morning: "mixed" },
  rows: [row("persistence", 57.1, said[0] ?? "win"), row("hourly mean", 57.9, said[1] ?? "win"), row("CAMS", 56.8, said[2] ?? "win"), row("bruma", ours)],
}) as Extract<ReturnType<typeof checkScores>, { rows: unknown }>;

test("the verdicts decide, not the errors: 56.7 against 56.8 is a tie", () => {
  assert.equal(outcome(made(56.7, "tie", "tie", "tie")), "tie");
  assert.equal(outcome(made(40, "win", "tie", "win")), "tie");
  assert.equal(outcome(made(40, "win", "tie", "lose")), "lose");
  assert.equal(outcome(made(40)), "win");
});

test("the 2025 result as published reads as a tie, and proves nothing", () => {
  const s = checkScores(JSON.parse(readFileSync(new URL("scores-2025.json", import.meta.url), "utf8")));
  assert.ok(s.status !== "pending");
  assert.equal(outcome(s), "tie");
  assert.equal(provenBetter(s), false);
});

test("only a win on unused nights proves anything", () => {
  assert.equal(provenBetter(made(40)), true);
  assert.equal(provenBetter(made(40, "tie")), false);
  assert.equal(provenBetter({ ...made(40), status: "calibration" }), false);
  assert.equal(provenBetter({ version: 1, status: "pending" }), false);
});

test("a rival without its verdict, or with another word, is refused", () => {
  const all = made(40);
  const change = (name: string, extra: object) => ({ ...all, rows: all.rows.map((r) => (r.name === name ? { ...r, ...extra } : r)) });
  assert.throws(() => checkScores(change("CAMS", { verdict: undefined })), /verdict/);
  assert.throws(() => checkScores(change("CAMS", { verdict: "better" })), /verdict/);
  assert.throws(() => checkScores(change("bruma", { verdict: "win" })), /verdict/);
});

test("a result without all three rivals is refused", () => {
  const all = made(40);
  for (const left of ["persistence", "hourly mean", "CAMS", "bruma"])
    assert.throws(() => checkScores({ ...all, rows: all.rows.filter((r) => r.name !== left) }), left);
});

test("nothing from which a reading could be recovered gets in", () => {
  const all = made(40), [first, ...rest] = all.rows;
  for (const extra of [{ series: [1, 2] }, { observed_mean: 50 }, { stations: [] }])
    assert.throws(() => checkScores({ ...all, ...extra }), /may not carry/);
  for (const extra of [{ bias: 0 }, { by_hour: [] }, { station: "A" }])
    assert.throws(() => checkScores({ ...all, rows: [{ ...first!, ...extra }, ...rest] }), /may not carry/);
  assert.throws(() => checkScores({ ...all, nights: 1 }));
  assert.throws(() => checkScores({ ...all, tendency: undefined }), /tendency/);
  assert.throws(() => checkScores({ ...all, tendency: { night: 12, morning: "over" } }), /tendency/);
  assert.throws(() => checkScores({ ...all, tendency: { night: "over", morning: "over", bias: 3 } }), /may not carry/);
  assert.throws(() => checkScores({ ...all, rows: [...all.rows, row("Las Encinas", 1)] }));
  assert.throws(() => checkScores({ version: 1, status: "pending", readings: [3] }), /may not carry/);
});

test("the published file holds only what may be published", () => {
  checkScores(JSON.parse(readFileSync(new URL("../public/data/temuco/scores.json", import.meta.url), "utf8")));
});
