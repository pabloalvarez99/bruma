import { relief, smoke, type Theme } from "./draw.ts";
import type { Manifest } from "./data.ts";

export type Request =
  | { type: "load"; base: string; manifest: Manifest }
  | { type: "relief"; w: number; h: number; theme: Theme }
  | { type: "smoke"; w: number; h: number; time: number; drift: number; color: number[] };
export type Reply = { type: "ready" } | { type: "error"; message: string }
  | { type: "relief" | "smoke"; w: number; h: number; pixels: Uint8ClampedArray<ArrayBuffer> };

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

self.onmessage = async (event: MessageEvent<Request>) => {
  const m = event.data;
  try {
    if (m.type === "load") {
      manifest = m.manifest;
      const { terrain, smoke: s } = manifest;
      height = new Int16Array(await file(m.base + terrain.file));
      if (height.length !== terrain.nx * terrain.ny) throw new Error("terrain size mismatch");
      if (s) {
        frames = new Uint8Array(await file(m.base + s.file));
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
