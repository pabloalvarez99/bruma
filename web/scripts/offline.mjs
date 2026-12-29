// Loads the built page once, stops the server, reloads, and checks it still works.
// node scripts/offline.mjs   (after `npm run build`)
import { open, sleep } from "./browser.mjs";

const page = await open();
await page.send("Page.enable");
await page.send("Page.navigate", { url: page.url });
await page.until(`!!document.querySelector(".open span")`);
await page.value("navigator.serviceWorker.ready.then(() => 1)");
await sleep(1500);
await page.offline();
await page.send("Page.reload");
await sleep(2000);
const hours = await page.value(`document.querySelector(".open span")?.textContent`);
await page.close();
console.log(hours ? `offline reload works: ${hours}` : "offline reload FAILED");
process.exit(hours ? 0 : 1);
