// The printable sheet fits one page, on the paper used in Chile and on A4.
// node scripts/sheet.mjs   (after `npm run build`)
import { writeFileSync } from "node:fs";
import { open } from "./browser.mjs";

const page = await open();
await page.send("Page.enable");
await page.send("Page.navigate", { url: page.url + "hoja.html" });
await page.until(`document.readyState === "complete" && !!document.querySelector("footer")`);
const wrong = [];
for (const [name, paperWidth, paperHeight] of [["carta", 8.5, 11], ["A4", 8.27, 11.69]]) {
  const { data } = await page.send("Page.printToPDF", { paperWidth, paperHeight, preferCSSPageSize: false });
  const pdf = Buffer.from(data, "base64");
  if (process.env.KEEP) writeFileSync(`${process.env.KEEP}/hoja-${name}.pdf`, pdf);
  const pages = pdf.toString("latin1").match(/\/Type\s*\/Page\b/g)?.length;
  if (pages !== 1) wrong.push(`${name}: ${pages} pages`);
}
await page.close();
console.log(wrong.length ? `the sheet does not fit: ${wrong.join(", ")}` : "printed sheet: one page on carta and A4");
process.exit(wrong.length ? 1 : 0);
