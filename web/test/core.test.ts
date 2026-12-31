import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { gzipSync } from "node:zlib";
import { advise, cityMean } from "../src/advice.ts";
import { checkManifest, clock, decodeSmoke, fromPlane, km, type Manifest, type Station, peak, toPlane, undelta, NO_DATA } from "../src/data.ts";
import { opacity, smoke } from "../src/draw.ts";
// @ts-expect-error a plain script without types
import { packSmoke, unpackSmoke } from "../scripts/smoke.mjs";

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

test("no window is chosen in hours a station did not read", () => {
  // The dirty station is silent at 15:00 and 16:00, where the other one alone looks cleanest.
  const a = advise([day((i) => (i === 3 || i === 4 ? 5 : 40)), day((i) => (i === 3 || i === 4 ? null : 200))], times, -240)!;
  assert.ok(a.open + 1 < 3 || a.open > 4);
  assert.equal(advise([day(() => 40), day(() => null)], times, -240), null);
});

test("with no readings after the window, the closing hour is not known", () => {
  const a = advise([day((i) => (i <= 6 ? 20 : null))], times, -240)!;
  assert.equal(a.close, null);
  assert.equal(a.closeUnknown, true);
  // A gap before a later rise could hide an earlier one.
  const b = advise([day((i) => (i === 8 ? null : i >= 10 ? 300 : 20))], times, -240)!;
  assert.deepEqual([b.close, b.closeUnknown], [null, true]);
});

test("a negative reading is a gap, never clean air or a window", () => {
  const a = advise([day((i) => (i === 3 || i === 4 ? -999 : i === 5 ? -1 : 40))], times, -240)!;
  assert.deepEqual(a.openRange, [40, 40]);
  const m = { version: 1, times, uncertainty: null, stations: [day((i) => (i === 0 ? -999 : i === 1 ? -1 : i === 2 ? -0.5 : 0))] };
  assert.deepEqual(checkManifest(m as unknown as Manifest).stations[0]!.pm25.slice(0, 4), [null, null, null, 0]);
  const packed = unpackSmoke(packSmoke([new Float32Array([-999, -1, -0.5, 0])], 800), 4, 800)[0]!;
  assert.deepEqual([...packed], [NaN, NaN, NaN, 0]);
});

test("a dirty day is never called clean, and a flat one has no closing hour", () => {
  const a = advise([day(() => 80)], times, -240)!;
  assert.equal(a.everClean, false);
  assert.equal(a.close, null);
  assert.equal(a.closeUnknown, false);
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

test("the terrain comes back to the metre from its published copy, which weighs less", () => {
  const file = readFileSync(new URL("../public/data/temuco/example/terrain.bin", import.meta.url));
  const height = new Int16Array(new Uint8Array(file).buffer), packed = toPlane(height, 240);
  assert.equal(height.length, 240 * 196);
  assert.deepEqual(fromPlane(packed.slice(), 240), height);
  assert.ok(gzipSync(new Uint8Array(packed.buffer)).length < 0.75 * gzipSync(file).length);
  // The ends of the range wrap around and come back too.
  const ends = new Int16Array([32767, -32768, 32767, -32768, 0, -1]);
  assert.deepEqual(fromPlane(toPlane(ends, 3), 3), ends);
});
