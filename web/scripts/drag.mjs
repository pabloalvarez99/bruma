// Drags a wind across the map on a phone-sized screen, times the answer and takes pictures:
//   node scripts/drag.mjs URL OUT_DIR [CPU_SLOWDOWN]
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const [url, out, rate = "6"] = process.argv.slice(2);
const profile = mkdtempSync(join(tmpdir(), "bruma-drag-"));
const chrome = spawn("chromium", ["--headless", "--disable-gpu", "--lang=es-CL", "--accept-lang=es-CL", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "about:blank"]);
const port = await new Promise((ok) => chrome.stderr.on("data", (d) => { const m = /ws:\/\/127\.0\.0\.1:(\d+)/.exec(d); if (m) ok(m[1]); }));
const [page] = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).filter((t) => t.type === "page");
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((ok) => (ws.onopen = ok));
let id = 0;
const waiting = new Map();
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (m.method === "Runtime.exceptionThrown") console.log("EXCEPTION", m.params.exceptionDetails.exception?.description);
  if (m.method === "Runtime.consoleAPICalled") console.log("console", m.params.args.map((a) => a.value).join(" "));
  waiting.get(m.id)?.(m.result);
};
const send = (method, params = {}) => new Promise((ok) => { waiting.set(++id, ok); ws.send(JSON.stringify({ id, method, params })); });
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const js = async (expression) => (await send("Runtime.evaluate", { expression, returnByValue: true })).result?.value;
const shot = async (name) => writeFileSync(join(out, `${name}.png`), Buffer.from((await send("Page.captureScreenshot", {})).data, "base64"));
const until = async (expression) => { const t = Date.now(); while (!(await js(expression))) { if (Date.now() - t > 60000) throw new Error("timeout " + expression); await sleep(25); } return Date.now() - t; };

await send("Page.enable");
await send("Runtime.enable");
await send("Emulation.setDeviceMetricsOverride", { width: 360, height: 780, deviceScaleFactor: 2, mobile: true });
await send("Emulation.setTouchEmulationEnabled", { enabled: true });
await send("Emulation.setCPUThrottlingRate", { rate: Number(rate) });
await send("Page.navigate", { url });
await until(`document.querySelector("#now")?.textContent`);
await sleep(3000);
await shot("loaded");
await js(`document.querySelector("#mode").click(); document.querySelector("#map").scrollIntoView()`);
console.log("first answer after opening the exercise", await until(`document.querySelector("#canvas").dataset.fine !== undefined`), "ms");
console.log("  fine pass done", await until(`document.querySelector("#canvas").dataset.fine === "3"`), "ms later");
const box = JSON.parse(await js(`JSON.stringify(document.querySelector("#canvas").getBoundingClientRect())`));
const at = (fx, fy) => ({ x: box.x + box.width * fx, y: box.y + box.height * fy });
await send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [at(0.3, 0.3)] });
for (let i = 1; i <= 5; i++) await send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [at(0.3 + 0.03 * i, 0.3 + 0.04 * i)] });
await js(`delete document.querySelector("#canvas").dataset.fine`);
await send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
console.log("first answer after lifting the finger", await until(`document.querySelector("#canvas").dataset.fine !== undefined`), "ms");
await shot("wind-quick");
console.log("  fine pass done", await until(`document.querySelector("#canvas").dataset.fine === "3"`), "ms later");
await shot("wind-fine");
ws.close();
chrome.kill();
await sleep(500);
rmSync(profile, { recursive: true, force: true });
