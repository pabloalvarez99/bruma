// Loads the built page once, stops the server, reloads, and checks it still works.
// node scripts/offline.mjs   (after `npm run build`)
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { extname, join, normalize } from "node:path";
import { open, sleep } from "./browser.mjs";

const page = await open();
await page.send("Page.enable");
await page.send("Page.navigate", { url: page.url });
await page.until(`!!document.querySelector(".open span")?.textContent`);
await page.value("navigator.serviceWorker.ready.then(() => 1)");
await sleep(1500);
await page.offline();
await page.send("Page.reload");
await sleep(2000);
const hours = await page.value(`document.querySelector(".open span")?.textContent`);
// ODbL: the credit for the neighbourhood names must be readable without opening anything.
const credit = await page.value(`(() => { const a = document.querySelector('#credit a'); return !!a && a.checkVisibility() && a.href.includes("openstreetmap.org/copyright"); })()`);
await page.close();
if (!credit) { console.log("OpenStreetMap credit NOT visible"); process.exit(1); }
console.log(hours ? `offline reload works: ${hours}` : "offline reload FAILED");

// A new version is saved from the server: like GitHub Pages, this one lets the browser keep
// any file for ten minutes without asking again.
async function updates() {
  const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".wasm": "application/wasm" };
  const dir = mkdtempSync(join(tmpdir(), "bruma-next-"));
  cpSync("dist", dir, { recursive: true });
  const server = createServer((req, res) => {
    const path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).slice(1) || "index.html";
    let body;
    try { body = readFileSync(join(dir, path)); } catch { res.writeHead(404).end(); return; }
    res.writeHead(200, { "content-type": types[extname(path)] ?? "application/octet-stream", "cache-control": "max-age=600" }).end(body);
  });
  await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
  const page = await open({ at: `http://127.0.0.1:${server.address().port}/` });
  try {
    await page.send("Page.enable");
    await page.send("Page.navigate", { url: page.url });
    await page.until("!!navigator.serviceWorker.controller", 60000);
    const append = (name, text) => writeFileSync(join(dir, name), readFileSync(join(dir, name), "utf8") + text);
    append("index.html", "<!-- next version -->");
    writeFileSync(join(dir, "sw.js"), readFileSync(join(dir, "sw.js"), "utf8").replace(/bruma-[0-9a-f]+/, "bruma-next"));
    await page.value("navigator.serviceWorker.getRegistration().then((r) => r.update()).then(() => 1)");
    await page.until(`caches.keys().then((k) => k.length === 1 && k[0] === "bruma-next")`, 60000);
    return await page.value(`caches.open("bruma-next").then((c) => c.match("./")).then((r) => r.text()).then((t) => t.includes("next version"))`);
  } finally {
    await page.close();
    server.closeAllConnections();
    server.close();
    rmSync(dir, { recursive: true, force: true });
  }
}
const updated = await updates();
console.log(updated ? "new version saved" : "update FAILED, the page saved is the one of the version before");
process.exit(hours && updated ? 0 : 1);
