// The map and the words say the same of every neighbourhood: hatched grey where
// the text says nobody knows, and the colour of the figure where it gives one.
// node scripts/cover.mjs   (after `npm run build`)
import { readFileSync } from "node:fs";
import { fill } from "../src/light.ts";
import { open, sleep } from "./browser.mjs";

const json = (name) => JSON.parse(readFileSync(`dist/data/temuco/example/${name}`, "utf8"));
const { stations, bbox, times } = json("manifest.json");
const places = json("places.json");
const [west, south, east, north] = bbox;
const HOURS = [0, 9, times.length - 1];
const SAID = { es: { unknown: "no se sabe", here: "no se sabe" }, en: { unknown: "not known", here: "nobody knows" } };
const failures = new Set();
for (const lang of ["es", "en"]) {
  const page = await open({ lang: lang === "es" ? "es-CL" : "en-US" });
  await page.send("Page.enable");
  await page.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
  await page.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  // Names drawn on top would hide the ground under them.
  await page.send("Page.addScriptToEvaluateOnNewDocument", { source: "for (const f of ['fillText', 'strokeText', 'strokeRect']) CanvasRenderingContext2D.prototype[f] = () => {}" });
  await page.send("Page.navigate", { url: page.url });
  await page.until(`!!document.querySelector("#map.loaded") && !!document.querySelector("#names option")`);
  await sleep(1000);
  if (await page.value(`document.querySelector("#blow").checkVisibility()`)) failures.add(`${lang}: an exercise that colours the whole map is offered`);
  await page.value(`document.querySelector("#list").open = true`);
  for (const t of HOURS) {
    const seen = await page.value(`(async () => {
      const slider = document.querySelector("#time"), find = document.querySelector("#find"), canvas = document.querySelector("#canvas");
      slider.value = ${t}; slider.oninput();
      document.querySelector("#list").ontoggle();
      await new Promise((ok) => setTimeout(ok, 300));
      const rows = Object.fromEntries([...document.querySelectorAll("#list tbody tr")].map((r) => [r.cells[0].textContent, r.cells[1].textContent]));
      const pixels = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height).data;
      return ${JSON.stringify(places)}.map((p) => {
        const x = Math.floor((p.lon - ${west}) / ${east - west} * canvas.width), y = Math.floor((${north} - p.lat) / ${north - south} * canvas.height);
        const k = (y * canvas.width + x) * 4;
        find.value = p.name; find.onchange();
        return { name: p.name, row: rows[p.name], panel: document.querySelector("#place").textContent,
          rgb: x >= 0 && y >= 0 && x < canvas.width && y < canvas.height ? [pixels[k], pixels[k + 1], pixels[k + 2]] : null };
      });
    })()`);
    for (const { name, row, panel, rgb } of seen) {
      if (!rgb || row === undefined) { failures.add(`${lang}: ${name} is not on the map or not in the list`); continue; }
      const [r, g, b] = rgb;
      const hatched = Math.abs(r - g) <= 1 && Math.abs(g - b) <= 1 && r >= 0x58 && r <= 0xb4;
      const figure = /\d/.test(row);
      const at = `${lang}, hour ${t}, ${name}`;
      if (hatched === figure) failures.add(`${at}: the map is ${hatched ? "hatched" : `rgb(${rgb})`} and the list says "${row}"`);
      // The panel is of one of the points of that name; where the list is silent, so is it.
      if (!figure && (/µg/.test(panel) || (row === SAID[lang].unknown && !panel.includes(SAID[lang].here))))
        failures.add(`${at}: the list says "${row}" and the panel "${panel}"`);
      if (figure && !/µg/.test(panel)) failures.add(`${at}: the list says "${row}" and the panel has no figure`);
      // The colour is that of the figure, except under a station's own marker.
      const marked = stations.some((s) => Math.hypot((places.find((p) => p.name === name).lon - s.lon) * 111.32 * Math.cos((s.lat * Math.PI) / 180), (places.find((p) => p.name === name).lat - s.lat) * 111.2) < 0.65);
      const want = figure && !marked ? fill(Number(row.match(/\d+/)[0])).match(/\d+/g).map(Number) : null;
      if (want && want.some((v, i) => Math.abs(v - rgb[i]) > 3)) failures.add(`${at}: says "${row}" and is painted rgb(${rgb}), not rgb(${want})`);
    }
  }
  await page.close();
}
console.log(failures.size ? `map and words FAILED\n${[...failures].slice(0, 20).join("\n")}\n(${failures.size} in all)`
  : `map and words agree on ${places.length} neighbourhood points, ${HOURS.length} hours, es and en`);
process.exit(failures.size ? 1 : 0);
