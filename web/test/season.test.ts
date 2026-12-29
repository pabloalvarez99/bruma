import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { TEXT } from "../src/i18n.ts";
import { due, seasonWords, unreviewed } from "../src/season.ts";

test("a new season asks for a new reading, and the dates are said in words", () => {
  assert.equal(unreviewed(new Date("2027-03-31T12:00:00Z"), "2026-12-29"), false);
  assert.equal(unreviewed(new Date("2027-04-01T00:00:00Z"), "2026-12-29"), true);
  assert.equal(unreviewed(new Date("2027-04-01T00:00:00Z"), "2027-03-02"), false);
  assert.equal(seasonWords("es"), "del 1 de abril al 15 de septiembre");
  assert.equal(seasonWords("en"), "from 1 April to 15 September");
});

test("the sentence a current reading must carry is the one the checks look for", () => {
  const { reading } = JSON.parse(readFileSync(new URL("../scripts/safety.json", import.meta.url), "utf8"));
  assert.deepEqual({ es: TEXT.es.notTonight, en: TEXT.en.notTonight }, reading);
});

test("the reading is asked for a month before the page needs it", () => {
  assert.equal(due(new Date("2027-02-28T23:00:00Z"), "2026-12-29"), false);
  assert.equal(due(new Date("2027-03-01T00:00:00Z"), "2026-12-29"), true);
  assert.equal(due(new Date("2027-03-15T00:00:00Z"), "2027-03-02"), false);
});

test("the answer states the dates only in its dated form", () => {
  for (const [tx, words] of [[TEXT.es, seasonWords("es")], [TEXT.en, seasonWords("en")]] as const) {
    assert.ok(tx.answerDated.includes(words));
    assert.ok(!tx.answer.includes(words));
  }
});
