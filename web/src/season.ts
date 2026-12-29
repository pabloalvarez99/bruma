/**
 * The months in which Temuco's daily notice is declared. Written here and nowhere else. They are
 * set for each year: from 1 March a weekly run (season-review.ts) asks for a new reading, and if
 * the season starts without one the page stops stating them. To renew: open `source` again,
 * correct the dates if they moved, and put the day you read it in `read`.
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

/** Whether `read` is older than the year of the latest `month`/`day` already reached. */
function older(today: Date, month: number, day: number, read: string): boolean {
  const year = today.getUTCFullYear();
  const reached = today.getTime() >= Date.UTC(year, month - 1, day) ? year : year - 1;
  return Date.parse(read) < Date.UTC(reached, 0, 1);
}

/** A season has begun whose dates nobody has read: a reading counts from 1 January of its year. */
export const unreviewed = (today: Date, read = SEASON.read) => older(today, SEASON.from.month, SEASON.from.day, read);

/** Time to read them again: from 1 March, a month before they are needed. */
export const due = (today: Date, read = SEASON.read) => older(today, 3, 1, read);
