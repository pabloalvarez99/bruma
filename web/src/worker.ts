import { relief, smoke, type Theme } from "./draw.ts";
import { undelta, type Manifest } from "./data.ts";
import { encodeFrame, HOURS, MAX_UGM3, modelSources, modelTerrain, NX, NY, type WhatIf, type Wind } from "./whatif.ts";

export type Request =
  | { type: "load"; base: string; manifest: Manifest }
  | { type: "relief"; w: number; h: number; theme: Theme }
  | { type: "smoke"; w: number; h: number; time: number; drift: number; color: number[] }
  | { type: "wind"; wasm: string; exercise: WhatIf; wind: Wind | null; hour: number; w: number; h: number; color: number[] };
export type Reply = { type: "ready" } | { type: "error"; message: string }
  | { type: "relief" | "smoke"; w: number; h: number; pixels: Uint8ClampedArray<ArrayBuffer> }
  | { type: "wind"; w: number; h: number; pixels: Uint8ClampedArray<ArrayBuffer>; done: number; of: number };

let manifest: Manifest;
let height: Int16Array;
let frames: Uint8Array | null = null;

const reply = (r: Reply, transfer: Transferable[] = []) =>
  (self as unknown as { postMessage(m: Reply, t: Transferable[]): void }).postMessage(r, transfer);

async function file(url: string): Promise<ArrayBuffer> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return res.arrayBuffer();
}

interface Model {
  memory: WebAssembly.Memory;
  input(length: number): number;
  domain(nx: number, ny: number, dx: number, particles: number): number;
  sources(): number;
  clear(): void;
  hour(factor: number): number;
  output(): number;
}

let model: Promise<Model> | null = null;
let generation = 0;

async function loadModel(url: string): Promise<Model> {
  const { instance } = await WebAssembly.instantiate(await file(url), {});
  return instance.exports as unknown as Model;
}

function put(w: Model, values: ArrayLike<number>) {
  const at = w.input(values.length); // may grow the memory, so view it afterwards
  new Float32Array(w.memory.buffer, at, values.length).set(values);
}

/** Runs the model under a steady wind, showing each hour as soon as it is ready. */
async function blow(m: Extract<Request, { type: "wind" }>, mine: number) {
  const w = await (model ??= loadModel(m.wasm));
  const [west, south, east, north] = manifest.bbox;
  const widthM = (east - west) * 111_320 * Math.cos((((south + north) / 2) * Math.PI) / 180);
  put(w, modelTerrain(height, manifest.terrain.nx, manifest.terrain.ny));
  if (!w.domain(NX, NY, widthM / NX, 5000)) throw new Error("bad model domain");
  put(w, modelSources(m.exercise.sources, manifest.bbox));
  if (!w.sources()) throw new Error("bad model sources");
  const met = m.exercise.met[m.hour]!, { u, v } = m.wind!;
  for (let h = 1; h <= HOURS; h++) {
    // Let a newer wind arrive before spending another second on this one.
    await new Promise((ok) => setTimeout(ok));
    if (mine !== generation) return;
    put(w, [u, v, 1.5 * u, 1.5 * v, met.z_top_m, met.t2m_c, met.t_top_c, met.cloud_cover, met.shortwave_w_m2, met.mixing_height_m]);
    if (!w.hour(m.exercise.hourly_factor[m.hour]!)) throw new Error("the model refused its input");
    const frame = encodeFrame(new Float32Array(w.memory.buffer, w.output(), NX * NY), NX, NY);
    const pixels = smoke(frame, frame, 0, NX, NY, MAX_UGM3, m.w, m.h, 0, m.color);
    reply({ type: "wind", w: m.w, h: m.h, pixels, done: h, of: HOURS }, [pixels.buffer]);
  }
}

self.onmessage = async (event: MessageEvent<Request>) => {
  const m = event.data;
  try {
    if (m.type === "wind") {
      const mine = ++generation;
      if (m.wind) await blow(m, mine);
    } else if (m.type === "load") {
      manifest = m.manifest;
      const { terrain, smoke: s } = manifest;
      height = new Int16Array(await file(m.base + terrain.file));
      if (height.length !== terrain.nx * terrain.ny) throw new Error("terrain size mismatch");
      if (s) {
        let bytes = await file(m.base + s.file);
        // A server may already have undone the gzip; the magic number tells.
        const zipped = new Uint8Array(bytes, 0, 2);
        if (s.encoding && zipped[0] === 0x1f && zipped[1] === 0x8b)
          bytes = await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
        frames = new Uint8Array(bytes);
        if (s.encoding) undelta(frames, s.nx * s.ny);
        if (frames.length !== s.nx * s.ny * manifest.times.length) throw new Error("smoke size mismatch");
      }
      reply({ type: "ready" });
    } else if (m.type === "relief") {
      const pixels = relief(height, manifest.terrain.nx, manifest.terrain.ny, m.w, m.h, m.theme);
      reply({ type: "relief", w: m.w, h: m.h, pixels }, [pixels.buffer]);
    } else if (frames && manifest.smoke) {
      const { nx, ny, max_ugm3 } = manifest.smoke, n = nx * ny, last = manifest.times.length - 1;
      const t = Math.min(Math.floor(m.time), last), u = Math.min(t + 1, last);
      const pixels = smoke(frames.subarray(t * n, (t + 1) * n), frames.subarray(u * n, (u + 1) * n),
        m.time - t, nx, ny, max_ugm3, m.w, m.h, m.drift, m.color);
      reply({ type: "smoke", w: m.w, h: m.h, pixels }, [pixels.buffer]);
    }
  } catch (e) {
    reply({ type: "error", message: String(e) });
  }
};
