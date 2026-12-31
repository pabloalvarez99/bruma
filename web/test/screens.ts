// What the browser shows: the built page (`npm run build` first), visited in every state that puts words
// on a screen or on paper. Spaces, interpolations, quotes and the `content` of a style sheet arrive resolved.
import { readFileSync } from "node:fs";
import { createServer, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
// @ts-expect-error: plain JavaScript, shared with the checks of scripts/.
import { open, sleep } from "../scripts/browser.mjs";

/** A page as read: everything in it, its stretches read in one go, and the texts asked for by name. */
export interface Screen { at: string; text: string; units: string[]; places: Record<string, string> }

/** Marks around the words of a link that calls: \uE000 number \uE001 words \uE002. */
export const LINKED = /\uE000(\d+)\uE001([^\uE002]*)\uE002/g;
export const unmarked = (words: string) => words.replace(/\uE000\d+\uE001|\uE002/g, "");

const DIST = fileURLToPath(new URL("../dist", import.meta.url));
const TYPES: Record<string, string> = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".wasm": "application/wasm" };
const DATA = "data/temuco/example/", SCORES = "data/temuco/scores.json";
const asBuilt = (path: string) => JSON.parse(readFileSync(join(DIST, path), "utf8"));

// Run before the page's own scripts: what is drawn, shared or notified is words too.
const HEAR = `
  window.__heard = [];
  const fill = CanvasRenderingContext2D.prototype.fillText;
  CanvasRenderingContext2D.prototype.fillText = function (words, ...at) { __heard.push(String(words)); return fill.call(this, words, ...at); };
  navigator.canShare = () => true;
  navigator.share = async ({ files, text }) => { __heard.push(text, (await files[0].text()).replace(/<[^>]+>/g, "\\n")); };
  window.Notification = class { static requestPermission() { return Promise.resolve(window.__allow ?? "granted"); } };
  Object.defineProperty(navigator, "serviceWorker", { value: { register: async () => {},
    getRegistration: async () => ({ showNotification: async (title, { body }) => { __heard.push(title, body); } }) } });`;

// Reads the page. `places` names lists of [first, end) pairs of selectors among siblings.
// The map stands still: played, an hour of the example reads 132, which is no telephone.
const STILL = [{ name: "prefers-reduced-motion", value: "reduce" }];
const READ = (places: object) => `(() => {
  const added = [], put = (e, words, last) => { const t = document.createTextNode(words); e[last ? "append" : "prepend"](t); added.push(t); };
  const seen = (e) => e.checkVisibility();
  for (const e of document.querySelectorAll("html, body, body *")) {
    if (!seen(e) || e instanceof SVGElement) continue;
    for (const [pseudo, last] of [["::before", false], ["::after", true]]) {
      const said = [...getComputedStyle(e, pseudo).content.matchAll(/"((?:[^"\\\\]|\\\\.)*)"/g)].map((m) => m[1].replace(/\\\\(.)/g, "$1")).join("");
      if (said) put(e, said, last);
    }
  }
  for (const a of document.querySelectorAll('a[href^="tel:"]')) { put(a, "\\uE000" + a.getAttribute("href").slice(4) + "\\uE001", false); put(a, "\\uE002", true); }
  const flat = (words) => words.replace(/\\s+/g, " ").trim();
  const read = (all) => flat(all.filter(seen).map((e) => e.innerText ?? e.textContent).join(" "));
  const attributes = [document.title, document.querySelector('meta[name="description"]')?.content ?? "",
    ...[...document.body.querySelectorAll("*")].filter((e) => seen(e) || e.tagName === "OPTION")
      .flatMap((e) => ["title", "alt", "aria-label", "aria-valuetext", "placeholder", "value"].map((name) => e.getAttribute(name) ?? ""))];
  // A part is what somebody reads in one go. It starts only where the guide or a sheet of paper starts
  // over, by name: a section or a heading put anywhere else does not hide what comes after it.
  const units = [[]], starts = '#incendio, #go, #stay, #wildfire, #go-en, #stay-en, .next';
  const walk = (e) => {
    if (!seen(e)) return;
    if (e.matches(starts)) units.push([]);
    if (e.querySelector(starts)) [...e.children].forEach(walk);
    else units.at(-1).push(e);
  };
  [...document.body.children].forEach(walk);
  const between = ([from, end]) => {
    const found = [];
    for (let e = document.querySelector(from); e && !(end && e.matches(end)); e = e.nextElementSibling) found.push(e);
    if (!found.length) throw new Error("nothing at " + from);
    return found;
  };
  const side = ([section, which]) => {
    const whole = document.querySelector(section), turn = whole.querySelector(".next");
    if (getComputedStyle(turn).breakBefore !== "page") throw new Error("no page turns at " + section);
    const sides = flat(whole.innerText).split(flat(turn.innerText));
    if (sides.length !== 2) throw new Error("not two sides: " + section);
    return which ? flat(turn.innerText) + " " + sides[1] : sides[0];
  };
  const out = {
    text: [read([document.documentElement]), ...attributes, ...__heard].map(flat).filter(Boolean).join("\\n"),
    units: units.map(read).filter(Boolean),
    places: Object.fromEntries(Object.entries(${JSON.stringify(places)}).map(([name, spans]) => [name, typeof spans[0] === "string" ? side(spans) : read(spans.flatMap(between))])),
  };
  added.forEach((t) => t.remove());
  return out;
})()`;

