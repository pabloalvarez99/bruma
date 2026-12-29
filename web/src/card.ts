// The advice as a picture to pass on, small enough for a bad signal (under 1 KB).
// It carries its own date, source and warning, because it travels without the page.
export interface Card {
  /** What this is, as large as the advice: a forwarded picture must not pass for today's. */
  stamp: string;
  open: string;
  window: string;
  close: string;
  from: string;
  /** Short lines under the two words: when, margin, source, what it is not. */
  notes: string[];
}

export const CARD_LIMIT = 1024;

const escape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");

export function card(c: Card): string {
  const line = (y: number, size: number, text: string, more = "") => `<text x="20" y="${y}" font-size="${size}"${more}>${escape(text)}</text>`;
  const big = (y: number, color: string, word: string, hours: string) =>
    `<text x="20" y="${y}" fill="${color}" font-size="48">${escape(word)} <tspan font-size="24">${escape(hours)}</tspan></text>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="360" height="${216 + 20 * c.notes.length}" font-family="serif" fill="#1d2730">` +
    `<rect width="100%" height="100%" fill="#dee3ea"/>${line(44, 28, c.stamp, ' font-weight="bold"')}${line(66, 14, "bruma · Temuco")}` +
    big(120, "#14567c", c.open, c.window) + big(176, "#8c3310", c.close, c.from) +
    c.notes.map((n, i) => line(208 + 20 * i, 14, n)).join("") + "</svg>";
}
