// Wildfire smoke: leave first, shut yourself in only if you cannot. These words are in
// the HTML, so the order holds with no script and on paper, which nobody can correct.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";

const read = (name: string) => readFileSync(new URL(`../${name}`, import.meta.url), "utf8");
const said = (name: string) => read(name).replace(/<head>[\s\S]*<\/head>/, "").replace(/<[^>]+>/g, "").replace(/\s+/g, " ");
const { confine } = JSON.parse(read("scripts/safety.json")) as { confine: { pattern: string; after: string[]; leave: string[] } };
const advice = new RegExp(confine.pattern, "i");

test("the pattern knows the advice that shuts somebody in, however it is worded", () => {
  for (const words of ["deben permanecer en sus domicilios", "Cierre puertas y ventanas", "con puertas y ventanas cerradas", "quédese adentro",
    "eviten salir de su domicilio", "déjelos encerrados en la casa", "no salir al exterior", "close the windows", "stay inside"]) assert.match(words, advice);
  for (const words of ["Nunca cierre completamente el tiraje", "No fume al interior de su casa", "en espacios cerrados", "evita dejarlos encerrados o amarrados"]) assert.doesNotMatch(words, advice);
});

const pages = readdirSync(new URL("..", import.meta.url)).filter((file) => file.endsWith(".html"));
const bare = (markup: string) => markup.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
/* One part of a page, from its opening tag to the one that closes it. */
const part = (name: string, id: string) => {
  const found = read(name).match(new RegExp(`<(section|div) [^>]*id="${id}"[^>]*>([\\s\\S]*?)</\\1>`));
  assert.ok(found, `${name}: #${id} is missing`);
  return bare(found[2]!);
};
const signs = [
  "Humo denso y bajo que avanza hacia donde te encuentras.",
  "Baja visibilidad, olor fuerte a humo, dificultad para respirar o irritación en ojos y garganta.",
  "Circulación de cenizas, brasas o pavesas* en techos, patios, calles o vegetación.",
  "Viento fuerte o un cambio repentino de dirección o velocidad del viento que empuja el humo, cenizas o pavesas hacia tu ubicación.",
  "Fuego visible cercano o que avanza hacia el sector donde estás en cerros, pastizales o vegetación.",
  "Nuevos focos de incendio, calor intenso o ruido fuerte del fuego."
];
const signsEn = [
  "Dense, low smoke moving towards where you are.",
  "Poor visibility, a strong smell of smoke, difficulty breathing or irritated eyes and throat.",
  "Ash, embers or burning fragments on roofs, yards, streets or vegetation.",
  "Strong wind, or a sudden change of its direction or speed, pushing smoke, ash or burning fragments towards you.",
  "Fire in sight nearby, or advancing towards your area over hills, grassland or vegetation.",
  "New fires, intense heat or a loud noise of fire."
];
const parts = [["humo.html", "go", signs], ["hoja.html", "go", signs], ["humo.html", "go-en", signsEn]] as const;

test("part A has the six signs, each enough to leave, and never advises staying in", () => {
  for (const [name, id, all] of parts) {
    const words = part(name, id);
    for (const sign of all) assert.ok(words.includes(sign), `${name} #${id}: ${sign}`);
    assert.doesNotMatch(words, advice, `${name} #${id}`);
    for (const number of ["130", "132", "133"]) assert.ok(words.includes(number), `${name} #${id}: ${number}`);
  }
});

// SENAPRED's words ask for a strong or changing wind. A breeze is enough only with ash, embers or burning fragments in it: all smoke comes
// on some wind, so a breeze with smoke alone would leave part B for nobody and send people with asthma out into it.
const enough = "También basta con que te ardan los ojos o la garganta, o con ver cenizas, brasas o pavesas en el aire, aunque el viento sea suave.";
const enoughEn = "It is also enough that your eyes or throat sting, or that you see ash, embers or burning fragments in the air, however gentle the wind.";

test("part A never leaves somebody waiting for ash or embers to land: seen in the air they are enough, right under SENAPRED's signs", () => {
  for (const [name, id, words, wind] of [["humo.html", "go", enough, signs[3]!], ["hoja.html", "go", enough, signs[3]!], ["humo.html", "go-en", enoughEn, signsEn[3]!]] as const) {
    const all = part(name, id);
    const gap = all.indexOf(words) - (all.indexOf(wind) + wind.length);
    assert.ok(all.includes(words) && gap >= 0 && gap < 5, `${name} #${id}`);
  }
});

