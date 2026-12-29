import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const read = (name: string) => readFileSync(new URL(`../${name}`, import.meta.url), "utf8");

test("the printed sheet quotes only what the smoke guide quotes", () => {
  const quotes = read("hoja.html").match(/«[^»]+»/g)!.filter((q) => q !== "«Imprimir»");
  const guide = read("humo.html");
  assert.ok(quotes.length >= 7);
  for (const quote of quotes) assert.ok(guide.includes(quote), quote);
});
