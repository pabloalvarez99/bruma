// Every text in safety.json must be on screen, in both languages, on a phone and
// a desktop, and no lower than what it warns about.
// node scripts/safety.mjs   (after `npm run build`)
import { readFileSync } from "node:fs";
import { open, sleep } from "./browser.mjs";

const { texts } = JSON.parse(readFileSync(new URL("safety.json", import.meta.url), "utf8"));
const SCREENS = { phone: [360, 740, true], desktop: [1280, 800, false] };
// What has to be done before the text is due.
const STATES = {
  wind: `document.querySelector("#mode").click()`,
  swap: `document.querySelector("#swap").click()`,
  list: `document.querySelector("#list").open = true`,
  place: `(() => { const f = document.querySelector("#find"); f.value = document.querySelector("#names option").value; f.onchange(); })()`,
};

const look = ({ es, en, over, href }, lang) => `(() => {
  const want = ${JSON.stringify(lang === "es" ? es : en)}, href = ${JSON.stringify(href ?? null)};
  const seen = (e) => e.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && e.getBoundingClientRect().height > 4;
  const holds = [...document.querySelectorAll("body *")].filter((e) => !["SCRIPT", "STYLE"].includes(e.tagName)
    && e.textContent.replace(/\\s+/g, " ").includes(want) && (!href || e.getAttribute("href") === href));
  const said = holds.filter((e) => !holds.some((other) => other !== e && e.contains(other))).filter(seen);
  if (!said.length) return "is missing or hidden";
  const target = document.querySelector(${JSON.stringify(over)});
  if (!target) return "has nothing to be compared with: " + ${JSON.stringify(over)};
  const top = Math.min(...said.map((e) => e.getBoundingClientRect().top));
  return top <= target.getBoundingClientRect().top + 1 ? "" : "sits below what it warns about";
})()`;

const failures = new Set();
// Deleting a line from the list must not pass quietly either.
for (const [kind, least] of Object.entries({ example: 3, unvalidated: 3, limit: 5, authority: 5, "carbon-monoxide": 2 }))
  if (texts.filter((t) => t.kind === kind).length < least) failures.add(`safety.json lost a text of kind ${kind}`);

for (const lang of ["es", "en"]) {
  const page = await open({ lang: lang === "es" ? "es-CL" : "en-US" });
  await page.send("Page.enable");
  for (const [screen, [width, height, mobile]] of Object.entries(SCREENS)) {
    await page.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile });
    const groups = Map.groupBy(texts, (t) => `${t.page}|${t.state ?? ""}`);
    for (const [key, group] of groups) {
      const [path, state] = key.split("|");
      await page.send("Page.navigate", { url: page.url + path });
      await page.until(path ? `!!document.querySelector("#guide h1")?.textContent` : `!!document.querySelector("#map.loaded")`);
      if (state) await page.value(STATES[state]);
      await sleep(700);
      for (const text of group) {
        const wrong = await page.value(look(text, lang));
        if (wrong !== "") failures.add(`${lang}, ${screen}, ${path || "index"}: "${text[lang]}" ${wrong ?? "could not be checked"}`);
      }
    }
  }
  // The language chosen stays, on this phone only.
  await page.send("Page.navigate", { url: page.url });
  await page.until(`!!document.querySelector("#map.loaded")`);
  await page.value(`document.querySelector("#lang").click()`);
  await page.send("Page.reload");
  await sleep(1000);
  await page.until(`!!document.querySelector("#map.loaded")`);
  const kept = await page.value(`document.documentElement.lang.slice(0, 2)`);
  if (kept === lang) failures.add(`${lang}: the chosen language is forgotten on reload`);
  await page.close();
}
console.log(failures.size ? [...failures].join("\n") : `${texts.length} protective texts: seen in es and en, phone and desktop, above what they warn about`);
process.exit(failures.size ? 1 : 0);
