import assert from "node:assert/strict";
import test from "node:test";
import { hasStation } from "../src/barrios.ts";

test("only a neighbourhood beside a station is taken to have one", () => {
  assert.equal(hasStation(0.4), true);
  assert.equal(hasStation(1.2), false);
  assert.equal(hasStation(Number.NaN), false);
});
