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
  const { officialTitle, official, quote, ill, answer, season, today, fire, guide, lead, wild, evac, evacMap } = TEXT.es;
  for (const words of [officialTitle, official, quote, ill, answer, season, today, fire, guide, lead, wild, evac, evacMap])
    assert.ok(html.includes(`>${words}</`), words);
});

// Without the script nobody can say whether the dates have been read since, so the page as served states none.
test("the dates and their source are written in one place only", () => {
  const source = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.ok(source.includes('href="{{season-url}}"'));
  assert.doesNotMatch(source, /abril|septiembre|airearaucania/);
});

test("the map is said to be no ground for an evacuation, before the steps and by the map, with the guide one tap away", () => {
  const link = `<a class="wild" href="humo.html#incendio">${TEXT.es.wild}</a>`;
  const before = (words: string, mark: string) => {
    const line = `>${words}</strong> ${link}`;
    assert.ok(html.includes(line) && html.indexOf(line) < html.indexOf(mark), `${words} before ${mark}`);
  };
  before(TEXT.es.evac, "<ol>");
  before(TEXT.es.evacMap, "<canvas");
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
