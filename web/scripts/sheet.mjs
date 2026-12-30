// The printable pages (wood smoke; wildfire A, leaving, on two; wildfire B on two) each fit, with 8 % of its height to spare, since the
// font at home may be wider: on the two papers used in Chile and on A4. Its title and main steps can be read from a metre away (22 pt or more).
// Any page may be pinned up alone: one that quotes says whose the words are and of what date.
// node scripts/sheet.mjs   (after `npm run build`)
import { writeFileSync } from "node:fs";
import { open } from "./browser.mjs";
import { pageTexts } from "./pdftext.mjs";

const page = await open();
await page.send("Page.enable");
await page.send("Page.navigate", { url: page.url + "hoja.html" });
await page.until(`document.readyState === "complete" && !!document.querySelector("footer")`);
const wrong = [];
// Measured with a wide font, as narrow.mjs does: the one at home may be.
await page.value(`document.head.insertAdjacentHTML("beforeend", '<style>body { font-family: "DejaVu Sans", Verdana, monospace !important }</style>')`);
await page.send("Emulation.setEmulatedMedia", { media: "print" });
// A CSS point is 4/3 of a CSS pixel.
const small = await page.value(`[...document.querySelectorAll("h1, .steps li, .call")]
  .filter((e) => parseFloat(getComputedStyle(e).fontSize) < 22 * 4 / 3 - 0.1).length`);
const big = await page.value(`document.querySelectorAll("h1, .steps li, .call").length`);
if (small !== 0 || !(big >= 6)) wrong.push(`${small} of ${big} main lines under 22 pt`);
const leave = "sal ya si te lo piden", call = "131 (SAMU)", breathing = "concurre a un servicio de urgencias";
const firstSides = [
  ["wood", [leave, call, "Monóxido: vale para cualquier fuego adentro", "salgan todos al aire libre y llamen al 131", "No se queden a apagar ni a ventilar", "digan que hay alguien adentro", "Nunca cierre completamente el tiraje", "uso de mascarillas en adultos mayores"]],
  ["A", ["Sal ya si te lo piden", "Humo denso y bajo", "Baja visibilidad", "cenizas, brasas o pavesas", "Pavesas: Corresponden", "Viento fuerte", "También basta con que te ardan los ojos o la garganta, o con ver cenizas, brasas o pavesas en el aire", "pide ayuda ya a los vecinos", "Si el camino tiene humo", "Basta con que sea denso", "llama al 131 de inmediato, desde un lugar seguro", "Fuego visible", "Nuevos focos", "131 (SAMU)", breathing]],
  // B in this order: leaving comes before shutting oneself in.
  ["B", [leave, "Si el camino tiene humo", "pide ayuda ya a los vecinos", call, breathing, "Vete a donde no haya humo si puedes llegar sin pasar por más humo", "quédate adentro"]]
];
// The second sides get pinned up alone too.
const secondSides = [
  ["A", ["Dirígete a los lugares", "El paño no protege del humo a un niño", "Tampoco por una mascota", "Si no hay salida", "dolor de pecho", "llama al 131 de inmediato, desde un lugar seguro", breathing, "Los signos graves mandan", "acuda al centro asistencial más cercano"]],
  // Leaving and the 131 before masks.
  ["B", [leave, "Si el camino tiene humo", "pide ayuda ya a los vecinos", call, "dolor de pecho", "usa mascarillas N95"]]
];
// The margins of sheet.css, in inches, do not count as room to spare.
const margins = 16 / 25.4;
for (const [name, paperWidth, paperHeight] of [["carta", 8.5, 11], ["oficio", 8.5, 12.99], ["A4", 8.27, 11.69]]) {
  const shorter = paperHeight - 0.08 * (paperHeight - margins);
  const { data } = await page.send("Page.printToPDF", { paperWidth, paperHeight: shorter, preferCSSPageSize: false });
  const pdf = Buffer.from(data, "base64");
  if (process.env.KEEP) writeFileSync(`${process.env.KEEP}/hoja-${name}.pdf`, pdf);
  const pages = pdf.toString("latin1").match(/\/Type\s*\/Page\b/g)?.length;
  // A page that spills over shows as one more.
  if (pages !== 6) wrong.push(`${name}: ${pages} pages`);
  const texts = pageTexts(pdf);
  // Read wrong, every page would pass for having nothing to source.
  if (texts.length !== pages || !texts.some((t) => t.includes("Humodensoybajo")) || texts.some((t) => t.includes("\uFFFD")))
    wrong.push(`${name}: the words of the PDF cannot be read`);
  // Someone may pin up only the first side of a sheet: what protects most is on it.
  const flat = (words) => words.replace(/\s+/g, "");
  firstSides.forEach(([sheet, list], n) => {
    let from = 0;
    for (const words of list) {
      const at = (texts[2 * n] ?? "").indexOf(flat(words), from);
      if (at < 0) wrong.push(`${name}, first side of ${sheet}: ${words} is missing or out of order`);
      else if (sheet === "B") from = at;
    }
  });
  secondSides.forEach(([sheet, list], n) => {
    let from = 0;
    for (const words of list) {
      const at = (texts[2 * n + 3] ?? "").indexOf(flat(words), from);
      if (at < 0) wrong.push(`${name}, second side of ${sheet}: ${words} is missing or out of order`);
      else from = at;
    }
  });
  for (const [i, text] of texts.entries()) {
    // The wood sheet has no room for its sources on its first side: they are on the second.
    if (i === 0 || !text.includes("«")) continue;
    if (!/Fuentes?[:,]/.test(text) || !/\d{1,2}de[a-z]+de20\d\d/.test(text)) wrong.push(`${name}, page ${i + 1}: quotes with no source and date`);
    // The signs are SENAPRED's: their page says which page of theirs, and of when.
    if (text.includes("Humodensoybajo") && !text.includes("senapred.cl/evacuacion-ante-incendios-forestales,modificadael23dediciembrede2026"))
      wrong.push(`${name}, page ${i + 1}: the signs with no SENAPRED page and date`);
  }
}
await page.close();
console.log(wrong.length ? `printed sheet FAILED: ${wrong.join(", ")}` : "printed sheets: wood smoke on two, wildfire A and B on two each, each with 8 % to spare on carta, oficio and A4, main steps at 22 pt or more");
process.exit(wrong.length ? 1 : 0);
