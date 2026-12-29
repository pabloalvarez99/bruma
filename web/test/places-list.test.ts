import assert from "node:assert/strict";
import test from "node:test";
import type { Manifest } from "../src/data.ts";
import { amount, byName, series } from "../src/places-list.ts";

// Two cells wide, two high, two hours. Rows run north to south, as the map draws them.
const manifest = { bbox: [0, 0, 2, 2], times: ["a", "b"], smoke: { nx: 2, ny: 2, max_ugm3: 800 } } as unknown as Manifest;
const frames = new Uint8Array([255, 0, 0, 0, 0, 0, 0, 255]);

test("a neighbourhood reads the cell it sits in, and nothing outside the field", () => {
  assert.deepEqual(series(frames, manifest, 0.5, 1.5)!.map(Math.round), [800, 0]); // north-west
  assert.deepEqual(series(frames, manifest, 1.5, 0.5)!.map(Math.round), [0, 800]); // south-east
  assert.equal(series(frames, manifest, 2.5, 1), null);
  assert.equal(series(frames, manifest, 1, -0.1), null);
});

test("amounts are rounded to tens and say when they are only a bound", () => {
  assert.deepEqual(amount(0, 800), { below: 10 });
  assert.deepEqual(amount(9.9, 800), { below: 10 });
  assert.deepEqual(amount(124, 800), { about: 120 });
  assert.deepEqual(amount(800, 800), { atLeast: 800 });
});

test("a name mapped twice gets one row, with the worse value", () => {
  const places = [{ name: "B" }, { name: "A" }, { name: "B" }, { name: "C" }];
  assert.deepEqual(byName(places, [30, null, 10, 5], "es"),
    [{ name: "A", v: null }, { name: "B", v: 30 }, { name: "C", v: 5 }]);
});
