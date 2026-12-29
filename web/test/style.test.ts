import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const css = readFileSync(new URL("../src/style.css", import.meta.url), "utf8");
const themes = [...css.matchAll(/:root \{([^}]*)\}/g)].map((m) =>
  Object.fromEntries([...m[1]!.matchAll(/--([a-z]+): (#[0-9a-f]{6})/g)].map((v) => [v[1]!, v[2]!])));

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

test("text colours meet WCAG AA in light and dark", () => {
  assert.equal(themes.length, 2);
  for (const theme of themes)
    for (const name of ["ink", "soft", "open", "close"]) {
      const [hi, lo] = [luminance(theme[name]!), luminance(theme["paper"]!)].sort((a, b) => b - a);
      assert.ok((hi! + 0.05) / (lo! + 0.05) >= 4.5, `${name} on paper: ${theme[name]}`);
    }
});
