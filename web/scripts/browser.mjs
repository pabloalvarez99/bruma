// A headless Chromium and the built page, over the DevTools protocol. Nothing to install.
import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { preview } from "vite";

export const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));

// `at` points the browser at a server of one's own instead of `vite preview`.
export async function open({ lang = "es-CL", at, blocked = false } = {}) {
  const binary = [process.env.CHROMIUM, "chromium", "chromium-browser", "google-chrome"]
    .find((name) => name && spawnSync(name, ["--version"]).status === 0);
  if (!binary) throw new Error("no Chromium found; set CHROMIUM to its path");
  const server = at ? null : await preview({ preview: { host: "127.0.0.1", port: 0 } });
  const profile = mkdtempSync(join(tmpdir(), "bruma-chrome-"));
  if (blocked) {
    // What "block all cookies" does: every touch of the storage throws.
    mkdirSync(join(profile, "Default"));
    writeFileSync(join(profile, "Default", "Preferences"), JSON.stringify({ profile: { default_content_setting_values: { cookies: 2 } } }));
  }
  const chrome = spawn(binary, ["--headless", "--disable-gpu", `--lang=${lang}`, `--accept-lang=${lang}`,
    "--remote-debugging-port=0", `--user-data-dir=${profile}`, "about:blank"]);
  const port = await new Promise((ok, fail) => {
    chrome.stderr.on("data", (d) => { const m = /ws:\/\/127\.0\.0\.1:(\d+)/.exec(d); if (m) ok(m[1]); });
    chrome.on("exit", () => fail(new Error("Chromium closed before opening its port")));
  });
  const [page] = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).filter((t) => t.type === "page");
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((ok) => (ws.onopen = ok));
  let id = 0;
  const waiting = new Map();
  const events = new EventTarget();
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id) waiting.get(m.id)?.(m);
    else events.dispatchEvent(new CustomEvent(m.method, { detail: m.params }));
  };
  const send = (method, params = {}) => new Promise((ok, fail) => {
    waiting.set(++id, (m) => (m.error ? fail(new Error(`${method}: ${m.error.message}`)) : ok(m.result)));
    ws.send(JSON.stringify({ id, method, params }));
  });
  // A script that fails inside the page fails the check: `undefined` would read as "nothing wrong".
  const value = async (expression) => {
    const { result, exceptionDetails } = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (exceptionDetails) throw Object.assign(new Error(`a script failed in the page: ${exceptionDetails.exception?.description ?? exceptionDetails.text}`), { inPage: true });
    return result.value;
  };
  const until = async (expression, ms = 30000) => {
    let last = "";
    for (const end = Date.now() + ms; Date.now() < end; await sleep(50)) {
      // While the page loads the question itself may fail: that is "not yet".
      const yes = await value(expression).catch((e) => {
        if (!e.inPage) throw e;
        last = `; last error: ${e.message}`;
      });
      if (yes) return;
    }
    throw new Error(`timed out waiting for ${expression}${last}`);
  };
  let serving = !!server;
  const offline = async () => {
    if (!serving) return;
    serving = false;
    server.httpServer.closeAllConnections();
    await new Promise((ok) => server.httpServer.close(ok));
  };
  const close = async () => {
    ws.close();
    chrome.kill();
    await offline();
    await sleep(500);
    rmSync(profile, { recursive: true, force: true });
  };
  return { url: at ?? server.resolvedUrls.local[0], send, value, until, events, offline, close };
}
