import assert from "node:assert/strict";
import test from "node:test";
import type { Manifest } from "../src/data.ts";
import { TEXT } from "../src/i18n.ts";
import { byName, findPlace, rowSaid, series } from "../src/places-list.ts";

// Two cells wide, two high, two hours. Rows run north to south, as the map draws them.
const manifest = { bbox: [0, 0, 2, 2], times: ["a", "b"], smoke: { nx: 2, ny: 2, max_ugm3: 800 } } as unknown as Manifest;
// 254 is the top figure; 255 is a cell with no figure.
const frames = new Uint8Array([254, 0, 0, 0, 0, 0, 0, 255]);
const round = (v: number | null) => (v == null ? v : Math.round(v));

test("a neighbourhood reads the cell it sits in, and nothing outside the field", () => {
  assert.deepEqual(series(frames, manifest, 0.5, 1.5)!.map(round), [779, 0]); // north-west
  assert.deepEqual(series(frames, manifest, 1.5, 0.5)!.map(round), [0, null]); // south-east: the gap stays a gap
  assert.equal(series(frames, manifest, 2.5, 1), null);
  assert.equal(series(frames, manifest, 1, -0.1), null);
});

test("a name mapped twice gets one row, with the worse value", () => {
  const places = [{ name: "B" }, { name: "A" }, { name: "B" }, { name: "C" }];
  assert.deepEqual(byName(places, [30, null, 10, 5], "es"),
    [{ name: "A", v: null }, { name: "B", v: 30 }, { name: "C", v: 5 }]);
  // The other point of B has no figure: the worse one is not known.
  assert.equal(byName(places, [30, 1, null, 5], "es")[1]!.v, null);
  assert.equal(byName(places, [null, 1, 30, 5], "es")[1]!.v, null);
});

test("a neighbourhood is found as typed on a phone, and never guessed", () => {
  const places = [{ name: "Ñielol" }, { name: "Villa Los Ríos" }, { name: "Villa Santa Lucía" }, { name: "Santa Rosa" }];
  assert.equal(findPlace(places, "  nielol ").place, places[0]);
  assert.equal(findPlace(places, "VILLA  LOS RIOS").place, places[1]);
  assert.deepEqual(findPlace(places, "santa"), { place: null, like: ["Santa Rosa", "Villa Santa Lucía"] });
  assert.deepEqual(findPlace(places, "Coyhaique"), { place: null, like: [] });
  assert.deepEqual(findPlace(places, "  "), { place: null, like: [] });
});

test("a row says which station measured its figure, and the made-up night that it is made up", () => {
  for (const [lang, measured, gap] of [["es", "34 · medido por la estación Ñielol", "sin dato en la estación Ñielol"],
    ["en", "34 · measured by station Ñielol", "no data at station Ñielol"]] as const) {
    assert.equal(rowSaid(34.4, "Ñielol", TEXT[lang]), measured);
    assert.equal(rowSaid(null, "Ñielol", TEXT[lang]), gap);
    assert.equal(rowSaid(34.4, "Ñielol", TEXT[lang], "made up"), "34 (made up)");
    assert.equal(rowSaid(null, "Ñielol", TEXT[lang], "made up"), TEXT[lang].noData);
  }
});
