// Screenshots through the DevTools protocol: node scripts/shot.mjs URL OUT_DIR
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const [url, out] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const profile = mkdtempSync(join(tmpdir(), "bruma-shot-"));
const chrome = spawn("chromium", ["--headless", "--disable-gpu", `--lang=${process.env.SHOT_LANG ?? "es-CL"}`, `--accept-lang=${process.env.SHOT_LANG ?? "es-CL"}`, "--remote-debugging-port=0", `--user-data-dir=${profile}`, "about:blank"]);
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
await send("Page.enable");
await send("Runtime.enable");
for (const [name, width, height, mobile, scheme] of [["phone", 360, 780, true, "light"], ["phone-dark", 360, 780, true, "dark"], ["desktop", 1280, 800, false, "light"]]) {
  await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: mobile ? 2 : 1, mobile });
  await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: scheme }, { name: "prefers-reduced-motion", value: process.env.SHOT_MOTION ?? "reduce" }] });
  await send("Page.navigate", { url });
  await sleep(2500);
  await send("Runtime.evaluate", { expression: `(()=>{const c=document.querySelector("#canvas"),b=c.getBoundingClientRect();c.dispatchEvent(new MouseEvent("click",{clientX:b.left+b.width*.55,clientY:b.top+b.height*.52}))})()` });
  await sleep(500);
  const shot = await send("Page.captureScreenshot", { captureBeyondViewport: true });
  writeFileSync(join(out, `${name}.png`), Buffer.from(shot.data, "base64"));
}
ws.close();
chrome.kill();
await sleep(500);
rmSync(profile, { recursive: true, force: true });
