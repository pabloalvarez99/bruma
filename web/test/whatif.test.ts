import assert from "node:assert/strict";
import test from "node:test";
import { chooseStoves, comesFrom, encodeFrame, fromDegrees, modelTerrain, wind } from "../src/whatif.ts";
import { decodeSmoke, NO_DATA } from "../src/data.ts";
import { smoke } from "../src/draw.ts";

test("a north wind blows south", () => {
  const w = fromDegrees(0, 2);
  assert.ok(Math.abs(w.u) < 1e-9 && Math.abs(w.v + 2) < 1e-9);
  assert.equal(comesFrom(wind(1, 0)), 270);
  assert.equal(Math.hypot(wind(30, 40).u, wind(30, 40).v), 5);
});

test("model grids run from south to north", () => {
  assert.deepEqual([...modelTerrain(new Int16Array([1, 1, 9, 9]), 2, 2, 2, 2)], [9, 9, 1, 1]);
  assert.deepEqual([...encodeFrame(new Float32Array([800, 800, 0, 0]), 2, 2)], [0, 0, 254, 254]);
});

test("the changed stoves are the nearest ones, and exactly a tenth of the smoke emitted", () => {
  const sources: [number, number, number, number, number][] =
    [[-72.6, -38.73, 6, 3, 200], [-72.61, -38.73, 6, 1, 200], [-72.55, -38.73, 6, 16, 200]];
  const near = chooseStoves(sources, -72.6, -38.73);
  assert.deepEqual(near.map((s) => [s[0], s[3]]), [[-72.6, 2]]);
  assert.equal(chooseStoves(sources, -72.61, -38.73).reduce((a, s) => a + s[3], 0), 2);
});

test("a value the model lacks is marked, never encoded or drawn as clean air", () => {
  const frame = encodeFrame(new Float32Array([NaN, 0, Infinity, -0.5]), 4, 1);
  assert.deepEqual([...frame], [NO_DATA, 0, NO_DATA, NO_DATA]);
  assert.equal(decodeSmoke(NO_DATA, 800), null);
  const none = new Uint8Array(4).fill(NO_DATA);
  const pixels = smoke(none, none, 0, 2, 2, 800, 8, 8, 0, [1, 2, 3]);
  for (let i = 3; i < pixels.length; i += 4) assert.equal(pixels[i], 255);
});
