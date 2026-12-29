import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { TEXT } from "../src/i18n.ts";
import { SEASON, seasonWords, unreviewed } from "../src/season.ts";

test("the notice's dates have been read for the season under way (if this fails, open SEASON.source)", () => {
  assert.equal(unreviewed(new Date()), false, `read ${SEASON.read}: ${SEASON.source}`);
});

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
