import assert from "node:assert/strict";
import test from "node:test";
import { unusable, type Manifest } from "../src/data.ts";

test("another city's data and a forecast already past are not shown", () => {
  const m = { city: "temuco", kind: "forecast", generated_at: "2029-12-31T23:00:00Z", times: ["2030-01-01T00:00:00Z", "2030-01-01T01:00:00Z"] } as Manifest;
  const at = Date.parse;
  assert.equal(unusable(m, "temuco", at("2030-01-01T01:30:00Z")), null);
  assert.equal(unusable(m, "temuco", at("2030-01-01T02:00:00Z")), "stale");
  assert.equal(unusable(m, "osorno", at("2030-01-01T00:00:00Z")), "city");
  assert.equal(unusable({ ...m, kind: "reconstruction" }, "temuco", at("2031-01-01T00:00:00Z")), null);
});

test("a forecast more than six hours old, or of unknown age, is stale", () => {
  const made = Date.parse("2001-07-01T12:00:00Z");
  const m = { city: "temuco", kind: "forecast", generated_at: "2001-07-01T12:00:00Z", times: ["2001-07-02T12:00:00Z"] } as Manifest;
  assert.equal(unusable(m, "temuco", made + 6 * 3_600_000), null);
  assert.equal(unusable(m, "temuco", made + 6 * 3_600_000 + 1), "stale");
  assert.equal(unusable({ ...m, generated_at: "" }, "temuco", made), "stale");
  assert.equal(unusable(m, "temuco", made - 10 * 60_000), null);
  assert.equal(unusable(m, "temuco", made - 10 * 60_000 - 1), "stale");
});
