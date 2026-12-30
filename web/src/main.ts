import { unreviewed } from "./season.ts";
import { mayAlarm, sendAlarm, thisPhone } from "./alarm.ts";
import "./style.css";
import { advise, NORM_UGM3 } from "./advice.ts";
import { hasStation, MODEL_BETWEEN_STATIONS, NEAR_KM, OFFICIAL, stationPage, UNKNOWN } from "./barrios.ts";
import { card } from "./card.ts";
import { DAY, fill, HATCH, NIGHT, nightness, paleness, smokeColor, sunElevation } from "./light.ts";
import { checkManifest, clock, decodeSmoke, nearest, peak, unusable, type Manifest, type Place } from "./data.ts";
import { checkScores, provenBetter } from "./scores.ts";
import { keep, stored } from "./store.ts";
import { EXAMPLE, NOT_BETTER, startLang, TEXT, type Lang } from "./i18n.ts";
import { byName, findPlace, rowSaid } from "./places-list.ts";
import { chooseStoves, comesFrom, fromDegrees, PASSES, wind, type WhatIf, type Wind } from "./whatif.ts";
import type { Answer, Job } from "./model.worker.ts";
import type { Reply, Request } from "./worker.ts";

class Missing extends Error {}
class Refused extends Error {
  why: "city" | "stale";
  constructor(why: "city" | "stale") {
    super(why);
    this.why = why;
  }
}
const CITY = "temuco";
// The measured night is only in private builds; the public one shows the made-up example.
const BASE = __MEASURED__ ? "data/temuco/2025-07-03/" : "data/temuco/example/";
const $ = <T extends Element = HTMLElement>(q: string) => document.querySelector(q) as unknown as T;
const canvas = $<HTMLCanvasElement>("#canvas");
const ctx = canvas.getContext("2d")!;
const slider = $<HTMLInputElement>("#time");
const still = matchMedia("(prefers-reduced-motion: reduce)");
const dark = matchMedia("(prefers-color-scheme: dark)");
declare const __MEASURED__: boolean;

let lang: Lang = startLang();
// Said unless a readable result shows a clear win: silence would read as trust.
let proven = false;
const sayNotBetter = () => {
  const line = document.querySelector<HTMLElement>("#lost")!;
  line.querySelector("a")!.textContent = NOT_BETTER[lang];
  line.hidden = proven;
};
fetch("data/temuco/scores.json").then((r) => r.json()).then(checkScores)
  .then((s) => { proven = provenBetter(s); sayNotBetter(); }).catch(() => {});
let manifest: Manifest;
let places: Place[] = [];
let picked: { lon: number; lat: number } | null = null;
/** What was typed and is not a neighbourhood of the list. */
let unmatched: { typed: string; like: string[] } | null = null;
let time = 0;
let playing = false;
let drift = 0;
let exercise: WhatIf | null = null;
/** Set while the reader is playing with the wind instead of watching the night. */
let aim: Wind | null = null;
/** Where the stoves of the "what if" exercise are being changed. */
let swap: { lon: number; lat: number } | null = null;
let computed = false;
let progress = "";
let model: Worker | null = null;
let modelBusy = false;
let modelled: (number | null)[][] | null = null;

const worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
const ask = (r: Request) => worker.postMessage(r);
const layer = () => Object.assign(document.createElement("canvas"), { width: 1, height: 1 });
const reliefLayer = layer(), nightLayer = layer(), smokeLayer = layer(), windLayer = layer();
let ready = false, busy = false, dirty = false, broken = false;
let ticking: number | undefined;

/** The smoke is on the map, or there is none and the map says so. */
function reveal() {
  $("#map").classList.add("loaded");
  $("#blow").hidden = !(MODEL_BETWEEN_STATIONS && exercise);
  showFlag();
}

const color = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const rgb = (name: string) => [1, 3, 5].map((i) => parseInt(color(name).slice(i, i + 2), 16));

/** Said beside every figure of the example, so that none is taken for today's. */
const mark = () => (manifest.kind === "example" ? ` (${words().invented})` : "");

/** The words for this episode: the made-up night has its own. */
const words = () => (manifest.kind === "example" ? { ...TEXT[lang], ...EXAMPLE[lang] } : TEXT[lang]);

const hhmm = (t: number) => `${String(clock(manifest.times[t]!, manifest.utc_offset_minutes).hour).padStart(2, "0")}:00`;

function project(lon: number, lat: number): [number, number] {
  const [w, s, e, n] = manifest.bbox;
  return [((lon - w) / (e - w)) * canvas.width, ((n - lat) / (n - s)) * canvas.height];
}

