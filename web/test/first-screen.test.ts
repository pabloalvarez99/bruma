import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { TEXT } from "../src/i18n.ts";

// On a weak signal the script takes a long time, or never arrives: what to do
// tonight is in the page itself, in the same words the script writes.
const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");

test("the steps and the answer for tonight are readable before the script arrives", () => {
  const { officialTitle, official, quote, ill, answer, season, today, fire, guide, lead } = TEXT.es;
  for (const words of [officialTitle, official, quote, ill, answer, season, today, fire, guide, lead])
    assert.ok(html.includes(`>${words}</`), words);
});
