// Loads the built page once, stops the server, reloads, and checks it still works.
// node scripts/offline.mjs   (after `npm run build`)
import { open, sleep } from "./browser.mjs";

const page = await open();
await page.send("Page.enable");
await page.send("Page.navigate", { url: page.url });
await page.until(`!!document.querySelector(".open span")?.textContent`);
await page.value("navigator.serviceWorker.ready.then(() => 1)");
await sleep(1500);
await page.offline();
await page.send("Page.reload");
await sleep(2000);
const hours = await page.value(`document.querySelector(".open span")?.textContent`);
// ODbL: the credit for the neighbourhood names must be readable without opening anything.
const credit = await page.value(`(() => { const a = document.querySelector('#credit a'); return !!a && a.checkVisibility() && a.href.includes("openstreetmap.org/copyright"); })()`);
// A bookmark may name the file: it has to open without a network too.
await page.send("Page.navigate", { url: page.url + "index.html" });
await sleep(2000);
const named = await page.value(`document.querySelector(".open span")?.textContent`);
await page.close();
if (!named) { console.log("offline index.html FAILED"); process.exit(1); }
if (!credit) { console.log("OpenStreetMap credit NOT visible"); process.exit(1); }
console.log(hours ? `offline reload works: ${hours}` : "offline reload FAILED");
process.exit(hours ? 0 : 1);
