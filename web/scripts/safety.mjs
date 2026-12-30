// Every text in safety.json must be on screen, in both languages, on a phone and
// a desktop, and no lower than what it warns about.
// node scripts/safety.mjs   (after `npm run build`)
import { readdirSync, readFileSync } from "node:fs";
import { open, sleep } from "./browser.mjs";

const { texts, reading, confine } = JSON.parse(readFileSync(new URL("safety.json", import.meta.url), "utf8"));
const SCREENS = { phone: [360, 740, true], desktop: [1280, 800, false] };
// What has to be done before the text is due.
const STATES = {
  list: `document.querySelector("#list").open = true`,
  place: `(() => { const f = document.querySelector("#find"); f.value = document.querySelector("#names option").value; f.onchange(); })()`,
};

const look = ({ es, en, over: spanish, overEn, href: spanishHref, hrefEn }, lang) => {
  const href = lang === "en" ? hrefEn ?? spanishHref : spanishHref;
  const over = lang === "en" ? overEn ?? spanish : spanish;
  return `(() => {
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
};

// docs/current-reading-rule.md: whatever shows a reading of the present moment is marked
// data-reading, and says in that same block that it tells nothing about the coming night.
const bare = (lang) => `[...document.querySelectorAll("[data-reading]")]
  .filter((e) => e.checkVisibility() && !e.innerText.toLowerCase().includes(${JSON.stringify(reading[lang])}))
  .map((e) => e.innerText.slice(0, 60))`;
// The rule is tried on a made-up reading, without the sentence and with it: it must tell them apart.
const probe = (words) => `document.body.insertAdjacentHTML("beforeend", ${JSON.stringify(`<p data-reading id="probe">99 µg/m³ ${words}</p>`)})`;

// Told to shut oneself in, somebody may stay when they have to leave: on every page the
// line about leaving comes first. Returns the advice that has none before it.
const shutIn = `(() => {
  const said = document.body.innerText.replace(/\\s+/g, " ");
  const all = ${JSON.stringify(confine.except)}.reduce((left, line) => left.replaceAll(line, ""), said);
  const at = all.search(new RegExp(${JSON.stringify(confine.pattern)}, "i"));
  const first = (lines) => Math.min(...lines.map((line) => all.indexOf(line)).filter((i) => i >= 0));
  return at < 0 || (first(${JSON.stringify(confine.leave)}) < at && first(${JSON.stringify(confine.after)}) < at) ? "" : all.slice(at, at + 60);
})()`;
const PAGES = readdirSync(new URL("..", import.meta.url)).filter((file) => file.endsWith(".html")).map((file) => file === "index.html" ? "" : file);

const failures = new Set();
// Deleting a line from the list must not pass quietly either.
for (const [kind, least] of Object.entries({ example: 5, unvalidated: 2, limit: 6, authority: 9, "carbon-monoxide": 5, leave: 50 }))
  if (texts.filter((t) => t.kind === kind).length < least) failures.add(`safety.json lost a text of kind ${kind}`);

for (const lang of ["es", "en"]) {
  const page = await open({ lang: lang === "es" ? "es-CL" : "en-US" });
  await page.send("Page.enable");
  // Scripts broken on purpose: if one passes, nothing below can be believed.
  const broken = `document.querySelector("#no-such").textContent`;
  for (const [how, asked] of [["value", () => page.value(broken)], ["promise", () => page.value(`Promise.reject(new Error("on purpose"))`)], ["until", () => page.until(broken, 500)]])
    if (await asked().then(() => true, () => false)) failures.add(`${how}: a script that fails in the page passed`);
  for (const [screen, [width, height, mobile]] of Object.entries(SCREENS)) {
    await page.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile });
    const groups = Map.groupBy(texts, (t) => `${t.page}|${t.state ?? ""}`);
    for (const [key, group] of groups) {
      const [path, state] = key.split("|");
      await page.send("Page.navigate", { url: page.url + path });
      await page.until(path ? `!!document.querySelector("h1")?.textContent` : `!!document.querySelector("#map.loaded")`);
      if (state) await page.value(STATES[state]);
      await sleep(700);
      for (const figure of await page.value(bare(lang))) failures.add(`${lang}, ${screen}, ${path || "index"}: a reading without "${reading[lang]}": ${figure}`);
      const already = (await page.value(bare(lang))).length;
      for (const [words, found] of [["", 1], [reading[lang], 0]]) {
        await page.value(probe(words));
        if ((await page.value(bare(lang))).length - already !== found) failures.add(`${lang}: the current-reading rule does not work`);
        await page.value(`document.querySelector("#probe").remove()`);
      }
      for (const text of group) {
        const wrong = await page.value(look(text, lang));
        if (wrong !== "") failures.add(`${lang}, ${screen}, ${path || "index"}: "${text[lang]}" ${wrong ?? "could not be checked"}`);
      }
    }
  }
  for (const path of PAGES) {
    await page.send("Page.navigate", { url: page.url + path });
    await page.until(path ? `!!document.querySelector("h1")?.textContent` : `!!document.querySelector("#map.loaded")`);
    await sleep(700);
    for (const state of path ? [null] : [null, ...Object.values(STATES)]) {
      if (state) await page.value(state);
      const found = await page.value(shutIn);
      if (found !== "") failures.add(`${lang}, ${path || "index"}: advice to shut oneself in with no line about leaving before it: ${found}`);
    }
    // Tried on advice worded otherwise, put above everything: it must be noticed.
    for (const made of ["Quédate en tu casa.", "Cierre bien las ventanas.", "Stay indoors."]) {
      await page.value(`document.body.insertAdjacentHTML("afterbegin", ${JSON.stringify(`<p id="probe">${made}</p>`)})`);
      if ((await page.value(shutIn)) === "") failures.add(`${lang}, ${path || "index"}: the leaving rule does not notice "${made}"`);
      await page.value(`document.querySelector("#probe").remove()`);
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
