// Breaks the built page on purpose. Whatever is missing, cut or swapped, it must
// say so and never show a map that looks like a night without smoke.
// node scripts/broken.mjs   (after `npm run build`)
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { extname, join, normalize } from "node:path";
import { gunzipSync, gzipSync } from "node:zlib";
import { open, sleep } from "./browser.mjs";

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".wasm": "application/wasm" };
const DATA = "data/temuco/example/";

const edit = (dir, name, change) => writeFileSync(join(dir, name), change(readFileSync(join(dir, name))));
const manifest = (change) => (dir) => edit(dir, `${DATA}manifest.json`, (b) => {
  const m = JSON.parse(b);
  change(m);
  return JSON.stringify(m);
});
const asset = (dir, start) => `assets/${readdirSync(join(dir, "assets")).find((f) => f.startsWith(start) && f.endsWith(".js"))}`;

/** A forecast whose hours are still to come, made at `generated_at`. */
const ahead = (m, generated_at) => {
  const start = Math.floor(Date.now() / 3_600_000) * 3_600_000;
  Object.assign(m, { kind: "forecast", generated_at, times: m.times.map((_, i) => new Date(start + i * 3_600_000).toISOString()) });
};

// `held` is a request that is never answered: a signal that drops half way.
const CASES = {
  "smoke file missing": { harm: (d) => rmSync(join(d, `${DATA}smoke.gz`)) },
  "smoke file cut": { harm: (d) => edit(d, `${DATA}smoke.gz`, (b) => b.subarray(0, b.length >> 1)) },
  // Right size, valid gzip, all zeros: the file that would paint a clean night.
  "smoke of another night": { harm: (d) => edit(d, `${DATA}smoke.gz`, (b) => gzipSync(Buffer.alloc(gunzipSync(b).length))) },
  "smoke never arrives": { held: `${DATA}smoke.gz` },
  "another city": { harm: manifest((m) => (m.city = "osorno")) },
  "forecast already past": { harm: manifest((m) => (m.kind = "forecast")) },
  "forecast seven hours old": { harm: manifest((m) => ahead(m, new Date(Date.now() - 7 * 3_600_000).toISOString())), says: /más de 6 horas/ },
  "forecast of unknown age": { harm: manifest((m) => ahead(m, undefined)), says: /más de 6 horas/ },
  "manifest cut": { harm: (d) => edit(d, `${DATA}manifest.json`, (b) => b.subarray(0, 200)) },
  "terrain missing": { harm: (d) => rmSync(join(d, `${DATA}terrain-plane.bin`)) },
  "worker script missing": { harm: (d) => rmSync(join(d, asset(d, "worker"))) },
  "page script missing": { harm: (d) => rmSync(join(d, asset(d, "index"))) },
};

async function visit({ harm, held }) {
  const dir = mkdtempSync(join(tmpdir(), "bruma-broken-"));
  cpSync("dist", dir, { recursive: true });
  harm?.(dir);
  const server = createServer((req, res) => {
    const path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).slice(1) || "index.html";
    if (path === held) return;
    let body;
    try { body = readFileSync(join(dir, path)); } catch { res.writeHead(404).end(); return; }
    res.writeHead(200, { "content-type": TYPES[extname(path)] ?? "application/octet-stream" }).end(body);
  });
  await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
  const page = await open({ at: `http://127.0.0.1:${server.address().port}/` });
  await page.send("Page.enable");
  await page.send("Page.navigate", { url: page.url });
  await sleep(4000);
  const seen = await page.value(`({
    map: !!document.querySelector("canvas")?.checkVisibility({ visibilityProperty: true }),
    text: document.body.innerText,
    official: !![...document.querySelectorAll('a[href^="https://airechile.mma.gob.cl"]')].find((a) => a.checkVisibility() && a.textContent),
  })`);
  await page.close();
  server.closeAllConnections();
  server.close();
  rmSync(dir, { recursive: true, force: true });
  return seen;
}

const failures = [];
// Without this, a page that never shows anything would pass every case below.
const whole = await visit({});
if (!whole.map) failures.push("the intact page shows no map");
// And a forecast just made is shown, or the two cases about age would prove nothing.
if (!(await visit({ harm: manifest((m) => ahead(m, new Date().toISOString())) })).map) failures.push("a fresh forecast shows no map");
for (const [name, how] of Object.entries(CASES)) {
  const seen = await visit(how);
  if (seen.map) failures.push(`${name}: a map is on screen`);
  if (!/no significa que el aire esté limpio|no sabemos cómo está el aire/.test(seen.text)) failures.push(`${name}: does not say the air is unknown`);
  if (how.says && !how.says.test(seen.text)) failures.push(`${name}: does not say it is old`);
  if (!seen.official) failures.push(`${name}: no link to the official source`);
}
console.log(failures.length ? failures.join("\n") : `broken on purpose ${Object.keys(CASES).length} ways: never a clean map`);
process.exit(failures.length ? 1 : 0);
