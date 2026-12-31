// What to do tonight: on the first screen of a phone, the first thing a screen
// reader meets after the name, and still first with text at 200 %.
// Also: a neighbourhood away from every station is given no figure, and every
// example figure says it is not today's air.
// node scripts/tonight.mjs   (after `npm run build`)
import { readFileSync } from "node:fs";
import { open, sleep } from "./browser.mjs";

const HEADING = { es: "Esta noche", en: "Tonight" };
const UNKNOWN = { es: /^no se sabe; la estación oficial más cercana está a \d+,\d km\. (Las Encinas|Padre Las Casas II|Ñielol) \(SINCA\)$/, en: /^not known; the nearest official station is \d+\.\d km away\. (Las Encinas|Padre Las Casas II|Ñielol) \(SINCA\)$/ };
const EXAMPLE = { es: "ejemplo, no es el aire de hoy", en: "example, not today's air" };
const json = (name) => JSON.parse(readFileSync(`dist/data/temuco/example/${name}`, "utf8"));
const { stations } = json("manifest.json");
const km = (a, b) => Math.hypot((b.lon - a.lon) * 111.32 * Math.cos((a.lat * Math.PI) / 180), (b.lat - a.lat) * 111.2);
const away = Object.fromEntries(json("places.json").map((p) => [p.name, Math.min(...stations.map((s) => km(p, s)))]));
// The pages of the three stations at SINCA, and where each station stands.
const OFFICIAL = [["186", -72.619012, -38.748651], ["263", -72.598796, -38.764768], ["237", -72.580002, -38.727003]];
const where = Object.fromEntries(json("places.json").reverse().map((p) => [p.name, p]));
const pageOf = (name) => "/estacion/index/id/" + OFFICIAL.map(([id, lon, lat]) => [km(where[name], { lon, lat }), id]).sort((a, b) => a[0] - b[0])[0][1];
const failures = [];
for (const lang of ["es", "en"]) {
  const page = await open({ lang: lang === "es" ? "es-CL" : "en-US" });
  await page.send("Page.enable");
  for (const [zoom, font] of [["100 %", 16], ["200 %", 32]]) {
    await page.send("Page.setFontSizes", { fontSizes: { standard: font } });
    await page.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    await page.send("Page.navigate", { url: page.url });
    await page.until(`!!document.querySelector("#map.loaded")`);
    await sleep(500);
    const [bottom, screen] = await page.value(`[document.querySelector("#official li:nth-child(3)").getBoundingClientRect().bottom, innerHeight]`);
    if (!(bottom <= screen)) failures.push(`${lang}, ${zoom}: the steps end at ${Math.round(bottom)} px of ${screen}`);
    // The answer to "do I air out tonight?" is on the first screen at normal size.
    const answer = await page.value(`(() => { const r = document.querySelector("#answer").getBoundingClientRect(); return r.height ? r.bottom : Infinity; })()`);
    if (font === 16 && !(answer <= screen)) failures.push(`${lang}: the answer about tonight ends at ${answer} px of ${screen}`);
  }
  // That the map is no ground for leaving, with the guide beside it, is read without scrolling, on the smallest phone too.
  for (const [width, height, font] of [[320, 568, 16], [320, 568, 32], [360, 740, 32], [390, 844, 16], [390, 844, 32]]) {
    await page.send("Page.setFontSizes", { fontSizes: { standard: font } });
    await page.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: true });
    await page.send("Page.navigate", { url: page.url });
    await page.until(`!!document.querySelector("#map.loaded")`);
    await sleep(500);
    const [line, step] = await page.value(`["#official .evac", "#official li:nth-child(3)"].map((q) => Math.round(document.querySelector(q).getBoundingClientRect().bottom))`);
    console.log(`${lang}, ${width}x${height}, ${font} px: the evacuation line ends at ${line} px, the steps at ${step}`);
    if (!(line <= height)) failures.push(`${lang}, ${width}x${height}, ${font} px: the evacuation line ends at ${line} px`);
  }
  // The list and the panel: figures only beside a station, and never bare.
  await page.value(`document.querySelector("#list").open = true`);
  await sleep(500);
  const rows = await page.value(`[...document.querySelectorAll("#list tbody tr")].map((r) => [r.cells[0].textContent, r.cells[1].textContent])`);
  const far = rows.filter(([name]) => away[name] > 1), near = rows.filter(([name]) => away[name] <= 1);
  const links = await page.value(`[...document.querySelectorAll("#list tbody tr")].map((r) => [r.cells[0].textContent, r.querySelector("a")?.href ?? ""])`);
  for (const [name, to] of links) if (away[name] > 1 && !to.endsWith(pageOf(name))) failures.push(`${lang}: ${name} links to "${to}"`);
  if (!far.length || !near.length) failures.push(`${lang}: the list has ${near.length} neighbourhoods beside a station and ${far.length} away`);
  for (const [name, said] of far) if (!UNKNOWN[lang].test(said)) failures.push(`${lang}: ${name}, ${away[name].toFixed(1)} km from a station, is given "${said}"`);
  for (const [name, said] of near) if (/\d/.test(said) && !said.includes(EXAMPLE[lang])) failures.push(`${lang}: ${name} has a bare figure "${said}"`);
  for (const [name] of [far[0], near[0]].filter(Boolean)) {
    const lines = await page.value(`(() => { const f = document.querySelector("#find"); f.value = ${JSON.stringify(name)}; f.onchange();
      return [...document.querySelectorAll("#place p")].map((p) => p.textContent); })()`);
    const bare = lines.filter((l) => /µg/.test(l) && !l.includes(EXAMPLE[lang]));
    if (bare.length) failures.push(`${lang}: ${name}: "${bare[0]}"`);
    if (away[name] > 1 && lines.some((l) => /µg/.test(l))) failures.push(`${lang}: ${name} is away from every station and has a figure`);
    // Its own station's page, not only the general one.
    const to = await page.value(`document.querySelector('#place a')?.href ?? ""`);
    if (away[name] > 1 && !(to.endsWith(pageOf(name)) && lines.some((l) => UNKNOWN[lang].test(l.replace(/^./, (c) => c.toLowerCase())))))
      failures.push(`${lang}: ${name} is not sent to its sector's station: ${to} ${lines.join(" | ")}`);
  }
  // What a screen reader is given, in order.
  const { nodes } = await page.send("Accessibility.getFullAXTree");
  const byId = new Map(nodes.map((n) => [n.nodeId, n]));
  const spoken = [];
  const walk = (n) => {
    if (!n) return;
    if (!n.ignored) spoken.push({ role: n.role?.value, name: n.name?.value ?? "", level: n.properties?.find((p) => p.name === "level")?.value.value });
    for (const id of n.childIds ?? []) walk(byId.get(id));
  };
  walk(nodes[0]);
  const headings = spoken.filter((n) => n.role === "heading");
  if (headings[1]?.name !== HEADING[lang]) failures.push(`${lang}: the first heading after the name is "${headings[1]?.name}"`);
  const from = spoken.indexOf(headings[1]), to = spoken.indexOf(headings[2]);
  const steps = spoken.slice(from, to).filter((n) => n.role === "listitem").length;
  if (steps !== 3) failures.push(`${lang}: ${steps} steps read, not 3`);
  const mute = spoken.filter((n) => ["link", "button", "slider", "textbox", "combobox"].includes(n.role) && !n.name.trim()).map((n) => n.role);
  if (mute.length) failures.push(`${lang}: controls without a name: ${mute.join(", ")}`);
  await page.close();
}
// The notice's dates are said only while read for the season under way: the same page, two clocks.
for (const [today, stated] of [["2026-12-29", true], ["2030-05-01", false]]) {
  const page = await open({ lang: "es-CL" });
  await page.send("Page.enable");
  await page.send("Page.addScriptToEvaluateOnNewDocument", { source: `{ const D = Date, t = D.parse("${today}T12:00:00Z");
    Date = class extends D { constructor(...a) { super(...(a.length ? a : [t])); } static now() { return t; } }; }` });
  await page.send("Page.navigate", { url: page.url });
  await page.until(`!!document.querySelector("#map.loaded")`);
  const said = await page.value(`document.querySelector("#answer").textContent`);
  if (said.includes("abril") !== stated || said.includes("revisa las fechas") === stated) failures.push(`on ${today}: "${said}"`);
  await page.close();
}
// December is fire season: on a small phone, with no script and a wide font, the guide's
// first screen gives the 132, at 200 % too. At normal size it also gives it in English
// and shows whole the links to the wildfire part in both languages.
const small = await open();
await small.send("Page.enable");
await small.send("Emulation.setScriptExecutionDisabled", { value: true });
for (const [width, height, font] of [[320, 568, 16], [320, 568, 32], [360, 640, 16], [390, 844, 16], [390, 844, 32]]) {
  await small.send("Page.setFontSizes", { fontSizes: { standard: font } });
  await small.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: true });
  await small.send("Page.navigate", { url: small.url + "humo.html" });
  await small.until(`document.readyState === "complete" && !!document.querySelector("#incendio")`);
  await small.value(`document.head.insertAdjacentHTML("beforeend", '<style>* { font-family: "DejaVu Sans", Verdana, monospace !important }</style>')`);
  await sleep(500);
  const [call, callEn, links] = await small.value(`[Math.round(document.querySelector('#trapped a[href="tel:132"]').getBoundingClientRect().bottom),
    Math.round(document.querySelector('#trapped-en a[href="tel:132"]').getBoundingClientRect().bottom),
    [...document.querySelectorAll('.alert a[href="#incendio"], .alert a[href="#wildfire"]')].map((a) => Math.round(a.getBoundingClientRect().bottom))]`);
  console.log(`guide, ${width}x${height}, ${font} px: the 132 ends at ${call} px, the English one at ${callEn}, the links end at ${links.join(" and ")}`);
  if (!(call <= height)) failures.push(`guide, ${width}x${height}, ${font} px: the 132 ends at ${call} px`);
  if (font === 16 && !(callEn > 0 && callEn <= height)) failures.push(`guide, ${width}x${height}: the English 132 ends at ${callEn} px of ${height}`);
  if (font === 16 && !(links.length === 2 && links.every((y) => y > 0 && y <= height))) failures.push(`guide, ${width}x${height}: the links to the wildfire part end at ${links.join(" and ")} px of ${height}`);
}
await small.close();
console.log(failures.length ? `tonight FAILED\n${failures.join("\n")}` : "tonight: three steps on the first screen, also at 200 %; no figure away from a station");
process.exit(failures.length ? 1 : 0);
