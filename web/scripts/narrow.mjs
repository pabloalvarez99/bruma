// A 320 px phone with text at 200 %: in every state, nothing may make the page scroll sideways.
// node scripts/narrow.mjs   (after `npm run build`)
import { open, sleep } from "./browser.mjs";

const STATES = [
  ["on load", ""],
  ["playing", `document.querySelector("#play").click()`],
  ["'how' open", `document.querySelector("#about").open = true`],
  ["list open", `document.querySelector("#list").open = true`],
];
// A phone's own font may be narrow enough to hide an overflow that another reader gets.
async function widen(page) {
  const alphabet = await page.value(`(() => {
    const style = document.createElement("style");
    style.textContent = '* { font-family: "DejaVu Sans", Verdana, monospace !important }';
    document.head.append(style);
    const probe = document.body.appendChild(document.createElement("span"));
    probe.style.cssText = "position:absolute;white-space:nowrap;font-size:100px";
    probe.textContent = "abcdefghijklmnopqrstuvwxyz";
    const width = probe.offsetWidth;
    probe.remove();
    return width;
  })()`);
  // Without a wide font the run would prove nothing.
  if (alphabet < 1400) failures.push(`no wide font here: the alphabet is ${alphabet} px at 100 px`);
}
const failures = [];
for (const lang of ["es-CL", "en-US"]) {
  const page = await open({ lang });
  await page.send("Page.enable");
  await page.send("Page.setFontSizes", { fontSizes: { standard: 32 } });
  await page.send("Emulation.setDeviceMetricsOverride", { width: 320, height: 800, deviceScaleFactor: 1, mobile: false });
  await page.send("Page.navigate", { url: page.url });
  await page.until(`!!document.querySelector(".open span")?.textContent`);
  await widen(page);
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
    await widen(page);
    await sleep(500);
    const [wide, screen] = await page.value(`[document.documentElement.scrollWidth, document.documentElement.clientWidth]`);
    if (wide > screen + 1) failures.push(`${lang}, ${other}: ${wide} px in ${screen}`);
  }
  await page.close();
}
console.log(failures.length ? `narrow phone FAILED\n${failures.join("\n")}` : "narrow phone: no sideways scroll in any state");
process.exit(failures.length ? 1 : 0);
