import assert from "node:assert/strict";
import { test } from "node:test";
import { advise, cityMean } from "../src/advice.ts";
import { clock, decodeSmoke, km, type Station, peak, undelta, NO_DATA } from "../src/data.ts";
import { opacity, smoke } from "../src/draw.ts";
import { TEXT } from "../src/i18n.ts";

const times = Array.from({ length: 25 }, (_, i) => new Date(Date.UTC(2025, 6, 3, 16 + i)).toISOString());
const station = (pm25: (number | null)[]): Station => ({ id: "x", name: "x", lon: 0, lat: 0, pm25 });
// Local hour is 12 + index.
const day = (f: (i: number) => number | null) => station(times.map((_, i) => f(i)));

test("local clock ignores the machine time zone", () => {
  assert.deepEqual(clock("2025-07-04T02:00:00Z", -240), { day: 3, month: 7, hour: 22 });
});

test("advice finds the cleanest afternoon window and the later rise", () => {
  const a = advise([day((i) => (i === 3 || i === 4 ? 20 : i >= 7 ? 200 : 45))], times, -240)!;
  assert.equal(a.open, 3);
  assert.equal(a.close, 7);
  assert.equal(a.everClean, true);
  assert.deepEqual(a.openRange, [20, 20]);
});

test("tomorrow morning is not offered as tonight's window", () => {
  const a = advise([day((i) => (i >= 20 ? 1 : 90))], times, -240)!;
  assert.ok(a.open < 7);
});

test("a dirty window is warned about, even if a later hour was clean", () => {
  const a = advise([day((i) => (i === 20 ? 40 : 300))], times, -240)!;
  assert.equal(a.everClean, true);
  assert.equal(a.dirty, "window");
  assert.equal(advise([day(() => 80)], times, -240)!.dirty, "day");
  assert.equal(advise([day(() => 40)], times, -240)!.dirty, null);
});

test("a reading that is not a number does not decide the window", () => {
  const a = advise([day((i) => (i === 0 ? NaN : i === 3 || i === 4 ? 10 : 300))], times, -240)!;
  assert.equal(a.open, 3);
  assert.deepEqual(a.openRange, [10, 10]);
});

test("stations missing from the window are counted out, and the page says so", () => {
  const a = advise([day(() => 40), day(() => null), day((i) => (i === 0 ? 40 : null))], times, -240)!;
  assert.equal(a.full, 1);
  for (const lang of ["es", "en"] as const) {
    assert.match(TEXT[lang].basis(40, 40, "w", a.full, 3), /1 (de|of) 3/);
    assert.doesNotMatch(TEXT[lang].basis(40, 40, "w", a.full, 3), /tres|three/);
  }
});

test("a dirty day is never called clean, and a flat one has no closing hour", () => {
  const a = advise([day(() => 80)], times, -240)!;
  assert.equal(a.everClean, false);
  assert.equal(a.close, null);
});

test("missing readings are skipped, not read as zero", () => {
  assert.equal(cityMean([station([null]), station([30])], 0), 30);
  assert.equal(cityMean([station([null])], 0), null);
  assert.equal(advise([day(() => null)], times, -240), null);
});

test("smoke bytes decode to the values the contract encodes", () => {
  const byte = (c: number) => Math.min(Math.round((255 * Math.log1p(c)) / Math.log1p(500)), NO_DATA - 1);
  for (const c of [0, 10, 50, 480])
    assert.ok(Math.abs(decodeSmoke(byte(c), 500)! - c) <= c * 0.02 + 0.01);
  // The last byte is taken by "no figure", so the top of the scale saturates one step lower.
  assert.ok(decodeSmoke(byte(500), 500)! > 485);
  assert.equal(decodeSmoke(NO_DATA, 500), null);
});

test("no smoke is drawn for clean air, and texture does not erase dense smoke", () => {
  assert.equal(opacity(5), 0);
  assert.ok(opacity(100) < opacity(300));
  const clear = smoke(new Uint8Array(4), new Uint8Array(4), 0, 2, 2, 500, 8, 8, 0, [1, 2, 3]);
  assert.ok(clear.every((v) => v === 0));
  const thick = new Uint8Array(4).fill(254);
  const dense = smoke(thick, thick, 0, 2, 2, 500, 8, 8, 3, [1, 2, 3]);
  for (let i = 3; i < dense.length; i += 4) assert.ok(dense[i]! > 100);
});

test("one degree of latitude is about 111 km", () => {
  assert.ok(Math.abs(km(0, 0, 0, 1) - 111.2) < 1e-9);
});

test("peak and undelta", () => {
  assert.deepEqual(peak([{ id: "a", name: "a", lon: 0, lat: 0, pm25: [1, null, 9] }]), { t: 2, value: 9 });
  assert.deepEqual([...undelta(new Uint8Array([4, 8, 252, 0, 8, 4]), 2)], [4, 8, 0, 8, 8, 12]);
});
