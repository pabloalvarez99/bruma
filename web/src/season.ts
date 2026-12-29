/**
 * The months in which Temuco's daily notice is declared. Written here and nowhere else: the page
 * and its HTML are filled from this. They are set for each year, so test/season.test.ts fails
 * once a new season starts and `read` has not been renewed: open `source` again, correct the
 * dates if they moved, and put the day you read it.
 */
export const SEASON = {
  from: { month: 4, day: 1 },
  to: { month: 9, day: 15 },
  source: "https://airearaucania.mma.gob.cl/gestion-de-episodios-criticos-gec/",
  read: "2026-12-29",
};

const said = (lang: "es" | "en", { month, day }: { month: number; day: number }) =>
  new Intl.DateTimeFormat(lang === "es" ? "es-CL" : "en-GB", { day: "numeric", month: "long", timeZone: "UTC" })
    .format(Date.UTC(2001, month - 1, day));

/** "del 1 de abril al 15 de septiembre" */
export const seasonWords = (lang: "es" | "en") =>
  lang === "es" ? `del ${said(lang, SEASON.from)} al ${said(lang, SEASON.to)}` : `from ${said(lang, SEASON.from)} to ${said(lang, SEASON.to)}`;

/** True once a season has begun whose dates nobody has read: a reading counts from 1 January of its year. */
export function unreviewed(today: Date, read = SEASON.read): boolean {
  const year = today.getUTCFullYear();
  const begun = today.getTime() >= Date.UTC(year, SEASON.from.month - 1, SEASON.from.day) ? year : year - 1;
  return Date.parse(read) < Date.UTC(begun, 0, 1);
}
