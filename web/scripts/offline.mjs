// Loads the built page once, stops the server, reloads, and checks it still works.
// node scripts/offline.mjs   (after `npm run build`)
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { preview } from "vite";

const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const server = await preview({ preview: { host: "127.0.0.1", port: 0 } });
const url = server.resolvedUrls.local[0];
const profile = mkdtempSync(join(tmpdir(), "bruma-offline-"));
const chrome = spawn("chromium", ["--headless", "--disable-gpu", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "about:blank"]);
const port = await new Promise((ok) => chrome.stderr.on("data", (d) => { const m = /ws:\/\/127\.0\.0\.1:(\d+)/.exec(d); if (m) ok(m[1]); }));
const [page] = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).filter((t) => t.type === "page");
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((ok) => (ws.onopen = ok));
let id = 0;
const waiting = new Map();
ws.onmessage = (e) => { const m = JSON.parse(e.data); waiting.get(m.id)?.(m.result); };
const send = (method, params = {}) => new Promise((ok) => { waiting.set(++id, ok); ws.send(JSON.stringify({ id, method, params })); });
const value = async (expression) => (await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true })).result.value;

await send("Page.navigate", { url });
await sleep(1500);
await value("navigator.serviceWorker.ready.then(() => 1)");
server.httpServer.closeAllConnections();
await new Promise((ok) => server.httpServer.close(ok));
await send("Page.reload");
await sleep(2000);
const hours = await value(`document.querySelector(".open span")?.textContent`);
chrome.kill();
await sleep(500);
rmSync(profile, { recursive: true, force: true });
console.log(hours ? `offline reload works: ${hours}` : "offline reload FAILED");
process.exit(hours ? 0 : 1);
