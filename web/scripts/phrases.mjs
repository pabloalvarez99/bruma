// The sentences of phrases.json, letter for letter, in what a reader sees on the built page.
// Also: in a wildfire, what sends people out stands above what tells them to stay in.
// node scripts/phrases.mjs   (after `npm run build`)
import { readFileSync } from "node:fs";
import { open, sleep } from "./browser.mjs";

const phrases = JSON.parse(readFileSync(new URL("phrases.json", import.meta.url), "utf8"));
const wrong = [];
// An empty or shortened list must not pass quietly.
for (const key of ["B1", "B5", "B6", "B15", "B16", "B17"])
  if (!(phrases[key]?.text && phrases[key].at?.length)) wrong.push(`${key}: missing from phrases.json`);

const page = await open();
await page.send("Page.enable");
let places = 0;
for (const [key, { text, at, without }] of Object.entries(phrases)) {
  for (const [path, where] of at ?? []) {
    places++;
    await page.send("Page.navigate", { url: page.url + path });
    await page.until(path ? `document.readyState === "complete"` : `!!document.querySelector("#map.loaded")`);
    await sleep(200);
    // A telephone that the sentence does not name is taken out, with the space before it.
    const seen = await page.value(`(() => {
      for (const extra of ${JSON.stringify(without ?? null)} ? document.querySelectorAll(${JSON.stringify(without ?? "*")}) : []) {
        if (extra.previousSibling?.nodeType === 3) extra.previousSibling.textContent = extra.previousSibling.textContent.trimEnd();
        extra.remove();
      }
      const e = document.querySelector(${JSON.stringify(where)});
      return e?.checkVisibility({ visibilityProperty: true, opacityProperty: true }) ? e.innerText.replace(/\\s+/g, " ") : "";
    })()`);
    if (!seen.includes(text)) wrong.push(`${key}: not as written at ${path || "index"} ${where}`);
  }
}
await page.send("Page.navigate", { url: page.url + "humo.html" });
await page.until(`document.readyState === "complete"`);
if (!await page.value(`(() => {
  const stay = document.querySelector("#fire").getBoundingClientRect().top;
  const out = [...document.querySelectorAll("#incendio ~ .alert")];
  return out.length === 4 && out.every((e) => e.getBoundingClientRect().bottom <= stay);
})()`)) wrong.push("humo.html: the lines about leaving do not stand above the advice to stay in");
await page.close();
console.log(wrong.length ? `phrases FAILED\n${wrong.join("\n")}` : `phrases: ${Object.keys(phrases).length} sentences, as written in ${places} places`);
process.exit(wrong.length ? 1 : 0);
