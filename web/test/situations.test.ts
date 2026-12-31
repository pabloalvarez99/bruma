// The table of situations. Somebody in fear reads one place only: a screen, or one side of paper on a
// wall. Whatever they see, whether they can get out and whoever is with them, each place gives one
// instruction, and it is the same one everywhere. Where two texts differed, the safer one won.
// Everything is read as the browser shows it (screens.ts), not as the source writes it.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { after, before, test } from "node:test";
import { parseSync } from "vite";
import { TEXT } from "../src/i18n.ts";
import { LINKED, screens, unmarked, type Screen } from "./screens.ts";

const read = (name: string) => readFileSync(new URL(`../${name}`, import.meta.url), "utf8");
const guide = read("humo.html");
const cut = (from: string, to: string) => {
  const a = guide.indexOf(from), b = guide.indexOf(to, a + 1);
  assert.ok(a >= 0 && b > a, `${from} … ${to}`);
  return guide.slice(a, b);
};
const bare = (markup: string) => markup.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
const pages = readdirSync(new URL("..", import.meta.url)).filter((file) => file.endsWith(".html"));

type Lang = "es" | "en";
type Instruction = "leave" | "also" | "early" | "ask" | "stay" | "rescue";
const S = {
  leave: {
    es: "Evacúa ya por una ruta segura, sin humo ni baja visibilidad, si te lo piden (también por Alerta SAE), el fuego está cerca o avanza hacia ti, llegan cenizas, brasas o pavesas, aparecen focos cerca, sientes calor intenso u oyes el fuego, un viento fuerte o que cambia de golpe empuja humo o cenizas hacia ti, hay baja visibilidad, o el humo denso avanza hacia ti o entra donde estás.",
    en: "Evacuate now by a safe route with no smoke and clear visibility if you are told to leave, including by an SAE alert, or if fire is nearby or moving towards you, ash, embers or burning fragments are reaching you, new fires start nearby, you feel intense heat or hear the fire, a strong or suddenly changing wind pushes smoke or ash towards you, visibility is poor, or dense smoke is moving towards you or getting inside.",
  },
  also: {
    es: "Si un incendio forestal puede llegar a tu sector o no sabes dónde está, evacúa también si hay olor fuerte a humo, te cuesta respirar o te arden los ojos o la garganta",
    en: "If a wildfire could reach your area or you do not know where it is, also evacuate if there is a strong smell of smoke, you have trouble breathing or your eyes or throat sting",
  },
  early: {
    es: "si cuidas a otros, necesitas más tiempo o tienes una sola salida, sal ya por una ruta segura, sin esperar señales.",
    en: "if you care for others, need more time or have only one way out, leave now by a safe route, without waiting for signs.",
  },
  ask: {
    es: "¿Nada de eso, pero no sabes dónde está el fuego? No lo des por lejano: llama ya al 132 o a CONAF (130), di dónde estás y pregunta si debes salir.",
    en: "None of that, but you do not know where the fire is? Do not assume it is far away: call the fire service (132) or CONAF, the forest service (130), now, say where you are and ask if you should leave.",
  },
  stay: {
    es: "Solo si sabes que el incendio está lejos, no hay orden ni ninguna de las señales de arriba y el interior te protege del humo exterior, quédate adentro con puertas y ventanas cerradas, sin quemar nada. Si llega una orden o señal, evacúa sin cruzar humo.",
    en: "Only if you know the wildfire is far away, there is no evacuation order, none of the signs above is present and indoors you are protected from outdoor smoke, stay inside with doors and windows closed. Do not burn anything indoors. If an order or a sign comes, evacuate without going through smoke.",
  },
  rescue: {
    es: "¿Debes evacuar y no puedes salir a salvo o sin ayuda? Llama ya a Bomberos (132) desde donde estés. Da la ubicación y pide rescate.",
    en: "Do you need to evacuate but have no safe way out or need help getting out? Call the fire service (132) now from where you are. Give your location and ask to be rescued.",
  },
} satisfies Record<Instruction, Record<Lang, string>>;
const stayInA = "Solo si sabes que el incendio está lejos, sin orden ni señales de peligro, quédate a resguardo con puertas y ventanas cerradas, sin quemar nada. Si llega una orden o señal, evacúa sin cruzar humo.";
// Part A gives SENAPRED's own list, whole: an order, and each of its signs.
const signs = ["Evacúa por una ruta segura, sin humo ni baja visibilidad.", "«Evacua de inmediato si recibes una indicación de evacuación", "evacúa preventivamente al identificar al menos una de las siguientes señales de peligro:»",
      "«Humo denso y bajo que avanza hacia donde te encuentras.» También si entra humo denso.", "«Baja visibilidad, olor fuerte a humo", "«Circulación de cenizas, brasas o pavesas*", "«Viento fuerte o un cambio repentino", "«Fuego visible cercano", "«Nuevos focos de incendio, calor intenso o ruido fuerte del fuego.»"];