/** How dark it is over the city at the hour on screen. */
function night(): number {
  const [west, south, east, north] = manifest.bbox;
  return nightness(sunElevation(Date.parse(manifest.times[0]!) + time * 3_600_000, (west + east) / 2, (south + north) / 2));
}

function askRelief() {
  ask({ type: "relief", w: 480, h: 392, theme: DAY, night: false });
  ask({ type: "relief", w: 480, h: 392, theme: NIGHT, night: true });
}

function askSmoke() {
  if (!MODEL_BETWEEN_STATIONS || !manifest.smoke || !ready || aim) return;
  if (busy) { dirty = true; return; }
  busy = true;
  ask({ type: "smoke", w: 360, h: 294, time, drift, color: smokeColor(night()) });
}

function label(text: string, x: number, y: number, size: number) {
  ctx.font = `${size}px system-ui, sans-serif`;
  ctx.lineWidth = size / 4;
  const light = paleness(night()) > 0.5 ? NIGHT : DAY;
  ctx.strokeStyle = light.halo;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = light.ink;
  ctx.fillText(text, x, y);
}

function drawMap() {
  // Canvas pixels per CSS pixel, so text stays legible on small phones.
  const k = canvas.width / (canvas.clientWidth || canvas.width);
  ctx.lineJoin = "round";
  ctx.textAlign = "center";
  ctx.drawImage(reliefLayer, 0, 0, canvas.width, canvas.height);
  const dusk = night();
  ctx.globalAlpha = dusk;
  ctx.drawImage(nightLayer, 0, 0, canvas.width, canvas.height);
  ctx.globalAlpha = 1;
  if (!MODEL_BETWEEN_STATIONS) drawCover(Math.round(time), k);
  else if (!aim && manifest.smoke) ctx.drawImage(smokeLayer, 0, 0, canvas.width, canvas.height);
  if ((aim || swap) && computed) ctx.drawImage(windLayer, 0, 0, canvas.width, canvas.height);
  if (swap) {
    ctx.fillStyle = paleness(dusk) > 0.5 ? "#86c7ee" : "#14537a";
    for (const [lon, lat] of chooseStoves(exercise!.sources, swap.lon, swap.lat)) {
      const [x, y] = project(lon, lat);
      ctx.fillRect(x - 2 * k, y - 2 * k, 4 * k, 4 * k);
    }
  }
  for (const [name, lon, lat] of [["Temuco", -72.6, -38.731], ["Padre Las Casas", -72.586, -38.778], ["Cerro Ñielol", -72.583, -38.718]] as const) {
    const [x, y] = project(lon, lat);
    label(name, x, y, 13 * k);
  }
  if (manifest.kind === "example") label(words().invented, canvas.width / 2, 16 * k, 13 * k);
  if (MODEL_BETWEEN_STATIONS && !manifest.smoke) label(words().noSmokeLabel, canvas.width / 2, canvas.height / 2, 22 * k);
  // Measurements belong to what happened, not to the exercise.
  const t = Math.round(time);
  if (aim) drawArrow(aim, k);
  for (const s of aim || swap ? [] : manifest.stations) {
    const [x, y] = project(s.lon, s.lat);
    const v = s.pm25[t];
    ctx.beginPath();
    ctx.arc(x, y, 12 * k, 0, 2 * Math.PI);
    ctx.fillStyle = color("--paper");
    ctx.fill();
    ctx.lineWidth = 2 * k;
    ctx.strokeStyle = v != null && v > NORM_UGM3 ? color("--close") : color("--ink");
    ctx.stroke();
    ctx.fillStyle = color("--ink");
    ctx.font = `600 ${12 * k}px system-ui, sans-serif`;
    ctx.fillText(v == null ? "–" : String(Math.round(v)), x, y + 4 * k);
    if (words().circle) label(words().circle, x, y - 23 * k, 11 * k);
  }
  if (picked && !swap) {
    const [x, y] = project(picked.lon, picked.lat);
    ctx.lineWidth = 3 * k;
    ctx.strokeStyle = paleness(dusk) > 0.5 ? NIGHT.ink : DAY.ink;
    ctx.strokeRect(x - 7 * k, y - 7 * k, 14 * k, 14 * k);
  }
}

/** Grey hatching everywhere, and a disc of colour only where a reading reaches. */
function drawCover(t: number, k: number) {
  const { width: w, height: h } = canvas;
  ctx.fillStyle = HATCH.ground;
  ctx.fillRect(0, 0, w, h);
  ctx.beginPath();
  for (let x = -h; x < w; x += 8 * k) {
    ctx.moveTo(x, h);
    ctx.lineTo(x + h, 0);
  }
  ctx.lineWidth = 2.5 * k;
  ctx.strokeStyle = HATCH.stripe;
  ctx.stroke();
  const [west, south, east, north] = manifest.bbox;
  for (const s of manifest.stations) {
    const v = s.pm25[t];
    if (v == null) continue;
    const [x, y] = project(s.lon, s.lat);
    // The same flat-earth kilometres that nearest() measures with.
    const rx = (NEAR_KM / (111.32 * Math.cos((s.lat * Math.PI) / 180)) / (east - west)) * w;
    const ry = (NEAR_KM / 111.2 / (north - south)) * h;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, 2 * Math.PI);
    ctx.fillStyle = fill(v);
    ctx.fill();
  }
}