test("no page quotes the sentence that can be read as leave to stay despite an order to evacuate", () => {
  // «En caso de que no haya un riesgo … o una indicación de evacuación …»: with that «o», one of the two missing seems enough.
  for (const name of pages) assert.doesNotMatch(said(name), /En caso de que no haya un riesgo|If there is no immediate wildfire risk/, name);
  // Ours asks for all three, and says where the advice comes from.
  for (const name of ["humo.html", "hoja.html"]) {
    const words = part(name, "stay");
    assert.match(words, /Solo si no puedes irte así, no te han pedido evacuar y no hay ninguna de esas señales, quédate adentro/, name);
    assert.match(words, /sin quemar nada\. Fuentes: SENAPRED y MINSAL\./, name);
  }
  assert.match(part("humo.html", "stay-en"), /burning nothing\. Sources: SENAPRED and MINSAL/);
});

const breathing = "Si presentas dificultad para respirar tras haberte expuesto al humo del incendio, concurre a un servicio de urgencias.";
const breathingEn = "If you have trouble breathing after being exposed to wildfire smoke, go to an emergency service.";

test("whoever got out and still cannot breathe well finds where to go beside the 131, not only in part B", () => {
  const sheets = read("hoja.html").split('<section class="wildfire"').slice(1);
  for (const place of [read("humo.html").split("<h2>")[0]!, ...sheets]) {
    const sos = [...place.matchAll(/<p class="[^"]*"(?: id="sos")?><strong>Emergencia vital[\s\S]*?<\/p>/g)].map((m) => bare(m[0]));
    assert.equal(sos.length, 1);
    assert.ok(sos[0]!.includes(breathing), sos[0]);
    assert.match(sos[0]!, /SENAPRED/);
  }
  assert.ok(bare(read("humo.html").split("<h2>")[0]!).includes(breathingEn));
  // Pinned up alone, the first side of A has the page and date of that quote too.
  assert.match(bare(sheets[0]!.split("A, sigue")[0]!), /senapred\.cl\/humo-de-incendio-forestal, modificada el 23 de diciembre de 2026/);
});

test("putting the fire out does not end the carbon monoxide order: everyone out, nobody stays behind", () => {
  const es = "y para un motor o generador, también afuera cerca de una puerta o ventana. Si suena el detector, aunque todos se sientan bien; si sospechas que hay monóxido; si alguien se desmaya y no sabes por qué; o si hay o hubo uno encendido y alguien tiene dolor de cabeza, mareos, náuseas, confusión o debilidad: salgan todos al aire libre y llamen al 131. Si no puedes salir, llama ya desde donde estés: al 132, y al 131 si alguien está grave. No se queden a apagar ni a ventilar. Al salir, ayuden solo a quien puedan llevar con ustedes: no se internen a buscar a nadie. Si queda alguien adentro, salgan y desde afuera pidan rescate a Bomberos (132) y digan que hay alguien adentro. No vuelvan a entrar hasta que Bomberos (132) o el equipo de emergencia les diga que pueden.";
  const en = "and for an engine or generator, also outdoors near a door or window. If the detector sounds, even if everyone feels well; if you suspect carbon monoxide; if someone passes out and you do not know why; or if one is or was burning or running and anyone has a headache, dizziness, nausea, confusion or weakness: everyone get outside and call 131. If you cannot get out, call now from where you are: 132, and 131 if someone is badly ill. Do not stay to put it out or to air the room. As you leave, help only someone you can take with you: do not go further in to look for anyone. If someone is still inside, get out and from outside call the fire brigade (132) for a rescue and say that someone is inside. Do not go back in until the fire brigade (132) or the emergency crew tells you that you can.";
  for (const name of ["humo.html", "hoja.html"]) assert.ok(said(name).includes(es), name);
  assert.ok(said("humo.html").includes(en));
});

test("on paper, the page of the signs carries its own source and date: it may be pinned up alone", () => {
  const first = part("hoja.html", "go").split("A, sigue")[0]!;
  assert.match(first, /SENAPRED, senapred\.cl\/evacuacion-ante-incendios-forestales, modificada el 23 de diciembre de 2026/);
});

// Somebody may read only one of these places, or find only that sheet on the wall.
const leaveNow = {
  es: "Humo de incendio forestal: sal ya si te lo piden (también por Alerta SAE) o si notas UNA sola de estas señales: humo denso; poca visibilidad; olor fuerte a humo; te cuesta respirar; te arden los ojos o la garganta; cenizas, brasas o pavesas, aunque solo vengan en el aire; viento fuerte, o que cambia de golpe, y trae humo; fuego cerca o que avanza hacia ti, o focos nuevos; calor intenso del fuego o su ruido.",
  en: "Wildfire smoke: get out now if you are told to (also by an SAE alert) or if you notice a SINGLE one of these signs: dense smoke; poor visibility; a strong smell of smoke; trouble breathing; stinging eyes or throat; ash, embers or burning fragments, even if still in the air; a strong or suddenly changing wind that brings smoke; fire nearby or moving towards you, or new fires; intense heat from the fire, or its noise."
};

test("the line that sends people out is one and the same wherever it stands, and names every sign", () => {
  const all = (name: string) => [...read(name).matchAll(/<p class="[^"]*\bleave-now\b[^>]*>([\s\S]*?)<\/p>/g)].map((m) => bare(m[1]!));
  const spanish = ["humo.html", "hoja.html"].flatMap(all).filter((words) => words.startsWith("Humo"));
  assert.deepEqual(spanish, Array(6).fill(leaveNow.es));
  const english = all("humo.html").filter((words) => words.startsWith("Wildfire"));
  assert.deepEqual(english, [leaveNow.en, leaveNow.en, leaveNow.en]);
  // SENAPRED's six signs, and its order to evacuate.
  for (const words of ["Alerta SAE", "humo denso", "poca visibilidad", "olor fuerte a humo", "te cuesta respirar", "arden los ojos o la garganta",
    "cenizas, brasas o pavesas, aunque solo vengan en el aire", "viento fuerte, o que cambia de golpe, y trae humo", "fuego cerca", "avanza hacia ti", "focos nuevos", "calor intenso del fuego o su ruido"]) assert.ok(leaveNow.es.includes(words), words);
  for (const words of ["SAE alert", "dense smoke", "poor visibility", "strong smell of smoke", "trouble breathing", "eyes or throat",
    "ash, embers or burning fragments, even if still in the air", "a strong or suddenly changing wind that brings smoke", "fire nearby", "moving towards you", "new fires", "intense heat from the fire, or its noise"]) assert.ok(leaveNow.en.includes(words), words);
});

