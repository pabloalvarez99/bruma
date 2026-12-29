// Unless the model has clearly won, the map and the results page say in large
// type that it is no better, with what does serve. Tried with invented scores on a copy of the build.
// node scripts/lost.mjs   (after `npm run build`)
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { extname, join, normalize } from "node:path";
import { open, sleep } from "./browser.mjs";

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".wasm": "application/wasm" };
const row = (name, rmse, verdict) => ({ name, rmse, hit_rate: 0.5, false_alarms: 0.5, ...(verdict && { verdict }) });
const scores = (ours, v = "tie", status = "test") => JSON.stringify({ version: 1, status, winter: 2025, generated_at: "2026-12-29", nights: 90, bad_ugm3: 80,
  ours: "bruma", tendency: { night: "mixed", morning: "mixed" },
  rows: [row("persistence", 57.1, v), row("hourly mean", 57.9, v), row("CAMS", 56.8, v), row("bruma", ours)] });
const SAYS = "Hoy nuestro modelo no predice mejor que métodos simples. No lo uses para decidir.";
// Invented or rounded figures. The verdict comes in the file; only a win on unused nights counts.
const CASES = [["56.7 against 56.8", scores(56.7), SAYS], ["a win on the tuning nights", scores(40, "win", "calibration"), SAYS],
  ["nothing published", JSON.stringify({ version: 1, status: "pending" }), SAYS], ["a cut file", "{", SAYS], ["a clear win", scores(40, "win"), null]];

const dir = mkdtempSync(join(tmpdir(), "bruma-lost-"));
cpSync("dist", dir, { recursive: true });
// The scores are swapped between visits, so nothing may be kept for offline.
rmSync(join(dir, "sw.js"));
const server = createServer((req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).slice(1) || "index.html";
  let body;
  try { body = readFileSync(join(dir, path)); } catch { res.writeHead(404).end(); return; }
  res.writeHead(200, { "content-type": TYPES[extname(path)] ?? "application/octet-stream" }).end(body);
});
await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
const page = await open({ at: `http://127.0.0.1:${server.address().port}/` });
await page.send("Page.enable");
await page.send("Emulation.setDeviceMetricsOverride", { width: 360, height: 740, deviceScaleFactor: 1, mobile: true });
const wrong = [];
for (const [name, file, says] of CASES) {
  writeFileSync(join(dir, "data/temuco/scores.json"), file);
  for (const path of ["", "confianza.html"]) {
    await page.send("Page.navigate", { url: page.url + path });
    await sleep(2500);
    const seen = await page.value(`(() => {
      const e = document.querySelector("#lost");
      return { text: e.checkVisibility() ? e.textContent : null, bottom: e.getBoundingClientRect().bottom,
        sinca: !![...document.querySelectorAll('a[href^="https://sinca.mma.gob.cl/"]')].find((a) => a.checkVisibility() && a.textContent) };
    })()`);
    const where = `${path || "index"}, ${name}`;
    if (seen.text !== says) wrong.push(`${where}: says ${JSON.stringify(seen.text)}`);
    if (says && seen.bottom > 740) wrong.push(`${where}: not on the first screen`);
    if (!seen.sinca) wrong.push(`${where}: no link to today's readings`);
  }
}
await page.close();
server.closeAllConnections();
server.close();
rmSync(dir, { recursive: true, force: true });
console.log(wrong.length ? wrong.join("\n") : "no better than simple methods: said in large type unless clearly won");
process.exit(wrong.length ? 1 : 0);