const signsEn = ["Use a safe route with no smoke and clear visibility.", "Evacuate immediately if you are told to evacuate", "evacuate as a precaution on noticing at least one of these danger signs:",
  "Dense, low smoke moving towards where you are. This also applies if dense smoke is getting inside.", "Poor visibility, a strong smell of smoke", "Ash, embers or burning fragments on roofs", "Strong wind, or a sudden change", "Fire in sight nearby", "New fires, intense heat or a loud noise of fire."];
// Sheet B is for distant smoke, so its rescue does not ask first whether you must evacuate.
const rescueInB = "Llama ya a Bomberos (132) desde donde estés. Da la ubicación y pide rescate.";

// What each place of the table has of its own; the rest is said in the words above.
const places: Record<string, { lang: Lang; own?: Partial<Record<Instruction, string[]>> }> = {
  "guide, top": { lang: "es" },
  "guide, wildfire part": { lang: "es" },
  "guide, part B": { lang: "es" },
  "guide, part A": { lang: "es", own: { leave: signs } },
  "sheet A": { lang: "es", own: { leave: signs, stay: [stayInA] } },
  "sheet A, back": { lang: "es", own: { stay: [stayInA] } },
  "sheet B": { lang: "es", own: { rescue: [rescueInB] } },
  "sheet B, back": { lang: "es", own: { rescue: [rescueInB] } },
  "guide, top, English": { lang: "en" },
  "guide, wildfire part, English": { lang: "en" },
  "guide, part B, English": { lang: "en" },
  "guide, part A, English": { lang: "en", own: { leave: signsEn } },
};

let seen: Awaited<ReturnType<typeof screens>>;
const words: Record<string, string> = {};
before(async () => {
  seen = await screens();
  for (const screen of seen.all) for (const [name, said] of Object.entries(screen.places)) words[name] = unmarked(said);
  // The top of the guide is in both languages: its paragraphs in English say so.
  const top = read("humo.html").split("</h1>")[1]!.split("<h2>")[0]!.split(/(?=<p )/);
  const shown = words["guide, top"]!;
  for (const [name, english] of [["guide, top", false], ["guide, top, English", true]] as const)
    words[name] = top.filter((p) => /^<p [^>]*lang="en"/.test(p) === english).map(bare).filter((p) => p && shown.includes(p)).join(" ");
});
after(() => seen?.close());

const situations = ["told to evacuate", "a clear sign", "only the smell", "only symptoms", "no sign, fire's place unknown", "far away, and known"] as const;
type Situation = (typeof situations)[number];
const people = ["an adult", "with a child", "caring for others"] as const;

/** The one instruction of a cell. */
const instruction = (seen: Situation, out: boolean, who: (typeof people)[number]): Instruction[] => {
  // Nobody has to leave, so being unable to does not matter; and the 132 is the call of both.
  if (seen === "far away, and known") return ["stay"];
  const alone = who === "an adult";
  // Whoever cares for others leaves; only the others are told to call and ask.
  if (seen === "no sign, fire's place unknown") return alone ? (out ? ["ask"] : ["ask", "rescue"]) : out ? ["early"] : ["rescue"];
  if (!out) return ["rescue"];
  if (seen === "told to evacuate" || seen === "a clear sign") return ["leave"];
  return alone ? ["also"] : ["also", "early"];
};