test("every sheet gives 131 before Salud Responde, and the page does so at the top", () => {
  const sheets = read("hoja.html").split('<section class="wildfire"');
  assert.equal(sheets.length, 3);
  for (const sheet of [...sheets, read("humo.html").split("<h2>")[0]!]) {
    const words = bare(sheet.replace(/<head>[\s\S]*<\/head>/, ""));
    assert.ok(words.indexOf("131 (SAMU)") >= 0 && words.indexOf("131 (SAMU)") < words.indexOf("Salud Responde"));
  }
});

// What may not be lost to make room, by its words: on each sheet, and on the page in each language.
const symptoms = "dolor de cabeza, mareos, náuseas, confusión o debilidad";
const also = "Si alguien no puede moverse solo, pide ayuda por él a esos números y a los vecinos.";
const dry = "Use siempre leña seca", smoking = "No fume al interior de su casa", draught = "Nunca cierre completamente el tiraje de su calefactor.";
const heat = "Si no se puede estar al interior del inmueble por altas temperaturas";
const kept = [
  [leaveNow.es, "131 (SAMU)", "Se recomienda en días de preemergencia", draught, dry, smoking, symptoms, "salgan todos al aire libre y llamen al 131", "No uses braseros en lugares cerrados, los gases de la combustión podrían ser fatales.", "es un gas venenoso", "No se queden a apagar ni a ventilar."],
  ["131 (SAMU)", breathing, ...signs, enough, "Pavesas: Corresponden", "EVACUE", "130", "132", "133", "No regreses por objetos personales", "pide ayuda ya", also, "Si no hay salida"],
  [leaveNow.es, "131 (SAMU)", "quédate adentro", heat, "En lo posible, intenta trasladarse", "Protege tus vías respiratorias (boca y nariz), usa mascarill", "concurre a un servicio de urgencias", breathing, "dolor de pecho"]
];
const onThePage = [
  leaveNow.es, "131 (SAMU)", symptoms, "salgan todos al aire libre y llamen al 131", "No uses braseros en lugares cerrados, los gases de la combustión podrían ser fatales.", draught, dry, smoking, also, heat, breathing, enough, "No se queden a apagar ni a ventilar.",
  leaveNow.en, "if you notice a single one of these signs", "headache, dizziness, nausea, confusion or weakness", "everyone get outside and call 131",
  "Do not use braziers in closed places: the gases from combustion can be fatal.", "If someone cannot move on their own, ask those numbers and the neighbours for help for them.", "high temperatures of summer", breathingEn, enoughEn, "Do not stay to put it out or to air the room."
];

test("each sheet, and the page in both languages, names what it may never be without", () => {
  const sheets = read("hoja.html").replace(/<head>[\s\S]*<\/head>/, "").split('<section class="wildfire"').map(bare);
  assert.equal(sheets.length, kept.length);
  kept.forEach((list, i) => { for (const words of list) assert.ok(sheets[i]!.includes(words), `sheet ${i + 1}: ${words}`); });
  for (const words of onThePage) assert.ok(said("humo.html").includes(words), `humo.html: ${words}`);
  assert.doesNotMatch(said("humo.html"), /found no official carbon monoxide advice|you see a single one/);
  // The meaning of «pavesas» is inside the list of signs, so no page break can take it away.
  assert.ok(part("hoja.html", "go").indexOf("Pavesas: Corresponden") < part("hoja.html", "go").indexOf(signs[3]!));
});

