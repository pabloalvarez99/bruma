import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { NOT_BETTER, TEXT } from "../src/i18n.ts";
import { SEASON } from "../src/season.ts";

// On a weak signal the script takes a long time, or never arrives: what to do
// tonight is in the page itself, in the same words the script writes.
// As vite.config.ts fills it in.
const html = readFileSync(new URL("../index.html", import.meta.url), "utf8")
  .replaceAll("{{season-url}}", SEASON.source);

test("the steps and the answer for tonight are readable before the script arrives", () => {
  const { officialTitle, official, quote, ill, answer, season, today, fire, guide, lead, wild, sos, evac } = TEXT.es;
  for (const words of [officialTitle, official, quote, ill, answer, season, today, fire, guide, lead, wild, sos, evac])
    assert.ok(html.includes(`>${words}</`), words);
});

// Without the script nobody can say whether the dates have been read since, so the page as served states none.
test("the dates and their source are written in one place only", () => {
  const source = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.ok(source.includes('href="{{season-url}}"'));
  assert.doesNotMatch(source, /abril|septiembre|airearaucania/);
});

test("the map is said once to be no ground for an evacuation, before the steps, with the guide beside it", () => {
  assert.equal(html.split("decidir una evacuación").length - 1, 1);
  const line = html.split("\n").find((l) => l.includes('class="evac"'))!;
  for (const words of [`href="humo.html#incendio">${TEXT.es.wild}<`, TEXT.es.evac, 'href="tel:131"'])
    assert.ok(line.includes(words), words);
  assert.equal(TEXT.en.sos, "Life-threatening emergency: ambulance (SAMU)");
});

test("without the script both pages still say that the model is not to be decided by", () => {
  const read = (name: string) => readFileSync(new URL(`../${name}`, import.meta.url), "utf8");
  for (const name of ["index.html", "confianza.html"]) {
    const line = read(name).match(/<p id="lost"([^>]*)>([\s\S]*?)<\/p>/)!;
    assert.doesNotMatch(line[1]!, /hidden/, name);
    assert.ok(line[2]!.includes(NOT_BETTER.es), name);
  }
  assert.doesNotMatch(read("confianza.html"), /<a [^>]*><\/a>/);
});