test("each cell of the table has its instruction, in the same words, on every screen and side of paper", () => {
  const wrong: string[] = [];
  let cells = 0;
  for (const [name, { lang, own }] of Object.entries(places)) {
    assert.ok(words[name], name);
    for (const seen of situations) for (const out of [true, false]) for (const who of people) {
      for (const what of instruction(seen, out, who))
        for (const said of own?.[what] ?? [S[what][lang]]) if (!words[name]!.includes(said)) wrong.push(`${name}, ${seen}, ${out ? "can" : "cannot"} get out, ${who}: no «${said.slice(0, 60)}…»`);
      cells++;
    }
  }
  assert.deepEqual(wrong, []);
  assert.equal(cells, 12 * 6 * 2 * 3);
});

const against: [RegExp, string][] = [
  [/no exige[n]? evacuar|no es (?:una )?señal de (?:salir|evacuar)|no reason to evacuate|(?:alone|by themselves?) (?:are|is|do|does) no/i, "a sign is played down"],
  [/por sí sol[oa]s?/i, "a sign is said not to be enough alone"],
  [/viento suave (?:que )?empuj|with a gentle wind|(?<!fuerte o un )viento que empuja/i, "a breeze sends people out"],
  [/no deja ver|cutting visibility/i, "poor visibility counts only with dense smoke"],
];
const stays = [S.stay.es, S.stay.en, stayInA];
// An emergency number. A point beside it ends a sentence, unless a digit follows: then it is a decimal.
const TEL = String.raw`(?<!\d\.?)(?:13[0-4]|600 ?360 ?7777)(?!\.?\d| ?µg)`;
const NUMBER = new RegExp(`${TEL}.{0,40}`, "g");
/** What a screen says against the table, one instruction or one call away. */
const contradictions = (screen: string): string[] => {
  const said = unmarked(screen);
  const ours = said.replace(/«[^»]*»/g, ""), rest = (lines: string[]) => lines.reduce((left, line) => left.replaceAll(line, ""), said);
  const found = against.filter(([pattern]) => pattern.test(ours)).map(([, why]) => why);
  // To stay in is said only in the sentence that asks to know that the fire is far away.
  if (/quédate|permanece en|(?<!cannot )stay inside|stay in(?:doors)?\b(?! the smoke)/i.test(rest(stays))) found.push("another line keeps people in");
  // To call and ask is said only to whoever is not already told to leave.
  if (/pregunta si debes|ask if you should/i.test(rest([S.ask.es, S.ask.en]))) found.push("asks somebody who is told to leave");
  // An emergency number that is seen calls when touched, and calls itself.
  for (const [, tel, shown] of screen.matchAll(LINKED))
    if (!shown!.includes(tel === "6003607777" ? "600 360 7777" : tel!)) found.push(`the link to ${tel} shows «${shown}»`);
  for (const [number] of screen.replace(LINKED, (_, tel: string, shown: string) => shown.replace(tel === "6003607777" ? "600 360 7777" : tel, "")).matchAll(NUMBER))
    found.push(`a number that does not call: ${number}`);
  return found;
};

test("nothing seen in any state says the opposite of a cell, and every emergency number seen calls it", () => {
  const wrong = seen.all.flatMap(({ at, text }) => contradictions(text).map((why) => `${at}: ${why}`));
  assert.deepEqual([...new Set(wrong)], []);
  assert.ok(seen.all.length >= 60, `${seen.all.length}`);
  const linked = seen.all.reduce((n, s) => n + [...s.text.matchAll(LINKED)].length, 0);
  assert.ok(linked >= 100, `${linked}`);
  // Each state is its own screen: a visit read too soon would repeat another's.
  for (const state of ["results, ", ""]) for (const lang of ["es", "en"]) {
    const texts = seen.all.filter((s) => s.at.startsWith(`${lang}, ${state}`) && (state !== "" || /night|clean|dirty|data|city|forecast|loading/.test(s.at))).map((s) => s.text);
    assert.ok(new Set(texts).size >= (state ? 5 : 8), `${lang} ${state}: ${new Set(texts).size} of ${texts.length}`);
  }
  // A link inside a link is not one: the browser cuts the outer one short, and shows no sign of it.
  for (const page of pages) assert.doesNotMatch(read(page), /<a\b(?:(?!<\/a>)[\s\S])*?<a\b/, page);
});

