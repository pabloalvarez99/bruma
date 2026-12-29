// With the browser's storage blocked, the page does everything but remember.
// node scripts/blocked.mjs   (after `npm run build`)
import { open, sleep } from "./browser.mjs";

const page = await open({ blocked: true });
await page.send("Page.enable");
await page.send("Runtime.enable");
const wrong = [];
page.events.addEventListener("Runtime.exceptionThrown", (e) => wrong.push(e.detail.exceptionDetails.exception?.description?.split("\n")[0]));
const go = async (path, ready) => {
  await page.send("Page.navigate", { url: page.url + path });
  await page.until(ready, 10000).catch(() => wrong.push(`${path || "index"} never got ready`));
};

await go("", `!!document.querySelector("#map.loaded")`);
// The test is worth nothing if the storage is not really blocked.
if (!(await page.value(`(() => { try { localStorage.length; return false; } catch { return true; } })()`)))
  wrong.push("the storage was not blocked");
await page.value(`document.querySelector("#lang").click()`);
if ((await page.value(`document.documentElement.lang`)) !== "en") wrong.push("the language button does nothing");
await page.value(`(() => { const f = document.querySelector("#find"); f.value = document.querySelector("#names option").value; f.onchange(); })()`);
await sleep(300);
if (!(await page.value(`document.querySelector("#place").textContent.trim().length > 0`))) wrong.push("a chosen neighbourhood shows nothing");
await go("confianza.html", `!!document.querySelector("#verdict")?.textContent`);
await page.close();
console.log(wrong.length ? `storage blocked FAILED\n${wrong.join("\n")}` : "storage blocked: map, language, neighbourhood and results all work");
process.exit(wrong.length ? 1 : 0);
