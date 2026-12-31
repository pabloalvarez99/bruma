import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { defineConfig, type Plugin } from "vite";
import { gunzipSync } from "node:zlib";
import { fromPlane, toPlane } from "./src/data.ts";
import { SEASON } from "./src/season.ts";

// The offline worker lists URLs: forward slashes on Windows too.
const slashes = (path: string) => path.replaceAll("\\", "/");
const walk = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(join(dir, e.name)) : [slashes(join(dir, e.name))]);

/** The source of the notice's dates, written into the HTML from src/season.ts; no indentation, for slow phones. */
const season = (): Plugin => ({
  name: "bruma-season",
  transformIndexHtml: (html) => html.replaceAll("{{season-url}}", SEASON.source).replace(/\n\s+/g, "\n"),
});

/** Drops synthetic smoke from published builds, sends the terrain in fewer bytes and writes the offline worker. */
function publish(): Plugin {
  return {
    name: "bruma-publish",
    apply: "build",
    closeBundle() {
      const out = "dist";
      // SINCA publishes no open licence: its series leave this machine only when asked for.
      if (process.env.BRUMA_MEASURED !== "1") rmSync(join(out, "data/temuco/2025-07-03"), { recursive: true, force: true });
      for (const file of walk(out).filter((f) => f.endsWith("manifest.json"))) {
        const manifest = JSON.parse(readFileSync(file, "utf8"));
        if (manifest.kind === "illustration" && !process.env.BRUMA_ILLUSTRATION) {
          if (manifest.smoke) rmSync(join(file, "..", manifest.smoke.file));
          manifest.smoke = null;
          manifest.kind = "reconstruction";
        }
        if (manifest.smoke) {
          // Of the bytes after gunzip, which a server may already have done.
          const bytes = readFileSync(join(file, "..", manifest.smoke.file));
          manifest.smoke.sha256 = createHash("sha256")
            .update(manifest.smoke.encoding ? gunzipSync(bytes) : bytes).digest("hex");
        }
        // Under another name: an old manifest in a cache never meets the new bytes.
        const { terrain } = manifest, from = join(file, "..", terrain.file), bytes = readFileSync(from);
        const height = new Int16Array(new Uint8Array(bytes).buffer), packed = toPlane(height, terrain.nx);
        if (!fromPlane(packed.slice(), terrain.nx).every((v, i) => v === height[i])) throw new Error("the terrain does not come back whole");
        rmSync(from);
        Object.assign(terrain, { file: "terrain-plane.bin", encoding: "plane" });
        writeFileSync(join(file, "..", terrain.file), new Uint8Array(packed.buffer));
        writeFileSync(file, JSON.stringify(manifest));
      }
      const files = walk(out).filter((f) => !f.endsWith("sw.js")).sort();
      const hash = createHash("sha256");
      for (const f of files) hash.update(f).update(readFileSync(f));
      // "./" is index.html: listing it twice made a first visit download it twice.
      const list = ["./", ...files.map((f) => "./" + slashes(relative(out, f))).filter((f) => f !== "./index.html")];
      writeFileSync(join(out, "sw.js"),
        `const CACHE="bruma-${hash.digest("hex").slice(0, 12)}",FILES=${JSON.stringify(list)};
addEventListener("install",e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES)).then(()=>skipWaiting())));
addEventListener("activate",e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n.startsWith("bruma-")&&n!==CACHE).map(n=>caches.delete(n)))).then(()=>clients.claim())));
addEventListener("notificationclick",e=>{e.notification.close();e.waitUntil(clients.matchAll({type:"window"}).then(w=>w[0]?w[0].focus():clients.openWindow("./")))});
addEventListener("fetch",e=>e.respondWith(caches.match(e.request.url.replace("/index.html","/"),{ignoreSearch:true,ignoreVary:true}).then(r=>r??fetch(e.request))));
`);
    },
  };
}

// Decided here so that a published page never asks for a file it was not given.
export default defineConfig(({ command }) => ({
  appType: "mpa", base: "./", plugins: [season(), publish()], worker: { format: "es" },
  build: { rolldownOptions: { input: ["index.html", "humo.html", "confianza.html", "hoja.html"] } },
  define: {
    __MEASURED__: String((command === "serve" || process.env.BRUMA_MEASURED === "1") && existsSync("public/data/temuco/2025-07-03/manifest.json")),
  },
}));
