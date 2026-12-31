// Runs the model for the wind exercise, apart from the drawing worker so that
// a newer wind can simply kill a calculation that is no longer wanted.
import { fromPlane } from "./data.ts";
import { smoke } from "./draw.ts";
import { encodeFrame, MAX_UGM3, modelSources, modelTerrain, PASSES, type WhatIf, type Wind } from "./whatif.ts";

export interface Job {
  wasm: string;
  terrain: { url: string; nx: number; ny: number; encoding?: "plane" };
  bbox: [number, number, number, number];
  exercise: WhatIf;
  /** A steady wind to try; null runs the episode's own weather up to `hour`. */
  wind: Wind | null;
  hour: number;
  /** Only the quick look, while the finger is still moving. */
  preview: boolean;
  w: number;
  h: number;
  color: number[];
}
export type Frame = { w: number; h: number; pixels: Uint8ClampedArray<ArrayBuffer>; fine: number; of: number; last: boolean };
export type Answer = Frame | { error: string };

interface Model {
  memory: WebAssembly.Memory;
  input(length: number): number;
  domain(nx: number, ny: number, dx: number, particles: number): number;
  sources(): number;
  hour(factor: number): number;
  output(): number;
}

const reply = (r: Answer, transfer: Transferable[] = []) =>
  (self as unknown as { postMessage(m: Answer, t: Transferable[]): void }).postMessage(r, transfer);

async function file(url: string): Promise<ArrayBuffer> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return res.arrayBuffer();
}

let loaded: Promise<[Model, Int16Array]> | null = null;
const load = async (job: Job): Promise<[Model, Int16Array]> => {
  const [code, ground] = await Promise.all([file(job.wasm), file(job.terrain.url)]);
  const { instance } = await WebAssembly.instantiate(code, {});
  const height = new Int16Array(ground);
  return [instance.exports as unknown as Model, job.terrain.encoding ? fromPlane(height, job.terrain.nx) : height];
};

self.onmessage = async ({ data: job }: MessageEvent<Job>) => {
  try {
    const [w, height] = await (loaded ??= load(job));
    const put = (values: ArrayLike<number>) => {
      const at = w.input(values.length); // may grow the memory, so view it afterwards
      new Float32Array(w.memory.buffer, at, values.length).set(values);
    };
    const [west, south, east, north] = job.bbox;
    const widthM = (east - west) * 111_320 * Math.cos((((south + north) / 2) * Math.PI) / 180);
    const passes = job.preview ? [PASSES.quick] : [PASSES.quick, PASSES.fine];
    for (const pass of passes) {
      const { nx, ny, particles, hours } = pass;
      put(modelTerrain(height, job.terrain.nx, job.terrain.ny, nx, ny));
      if (!w.domain(nx, ny, widthM / nx, particles)) throw new Error("bad model domain");
      put(modelSources(job.exercise.sources, job.bbox));
      if (!w.sources()) throw new Error("bad model sources");
      const first = Math.max(job.hour - 3, 0);
      const run = job.wind ? Array<number>(hours).fill(job.hour) : Array.from({ length: job.hour - first + 1 }, (_, i) => first + i);
      for (let h = 1; h <= run.length; h++) {
        const at = run[h - 1]!, met = job.exercise.met[at]!;
        const { u10, v10, u_top, v_top } = job.wind
          ? { u10: job.wind.u, v10: job.wind.v, u_top: 1.5 * job.wind.u, v_top: 1.5 * job.wind.v } : met;
        put([u10, v10, u_top, v_top, met.z_top_m, met.t2m_c, met.t_top_c, met.cloud_cover, met.shortwave_w_m2, met.mixing_height_m]);
        if (!w.hour(job.exercise.hourly_factor[at]!)) throw new Error("the model refused its input");
        // Without a wind to watch, only the hour that was asked for means anything.
        if (!job.wind && h < run.length) continue;
        const frame = encodeFrame(new Float32Array(w.memory.buffer, w.output(), nx * ny), nx, ny);
        const pixels = smoke(frame, frame, 0, nx, ny, MAX_UGM3, job.w, job.h, 0, job.color);
        reply({ w: job.w, h: job.h, pixels, fine: pass === PASSES.fine ? h : 0, of: run.length,
          last: pass === passes.at(-1) && h === run.length }, [pixels.buffer]);
      }
    }
  } catch (e) {
    reply({ error: String(e) });
  }
};
