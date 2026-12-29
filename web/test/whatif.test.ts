import assert from "node:assert/strict";
import test from "node:test";
import { chooseStoves, comesFrom, encodeFrame, fromDegrees, modelTerrain, wind } from "../src/whatif.ts";

test("a north wind blows south", () => {
  const w = fromDegrees(0, 2);
  assert.ok(Math.abs(w.u) < 1e-9 && Math.abs(w.v + 2) < 1e-9);
  assert.equal(comesFrom(wind(1, 0)), 270);
  assert.equal(Math.hypot(wind(30, 40).u, wind(30, 40).v), 5);
});

test("model grids run from south to north", () => {
  assert.deepEqual([...modelTerrain(new Int16Array([1, 1, 9, 9]), 2, 2, 2, 2)], [9, 9, 1, 1]);
  assert.deepEqual([...encodeFrame(new Float32Array([800, 800, 0, 0]), 2, 2)], [0, 0, 255, 255]);
});

test("the changed stoves are the nearest ones, and exactly a tenth of the smoke emitted", () => {
  const sources: [number, number, number, number, number][] =
    [[-72.6, -38.73, 6, 3, 200], [-72.61, -38.73, 6, 1, 200], [-72.55, -38.73, 6, 16, 200]];
  const near = chooseStoves(sources, -72.6, -38.73);
  assert.deepEqual(near.map((s) => [s[0], s[3]]), [[-72.6, 2]]);
  assert.equal(chooseStoves(sources, -72.61, -38.73).reduce((a, s) => a + s[3], 0), 2);
});
