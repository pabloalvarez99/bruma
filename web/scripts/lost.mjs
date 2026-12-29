// The day the model loses: said in large type on the map and on the results
// page, with what does serve. Tried with invented scores on a copy of the build.
// node scripts/lost.mjs   (after `npm run build`)
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { extname, join, normalize } from "node:path";
import { open, sleep } from "./browser.mjs";

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".wasm": "application/wasm" };
const row = (name, rmse) => ({ name, rmse, hit_rate: 0.5, false_alarms: 0.5 });
const scores = (yesterday) => JSON.stringify({ version: 1, status: "test", winter: 2026, generated_at: "2026-12-29", nights: 100, bad_ugm3: 80,
  ours: "bruma", tendency: { night: "mixed", morning: "mixed" },
  rows: [row("persistence", yesterday), row("hourly mean", 60), row("CAMS", 70), row("bruma", 50)] });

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
for (const [yesterday, says] of [[40, "Nuestro modelo pierde contra repetir lo de ayer."], [55, null]]) {
  writeFileSync(join(dir, "data/temuco/scores.json"), scores(yesterday));
  for (const path of ["", "confianza.html"]) {
    await page.send("Page.navigate", { url: page.url + path });
    await sleep(2500);
    const seen = await page.value(`(() => {
      const e = document.querySelector("#lost");
      return { text: e.checkVisibility() ? e.textContent : null, bottom: e.getBoundingClientRect().bottom,
        sinca: !![...document.querySelectorAll('a[href^="https://sinca.mma.gob.cl/"]')].find((a) => a.checkVisibility() && a.textContent) };
    })()`);
    const where = `${path || "index"}, yesterday at ${yesterday}`;
    if (seen.text !== says) wrong.push(`${where}: says ${JSON.stringify(seen.text)}`);
    if (says && seen.bottom > 740) wrong.push(`${where}: not on the first screen`);
    if (!seen.sinca) wrong.push(`${where}: no link to today's readings`);
  }
}
await page.close();
server.closeAllConnections();
server.close();
rmSync(dir, { recursive: true, force: true });
console.log(wrong.length ? wrong.join("\n") : "a losing model is said in large type, and a winning one is not called a loser");
process.exit(wrong.length ? 1 : 0);