const GUIDE = {
  "guide, top": [["#guide > h1", "h2"]],
  "guide, wildfire part": [["#incendio", "#go"]],
  "guide, part B": [["#incendio", "#go"], ["#stay", "#wildfire"]],
  "guide, part A": [["#go", "#wildfire"]],
  "guide, wildfire part, English": [["#wildfire > *", "#go-en"]],
  "guide, part B, English": [["#wildfire > *", "#go-en"], ["#stay-en", ""]],
  "guide, part A, English": [["#go-en", ""]],
};
// The sides of paper, as printed: a section, cut where its print rules turn the page.
const SHEET = {
  "sheet A": ["#go", 0], "sheet A, back": ["#go", 1],
  "sheet B": ["#stay", 0], "sheet B, back": ["#stay", 1],
};

/** A night changed: what is served in place of the built data. */
const night = (change: (m: any) => void) => {
  const m = asBuilt(`${DATA}manifest.json`);
  change(m);
  return { [`${DATA}manifest.json`]: JSON.stringify(m) };
};
const reading = (value: (hour: number, station: number) => number | null, kind = "reconstruction") =>
  night((m) => { m.kind = kind; m.stations.forEach((s: any, i: number) => (s.pm25 = s.pm25.map((_: number, t: number) => value(t, i)))); });
const ahead = (age: number) => night((m) => {
  const start = Math.floor(Date.now() / 3_600_000) * 3_600_000;
  Object.assign(m, { kind: "forecast", generated_at: new Date(Date.now() - age * 3_600_000).toISOString(),
    times: m.times.map((_: string, i: number) => new Date(start + i * 3_600_000).toISOString()) });
});
const scores = (status: string, verdict: string) => {
  const row = (name: string) => ({ name, rmse: 50, hit_rate: null, false_alarms: 0.5, ...(name.startsWith("bruma") ? {} : { verdict }) });
  return { [SCORES]: JSON.stringify(status === "pending" ? { version: 1, status } : { version: 1, status, winter: 2025, generated_at: "2026-12-29",
    nights: 90, bad_ugm3: 80, ours: "bruma", tendency: { night: "over", morning: "under" },
    rows: ["persistence", "hourly mean", "CAMS", "CAMS x hour factor", "bruma", "bruma x hour factor"].map(row) }) };
};

const typed = (name: string) => `(() => { const f = document.querySelector("#find"); f.value = ${JSON.stringify(name)}; f.onchange(); })()`;
const click = (id: string) => `document.querySelector("${id}").click()`;
const unfold = `document.querySelectorAll("details").forEach((d) => { d.open = true; }); document.querySelector("#list").ontoggle?.()`;

