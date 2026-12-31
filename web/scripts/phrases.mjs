// The sentences of phrases.json, letter for letter, in what a reader sees on the built page.
// Also: in a wildfire, what sends people out stands above what tells them to stay in.
// node scripts/phrases.mjs   (after `npm run build`)
import { readFileSync } from "node:fs";
import { open, sleep } from "./browser.mjs";

const phrases = JSON.parse(readFileSync(new URL("phrases.json", import.meta.url), "utf8"));
const wrong = [];
// An empty or shortened list must not pass quietly.
for (const key of ["B1", "B1en", "B5", "B6", "B15", "B15en", "B15-smoke", "B15-embers", "B15-pet", "B15-help", "B15-help-guide", "B16", "B17", "B17-brazier",
  "unknown", "unknown-en", "far", "far-en", "co", "co-en", "co-differ", "co-differ-en", "co-sheet", "cloth-adult", "cloth-child", "cloth-en", "mask-adult", "mask-child", "mask-en", "note", "note-en"])
  if (!(phrases[key]?.text && phrases[key].at?.length)) wrong.push(`${key}: missing from phrases.json`);

const page = await open();
await page.send("Page.enable");
/** Opens a page of the site and waits for that one: the page before is also complete, and may say the same. */
const go = async (path) => {
  await page.value(`window.__old = true`);
  await page.send("Page.navigate", { url: page.url + path });
  await page.until(`!window.__old && location.pathname.endsWith(${JSON.stringify("/" + path)}) && ${path ? `document.readyState === "complete"` : `!!document.querySelector("#map.loaded")`}`);
};
let places = 0;
for (const [key, { text, at, without }] of Object.entries(phrases)) {
  for (const [path, where] of at ?? []) {
    places++;
    await go(path);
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
// The same sentence stands on several sides and sections: each one counts, so a letter changed in one is missed here.
for (const path of ["humo.html", "hoja.html"]) {
  await go(path);
  const said = await page.value(`document.body.innerText.replace(/\\s+/g, " ")`);
  for (const [key, { text, times }] of Object.entries(phrases)) {
    const found = said.split(text).length - 1;
    if (found !== (times?.[path] ?? 0)) wrong.push(`${key}: ${found} times on ${path}, not ${times?.[path] ?? 0}`);
  }
}
await go("humo.html");
if (!await page.value(`(() => {
  // The six notices under the title of the wildfire part: what sends people out first, staying in last.
  const out = [...document.querySelectorAll("#incendio ~ .alert")];
  if (out.length !== 6 || !out[5].innerText.includes("quédate adentro")) return false;
  const stay = out[5].getBoundingClientRect().top;
  return out.slice(0, 5).every((e) => e.getBoundingClientRect().bottom <= stay)
    && out[5].getBoundingClientRect().bottom <= document.querySelector("#fire").getBoundingClientRect().top;
})()`)) wrong.push("humo.html: the lines about leaving do not stand above the advice to stay in");
await page.close();
console.log(wrong.length ? `phrases FAILED\n${wrong.join("\n")}` : `phrases: ${Object.keys(phrases).length} sentences, as written in ${places} places`);
process.exit(wrong.length ? 1 : 0);
