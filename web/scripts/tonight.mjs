// What to do tonight: on the first screen of a phone, the first thing a screen
// reader meets after the name, and still first with text at 200 %.
// Also: the unpublished neighbourhood lines are not in this build.
// node scripts/tonight.mjs   (after `npm run build`)
import { readdirSync, readFileSync } from "node:fs";
import { open, sleep } from "./browser.mjs";

const HEADING = { es: "Qué hacer esta noche", en: "What to do tonight" };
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
    // All three steps at normal size; with large text, at least the first.
    const [bottom, screen] = await page.value(`[document.querySelector("#official li:nth-child(${font === 16 ? 3 : 1})").getBoundingClientRect().bottom, innerHeight]`);
    if (!(bottom <= screen)) failures.push(`${lang}, ${zoom}: the steps end at ${Math.round(bottom)} px of ${screen}`);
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
for (const file of readdirSync("dist/assets"))
  if (/no hay estación|no station in this/.test(readFileSync(`dist/assets/${file}`, "utf8")))
    failures.push(`${file} carries the unpublished neighbourhood lines`);
console.log(failures.length ? `tonight FAILED\n${failures.join("\n")}` : "tonight: three steps on the first screen, read first, also at 200 %");
process.exit(failures.length ? 1 : 0);