test("part B begins with its condition, and comes after part A", () => {
  for (const [name, a, b, first] of [["humo.html", "go", "stay", confine.after[0]!], ["hoja.html", "go", "stay", confine.after[0]!], ["humo.html", "go-en", "stay-en", confine.after[1]!]] as const) {
    const html = read(name);
    assert.ok(html.indexOf(`id="${a}"`) < html.indexOf(`id="${b}"`), name);
    const words = part(name, b);
    const at = words.indexOf(first);
    assert.ok(at >= 0 && at < words.search(advice), `${name} #${b}`);
    // No quoted advice comes before it.
    assert.ok(!words.slice(0, at).replaceAll(doorQuote, "").includes("«"), `${name} #${b}`);
  }
});

test("on every page, leaving comes first and no advice to shut oneself in precedes the condition of part B", () => {
  for (const name of pages) {
    const words = said(name);
    const at = words.search(advice);
    if (at < 0) continue;
    for (const lines of [confine.leave, confine.after]) {
      const first = Math.min(...lines.map((line) => words.indexOf(line)).filter((i) => i >= 0));
      assert.ok(first < at, `${name}: ${words.slice(at, at + 60)}`);
    }
  }
});

test("the guide and the sheets say the same, in the same order", () => {
  const order = (name: string) => [part(name, "go"), part(name, "stay")].join(" ").match(/«[^»]+»/g)!;
  const guide = order("humo.html");
  let from = 0;
  // The sheet is a selection: every quote of it is in the guide, in the guide's order.
  for (const quote of order("hoja.html")) {
    // A footnote: on paper it sits under its own sign, not after the last one.
    // Where to go for breathing trouble: on paper it is beside the 131 on every first side.
    // The door: above part A in the guide, inside it on paper.
    if (quote === doorQuote) { assert.ok(said("humo.html").includes(quote)); continue; }
    if (quote.startsWith("«Pavesas") || quote === `«${breathing}»`) { assert.ok(guide.includes(quote)); continue; }
    const at = guide.indexOf(quote, from);
    assert.ok(at >= 0, `missing or out of order: ${quote}`);
    from = at + 1;
  }
  // An order to stay home competes with the one to leave.
  for (const name of ["humo.html", "hoja.html"]) assert.doesNotMatch(said(name), /deben permanecer|must stay in their homes/, name);
});

test("whoever lands on the wildfire part, in either language, finds the 131 there and not only above it", () => {
  const guide = read("humo.html");
  const es = bare(guide.split('<h2 id="incendio">')[1]!.split('id="go"')[0]!);
  assert.ok(es.includes("Emergencia vital: llama al 131 (SAMU)") && es.includes(breathing), es);
  const en = bare(guide.split('id="wildfire"')[1]!.split('id="go-en"')[0]!);
  assert.ok(en.includes("Life-threatening emergency: call 131 (SAMU)") && en.includes(breathingEn), en);
  // Each language is sent to its own part, from the guide and from the map.
  assert.match(guide, /<a href="#wildfire">What to do in wildfire smoke/);
  assert.match(read("src/main.ts"), /"humo\.html#wildfire"/);
});

test("a smoke that only drifts in from afar does not order anybody out: part B is for it", () => {
  for (const name of ["humo.html", "hoja.html"]) assert.doesNotMatch(said(name), /viento[^.;]{0,30}suave, empuj|señales[^.]*; viento que empuja|wind, however gentle, pushes smoke/, name);
});

test("beside the masks, the page and the sheet say that they do not protect a child", () => {
  const kids = "ni la quirúrgica, ni el paño, ni siquiera la N95 están hechas para niños ni los protegen del humo: no te quedes en el humo confiando en ellas.";
  for (const name of ["humo.html", "hoja.html"]) {
    const words = part(name, "stay");
    const gap = words.indexOf(kids) - words.indexOf("usa un paño húmedo.");
    assert.ok(words.includes(kids) && gap > 0 && gap < 260, name);
  }
  assert.match(part("humo.html", "stay-en"), /not made to fit children and do not protect them from smoke: do not stay in the smoke relying on them/);
});

test("pinned up alone, the first side of A asks for help and the second of B has the 131", () => {
  const html = read("hoja.html");
  const a = bare(html.split('id="go"')[1]!.split("A, sigue")[0]!);
  assert.match(a, /Si estás atrapado o no puedes salir solo, o alguien no puede moverse solo, pide ayuda ya a los vecinos y a: CONAF 130 · Bomberos 132 · Carabineros 133/);
  const b = bare(html.split("B, sigue")[1]!);
  assert.match(b.slice(b.indexOf("Emergencia vital")), /^Emergencia vital: llama al 131 \(SAMU\)\. Con dolor de pecho.*llama al 131 de inmediato, desde un lugar seguro o donde estés atrapado\. Si es más leve: «Si presentas dificultad para respirar/);
});

