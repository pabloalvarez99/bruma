import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { TEXT } from "../src/i18n.ts";
import { SEASON } from "../src/season.ts";

// On a weak signal the script takes a long time, or never arrives: what to do
// tonight is in the page itself, in the same words the script writes.
// As vite.config.ts fills it in.
const html = readFileSync(new URL("../index.html", import.meta.url), "utf8")
  .replaceAll("{{season-url}}", SEASON.source);

test("the steps and the answer for tonight are readable before the script arrives", () => {
  const { officialTitle, urgent, sources, official, quote, ill, answer, season, today, fire, guide, lead, wild } = TEXT.es;
  for (const words of [officialTitle, urgent, sources, official, quote, ill, answer, season, today, fire, guide, lead, wild])
    assert.ok(html.includes(`>${words}</`), words);
});

// Without the script nobody can say whether the dates have been read since, so the page as served states none.
test("the dates and their source are written in one place only", () => {
  const source = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.ok(source.includes('href="{{season-url}}"'));
  assert.doesNotMatch(source, /abril|septiembre|airearaucania/);
});

// Words that protect life: exactly the line drawn from the two official pages, and a number that can be tapped.
test("what to do when it is hard to breathe is in the page as served, with its number", () => {
  const li = html.match(/<li id="urgent">(.*?)<\/li>/)![1]!;
  assert.equal(li.replace(/<[^>]+>/g, ""), "Si hay ahogo o cuesta respirar, ve a un servicio de urgencia; ante una emergencia vital llama al 131 (SAMU).");
  assert.match(li, /<a href="tel:131">131 \(SAMU\)<\/a>/);
});
