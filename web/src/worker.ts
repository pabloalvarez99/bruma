import { relief, smoke, type Theme } from "./draw.ts";
import { decodeSmoke, undelta, type Manifest } from "./data.ts";

export type Request =
  | { type: "load"; base: string; manifest: Manifest }
  | { type: "relief"; w: number; h: number; theme: Theme; night: boolean }
  | { type: "smoke"; w: number; h: number; time: number; drift: number; color: number[] };
/** `modelled` holds the smoke field's value at each station, hour by hour. */
export type Reply = { type: "ready"; modelled: number[][] | null } | { type: "error"; message: string }
  | { type: "relief" | "smoke"; w: number; h: number; pixels: Uint8ClampedArray<ArrayBuffer>; night?: boolean };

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
        let bytes = await file(m.base + s.file);
        // A server may already have undone the gzip; the magic number tells.
        const zipped = new Uint8Array(bytes, 0, 2);
        if (s.encoding && zipped[0] === 0x1f && zipped[1] === 0x8b)
          bytes = await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
        frames = new Uint8Array(bytes);
        if (s.encoding) undelta(frames, s.nx * s.ny);
        if (frames.length !== s.nx * s.ny * manifest.times.length) throw new Error("smoke size mismatch");
      }
      const [west, south, east, north] = manifest.bbox;
      const modelled = s && manifest.stations.map(({ lon, lat }) => {
        const cell = Math.floor(((north - lat) / (north - south)) * s.ny) * s.nx + Math.floor(((lon - west) / (east - west)) * s.nx);
        return manifest.times.map((_, t) => decodeSmoke(frames![t * s.nx * s.ny + cell]!, s.max_ugm3));
      });
      reply({ type: "ready", modelled });
    } else if (m.type === "relief") {
      const pixels = relief(height, manifest.terrain.nx, manifest.terrain.ny, m.w, m.h, m.theme);
      reply({ type: "relief", night: m.night, w: m.w, h: m.h, pixels }, [pixels.buffer]);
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
