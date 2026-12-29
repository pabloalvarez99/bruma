import assert from "node:assert/strict";
import test from "node:test";
import { upsample } from "../src/draw.ts";
import { nightness, sunElevation } from "../src/light.ts";

test("a July day in Temuco is light at noon and dark at midnight", () => {
  const noon = sunElevation(Date.parse("2025-07-03T16:00:00Z"), -72.6, -38.74);
  assert.ok(noon > 25 && noon < 30, String(noon));
  assert.equal(nightness(noon), 0);
  assert.equal(nightness(sunElevation(Date.parse("2025-07-04T04:00:00Z"), -72.6, -38.74)), 1);
});

test("smoothing never invents a value outside the data's range", () => {
  const out = upsample([0, 0, 0, 0, 200, 0, 0, 0, 0], 3, 3, 30, 30);
  assert.ok(Math.min(...out) >= 0 && Math.max(...out) <= 200);
  assert.deepEqual([...upsample([7, 7, 7, 7], 2, 2, 3, 3)].map(Math.round), Array(9).fill(7));
});
