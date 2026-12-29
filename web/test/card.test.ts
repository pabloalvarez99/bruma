import assert from "node:assert/strict";
import test from "node:test";
import { card, CARD_LIMIT } from "../src/card.ts";
import { EXAMPLE, TEXT } from "../src/i18n.ts";

test("every wording of the card stays under 1 KB and says what it is", () => {
  for (const lang of ["es", "en"] as const)
    for (const tx of [TEXT[lang], { ...TEXT[lang], ...EXAMPLE[lang] }]) {
      const stamp = tx.cardStamp(lang === "es" ? "30 de septiembre de 2025" : "September 30, 2025");
      const notes = tx.cardNotes(999, 999);
      const svg = card({ stamp, open: tx.open, window: "14:00–16:00", close: tx.close, from: tx.from("18:00"), notes });
      const bytes = new TextEncoder().encode(svg).length;
      assert.ok(bytes < CARD_LIMIT, `${lang}: ${bytes} bytes`);
      assert.ok(svg.includes(`font-weight="bold">${stamp}<`));
      for (const n of notes) assert.ok(svg.includes(n));
    }
});
