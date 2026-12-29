import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { beatenBy, checkScores } from "../src/scores.ts";

const row = (name: string, rmse: number) => ({ name, rmse, hit_rate: 0.5, false_alarms: null });
const made = (ours: number) => checkScores({
  version: 1, status: "test", winter: 2026, generated_at: "2000-01-01", nights: 180, bad_ugm3: 80, ours: "bruma", tendency: { night: "over", morning: "mixed" },
  rows: [row("persistence", 60), row("hourly mean", 50), row("CAMS", 70), row("bruma", ours)],
}) as Extract<ReturnType<typeof checkScores>, { rows: unknown }>;

test("it says who beats us, and a tie is not a win", () => {
  assert.deepEqual(beatenBy(made(40)), []);
  assert.deepEqual(beatenBy(made(55)), ["hourly mean"]);
  assert.deepEqual(beatenBy(made(50)), ["hourly mean"]);
  assert.deepEqual(beatenBy(made(90)), ["persistence", "hourly mean", "CAMS"]);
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