test("in each part, staying in and the milder advice come after every reason to leave", () => {
  for (const [name, { lang, own }] of Object.entries(places)) {
    const said = words[name]!;
    // Staying in comes after the rescue and every reason to leave; sheet A gives SENAPRED's signs as a list and all of it comes first too.
    const at = said.indexOf(own?.stay?.[0] ?? S.stay[lang]);
    for (const what of ["rescue", "leave", "also", "early", "ask"] as const)
      for (const line of own?.[what] ?? [S[what][lang]]) assert.ok(said.indexOf(line) < at, `${name}: staying in comes before «${line.slice(0, 40)}…»`);
    // The milder advice on symptoms never comes before the order that the same symptom may be.
    const mild = said.search(/picor en los ojos|itchy eyes/);
    assert.ok(mild < 0 || said.indexOf(S.also[lang]) < mild, `${name}: a symptom goes to a health centre before it is a reason to leave`);
  }
});

/** The parts where a reason to leave comes after the advice to call and ask, or to stay.
 *  Known limit: a part starts wherever READ says, `.next` included, so a list given that class inside a
 *  section of the guide hides what comes after it. The order inside a section is for a person to read. */
const late = (parts: (readonly [string, string])[]) => {
  // Each sign that sends somebody out, poor visibility among them, in both languages.
  const triggers: Record<Lang, string[]> = {
    es: [S.leave.es, S.also.es, S.early.es, ...signs, "«No esperes a que el fuego", "«Evacúa preventivamente ante un incendio"],
    en: [S.leave.en, S.also.en, S.early.en, ...signsEn, "Do not wait until the fire", "Evacuate as a precaution in a fire"],
  };
  const doubt: Record<Lang, RegExp> = { es: /pregunta si debes|quédate (?:adentro|a resguardo)/i, en: /ask if you should|(?<!cannot )stay inside/i };
  const wrong: string[] = [];
  let checked = 0;
  for (const [where, marked] of parts) {
    const part = unmarked(marked);
    for (const lang of ["es", "en"] as const) {
      const at = part.search(doubt[lang]);
      if (at < 0) continue;
      checked++;
      for (const said of triggers[lang]) if (part.lastIndexOf(said) > at) wrong.push(`${where}, «${part.slice(0, 40)}…»: «${said.slice(0, 40)}…» after «${part.slice(at, at + 30)}…»`);
    }
  }
  return { wrong, checked };
};

test("in whatever is read in one go, nothing says to call and ask, or to stay, before the last reason to leave", () => {
  const { wrong, checked } = late([...seen.all.flatMap((s) => s.units.map((part) => [s.at, part] as const)),
    // A side of paper is read whole.
    ...Object.entries(words).filter(([name]) => name.startsWith("sheet"))]);
  assert.deepEqual(wrong, []);
  assert.ok(checked >= 28, `${checked}`);
  // And each sign is there to be ordered: in both lists of part A, and on sheet A.
  for (const [name, all] of [["guide, part A", signs], ["sheet A", signs], ["guide, part A, English", signsEn]] as const)
    for (const sign of all) assert.ok(words[name]!.includes(sign), `${name}: ${sign}`);
});