test("the carbon monoxide order does not wait for symptoms, and says when to go back in", () => {
  for (const name of ["humo.html", "hoja.html"]) {
    const words = said(name);
    const order = words.indexOf("salgan todos al aire libre y llamen al 131");
    for (const cause of ["Si suena el detector, aunque todos se sientan bien", "si sospechas que hay monóxido", "si alguien se desmaya y no sabes por qué"])
      assert.ok(words.includes(cause) && words.indexOf(cause) < order, `${name}: ${cause}`);
    assert.match(words, /No vuelvan a entrar hasta que Bomberos \(132\) o el equipo de emergencia les diga que pueden\./, name);
  }
  assert.match(said("humo.html"), /If the detector sounds, even if everyone feels well.*everyone get outside and call 131.*Do not go back in until the fire brigade \(132\)/);
});

test("the map gives the 131 before the number for questions, in both languages", () => {
  const home = read("index.html");
  const at = home.indexOf('href="tel:131"');
  assert.ok(at > 0 && at < home.indexOf('href="tel:6003607777"'));
  assert.match(bare(home), /Emergencia vital: SAMU 131/);
  assert.match(read("src/i18n.ts"), /sos: "Life-threatening emergency: ambulance"/);
  assert.doesNotMatch(home + read("src/i18n.ts"), /Te sientes mal\?|Unwell\?/);
});

test("in part A nobody goes back for a pet, trusts a cloth to protect a child, or misses where to go with chest pain", () => {
  const pets = "Si evacúas con mascotas o animales de traspatio, hazlo solo si no retrasa la salida ni pone en riesgo tu vida o de las personas.";
  const back = "No regreses al área afectada hasta que las autoridades u organismos competentes indiquen que existen condiciones para hacerlo.";
  for (const name of ["humo.html", "hoja.html"]) {
    const words = part(name, "go");
    for (const wanted of ["Tampoco por una mascota.", pets, back, "El paño no protege del humo a un niño", "dolor de pecho", "acuda al centro asistencial más cercano"]) assert.ok(words.includes(wanted), `${name}: ${wanted}`);
    assert.ok(words.indexOf("El paño no protege") - words.indexOf("disminuir la inhalación de humo.") < 40, name);
  }
  assert.match(part("humo.html", "go-en"), /does not protect a child from smoke.*Nor for a pet\..*Do not return to the affected area.*chest pain/);
});

test("the second side of B, pinned up alone, sends people out before it speaks of masks", () => {
  const side = bare(read("hoja.html").split("B, sigue")[1]!);
  assert.ok(side.indexOf(leaveNow.es) >= 0 && side.indexOf(leaveNow.es) < side.indexOf("mascarillas"), side.slice(0, 80));
});

const grave = "Con dolor de pecho, mucha dificultad para respirar, labios morados, confusión o desmayo, llama al 131 de inmediato, desde un lugar seguro o donde estés atrapado.";
const graveEn = "With chest pain, great trouble breathing, blue lips, confusion or fainting, call 131 at once, from a safe place or wherever you are trapped.";

test("wherever a page sends somebody with symptoms to a health service, the grave ones get the 131 first", () => {
  for (const name of ["humo.html", "hoja.html"]) {
    const blocks = [...read(name).matchAll(/<(p|li)\b[^>]*>([\s\S]*?)<\/\1>/g)].map((m) => bare(m[2]!));
    const sent = blocks.filter((words) => /servicio de urgencias|centro asistencial|emergency service|health centre/.test(words));
    assert.ok(sent.length >= 4, name);
    for (const words of sent) {
      const line = words.search(/servicio de urgencias|centro asistencial/) >= 0 ? grave : graveEn;
      const at = words.indexOf(line);
      assert.ok(at >= 0 && at < words.search(/servicio de urgencias|centro asistencial|emergency service|health centre/), `${name}: ${words.slice(0, 90)}`);
    }
  }
});

test("the back of the firewood sheet says what to do about carbon monoxide, not only what it is", () => {
  const back = bare(read("hoja.html").split("Humo de leña, sigue")[1]!.split("</main>")[0]!);
  // The back may hang alone: it gives the whole order of the front, not a shorter one.
  assert.match(back, /salgan todos al aire libre y llamen al 131\. Si no puedes salir, llama ya desde donde estés: al 132, y al 131 si alguien está grave\. No se queden a apagar ni a ventilar\. Al salir, ayuden solo a quien puedan llevar con ustedes: no se internen a buscar a nadie\. Si queda alguien adentro, salgan y desde afuera pidan rescate a Bomberos \(132\) y digan que hay alguien adentro\. No vuelvan a entrar hasta que Bomberos \(132\) o el equipo de emergencia les diga que pueden\./);
});

