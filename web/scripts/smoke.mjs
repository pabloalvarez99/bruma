// The "delta-gzip" smoke format of CONTRATO.md, for the scripts that write it.
import { gunzipSync, gzipSync } from "node:zlib";

export function unpackSmoke(file, cells, max) {
  const q = new Uint8Array(gunzipSync(file));
  for (let i = cells; i < q.length; i++) q[i] = (q[i] + q[i - cells]) & 255;
  return Array.from({ length: q.length / cells }, (_, t) =>
    Float32Array.from(q.subarray(t * cells, (t + 1) * cells), (b) => (b === 255 ? NaN : Math.expm1((b / 255) * Math.log1p(max)))));
}

export function packSmoke(frames, max) {
  const cells = frames[0].length, q = new Uint8Array(frames.length * cells), k = 255 / Math.log1p(max);
  frames.forEach((c, t) => c.forEach((v, i) => (q[t * cells + i] = Number.isFinite(v) && v >= 0 ? Math.min(Math.round(k * Math.log1p(v)), 255) & 0xfc : 255)));
  return gzipSync(Uint8Array.from(q, (v, i) => (i < cells ? v : (v - q[i - cells]) & 255)), { level: 9 });
}

/** Area-weighted average onto a coarser grid. */
export function resample(c, nx, ny, outX, outY) {
  const overlap = (n, m) => Array.from({ length: m }, (_, i) => {
    const a = (i * n) / m, b = ((i + 1) * n) / m, parts = [];
    for (let k = Math.floor(a); k < Math.ceil(b); k++) parts.push([k, (Math.min(b, k + 1) - Math.max(a, k)) / (b - a)]);
    return parts;
  });
  const xs = overlap(nx, outX), ys = overlap(ny, outY), out = new Float32Array(outX * outY);
  ys.forEach((row, j) => xs.forEach((col, i) => {
    for (const [y, wy] of row) for (const [x, wx] of col) out[j * outX + i] += wy * wx * c[y * nx + x];
  }));
  return out;
}
