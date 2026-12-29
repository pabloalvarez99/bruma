// A 320 px phone with text at 200 %: in every state, nothing may make the page scroll sideways.
// node scripts/narrow.mjs   (after `npm run build`)
import { open, sleep } from "./browser.mjs";

const STATES = [
  ["on load", ""],
  ["playing", `document.querySelector("#play").click()`],
  ["moving the wind", `document.querySelector("#mode").click()`],
  ["what if", `document.querySelector("#swap").click()`],
  ["'how' open", `document.querySelector("#about").open = true`],
  ["list open", `document.querySelector("#list").open = true`],
];
const failures = [];
for (const lang of ["es-CL", "en-US"]) {
  const page = await open({ lang });
  await page.send("Page.enable");
  await page.send("Page.setFontSizes", { fontSizes: { standard: 32 } });
  await page.send("Emulation.setDeviceMetricsOverride", { width: 320, height: 800, deviceScaleFactor: 1, mobile: false });
  await page.send("Page.navigate", { url: page.url });
  await page.until(`!!document.querySelector(".open span")?.textContent`);
  for (const [state, act] of STATES) {
    if (act) await page.value(act);
    await sleep(700);
    const [wide, screen] = await page.value(`[document.documentElement.scrollWidth, document.documentElement.clientWidth]`);
    // Chromium rounds a range input up by a pixel.
    if (wide > screen + 1) failures.push(`${lang}, ${state}: ${wide} px in ${screen}`);
  }
  for (const other of ["humo.html", "confianza.html", "hoja.html"]) {
    await page.send("Page.navigate", { url: page.url + other });
    await page.until(`!!document.querySelector("h1")?.textContent`);
    await sleep(500);
    const [wide, screen] = await page.value(`[document.documentElement.scrollWidth, document.documentElement.clientWidth]`);
    if (wide > screen + 1) failures.push(`${lang}, ${other}: ${wide} px in ${screen}`);
  }
  await page.close();
}
console.log(failures.length ? `narrow phone FAILED\n${failures.join("\n")}` : "narrow phone: no sideways scroll in any state");
process.exit(failures.length ? 1 : 0);