export async function screens(browser = open) {
  let instead: Record<string, string | number> = {};
  const hung: ServerResponse[] = [];
  const server = createServer((req, res) => {
    const path = normalize(decodeURIComponent(new URL(req.url!, "http://x").pathname)).slice(1) || "index.html";
    let body = instead[path];
    // 0: never answered, a signal that drops half way.
    if (body === 0) return void hung.push(res);
    try { body ??= readFileSync(join(DIST, path)) as unknown as string; } catch { body = 404; }
    if (typeof body === "number") return void res.writeHead(body).end();
    res.writeHead(200, { "content-type": TYPES[extname(path)] ?? "application/octet-stream" }).end(body);
  });
  await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
  let page: any;
  const close = async () => {
    hung.splice(0).forEach((res) => res.destroy());
    await page?.close();
    server.closeAllConnections();
    server.close();
  };
  const all: Screen[] = [];
  try {
    page = await browser({ at: `http://127.0.0.1:${(server.address() as AddressInfo).port}/` });
    await page.send("Page.enable");
    await page.send("Network.enable");
    await page.send("Network.setCacheDisabled", { cacheDisabled: true });
    await page.send("Page.addScriptToEvaluateOnNewDocument", { source: HEAR });
    await page.send("Emulation.setDeviceMetricsOverride", { width: 360, height: 740, deviceScaleFactor: 1, mobile: true });

    const read = async (at: string, places: object = {}) => all.push({ at, ...(await page.value(READ(places))) });
    const go = async (path: string, lang: string, ready: string, served: Record<string, string | number> = {}) => {
      instead = served;
      await page.value(`window.__old = true; localStorage.clear(); localStorage.setItem("idioma", "${lang}")`).catch(() => {});
      await page.send("Page.navigate", { url: page.url + path });
      await page.until(`!window.__old && (${ready})`, 10000);
    };
    const loaded = `!!document.querySelector("#map.loaded")`, failed = `!!document.querySelector("#broken")`;
    // The page as served already has a verdict, "did not load": wait for the script's own.
    const judged = `document.readyState === "complete" && !/^$|No se pudo cargar/.test(document.querySelector("#verdict")?.textContent ?? "")`;

    await page.send("Page.navigate", { url: page.url + "humo.html" });
    await page.until(`!!document.querySelector("h1")`);
    const places = asBuilt(`${DATA}places.json`) as { name: string; lon: number; lat: number }[];
    const { stations } = asBuilt(`${DATA}manifest.json`) as { stations: { lon: number; lat: number }[] };
    const apart = (p: { lon: number; lat: number }) => Math.min(...stations.map((s) => Math.hypot((s.lon - p.lon) * 0.78, s.lat - p.lat)));
    const sorted = [...places].sort((a, b) => apart(a) - apart(b)), near = sorted[0]!.name, far = sorted.at(-1)!.name;

    // The guide and the paper are in both languages at once: read as screens and as printed.
    for (const media of ["screen", "print"]) {
      await page.send("Emulation.setEmulatedMedia", { media, features: STILL });
      for (const [path, asked] of [["humo.html", GUIDE], ["hoja.html", media === "print" ? SHEET : {}]] as const) {
        await go(path, "es", `document.readyState === "complete"`);
        await read(`${path}, ${media}`, asked);
      }
    }
    await page.send("Emulation.setEmulatedMedia", { media: "screen", features: STILL });

    // As served, before or without any script.
    await page.send("Emulation.setScriptExecutionDisabled", { value: true });
    for (const path of ["", "confianza.html"]) {
      await page.send("Page.navigate", { url: page.url + path });
      await sleep(300);
      await page.value(`window.__heard = []`);
      await read(`${path || "index"}, no script`);
    }
    await page.send("Emulation.setScriptExecutionDisabled", { value: false });

    for (const lang of ["es", "en"]) {
      const at = (what: string) => `${lang}, ${what}`;
      await go("", lang, loaded);
      await read(at("index"));
      await page.value(unfold);
      for (const [what, how] of [["near a station", typed(near)], ["far from every station", typed(far)], ["not a neighbourhood", typed("zzzz")],
        ["part of many names", typed("a l")], ["part of a few names", typed("pueblo")],
        ["a point of no neighbourhood", `(() => { const c = document.querySelector("#canvas"), b = c.getBoundingClientRect(); c.onclick({ clientX: b.left + 2, clientY: b.top + 2 }); })()`],
        ["shared and alarmed", `${click("#share")}; ${click("#alarm")}`], ["alarm refused", `window.__allow = "denied"; ${click("#alarm")}`]] as const) {
        await page.value(how);
        await sleep(60);
        await read(at(what));
      }
      await page.value(`${click("#play")}; ${click("#play")}`);
      await read(at("paused and playing"));

      // Nights that are not the example: each says what the others do not.
      for (const [what, served] of [
        ["a clean afternoon, then dirty", reading((t) => (t < 8 ? 10 : 200))],
        ["never clean", reading((t) => (t < 8 ? 90 : 300))],
        ["only the window dirty", reading((t) => (t === 0 ? 10 : t < 8 ? 120 : 300))],
        ["example, never clean", reading((t) => (t < 8 ? 90 : 300), "example")],
        ["example, only the window dirty", reading((t) => (t === 0 ? 10 : t < 8 ? 120 : 300), "example")],
        ["example, gaps", reading((t, i) => (i === 0 && t > 6 ? null : 10), "example")],
        ["no rise", reading(() => 10)],
        ["gaps", reading((t, i) => (i === 0 && t > 6 ? null : 10))],
        ["no reading at all", reading(() => null)],
        ["example, no reading at all", reading(() => null, "example")],
        ["illustration", night((m) => (m.kind = "illustration"))],
        ["forecast", ahead(0)],
      ] as const) {
        await go("", lang, loaded, served);
        await page.value(`${unfold}; ${typed(near)}; (() => { const s = document.querySelector("#time"); s.value = s.max; s.oninput(); })(); ${click("#share")}`);
        await sleep(60);
        await read(at(what));
      }
      for (const [what, served] of [
        ["no data in this copy", { [`${DATA}manifest.json`]: 404 }], ["data cut", { [`${DATA}manifest.json`]: "{" }],
        ["another city", night((m) => (m.city = "osorno"))], ["old forecast", ahead(7)],
      ] as const) {
        await go("", lang, failed, served);
        await read(at(what));
      }
      // Still loading: the manifest is never answered.
      await go("", lang, `document.readyState === "complete"`, { [`${DATA}manifest.json`]: 0 });
      await read(at("loading"));
      // Next season nobody has read the dates yet, and the answer drops them.
      const later = await page.send("Page.addScriptToEvaluateOnNewDocument", { source:
        `{ const Real = Date, on = 2 * 365 * 864e5; Date = class extends Real { constructor(...a) { super(...(a.length ? a : [Real.now() + on])); } static now() { return Real.now() + on; } }; }` });
      await go("", lang, loaded);
      await read(at("dates not reviewed"));
      await page.send("Page.removeScriptToEvaluateOnNewDocument", later);

      for (const [what, served] of [["as built", {}], ["pending", scores("pending", "")], ["a win", scores("test", "win")],
        ["a tie", scores("test", "tie")], ["a loss", scores("calibration", "lose")], ["cut", { [SCORES]: "{" }]] as const) {
        await go("confianza.html", lang, judged, served);
        await read(at(`results, ${what}`));
        if (what === "a win" || what === "pending") {
          await go("", lang, loaded, served);
          await sleep(100);
          await read(at(`index, results ${what}`));
        }
      }
    }

    /** For the check of the check: the guide with something of one's own put in it, read the same way. */
    const probe = async (script: string) => {
      await go("humo.html", "es", `document.readyState === "complete"`);
      await page.value(script);
      return (await page.value(READ({}))) as Omit<Screen, "at">;
    };
    return { all, probe, close };
  } catch (error) {
    await close();
    throw error;
  }
}