function drawArrow({ u, v }: Wind, k: number) {
  const speed = Math.hypot(u, v), x = 48 * k, y = canvas.height - 48 * k;
  ctx.beginPath();
  ctx.arc(x, y, 34 * k, 0, 2 * Math.PI);
  ctx.fillStyle = color("--paper");
  ctx.fill();
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.atan2(-v, u));
  const half = (8 + 4 * speed) * k;
  ctx.beginPath();
  if (speed === 0) ctx.arc(0, 0, 3 * k, 0, 2 * Math.PI);
  else {
    ctx.moveTo(-half, 0);
    ctx.lineTo(half, 0);
    ctx.moveTo(half - 8 * k, -6 * k);
    ctx.lineTo(half, 0);
    ctx.lineTo(half - 8 * k, 6 * k);
  }
  ctx.lineWidth = 3 * k;
  ctx.strokeStyle = color("--ink");
  ctx.stroke();
  ctx.restore();
}

function describeWind() {
  if (!aim) return;
  const tx = words(), degrees = comesFrom(aim);
  $("#windnow").textContent = tx.windNow(tx.compass[Math.round(degrees / 45) % 8]!,
    Math.hypot(aim.u, aim.v).toLocaleString(lang, { maximumFractionDigits: 1 }));
  $<HTMLInputElement>("#from").value = String((Math.round(degrees / 15) * 15) % 360);
  $<HTMLInputElement>("#speed").value = String(Math.round(Math.hypot(aim.u, aim.v) * 2) / 2);
}

/** The phone's share sheet where it takes files; a download otherwise. */
async function pass(file: File, text: string) {
  if (navigator.canShare?.({ files: [file] })) {
    await navigator.share({ files: [file], text }).catch(() => {}); // closing the sheet rejects
    return;
  }
  const link = Object.assign(document.createElement("a"), { href: URL.createObjectURL(file), download: file.name });
  link.click();
  URL.revokeObjectURL(link.href);
}

function showFlag() {
  const tx = words();
  const text = aim ? tx.exercise(exercise!.invented) : swap ? tx.swapped(hhmm(Math.round(time)), exercise!.invented) : null;
  const loaded = $("#map").classList.contains("loaded");
  const flag = !loaded ? tx.loading : text ? `${progress} ${text}`.trim() : `${smokeFlag(tx)} ${tx.circlesAt(hhmm(Math.round(time)))}`;
  // Written only when it changes, or a screen reader would repeat it ten times a second.
  if ($("#flag").textContent !== flag) $("#flag").textContent = flag;
}

function stopModel() {
  model?.terminate();
  model = null;
  modelBusy = false;
}

/** `preview` is the quick look while the finger still moves; it is skipped if one is running. */
function simulate(preview = false) {
  if (!exercise || !(aim || swap)) return;
  if (modelBusy) {
    if (preview) return;
    stopModel();
  }
  if (!model) {
    model = new Worker(new URL("./model.worker.ts", import.meta.url), { type: "module" });
    model.onmessage = (e: MessageEvent<Answer>) => {
      const r = e.data;
      if (!(aim || swap)) return;
      if ("error" in r) {
        // The exercise is optional: its failure must not take the page down.
        console.error(r.error);
        stopModel();
        progress = words().failed;
        showFlag();
        return;
      }
      windLayer.width = r.w;
      windLayer.height = r.h;
      windLayer.getContext("2d")!.putImageData(new ImageData(r.pixels, r.w, r.h), 0, 0);
      computed = true;
      canvas.dataset.fine = String(r.fine); // read by scripts/drag.mjs
      modelBusy = !r.last;
      progress = r.last ? "" : aim ? words().computing(Math.min(r.fine + 1, r.of), r.of) : words().refining;
      showFlag();
      drawMap();
    };
  }
  modelBusy = true;
  progress = aim ? words().computing(1, PASSES.fine.hours) : words().refining;
  showFlag();
  const job: Job = {
    wasm: new URL("bruma.wasm", location.href).href,
    terrain: { url: new URL(BASE + manifest.terrain.file, location.href).href, nx: manifest.terrain.nx, ny: manifest.terrain.ny },
    bbox: manifest.bbox, wind: aim, hour: Math.round(time), preview, w: 360, h: 294,
    exercise: swap ? { ...exercise, sources: chooseStoves(exercise.sources, swap.lon, swap.lat) } : exercise,
    color: aim ? smokeColor(night()) : paleness(night()) > 0.5 ? [134, 199, 238] : [20, 83, 122],
  };
  model.postMessage(job);
}

