// A cheap phone on slow 3G: what the first visit weighs and how long it takes, with limits.
// node scripts/phone.mjs   (after `npm run build`)
//
// The network is limited in the server, because DevTools emulation does not reach workers:
// 400 ms per request and 400 kbit/s shared by all of them, gzip and ETag as GitHub Pages does.
// The CPU slowdown (6x) only reaches the page's main thread, so times here are a floor.
import { createHash } from "node:crypto";
import { createServer } from "node:http";
import { readFileSync, statSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { gzipSync } from "node:zlib";
import { open, sleep } from "./browser.mjs";

const LIMITS = { kB: 150, advice: 4, map: 9 }; // gzip kB of the whole first visit; seconds
const BYTES_PER_S = 400_000 / 8, LATENCY_MS = 400;
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".wasm": "application/wasm", ".svg": "image/svg+xml" };
const dist = new URL("../dist/", import.meta.url).pathname;

let sent = 0, free = 0;
const server = createServer(async (req, res) => {
  let path = join(dist, normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)));
  try {
    if (statSync(path).isDirectory()) path = join(path, "index.html");
    const body = gzipSync(readFileSync(path));
    await sleep(LATENCY_MS);
    // A file that did not change is not sent again.
    const etag = `"${createHash("sha256").update(body).digest("hex").slice(0, 16)}"`;
    if (req.headers["if-none-match"] === etag) return void res.writeHead(304, { etag, "cache-control": "max-age=600" }).end();
    res.writeHead(200, { "content-type": TYPES[extname(path)] ?? "application/octet-stream", "content-encoding": "gzip", "cache-control": "max-age=600", etag });
    for (let at = 0; at < body.length; at += 2048) {
      const chunk = body.subarray(at, at + 2048);
      free = Math.max(free, performance.now()) + (chunk.length / BYTES_PER_S) * 1000;
      await sleep(free - performance.now());
      res.write(chunk);
      sent += chunk.length;
    }
    res.end();
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((ok) => server.listen(0, "127.0.0.1", ok));

const page = await open({ at: `http://127.0.0.1:${server.address().port}/` });
await page.send("Page.enable");
await page.send("Emulation.setDeviceMetricsOverride", { width: 360, height: 780, deviceScaleFactor: 2, mobile: true });
await page.send("Emulation.setCPUThrottlingRate", { rate: 6 });
const start = performance.now();
const seconds = () => (performance.now() - start) / 1000;
await page.send("Page.navigate", { url: page.url });
await page.until(`!!document.querySelector(".open span")?.textContent`);
const advice = seconds();
await page.until(`(() => { const c = document.querySelector("#canvas");
  return c?.width > 0 && c.getContext("2d").getImageData(c.width >> 1, c.height >> 1, 1, 1).data[3] > 0; })()`);
const map = seconds();
// Wait for the service worker to have everything it needs to work offline.
await page.value("navigator.serviceWorker.ready.then(() => 1)");
for (let before = -1; before !== sent; await sleep(1500)) before = sent;
await page.close();
server.closeAllConnections();
server.close();

const got = { kB: sent / 1000, advice, map };
console.log(`slow 3G, CPU 6x: advice in ${advice.toFixed(1)} s, map in ${map.toFixed(1)} s, first visit ${got.kB.toFixed(0)} kB`);
const over = Object.keys(LIMITS).filter((k) => got[k] > LIMITS[k]);
for (const k of over) console.log(`${k} over its limit: ${got[k].toFixed(1)} > ${LIMITS[k]}`);
process.exit(over.length ? 1 : 0);
