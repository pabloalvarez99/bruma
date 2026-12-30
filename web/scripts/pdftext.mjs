// The words of each page of a PDF printed by Chromium, with no tool that a runner may lack.
// Only what Chromium writes is read: deflated streams, and text as glyph numbers that the
// font's ToUnicode table turns back into letters. Spaces are dropped: compare without them.
import { inflateSync } from "node:zlib";

export function pageTexts(pdf) {
  const bytes = pdf.toString("latin1");
  const objects = new Map([...bytes.matchAll(/(?:^|\n)(\d+) 0 obj\b([\s\S]*?)\bendobj/g)].map((m) => [m[1], m[2]]));
  const stream = (id) => {
    const body = objects.get(id);
    const from = body.indexOf("stream") + "stream".length;
    const raw = Buffer.from(body.slice(body.indexOf("\n", from) + 1, body.lastIndexOf("endstream")), "latin1");
    return (body.includes("FlateDecode") ? inflateSync(raw) : raw).toString("latin1");
  };
  const utf16 = (hex) => String.fromCharCode(...hex.match(/.{4}/g).map((h) => parseInt(h, 16)));
  const letters = (id) => {
    const map = new Map(), table = stream(id);
    for (const [, block] of table.matchAll(/beginbfchar([\s\S]*?)endbfchar/g))
      for (const [, glyph, to] of block.matchAll(/<(\w+)>\s*<(\w+)>/g)) map.set(parseInt(glyph, 16), utf16(to));
    for (const [, block] of table.matchAll(/beginbfrange([\s\S]*?)endbfrange/g))
      for (const [, first, last, to] of block.matchAll(/<(\w+)>\s*<(\w+)>\s*<(\w+)>/g))
        for (let g = parseInt(first, 16); g <= parseInt(last, 16); g++) map.set(g, String.fromCharCode(parseInt(to, 16) + g - parseInt(first, 16)));
    return map;
  };
  const pages = (id) => {
    const body = objects.get(id);
    const kids = body.match(/\/Kids\s*\[([^\]]*)\]/);
    return kids ? [...kids[1].matchAll(/(\d+) 0 R/g)].flatMap((m) => pages(m[1])) : [body];
  };
  const root = [...objects.values()].find((body) => /\/Type\s*\/Catalog\b/.test(body)).match(/\/Pages (\d+) 0 R/)[1];
  return pages(root).map((page) => {
    const resources = page.match(/\/Resources (\d+) 0 R/) ? objects.get(page.match(/\/Resources (\d+) 0 R/)[1]) : page;
    const fonts = new Map([...resources.match(/\/Font\s*<<([\s\S]*?)>>/)[1].matchAll(/\/(\w+) (\d+) 0 R/g)]
      .map(([, name, id]) => [name, letters(objects.get(id).match(/\/ToUnicode (\d+) 0 R/)[1])]));
    let font, said = "";
    for (const [, name, shown] of stream(page.match(/\/Contents (\d+) 0 R/)[1]).matchAll(/\/(\w+) [\d.]+ Tf|(<[0-9A-Fa-f]*>\s*Tj|\[[^\]]*\]\s*TJ)/g)) {
      if (name) font = fonts.get(name);
      else for (const [, hex] of shown.matchAll(/<([0-9A-Fa-f]*)>/g))
        for (const glyph of hex.match(/.{4}/g) ?? []) said += font.get(parseInt(glyph, 16)) ?? "\uFFFD";
    }
    return said.replace(/\s+/g, "");
  });
}