function setMode(on: boolean) {
  setPlaying(false);
  aim = on ? fromDegrees(Number($<HTMLInputElement>("#from").value), Number($<HTMLInputElement>("#speed").value)) : null;
  computed = false;
  progress = "";
  $("#mode").setAttribute("aria-pressed", String(on));
  $("#mode").textContent = on ? words().back : words().blow;
  $("#wind").hidden = !on;
  $("#controls").hidden = on;
  $("#swap").hidden = on;
  canvas.classList.toggle("aim", on);
  if (on) { describeWind(); simulate(); drawMap(); return; }
  stopModel();
  showFlag();
  setTime(time);
}

function setSwap(on: boolean) {
  setPlaying(false);
  const [west, south, east, north] = manifest.bbox;
  swap = on ? (picked ?? { lon: (west + east) / 2, lat: (south + north) / 2 }) : null;
  computed = false;
  progress = "";
  $("#swap").setAttribute("aria-pressed", String(on));
  $("#swap").textContent = on ? words().back : words().swap;
  $("#mode").hidden = on;
  $("#controls").hidden = on;
  if (on) { simulate(); drawMap(); return; }
  stopModel();
  showFlag();
  setTime(time);
}

/** A drag across the map is the wind: its direction, and its length for strength. */
function aimByDragging() {
  let start: [number, number] | null = null;
  canvas.onpointerdown = (e) => {
    if (!aim) return;
    start = [e.clientX, e.clientY];
    canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove = (e) => {
    if (!start || !aim) return;
    const dx = e.clientX - start[0], dy = start[1] - e.clientY;
    if (Math.hypot(dx, dy) < 8) return;
    // Half the width of the map is the strongest wind.
    aim = wind(dx, dy, (Math.hypot(dx, dy) / canvas.clientWidth) * 10);
    describeWind();
    simulate(true);
    drawMap();
  };
  canvas.onpointerup = canvas.onpointercancel = () => {
    if (start && aim) simulate();
    start = null;
  };
  for (const id of ["#from", "#speed"])
    $<HTMLInputElement>(id).onchange = () => {
      aim = fromDegrees(Number($<HTMLInputElement>("#from").value), Number($<HTMLInputElement>("#speed").value));
      describeWind();
      simulate();
    };
}

/** What is said of a place that no reading reaches. */
function unknown(lon: number, lat: number): (string | Node)[] {
  const { item, km } = nearest(OFFICIAL, lon, lat)!;
  const text = UNKNOWN[lang](km.toLocaleString(lang, { minimumFractionDigits: 1, maximumFractionDigits: 1 }));
  return [`${text}. `, Object.assign(document.createElement("a"), { href: stationPage(item.page), textContent: `${item.name} (SINCA)` })];
}

const paragraph = (text: string) => Object.assign(document.createElement("p"), { textContent: text });

function drawPlace() {
  const tx = words(), el = $("#place");
  const t = Math.round(time);
  // Written only when it changes, or a tap would land on a link just replaced.
  const key = JSON.stringify([lang, t, picked, unmatched, modelled != null]);
  if (el.dataset.shown === key) return;
  el.dataset.shown = key;
  if (!picked) {
    if (!unmatched) { el.textContent = tx.pick; return; }
    // Never the last neighbourhood's answer under another name.
    el.replaceChildren(paragraph(tx.notFound(unmatched.typed)), ...(unmatched.like.length ? [paragraph(tx.didYouMean)] : []),
      ...unmatched.like.slice(0, 5).map((name) => Object.assign(document.createElement("button"), { type: "button", textContent: name, onclick: () => choose(name) })),
      ...(unmatched.like.length > 5 ? [paragraph(tx.more)] : []));
    return;
  }
  const barrio = nearest(places, picked.lon, picked.lat);
  const station = nearest(manifest.stations, picked.lon, picked.lat)!;
  const v = station.item.pm25[t];
  const h2 = document.createElement("h2");
  h2.textContent = barrio && barrio.km < 0.6 ? `${tx.barrio} ${barrio.item.name}` : tx.here;
  // Beside a station, its reading. Elsewhere nobody knows: how far the official one is, and where to read it.
  const near = hasStation(station.km);
  const model = showModel() ? modelled![manifest.stations.indexOf(station.item)]![t]! : undefined;
  const figures = near ? [
    v == null ? tx.missing(hhmm(t)) : tx.measured(Math.round(v), hhmm(t)),
    model === undefined ? "" : model === null ? tx.modelMissing : tx.atStation(Math.round(model)),
    tx.near(tx.stationName(station.item.name), station.km.toLocaleString(lang, { maximumFractionDigits: 1 })),
  ] : [];
  const lines = [manifest.advice_allowed ? "" : tx.noAdvice, ...figures].filter(Boolean).map(paragraph);
  if (!near) {
    const line = document.createElement("p");
    line.append(...unknown(picked.lon, picked.lat));
    line.firstChild!.textContent = line.firstChild!.textContent!.replace(/^./, (c) => c.toUpperCase());
    lines.push(line);
  }
  el.replaceChildren(h2, ...lines);
}

/** The chosen neighbourhood is remembered on this phone only. */
function choose(typed: string) {
  const find = $<HTMLInputElement>("#find");
  const { place, like } = findPlace(places, typed);
  picked = place ? { lon: place.lon, lat: place.lat } : null;
  unmatched = !place && typed.trim() ? { typed: typed.trim(), like } : null;
  if (place) {
    find.value = place.name;
    keep("barrio", place.name);
  }
  drawPlace();
  drawMap();
}

const DASH = ["solid", "dashed", "dotted"], SVG_DASH = ["", "7 4", "2 3"];

/** Model against measurement is only a comparison when there is a measurement. */
const showModel = () => modelled != null && manifest.kind !== "example" && manifest.kind !== "illustration";

function drawChart() {
  const tx = words(), n = manifest.times.length;
  // An hour the model lacks at any station is a gap in its line, not a lower mean.
  const mean = showModel() ? manifest.times.map((_, t) =>
    modelled!.some((s) => s[t] == null) ? null : modelled!.reduce((a, s) => a + s[t]!, 0) / modelled!.length) : [];
  const max = Math.ceil(Math.max(...mean.map((v) => v ?? 0), ...manifest.stations.flatMap((s) => s.pm25.map((v) => v ?? 0))) / 100) * 100 || 100;
  const x = (t: number) => 26 + (t / (n - 1)) * 332, y = (v: number) => 200 - (v / max) * 170;
  let svg = "";
  for (let v = 0; v <= max; v += max > 300 ? 200 : 100)
    svg += `<line x1="26" x2="358" y1="${y(v)}" y2="${y(v)}" stroke="var(--rule)" stroke-width=".5"/><text x="22" y="${y(v) + 3}" text-anchor="end">${v}</text>`;
  svg += `<line x1="26" x2="358" y1="${y(NORM_UGM3)}" y2="${y(NORM_UGM3)}" stroke="var(--close)" stroke-width="1"/>`;
  for (let t = 0; t < n; t += 6) svg += `<text x="${x(t)}" y="214" text-anchor="middle">${hhmm(t)}</text>`;
  if (mean.length)
    svg += `<path d="${mean.map((v, t) => v == null ? "" : `${mean[t - 1] != null ? "L" : "M"}${x(t).toFixed(1)} ${y(v).toFixed(1)}`).join("")}" fill="none" stroke="var(--smoke)" stroke-width="6" stroke-opacity=".45"/>`;
  manifest.stations.forEach((s, i) => {
    let d = "", pen = false;
    s.pm25.forEach((v, t) => {
      if (v == null) { pen = false; return; }
      d += `${pen ? "L" : "M"}${x(t).toFixed(1)} ${y(v).toFixed(1)}`;
      pen = true;
    });
    svg += `<path d="${d}" fill="none" stroke="var(--ink)" stroke-width="1.8" stroke-dasharray="${SVG_DASH[i % 3]}"/>`;
  });
  const p = peak(manifest.stations);
  if (p) {
    svg += `<circle cx="${x(p.t)}" cy="${y(p.value)}" r="3.5" fill="var(--close)"/><text class="peak" x="${mark() ? 180 : Math.min(Math.max(x(p.t), 70), 290)}" y="14" text-anchor="middle">${tx.peak(Math.round(p.value), hhmm(p.t))}</text>`;
  }
  svg += `<line id="cursor" x1="${x(time)}" x2="${x(time)}" y1="24" y2="200" stroke="var(--open)" stroke-width="1.5"/>`;
  $("#series svg").innerHTML = svg;
  $("#series svg").setAttribute("aria-label", tx.chart);
  $("#series h2").textContent = tx.chart;
  // The highest figure drawn is only the highest of what there is.
  $("#gaps").textContent = tx.gaps;
  $("#gaps").hidden = manifest.stations.every((s) => s.pm25.every((v) => v != null));
  $("#series ul").replaceChildren(
    ...manifest.stations.map((s, i) => {
      const li = Object.assign(document.createElement("li"), { textContent: tx.stationName(s.name) });
      li.style.setProperty("--dash", DASH[i % 3]!);
      return li;
    }),
    ...(mean.length ? [Object.assign(document.createElement("li"), { textContent: tx.modelLine, className: "model" })] : []),
    Object.assign(document.createElement("li"), { textContent: tx.norm(NORM_UGM3), className: "norm" }));
}

/** Written only while open: a few hundred rows that follow the hour. */
function drawList() {
  const el = $<HTMLDetailsElement>("#list"), tx = words();
  el.hidden = !places.length;
  el.querySelector("summary")!.textContent = tx.list;
  if (!el.open || el.hidden) return;
  const t = Math.round(time), key = `${t} ${lang}`;
  if (el.dataset.shown === key) return;
  el.dataset.shown = key;
  const note = [tx.listNote(hhmm(t)), manifest.kind === "example" ? tx.listInvented : ""];
  el.querySelector("p")!.textContent = note.filter(Boolean).join(" ");
  const head = el.querySelectorAll("th");
  head[0]!.textContent = tx.listPlace;
  head[1]!.textContent = tx.listValue;
  // What the map shows at each point: the reading that reaches it, or nothing.
  const read = places.map((p) => {
    const s = nearest(manifest.stations, p.lon, p.lat)!;
    return hasStation(s.km) ? s.item.pm25[t] ?? null : null;
  });
  const rows = byName(places, read, lang);
  el.querySelector("tbody")!.replaceChildren(...rows.map(({ name, v }) => {
    const row = document.createElement("tr");
    const th = Object.assign(document.createElement("th"), { scope: "row", textContent: name });
    // Of the points of this name, the one that lacks a figure, or else the one that gave it.
    const same = places.flatMap((p, i) => (p.name === name ? [i] : []));
    const i = same.find((i) => read[i] == null) ?? same.find((i) => read[i] === v)!;
    const at = places[i]!, station = nearest(manifest.stations, at.lon, at.lat)!;
    const said = hasStation(station.km)
      ? [rowSaid(v, tx.stationName(station.item.name), tx, manifest.kind === "example" ? tx.invented : "")]
      : unknown(at.lon, at.lat);
    const td = document.createElement("td");
    td.append(...said);
    row.append(th, td);
    return row;
  }));
}

function setTime(t: number) {
  time = t;
  slider.value = String(t);
  const i = Math.round(t), c = clock(manifest.times[i]!, manifest.utc_offset_minutes);
  const text = manifest.kind === "example" ? hhmm(i) : `${c.day}/${c.month} ${hhmm(i)}`;
  $("#now").textContent = text;
  slider.setAttribute("aria-valuetext", text);
  const x = 26 + (t / (manifest.times.length - 1)) * 332;
  $("#cursor")?.setAttribute("x1", String(x));
  $("#cursor")?.setAttribute("x2", String(x));
  drawPlace();
  drawList();
  showFlag();
  askSmoke();
  drawMap();
}

function setPlaying(on: boolean) {
  playing = on;
  $("#play").textContent = on ? TEXT[lang].pause : TEXT[lang].play;
}

/** The official steps. They stay on screen when everything else has failed. */
function tonight() {
  const tx = TEXT[lang];
  $("#tonight").textContent = tx.officialTitle;
  $("#official li:nth-child(2) span:not([lang])").textContent = tx.mask;
  $("#official li:nth-child(2) span[lang]").textContent = tx.quote;
  $("#fire").textContent = tx.fire;
  $("#look").textContent = tx.official;
  $("#today").textContent = tx.today;
  $("#season").textContent = tx.season;
  // The dates are stated only while somebody has read them for this season.
  $("#answer").textContent = unreviewed(new Date()) ? tx.answer : tx.answerDated;
  $("#sos").textContent = tx.sos;
  $("#ill").textContent = tx.ill;
  $("#official .more").textContent = tx.guide;
  $("#official .evac strong").textContent = tx.evac;
  $("#map .evac strong").textContent = tx.evacMap;
  for (const link of document.querySelectorAll(".wild")) {
    link.textContent = tx.wild;
    link.setAttribute("href", lang === "es" ? "humo.html#incendio" : "humo.html#wildfire");
  }
  sayNotBetter();
}

function render() {
  const tx = words();
  document.documentElement.lang = lang === "es" ? "es-CL" : "en";
  $("#lang").textContent = tx.other;
  $("#lead").textContent = tx.lead;
  const first = new Date(Date.parse(manifest.times[0]!));
  const day = new Intl.DateTimeFormat(lang === "es" ? "es-CL" : "en", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  $("#past span").textContent = tx.past(day.formatRange(first, new Date(Date.parse(manifest.times.at(-1)!))));
  $("#trustlink").textContent = tx.trust;
  tonight();
  // No advice and no warning about a day that has not happened: no model has earned it.
  const ahead = manifest.kind === "forecast";
  $("#advice").hidden = ahead;
  const a = ahead ? null : advise(manifest.stations, manifest.times, manifest.utc_offset_minutes);
  $("#hindsight").textContent = tx.hindsight;
  $(".open b").textContent = tx.open;
  $(".close b").textContent = tx.close;
  // Said beside the big words themselves: a ten-second look reads nothing else.
  for (const mark of document.querySelectorAll("#advice em")) mark.textContent = manifest.kind === "example" ? tx.invented : "";
  $(".open span").textContent = a ? `${hhmm(a.open)}–${hhmm(a.open + 2)}` : "–";
  $(".close span").textContent = a?.close != null ? tx.from(hhmm(a.close)) : a && !a.closeUnknown ? tx.noClose : tx.notKnown;
  $("#dirty").textContent = a?.dirty ? (a.dirty === "day" ? tx.dirty : tx.dirtyWindow)(NORM_UGM3) : "";
  $("#basis").textContent = a ? tx.basis(...a.openRange, `${hhmm(a.open)}–${hhmm(a.open + 2)}`, manifest.stations.length) : tx.noWindow;
  const share = $<HTMLButtonElement>("#share");
  share.hidden = !a || a.close == null;
  share.textContent = tx.share;
  if (a && a.close != null) {
    const svg = card({ open: tx.open, window: `${hhmm(a.open)}–${hhmm(a.open + 2)}`, close: tx.close, from: tx.from(hhmm(a.close)),
      stamp: tx.cardStamp(day.format(first)), notes: tx.cardNotes(...a.openRange) });
    // Chat apps show an SVG as a bare file, so the words go along as text too.
    const text = `${tx.cardStamp(day.format(first))}. ${tx.open} ${hhmm(a.open)}–${hhmm(a.open + 2)}, ${tx.close} ${tx.from(hhmm(a.close))}. ${tx.cardNotes(...a.openRange).join(" ")}`;
    share.onclick = () => void pass(new File([svg], "bruma.svg", { type: "image/svg+xml" }), text);
  }
  const alarm = $<HTMLButtonElement>("#alarm");
  alarm.hidden = !mayAlarm(manifest.kind) || !("Notification" in window) || !a || a.close == null;
  alarm.textContent = tx.alarm;
  $("#alarmed").textContent = "";
  if (a && a.close != null) {
    const body = tx.alarmBody(hhmm(a.close));
    alarm.onclick = async () => {
      const sent = await sendAlarm(manifest.kind, tx.alarmTitle, body, thisPhone);
      $("#alarmed").textContent = sent === "sent" ? tx.alarmSent : sent === "denied" ? tx.alarmDenied : "";
    };
  }
  showFlag();
  $("#mode").textContent = aim ? tx.back : tx.blow;
  $("#swap").textContent = swap ? tx.back : tx.swap;
  $("#from").previousElementSibling!.textContent = tx.from_;
  $("#speed").previousElementSibling!.textContent = tx.speed;
  describeWind();
  canvas.setAttribute("aria-label", tx.mapLabel);
  slider.setAttribute("aria-label", tx.hour);
  $("#barrio label").textContent = tx.find;
  $("#credit span").textContent = tx.namesFrom;
  const sample = places.find((p) => p.name === "Pueblo Nuevo") ?? places[0];
  $<HTMLInputElement>("#find").placeholder = sample ? tx.example_(sample.name) : "";
  $("#about summary").textContent = tx.how;
  $("#about p").textContent = `${tx.howText(NORM_UGM3)}${MODEL_BETWEEN_STATIONS ? ` ${tx.softened}` : ""}`;
  $("#about ul").replaceChildren(...manifest.sources.map((s) => {
    const li = document.createElement("li");
    li.append(Object.assign(document.createElement("a"), { href: s.url, textContent: s.name }), `. ${s.license}. ${s.retrieved}.`);
    return li;
  }));
  if (manifest.kind === "reconstruction") {
    const li = document.createElement("li");
    li.append(Object.assign(document.createElement("a"), { href: `${BASE}LICENSE-smoke.txt`, textContent: tx.smokeLicence }), ".");
    $("#about ul").append(li);
  }
  setPlaying(playing);
  drawChart();
  setTime(time);
}

async function start() {
  const json = async (name: string) => {
    const res = await fetch(BASE + name);
    if (res.status === 404) throw new Missing(name);
    if (!res.ok) throw new Error(`${name}: ${res.status}`);
    return res.json();
  };
  [manifest, places] = await Promise.all([json("manifest.json").then(checkManifest), json("places.json")]);
  const why = unusable(manifest, CITY, Date.now());
  if (why) throw new Refused(why);
  slider.max = String(manifest.times.length - 1);
  // The wind exercise is optional: without its inputs the button stays hidden.
  exercise = await json("whatif.json").catch(() => null);
  // The animation starts in the afternoon and runs into the night. Without motion, show the night itself.
  const from = still.matches ? 22 : 16;
  time = Math.max(0, manifest.times.findIndex((s) => clock(s, manifest.utc_offset_minutes).hour === from));

  worker.onerror = () => fail("the worker did not start");
  worker.onmessage = (e: MessageEvent<Reply>) => {
    const r = e.data;
    if (broken) return;
    if (r.type === "error") { fail(r.message); return; }
    if (r.type === "ready") {
      ready = true;
      modelled = r.modelled;
      drawList();
      drawChart();
      drawPlace();
      // The cover between stations is opaque: no relief or smoke would show through it.
      if (MODEL_BETWEEN_STATIONS) { askRelief(); askSmoke(); }
      else drawMap();
      if (!MODEL_BETWEEN_STATIONS || !manifest.smoke) reveal();
      return;
    }
    const target = r.type === "smoke" ? smokeLayer : r.night ? nightLayer : reliefLayer;
    target.width = r.w;
    target.height = r.h;
    target.getContext("2d")!.putImageData(new ImageData(r.pixels, r.w, r.h), 0, 0);
    drawMap();
    if (r.type === "smoke") {
      if (!$("#map").classList.contains("loaded")) reveal();
      busy = false;
      if (dirty) { dirty = false; askSmoke(); }
    }
  };
  ask({ type: "load", base: new URL(BASE, location.href).href, manifest });
  const find = $<HTMLInputElement>("#find");
  $("#names").replaceChildren(...[...new Set(places.map((p) => p.name))].sort((a, b) => a.localeCompare(b, "es"))
    .map((value) => Object.assign(document.createElement("option"), { value })));
  find.onchange = () => choose(find.value);
  render();
  choose(stored("barrio") ?? "");

  slider.oninput = () => { setPlaying(false); setTime(Number(slider.value)); };
  $("#list").ontoggle = drawList;
  $("#play").onclick = () => setPlaying(!playing);
  $("#lang").onclick = () => {
    lang = lang === "es" ? "en" : "es";
    keep("idioma", lang);
    render();
  };
  $("#mode").onclick = () => setMode(!aim);
  $("#swap").onclick = () => setSwap(!swap);
  aimByDragging();
  canvas.onclick = (e) => {
    if (aim) return;
    const box = canvas.getBoundingClientRect(), [w, s, east, n] = manifest.bbox;
    const tapped = { lon: w + ((e.clientX - box.left) / box.width) * (east - w), lat: n - ((e.clientY - box.top) / box.height) * (n - s) };
    if (swap) { swap = tapped; computed = false; simulate(); drawMap(); return; }
    picked = tapped;
    unmatched = null;
    find.value = "";
    drawPlace();
    drawMap();
  };
  dark.onchange = drawMap;
  addEventListener("resize", drawMap);

  // Ten steps a second is enough for slow smoke and easy on a cheap phone.
  ticking = window.setInterval(() => {
    if (broken || document.hidden) return;
    // A tab left open grows old too.
    const why = unusable(manifest, CITY, Date.now());
    if (why) { fail(new Refused(why)); return; }
    if (!still.matches) drift += 0.02;
    if (playing) setTime((time + 0.125) % (manifest.times.length - 1));
    else if (!still.matches) askSmoke();
  }, 100);
  setPlaying(!still.matches);
}

function smokeFlag(tx: ReturnType<typeof words>): string {
  if (!MODEL_BETWEEN_STATIONS) return tx.cover;
  if (manifest.kind === "example") return tx.modelled;
  if (manifest.kind === "illustration") return tx.illustration;
  if (!manifest.smoke) return tx.noSmoke;
  // A validated model with a stated range needs no warning.
  return [manifest.advice_allowed ? "" : tx.modelled, manifest.uncertainty ? "" : tx.noMargin].filter(Boolean).join(" ");
}

function fail(error: unknown) {
  console.error(String(error));
  broken = true;
  clearInterval(ticking);
  const tx = TEXT[lang];
  const why = error instanceof Missing ? tx.absent : !(error instanceof Refused) ? tx.failed : error.why === "city" ? tx.wrongCity : tx.stale;
  $("#lead").textContent = tx.lead;
  tonight();
  $("main").replaceChildren(
    Object.assign(document.createElement("p"), { id: "broken", role: "alert", textContent: `${why} ${tx.notClean}` }),
    $("#official"));
  $("#lang").hidden = true;
}

start().catch(fail);
if (import.meta.env.PROD && "serviceWorker" in navigator) navigator.serviceWorker.register("./sw.js").catch(() => {});