const house = "Si se quema tu casa o edificio, esta hoja no vale. Si hay una salida segura, sal ya y, desde afuera, llama a Bomberos (132). «Antes de abrir una puerta, debes palparla con el dorso de la mano. Si está caliente, no la abras y sal por otro camino.» SENAPRED Si al abrirla entra humo o calor, ciérrala. Si el humo o el calor te cierran la salida, no pases: busca otra. Si no puedes salir, llama ya al 132, desde donde estés, di dónde estás y pide rescate.";

test("the wildfire steps are named as such, and a building on fire is sent elsewhere", () => {
  for (const name of pages) assert.doesNotMatch(said(name), /[Hh]umo de (un )?incendio\b(?! forestal)/, name);
  assert.doesNotMatch(read("src/i18n.ts"), /Humo de incendio:/);
  const landing = bare(read("humo.html").split('<h2 id="incendio">')[1]!.split('id="go"')[0]!);
  assert.match(landing, /^Si el humo es de un incendio forestal/);
  assert.match(landing, /Si se quema tu casa o edificio, estos pasos no valen\. .*Bomberos \(132\).*que te rescaten/);
  assert.match(bare(read("humo.html").split('id="wildfire"')[1]!.split('id="go-en"')[0]!), /If your own house or building is on fire, these steps do not apply\. .*fire brigade \(132\).*rescue/);
  // Each side may be alone on the wall.
  for (const side of read("hoja.html").split(/<section class="wildfire"|A, sigue|B, sigue/).slice(1)) assert.ok(bare(side).includes(house), side.slice(0, 80));
  assert.match(landing, /Si hay una salida segura, sal ya, agachado, y desde afuera llama a Bomberos \(132\)\. «Antes de abrir una puerta, debes palparla con el dorso de la mano\. Si está caliente, no la abras y sal por otro camino\.» Si al abrirla entra humo o calor, ciérrala\./);
  assert.match(bare(read("humo.html").split('id="wildfire"')[1]!), /If there is a safe way out, get out now, crouching, and call the fire brigade \(132\) from outside\. Before opening a door, you must feel it with the back of your hand\. If it is hot, do not open it and get out by another way\./);
});

test("whoever opens the wildfire part with their own house on fire reads that first, before the 131", () => {
  const guide = read("humo.html");
  const es = bare(guide.split('<h2 id="incendio">')[1]!.split('id="go"')[0]!);
  assert.ok(es.indexOf("Si se quema tu casa") >= 0 && es.indexOf("Si se quema tu casa") < es.indexOf("Emergencia vital"), es);
  const en = bare(guide.split('id="wildfire"')[1]!.split('id="go-en"')[0]!);
  assert.ok(en.indexOf("If your own house") >= 0 && en.indexOf("If your own house") < en.indexOf("Life-threatening emergency"), en);
});

test("dense smoke is enough to leave wherever the reader lands, high or low, still or moving", () => {
  for (const [name, id] of [["humo.html", "go"], ["hoja.html", "go"]] as const) assert.ok(part(name, id).includes(`${signs[0]}» Basta con que sea denso.`), name);
  assert.ok(part("humo.html", "go-en").includes(`${signsEn[0]} Dense smoke is enough by itself.`));
  const guide = read("humo.html");
  assert.ok(bare(guide.split('<h2 id="incendio">')[1]!.split('id="go"')[0]!).includes(leaveNow.es));
  assert.ok(bare(guide.split('id="wildfire"')[1]!.split('id="go-en"')[0]!).includes(leaveNow.en));
});

test("the first side of A says what to do when the way out has smoke", () => {
  const first = part("hoja.html", "go").split("A, sigue")[0]!;
  assert.match(first, /Si el camino tiene humo o no se ve, no entres: sal por otro\. Solo si no hay otro, busca un lugar amplio, abierto, despejado y con poca vegetación, y llama al 132\./);
});

test("part B sends nobody through more smoke, nor lets an adult trust a surgical mask or a cloth", () => {
  for (const name of ["humo.html", "hoja.html"]) {
    const words = part(name, "stay");
    assert.match(words, /Vete a donde no haya humo si puedes llegar sin pasar por más humo: «En lo posible/, name);
    assert.doesNotMatch(words, /Si puedes, vete/, name);
    assert.match(words, /usa un paño húmedo\.».{0,120}A un adulto, la quirúrgica lo protege solo en parte y el paño no basta \(EPA, Estados Unidos\): no te confíes\./, name);
  }
  assert.match(part("humo.html", "stay-en"), /Go where there is no smoke if you can get there without passing through more of it: .*For an adult, a surgical mask protects only in part and a cloth is not enough \(US EPA\): do not rely on them\./);
});