test("the check above sees a contradiction or a dead number however it is written", async () => {
  const add = (html: string) => `document.querySelector("#guide").insertAdjacentHTML("afterbegin", ${JSON.stringify(html)})`;
  const styled = (css: string) => `document.head.insertAdjacentHTML("beforeend", ${JSON.stringify(`<style>${css}</style>`)})`;
  for (const [how, script, why] of [
    ["split by line breaks", add("<p>Symptoms alone are\n  no reason to\n  evacuate.</p>"), "a sign is played down"],
    ["split by tags", add("<p>Quéd<b>ate</b> adentro.</p>"), "another line keeps people in"],
    ["a number put in by a script", `document.querySelector("#guide").prepend("Call " + 132 + " for fire.")`, "a number that does not call"],
    ["an attribute in single quotes", add("<p title='Stay inside.'>.</p>"), "another line keeps people in"],
    ["written by a style sheet", styled('#guide h1::after { content: "Llama y pregunta si debes salir." }'), "asks somebody who is told to leave"],
    ["a number written by a style sheet", styled('#guide h1::before { content: "Bomberos 1" "32" }'), "a number that does not call"],
    ["a link that calls another number", add('<p><a href="tel:131">132</a></p>'), "the link to 131 shows"],
    ["a number that ends a sentence", add("<p>Call 132. Health questions: Salud Responde</p>"), "a number that does not call"],
    ["written after the body", styled('body::after { content: "Call 132 now."; }'), "a number that does not call"],
    ["written before the page", styled('html::before { content: "Call 132 now."; }'), "a number that does not call"],
  ] as const) {
    const found = contradictions((await seen.probe(script)).text);
    assert.ok(found.some((said) => said.startsWith(why)), `${how}: ${found.join(" | ") || "unseen"}`);
  }
  // A sign moved below the question, inside a section of its own, is still below the question.
  const moved = await seen.probe(`{ const list = document.querySelector("#go-en ul"), box = document.createElement("section");
    box.append(document.createElement("ul")); box.firstChild.append(list.children[1]);
    [...document.querySelectorAll("#go-en p")].find((p) => p.textContent.includes("ask if you should")).after(box); }`);
  const { wrong } = late(moved.units.map((part) => ["moved", part]));
  assert.ok(wrong.some((said) => said.includes("«Poor visibility")), wrong.join(" | ") || "unseen");
});

// What no visit showed: the strings of the scripts, i18n among them, that are on none of the screens read.
const WORDS = /evacu|quédate|stay |\bllama\b|\bcall\b|sal ya|leave now|\bventila|\bcierra\b|air out|\bshut\b|salud|health|respira|breath|síntoma|symptom|mascarilla|\bmask|médic|medical|ambul|samu|emergenc/i;
const RISK = new RegExp(`${WORDS.source}|${TEL}`, "i");
const written = (file: string, code: string) => {
  const { program, errors } = parseSync(file, code);
  assert.deepEqual(errors, [], file);
  const found: string[] = [];
  const walk = (node: unknown) => {
    if (!node || typeof node !== "object") return;
    const { type, value, quasis } = node as { type?: string; value?: unknown; quasis?: { value: { cooked: string } }[] };
    if (type === "Literal" && typeof value === "string") found.push(value);
    if (type === "TemplateLiteral") found.push(...quasis!.map((q) => q.value.cooked));
    Object.values(node).forEach(walk);
  };
  walk(program);
  return found;
};

const flat = (said: string) => said.replace(/\s+/g, " ").trim().toLowerCase();
/** The words of risk among `texts` that are on no screen; one word alone counts too.
 *  Known limit: it looks for the letters, so "Respira" passes where a screen says "respirar". */
const unseen = (texts: string[], screens: string) => texts.map(flat).filter((said) => RISK.test(said) && !screens.includes(said));

test("a text that no visit showed gives no order, no emergency number and no word on health", () => {
  const screens = flat(seen.all.map((s) => unmarked(s.text)).join("\n"));
  const found = readdirSync(new URL("../src", import.meta.url)).filter((file) => file.endsWith(".ts"))
    .flatMap((file) => unseen(written(file, read(`src/${file}`)), screens).map((said) => `${file}: ${said}`));
  assert.deepEqual(found, []);
  assert.deepEqual(unseen(written("new.ts", 'const a = "Evacuate!", b = `Call ${fire}.`, c = "132.";'), screens), ["evacuate!", "132."]);
  assert.deepEqual(written("new.ts", 'const a = "uno", b = (n: number) => `two ${n > 1 ? "three" : ""} four`;'), ["uno", "two ", " four", "three", ""]);
});

