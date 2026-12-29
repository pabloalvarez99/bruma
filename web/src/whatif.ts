// Inputs and outputs of the "move the wind" exercise. The model itself is WASM.
import { km, NO_DATA } from "./data.ts";

export interface Met {
  u10: number; v10: number; u_top: number; v_top: number;
  z_top_m: number; t2m_c: number; t_top_c: number;
  cloud_cover: number; shortwave_w_m2: number; mixing_height_m: number;
}
export interface WhatIf {
  /** True when the stoves are made up, not taken from an inventory. */
  invented: boolean;
  /** lon, lat, release height m, g/s, side of the emitting square m */
  sources: [number, number, number, number, number][];
  hourly_factor: number[];
  met: Met[];
}
/** Wind as the direction it blows towards, m/s. */
export interface Wind { u: number; v: number }

export const MAX_UGM3 = 800, MAX_SPEED = 5;
/** A rough look first, sized to answer within a second on a slow phone, then the finer one. */
export const PASSES = {
  quick: { nx: 48, ny: 39, particles: 500, hours: 1 },
  fine: { nx: 96, ny: 78, particles: 5000, hours: 3 },
};

/** The sources nearest a point that together emit `share` of all the smoke; the last one in part.
 *  The model is linear in what is emitted, so their smoke alone is what changing them would remove. */
export function chooseStoves(sources: WhatIf["sources"], lon: number, lat: number, share = 0.1): WhatIf["sources"] {
  let left = share * sources.reduce((a, s) => a + s[3], 0);
  const chosen: WhatIf["sources"] = [];
  for (const [x, y, z, rate, spread] of [...sources].sort((a, b) => km(lon, lat, a[0], a[1]) - km(lon, lat, b[0], b[1]))) {
    if (left <= 1e-9) break;
    chosen.push([x, y, z, Math.min(rate, left), spread]);
    left -= rate;
  }
  return chosen;
}

/** Block-averages north-first terrain onto the model grid, rows south to north. */
export function modelTerrain(height: Int16Array, nx: number, ny: number, outX: number, outY: number): Float32Array {
  const out = new Float32Array(outX * outY);
  for (let j = 0; j < outY; j++) {
    const y0 = Math.floor(((outY - 1 - j) * ny) / outY), y1 = Math.max(Math.floor(((outY - j) * ny) / outY), y0 + 1);
    for (let i = 0; i < outX; i++) {
      const x0 = Math.floor((i * nx) / outX), x1 = Math.max(Math.floor(((i + 1) * nx) / outX), x0 + 1);
      let sum = 0;
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) sum += height[y * nx + x]!;
      out[j * outX + i] = sum / ((y1 - y0) * (x1 - x0));
    }
  }
  return out;
}

/** Sources in the model's metres, origin at the south-west corner. */
export function modelSources(sources: WhatIf["sources"], [west, south]: number[]): number[] {
  return sources.flatMap(([lon, lat, z, rate, spread]) =>
    [km(west!, lat, lon, lat) * 1000, km(lon, south!, lon, lat) * 1000, z, rate, spread]);
}

/** Model output (µg/m³, south first) as the page's smoke bytes (north first). */
export function encodeFrame(c: Float32Array, nx: number, ny: number): Uint8Array {
  const out = new Uint8Array(nx * ny), k = 255 / Math.log1p(MAX_UGM3);
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const v = c[j * nx + i]!;
      out[(ny - 1 - j) * nx + i] = Number.isFinite(v) ? Math.min(Math.round(k * Math.log1p(Math.max(v, 0))), NO_DATA - 1) : NO_DATA;
    }
  return out;
}

/** A wind blowing towards (dx east, dy north), with its speed capped. */
export function wind(dx: number, dy: number, speed = Math.hypot(dx, dy)): Wind {
  const length = Math.hypot(dx, dy) || 1, s = Math.min(speed, MAX_SPEED);
  return { u: (dx / length) * s, v: (dy / length) * s };
}

/** Where the wind comes from, degrees clockwise from north. */
export const comesFrom = ({ u, v }: Wind): number => (Math.round((Math.atan2(-u, -v) * 180) / Math.PI) + 360) % 360;
export const fromDegrees = (degrees: number, speed: number): Wind =>
  wind(-Math.sin((degrees * Math.PI) / 180), -Math.cos((degrees * Math.PI) / 180), speed);