test("a grave sign is never listed again among the mild ones, and the back of A has the 131 (SAMU)", () => {
  for (const name of ["humo.html", "hoja.html"]) {
    const mild = [...bare(read(name)).matchAll(/(?:Si es más leve|If it is milder): (.{0,260})/g)].map((m) => m[1]!.split(/Emergencia vital|Con dolor|With chest/)[0]!);
    assert.ok(mild.length >= 4, name);
    for (const words of mild) assert.doesNotMatch(words, /dolor de pecho|chest pain|labios morados|blue lips/, `${name}: ${words}`);
  }
  assert.match(bare(read("hoja.html").split("A, sigue")[1]!.split("</section>")[0]!), /Emergencia vital: llama al 131 \(SAMU\)/);
});

test("part A tells an adult too not to trust the damp cloth", () => {
  for (const name of ["humo.html", "hoja.html"]) assert.match(part(name, "go"), /A un adulto el paño no le basta: no cruces humo confiando en él\./, name);
  assert.match(part("humo.html", "go-en"), /For an adult a cloth is not enough: do not go through smoke relying on it\./);
});

test("before the mild signs, the grave ones rule, asthma too, and lesser breathing trouble has a line of its own", () => {
  const rule = "Los signos graves mandan, también si es asma: con uno solo, llama al 131. Sin ninguno de ellos: con tos";
  const ruleEn = "Grave signs come first, asthma included: with any one of them, call 131. With none of them: with a cough";
  for (const [name, first] of [["humo.html", rule], ["hoja.html", rule], ["humo.html", ruleEn]] as const) {
    const blocks = [...read(name).matchAll(/<(p|li)\b[^>]*>([\s\S]*?)<\/\1>/g)].map((m) => m[2]!);
    const mild = blocks.filter((block) => (first === rule ? /síntomas de asma/ : /asthma symptoms/).test(block));
    assert.equal(mild.length, 2, `${name}: ${mild.length}`);
    for (const block of mild) {
      const lines = block.split("<br>").map(bare);
      const at = lines.findIndex((line) => line.startsWith(first));
      assert.ok(at > 0, `${name}: ${bare(block).slice(0, 120)}`);
      assert.ok(lines.slice(0, at).some((line) => line.includes(first === rule ? breathing : breathingEn)), `${name}: no line of its own for breathing`);
      assert.doesNotMatch(lines[at]!, /urgencias|emergency service/, name);
    }
  }
});

test("on the sheets, breathing trouble that is not grave never runs on from the grave signs", () => {
  assert.equal([...read("hoja.html").matchAll(/<br>Si es más leve: «Si presentas dificultad/g)].length, 4);
  assert.doesNotMatch(read("hoja.html"), /<\/strong> Si es más leve/);
});

test("the back of the firewood sheet goes for any fire, and names a faint with no known cause", () => {
  const back = bare(read("hoja.html").split("Humo de leña, sigue")[1]!.split("</main>")[0]!);
  const order = back.indexOf("salgan todos al aire libre");
  for (const words of ["vale para cualquier fuego adentro, brasero y leña incluidos", "si alguien se desmaya y no sabes por qué"])
    assert.ok(back.includes(words) && back.indexOf(words) < order, words);
  assert.doesNotMatch(back, /Monóxido de carbono, estufas a gas y parafina/);
});

test("on each of the four sides of the wildfire sheets, the house on fire is read before the 131", () => {
  const sides = read("hoja.html").split(/(?=<section class="wildfire"|<h2 class="next">[AB], sigue)/).slice(1);
  assert.equal(sides.length, 4);
  for (const side of sides) {
    const words = bare(side);
    const at = words.indexOf("Si se quema tu casa");
    assert.ok(at >= 0 && at < words.indexOf("Emergencia vital"), words.slice(0, 90));
  }
});

// SENAPRED, incendios estructurales: the door is felt before it is opened, not after looking behind it.
const doorQuote = "«Antes de abrir una puerta, debes palparla con el dorso de la mano. Si está caliente, no la abras y sal por otro camino.»";
const trapped = "Si el fuego o el humo te tienen atrapado, llama ya, desde donde estés, a Bomberos (132), pide que te rescaten y di en qué situación y dónde estás. Si alguien está grave, llama también al 131.";
const trappedEn = "If fire or smoke has you trapped, call the fire brigade (132) now, from where you are, ask for a rescue and say what is happening and where you are. If someone is badly ill, call 131 as well.";