test("a browser that does not start leaves no server behind", async () => {
  const servers = () => process.getActiveResourcesInfo().filter((kind) => kind === "TCPServerWrap").length;
  const before = servers();
  await assert.rejects(screens(() => Promise.reject(new Error("no browser"))), /no browser/);
  await new Promise((ok) => setTimeout(ok, 50));
  assert.equal(servers(), before);
});

test("with a child: wherever a mask or a cloth is named, it is said not to protect them", () => {
  let named = 0;
  for (const [name, said] of Object.entries(words)) {
    if (!/paño húmedo|usa mascarillas N95|damp cloth|N95/.test(said)) continue;
    named++;
    assert.match(said, /no protege del humo a un niño|hechas para niños ni los protegen del humo|does not protect a child from smoke|not made to fit children and do not protect them from smoke/, name);
  }
  assert.ok(named >= 6, `${named}`);
});

test("the front page decides no cell: it says so, links to the part in the reader's language and gives the 131", () => {
  for (const lang of ["es", "en"] as const) {
    const index = seen.all.find((s) => s.at === `${lang}, index`)!.text;
    for (const said of [TEXT[lang].evac, TEXT[lang].wild, "\uE000131\uE001131\uE002"]) assert.ok(index.includes(said), said);
    assert.match(TEXT[lang].evac, /no sirve para decidir una evacuación|cannot be used to decide on an evacuation/);
    for (const { at, text } of seen.all.filter((s) => s.at.startsWith(`${lang}, `))) assert.doesNotMatch(text, /quédate adentro|stay inside|evacúa|evacuate now/i, at);
  }
  assert.match(read("src/main.ts"), /lang === "es" \? "humo\.html#incendio" : "humo\.html#wildfire"/);
});

test("not knowing where the fire is: the guide says whose advice it is to call, in both languages", () => {
  const source = 'href="https://degreyd.minsal.cl/que-hacer-en-caso-de-incendios-forestales/"';
  for (const [from, to] of [['id="incendio"', 'id="go"'], ['id="wildfire"', 'id="go-en"']] as const)
    assert.ok(cut(from, to).split("</p>").some((p) => /<strong>[\s\S]*href="tel:130"/.test(p) && p.includes(source)), from);
});

test("where the sources differ on carbon monoxide the guide says so, and follows the one that gets people out first", () => {
  assert.match(bare(cut('id="co-any"', 'id="co-en"')), /No se queden a apagar ni a ventilar\..*Las fuentes no dicen lo mismo: la SEC manda apagar la estufa y ventilar; la CPSC \(Estados Unidos\) y el CITUC, salir primero\. Seguimos lo que más protege: salir\./);
  assert.match(bare(cut('id="co-en"', 'id="stoves"')), /Do not stay to switch anything off or air the place out\..*The sources differ: SEC says to switch the heater off and air the place; CPSC \(United States\) and CITUC say to get out first\. We follow the safer one: get out\./);
});

test("large text hides the title of the smoke guide, to make room for the calls, and of no other page", () => {
  const css = read("src/style.css"), trust = read("confianza.html");
  const hidden = [...css.matchAll(/([^{}]*)\{[^{}]*clip-path: inset\(50%\)[^{}]*\}/g)].flatMap((m) => m[1]!.replace(/\/\*[\s\S]*?\*\//g, "").split(",").map((s) => s.trim()));
  assert.ok(hidden.includes("#guide h1.calls-first"), hidden.join(" | "));
  assert.ok(!hidden.some((s) => /h1$/.test(s)), hidden.join(" | "));
  assert.match(guide, /<h1 class="calls-first">/);
  assert.match(trust, /<h1>/);
});
