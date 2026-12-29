import assert from "node:assert/strict";
import test from "node:test";
import { comesFrom, encodeFrame, fromDegrees, modelTerrain, wind } from "../src/whatif.ts";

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
