// Pure pixel code, run inside the worker.
import { NO_DATA } from "./data.ts";

export interface Theme { low: number[]; high: number[]; line: number[]; smoke: number[] }

function sample(grid: ArrayLike<number>, nx: number, ny: number, u: number, v: number): number {
  const x = Math.min(Math.max(u * nx - 0.5, 0), nx - 1), y = Math.min(Math.max(v * ny - 0.5, 0), ny - 1);
  const i = Math.min(Math.floor(x), nx - 2), j = Math.min(Math.floor(y), ny - 2);
  const fx = x - i, fy = y - j, k = j * nx + i;
  const top = grid[k]! + (grid[k + 1]! - grid[k]!) * fx;
  const bottom = grid[k + nx]! + (grid[k + nx + 1]! - grid[k + nx]!) * fx;
  return top + (bottom - top) * fy;
}

/** Hill-shaded relief with contour lines every 40 m. */
export function relief(height: Int16Array, nx: number, ny: number, w: number, h: number, theme: Theme): Uint8ClampedArray<ArrayBuffer> {
  const z = new Float32Array(w * h);
  let min = Infinity, max = -Infinity;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const v = sample(height, nx, ny, (x + 0.5) / w, (y + 0.5) / h);
      z[y * w + x] = v;
      min = Math.min(min, v);
      max = Math.max(max, v);
    }
  const out = new Uint8ClampedArray(w * h * 4);
  const at = (x: number, y: number) => z[Math.min(Math.max(y, 0), h - 1) * w + Math.min(Math.max(x, 0), w - 1)]!;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const v = at(x, y), k = y * w + x;
      const shade = 1 + Math.max(-0.16, Math.min(0.16, (at(x + 1, y + 1) - at(x - 1, y - 1)) * 0.012));
      const band = Math.floor(v / 40);
      const line = band !== Math.floor(at(x + 1, y) / 40) || band !== Math.floor(at(x, y + 1) / 40);
      const f = Math.sqrt((v - min) / (max - min || 1));
      for (let c = 0; c < 3; c++) {
        const base = (theme.low[c]! + (theme.high[c]! - theme.low[c]!) * f) * shade;
        out[k * 4 + c] = line ? base * 0.55 + theme.line[c]! * 0.45 : base;
      }
      out[k * 4 + 3] = 255;
    }
  return out;
}

function hash(x: number, y: number): number {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function noise(x: number, y: number): number {
  const i = Math.floor(x), j = Math.floor(y);
  const sx = (x - i) ** 2 * (3 - 2 * (x - i)), sy = (y - j) ** 2 * (3 - 2 * (y - j));
  const a = hash(i, j) + (hash(i + 1, j) - hash(i, j)) * sx;
  const b = hash(i, j + 1) + (hash(i + 1, j + 1) - hash(i, j + 1)) * sx;
  return a + (b - a) * sy;
}

/** Opacity of the smoke layer for a concentration in µg/m³: invisible below 10, dense near 400. */
export function opacity(c: number): number {
  const f = (Math.log1p(c) - Math.log(11)) / (Math.log(401) - Math.log(11));
  return Math.min(Math.max(f, 0), 1) * 0.9;
}

/** Cubic B-spline along each axis: rounds off the grid's blocks and, being a weighted
 *  average, never goes past the values it came from. */
export function upsample(grid: ArrayLike<number>, nx: number, ny: number, w: number, h: number): Float32Array {
  const taps = (n: number, m: number) => Array.from({ length: m }, (_, i) => {
    const x = ((i + 0.5) / m) * n - 0.5, k = Math.floor(x), t = x - k;
    const weight = [(1 - t) ** 3, 3 * t ** 3 - 6 * t * t + 4, -3 * t ** 3 + 3 * t * t + 3 * t + 1, t ** 3];
    return weight.map((v, j) => [Math.min(Math.max(k + j - 1, 0), n - 1), v / 6] as const);
  });
  const across = new Float32Array(w * ny), out = new Float32Array(w * h), xs = taps(nx, w);
  for (let j = 0; j < ny; j++)
    for (let x = 0; x < w; x++) for (const [i, v] of xs[x]!) across[j * w + x]! += v * grid[j * nx + i]!;
  taps(ny, h).forEach((column, y) => {
    for (const [j, v] of column) for (let x = 0; x < w; x++) out[y * w + x]! += v * across[j * w + x]!;
  });
  return out;
}

/** Smoke between two hourly frames. `drift` only moves the texture, never the values. */
export function smoke(a: Uint8Array, b: Uint8Array, mix: number, nx: number, ny: number, max: number,
  w: number, h: number, drift: number, color: number[]): Uint8ClampedArray<ArrayBuffer> {
  const out = new Uint8ClampedArray(w * h * 4);
  const log = Math.log1p(max) / 255;
  const missing = Float32Array.from(a, (p, i) => Number((mix < 1 && p === NO_DATA) || (mix > 0 && b[i] === NO_DATA)));
  const unknown = missing.includes(1) ? upsample(missing, nx, ny, w, h) : null;
  const field = upsample(Float32Array.from(a, (p, i) => (missing[i] ? 0 : p + (b[i]! - p) * mix)), nx, ny, w, h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      // Grey hatching, as between stations: an unknown cell must not look like clean air.
      if (unknown && unknown[y * w + x]! > 0) {
        const grey = (x + y) % 8 < 3 ? 0x5a : 0xa8;
        out.set([grey, grey, grey, 255], (y * w + x) * 4);
        continue;
      }
      const alpha = opacity(Math.expm1(field[y * w + x]! * log));
      if (alpha === 0) continue;
      const texture = 0.65 * noise(x / 22 - drift, y / 16) + 0.35 * noise(x / 9 - drift * 1.7, y / 8 + drift * 0.4);
      const k = (y * w + x) * 4;
      out[k] = color[0]!;
      out[k + 1] = color[1]!;
      out[k + 2] = color[2]!;
      out[k + 3] = 255 * alpha * (0.55 + 0.9 * texture);
    }
  return out;
}
