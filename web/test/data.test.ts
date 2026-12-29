import assert from "node:assert/strict";
import test from "node:test";
import { unusable, type Manifest } from "../src/data.ts";

test("another city's data and a forecast already past are not shown", () => {
  const m = { city: "temuco", kind: "forecast", times: ["2030-01-01T00:00:00Z", "2030-01-01T01:00:00Z"] } as Manifest;
  const at = Date.parse;
  assert.equal(unusable(m, "temuco", at("2030-01-01T01:30:00Z")), null);
  assert.equal(unusable(m, "temuco", at("2030-01-01T02:00:00Z")), "stale");
  assert.equal(unusable(m, "osorno", at("2030-01-01T00:00:00Z")), "city");
  assert.equal(unusable({ ...m, kind: "reconstruction" }, "temuco", at("2031-01-01T00:00:00Z")), null);
});
