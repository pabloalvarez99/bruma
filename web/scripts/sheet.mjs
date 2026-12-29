// The printable sheet fits one page, on the paper used in Chile and on A4, and
// its title and main steps can be read from a metre away (22 pt or more).
// node scripts/sheet.mjs   (after `npm run build`)
import { writeFileSync } from "node:fs";
import { open } from "./browser.mjs";

const page = await open();
await page.send("Page.enable");
await page.send("Page.navigate", { url: page.url + "hoja.html" });
await page.until(`document.readyState === "complete" && !!document.querySelector("footer")`);
const wrong = [];
await page.send("Emulation.setEmulatedMedia", { media: "print" });
// A CSS point is 4/3 of a CSS pixel.
const small = await page.value(`[...document.querySelectorAll("h1, .steps li, .call")]
  .filter((e) => parseFloat(getComputedStyle(e).fontSize) < 22 * 4 / 3 - 0.1).length`);
const big = await page.value(`document.querySelectorAll("h1, .steps li, .call").length`);
if (small !== 0 || !(big >= 6)) wrong.push(`${small} of ${big} main lines under 22 pt`);
for (const [name, paperWidth, paperHeight] of [["carta", 8.5, 11], ["A4", 8.27, 11.69]]) {
  const { data } = await page.send("Page.printToPDF", { paperWidth, paperHeight, preferCSSPageSize: false });
  const pdf = Buffer.from(data, "base64");
  if (process.env.KEEP) writeFileSync(`${process.env.KEEP}/hoja-${name}.pdf`, pdf);
  const pages = pdf.toString("latin1").match(/\/Type\s*\/Page\b/g)?.length;
  if (pages !== 1) wrong.push(`${name}: ${pages} pages`);
}
await page.close();
console.log(wrong.length ? `printed sheet FAILED: ${wrong.join(", ")}` : "printed sheet: one page on carta and A4, main steps at 22 pt or more");
process.exit(wrong.length ? 1 : 0);