test("a house on fire: the guide opens with the 132 before the 131, and every door is felt before it is opened", () => {
  const top = bare(read("humo.html").split("<h2>")[0]!);
  assert.ok(top.includes(trapped) && top.indexOf(trapped) < top.indexOf("Emergencia vital"), "es");
  assert.ok(top.includes(trappedEn) && top.indexOf(trappedEn) < top.indexOf("Life-threatening emergency"), "en");
  const sides = [bare(read("humo.html").split('<h2 id="incendio">')[1]!.split('id="go"')[0]!),
    ...read("hoja.html").split(/<section class="wildfire"|A, sigue|B, sigue/).slice(1).map(bare)];
  assert.equal(sides.length, 5);
  for (const side of sides) assert.ok(side.includes(doorQuote), side.slice(0, 80));
  assert.match(bare(read("humo.html").split('id="wildfire"')[1]!), /Before opening a door, you must feel it with the back of your hand\. If it is hot, do not open it and get out by another way\./);
  for (const name of ["humo.html", "hoja.html"]) assert.doesNotMatch(said(name), /Si la puerta está caliente|If the door is hot/, name);
});

test("carbon monoxide: nobody goes in to fetch anybody, in either language", () => {
  const es = "Al salir, ayuden solo a quien puedan llevar con ustedes: no se internen a buscar a nadie. Si queda alguien adentro, salgan y desde afuera pidan rescate a Bomberos (132) y digan que hay alguien adentro. No vuelvan a entrar";
  const en = "As you leave, help only someone you can take with you: do not go further in to look for anyone. If someone is still inside, get out and from outside call the fire brigade (132) for a rescue and say that someone is inside. Do not go back in";
  assert.equal(said("humo.html").split(es).length, 2);
  assert.equal(said("hoja.html").split(es).length, 3);
  assert.ok(said("humo.html").includes(en));
  for (const name of pages) assert.doesNotMatch(said(name), /no pueden sacarlo|you cannot take them with you/, name);
});

const way = "Si el camino tiene humo o no se ve, no entres: sal por otro. Solo si no hay otro, busca un lugar amplio, abierto, despejado y con poca vegetación, y llama al 132.";
const help = "Si estás atrapado o no puedes salir solo, o alguien no puede moverse solo, pide ayuda ya a los vecinos y a: CONAF 130 · Bomberos 132 · Carabineros 133.";

test("part B, beside the order to leave: what to do when the way out has smoke, and how to ask for help", () => {
  const sides = read("hoja.html").split('id="stay"')[1]!.split("B, sigue");
  for (const side of [...sides, read("humo.html").split('<section id="stay">')[1]!.split("</section>")[0]!]) {
    const words = bare(side);
    assert.ok(words.includes(`${leaveNow.es} ${way} ${help}`), words.slice(0, 80));
  }
  assert.ok(bare(read("humo.html").split('id="stay-en"')[1]!).includes(`${leaveNow.en} If the way out has smoke or you cannot see, do not go into it: leave by another. Only if there is no other, look for a wide, open, clear place with little vegetation, and call 132. If you are trapped or cannot get out on your own, or someone cannot move on their own, ask the neighbours and these for help now: CONAF (forest service) 130, fire brigade 132, police 133.`));
});

test("part B says when to call 131 before it speaks of masks", () => {
  const sides = [read("hoja.html").split("B, sigue")[1]!, read("humo.html").split('<section id="stay">')[1]!.split("</section>")[0]!];
  for (const words of sides.map(bare)) assert.ok(words.indexOf(grave) >= 0 && words.indexOf(grave) < words.indexOf("usa mascarillas N95"));
  const english = bare(read("humo.html").split('id="stay-en"')[1]!);
  assert.ok(english.indexOf(graveEn) >= 0 && english.indexOf(graveEn) < english.indexOf("Protect your airways"));
});

test("no call waits for whoever cannot get out: from where they are, 132, and 131 if someone is badly off", () => {
  const plain = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8").replace(/<[^>]+>/g, "");
  const guide = plain("humo.html"), sheets = plain("hoja.html");
  const count = (text: string, part: string) => text.split(part).length - 1;
  for (const page of [guide, sheets]) {
    assert.equal(count(page, "desde un lugar seguro"), count(page, "desde un lugar seguro o donde estés atrapado"));
    assert.equal(count(page, "salgan todos al aire libre y llamen al 131."), count(page, "llamen al 131. Si no puedes salir, llama ya desde donde estés: al 132, y al 131 si alguien está grave."));
    assert.ok(!page.includes("Si no hay ninguna, llama al 132"));
    assert.equal(count(page, "no puedes salir solo, o alguien"), count(page, "Si estás atrapado o no puedes salir solo, o alguien"));
  }
  assert.ok(guide.includes("llama ya, desde donde estés, a Bomberos (132)") && guide.includes("Si alguien está grave, llama también al 131."));
  assert.equal(count(guide, "from a safe place"), count(guide, "from a safe place or wherever you are trapped"));
  assert.equal(count(guide, "everyone get outside and call 131."), count(guide, "call 131. If you cannot get out, call now from where you are: 132, and 131 if someone is badly ill."));
  assert.ok(guide.includes("call the fire brigade (132) now, from where you are") && !guide.includes("call 132 from the safest spot"));
});
