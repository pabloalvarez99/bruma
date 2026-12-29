import { LOST, startLang } from "./i18n.ts";
import { beatenBy, checkScores, lostTo, type Scores } from "./scores.ts";

const es = startLang() === "es";
const NAMES: Record<string, [string, string]> = {
  persistence: ["Repetir lo de ayer", "Repeat yesterday"],
  "hourly mean": ["Promedio de cada hora", "Average for the hour"],
  CAMS: ["CAMS (modelo europeo)", "CAMS (European model)"],
  "CAMS x hour factor": ["CAMS corregido por hora", "CAMS corrected by hour"],
  bruma: ["bruma", "bruma"],
  "bruma x hour factor": ["bruma corregido por hora", "bruma corrected by hour"],
};
const ABOUT: [string, string, string, string][] = [
  ["persistence", "Se predice para cada hora lo que la estación midió ayer a esa hora.", "Repeat yesterday", "Each hour is forecast as what the station measured at that hour the day before."],
  ["hourly mean", "El promedio de lo medido a esa hora durante el invierno.", "Average for the hour", "The average measured at that hour over the winter."],
  ["CAMS", "El pronóstico mundial del servicio europeo Copernicus, sin ajustes.", "CAMS", "The global forecast of Europe's Copernicus service, as it comes."],
];
// What still serves someone deciding tonight, whatever the result: same order as the links.
const INSTEAD = es
  ? ["Lo que sí sirve para decidir esta noche:", "Recomendaciones oficiales (MMA)", "Medición de hoy en SINCA", "Aviso oficial de hoy (Aire Chile)", "Salud Responde: 600 360 7777", "Qué hacer con humo"]
  : ["What does help you decide tonight:", "Official recommendations (MMA, in Spanish)", "Today's readings at SINCA", "Today's official notice (Aire Chile)", "Salud Responde: 600 360 7777", "What to do when there is smoke"];
const T = es
  ? { back: "← bruma, el mapa", title: "Qué tan confiable es", rivals: "Los tres métodos simples",
      intro: "Un modelo solo vale si se equivoca menos que métodos que cualquiera puede hacer. Aquí se muestran los resultados, gane o pierda.",
      pending: "Todavía no hay resultado. Las mediciones del invierno 2026 están apartadas para probar el modelo una sola vez. Hasta que gane, bruma no da consejos por barrio.",
      broken: "No se pudo leer el resultado, así que no mostramos ninguna cifra.",
      lose: (who: string) => `Perdemos. Por error típico, esto le iguala o le gana a bruma: ${who}. Por eso no damos consejos por barrio.`,
      win: "Por error típico, bruma se equivocó menos que todos los demás métodos.",
      calibration: "Ojo: es el invierno usado para ajustar el modelo, así que no sirve como prueba.",
      caption: (winter: number, n: number, date: string) => `Invierno ${winter}: ${n} noches, de 18:00 a 10:00. Comparado con las mediciones de SINCA (Ministerio del Medio Ambiente). Calculado el ${date}.`,
      lean: { over: "suele pasarse", under: "suele quedarse corto", mixed: "sin tendencia clara" },
      tendency: (night: string, morning: string) => `Hacia dónde se equivoca bruma. De noche (18:00 a 06:00): ${night}. De mañana (06:00 a 10:00): ${morning}.`,
      head: ["Método", "Error típico (µg/m³)", "Horas malas avisadas", "Falsas alarmas"],
      legend: (bad: number) => `Error típico (RMSE): menos es mejor. Hora mala: ${bad} µg/m³ de MP2,5 o más. Falsas alarmas: parte de los avisos que no se cumplió.` }
  : { back: "← bruma, the map", title: "How far to trust it", rivals: "The three simple methods",
      intro: "A model is only worth something if it errs less than methods anyone can apply. The results are shown here, win or lose.",
      pending: "No result yet. The 2026 winter's measurements are set aside to test the model once. Until it wins, bruma gives no neighbourhood advice.",
      broken: "The result could not be read, so no figure is shown.",
      lose: (who: string) => `We lose. By typical error, these match or beat bruma: ${who}. That is why we give no neighbourhood advice.`,
      win: "By typical error, bruma erred less than every other method.",
      calibration: "Note: this is the winter used to tune the model, so it is not a test.",
      caption: (winter: number, n: number, date: string) => `Winter ${winter}: ${n} nights, 18:00 to 10:00. Compared with the readings of SINCA (Chile's Environment Ministry). Computed on ${date}.`,
      lean: { over: "usually too high", under: "usually too low", mixed: "no clear tendency" },
      tendency: (night: string, morning: string) => `Which way bruma errs. At night (18:00 to 06:00): ${night}. In the morning (06:00 to 10:00): ${morning}.`,
      head: ["Method", "Typical error (µg/m³)", "Bad hours announced", "False alarms"],
      legend: (bad: number) => `Typical error (RMSE): lower is better. Bad hour: ${bad} µg/m³ of PM2.5 or more. False alarms: share of announcements that did not happen.` };

const $ = <E extends Element = HTMLElement>(s: string) => document.querySelector<E>(s)!;
const el = (tag: string, textContent: string, props: object = {}) => Object.assign(document.createElement(tag), { textContent, ...props });
const name = (id: string) => NAMES[id]?.[es ? 0 : 1] ?? id;

document.documentElement.lang = es ? "es-CL" : "en";
document.title = `${T.title} — bruma`;
$("#back").textContent = T.back;
$("h1").textContent = T.title;
$("#intro").textContent = T.intro;
$("h2").textContent = T.rivals;
$("#instead p").textContent = INSTEAD[0]!;
document.querySelectorAll("#instead a").forEach((a, i) => (a.textContent = INSTEAD[i + 1]!));
$("dl").replaceChildren(...ABOUT.flatMap(([id, esText, , enText]) => [el("dt", name(id)), el("dd", es ? esText : enText)]));

function show(s: Scores) {
  if (s.status === "pending") { $("#verdict").textContent = T.pending; return; }
  const worse = beatenBy(s);
  const lost = lostTo(s);
  if (lost) {
    $("#lost").textContent = LOST[es ? "es" : "en"][lost];
    $("#lost").hidden = false;
    $("#intro").hidden = true;
  }
  $("#verdict").textContent = [worse.length ? T.lose(worse.map(name).join(", ")) : T.win,
    s.status === "calibration" ? T.calibration : ""].filter(Boolean).join(" ");
  const number = (v: number) => v.toLocaleString(es ? "es-CL" : "en", { maximumFractionDigits: 0 });
  const share = (v: number | null) => (v == null ? "—" : `${number(100 * v)} %`);
  $("caption").textContent = T.caption(s.winter, s.nights, s.generated_at.slice(0, 10));
  $("thead tr").replaceChildren(...T.head.map((h) => el("th", h, { scope: "col" })));
  $("tbody").replaceChildren(...s.rows.map((r) => {
    const tr = document.createElement("tr");
    tr.append(el("th", name(r.name) + (r.name === s.ours ? " ◀" : ""), { scope: "row" }),
      ...[number(r.rmse), share(r.hit_rate), share(r.false_alarms)].map((v) => el("td", v)));
    return tr;
  }));
  $("#tendency").textContent = T.tendency(T.lean[s.tendency.night], T.lean[s.tendency.morning]);
  $("#legend").textContent = T.legend(s.bad_ugm3);
  $("#scores").hidden = false;
}

fetch("data/temuco/scores.json").then((r) => r.json()).then(checkScores).then(show)
  .catch(() => { $("#verdict").textContent = T.broken; });
