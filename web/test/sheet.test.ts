import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const read = (name: string) => readFileSync(new URL(`../${name}`, import.meta.url), "utf8");

test("the printed sheet quotes only what the smoke guide quotes", () => {
  const quotes = read("hoja.html").match(/«[^»]+»/g)!.filter((q) => q !== "«Imprimir»");
  // As read, not as marked up: a number inside a quote may be a link.
  const guide = read("humo.html").replace(/<[^>]+>/g, "");
  assert.ok(quotes.length >= 7);
  // A whole sentence of a quote may stand alone in the sheet, never an altered one.
  for (const quote of quotes) assert.ok(guide.includes(quote.slice(1, -1).replace(/<[^>]+>/g, "")), quote);
});
