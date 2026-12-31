// Wildfire smoke: leave first, shut yourself in only if you cannot. These words are in
// the HTML, so the order holds with no script and on paper, which nobody can correct.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";

const read = (name: string) => readFileSync(new URL(`../${name}`, import.meta.url), "utf8");
const said = (name: string) => read(name).replace(/<head>[\s\S]*<\/head>/, "").replace(/<[^>]+>/g, "").replace(/\s+/g, " ");
const { confine } = JSON.parse(read("scripts/safety.json")) as { confine: { pattern: string; except: string[]; after: string[]; leave: string[] } };
const advising = (words: string) => confine.except.reduce((left, line) => left.replaceAll(line, ""), words);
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
const shelterInA = "Solo si sabes que el incendio está lejos, sin orden ni señales de peligro, quédate a resguardo con puertas y ventanas cerradas, sin quemar nada. Si llega una orden o señal, evacúa sin cruzar humo.";
const parts = [["humo.html", "go", signs], ["hoja.html", "go", signs], ["humo.html", "go-en", signsEn]] as const;

test("part A has the six signs, each enough to leave, and never advises staying in", () => {
  for (const [name, id, all] of parts) {
    const words = part(name, id);
    for (const sign of all) assert.ok(words.includes(sign), `${name} #${id}: ${sign}`);
    // Staying in is only ever said for when there is neither an order nor danger.
    assert.doesNotMatch(advising(words.replaceAll(shelterInA, "")), advice, `${name} #${id}`);
    for (const number of ["130", "132", "133"]) assert.ok(words.includes(number), `${name} #${id}: ${number}`);
  }
});

// Dense smoke indoors and embers that reach the reader count, whatever the wind, right beside SENAPRED's signs.
const inside = "También si entra humo denso.";
const insideEn = "This also applies if dense smoke is getting inside.";
const embers = "Las brasas o pavesas que llegan cuentan aunque el viento sea suave.";
const embersEn = "Burning embers reaching you are a danger sign even in a light wind.";

test("part A adds, right beside SENAPRED's signs, that smoke indoors and embers in a light wind count", () => {
  for (const [name, id, first, wind, all] of [["humo.html", "go", inside, embers, signs], ["hoja.html", "go", inside, embers, signs], ["humo.html", "go-en", insideEn, embersEn, signsEn]] as const) {
    const words = part(name, id);
    assert.ok(words.includes(`${all[0]!}${name === "humo.html" && id === "go-en" ? "" : "»"} ${first}`), `${name} #${id}: ${first}`);
    assert.ok(words.includes(`${all[3]!}${id === "go-en" ? "" : "»"} ${wind}`), `${name} #${id}: ${wind}`);
  }
});

test("no page quotes the sentence that can be read as leave to stay despite an order to evacuate", () => {
  // «En caso de que no haya un riesgo … o una indicación de evacuación …»: with that «o», one of the two missing seems enough.
  for (const name of pages) assert.doesNotMatch(said(name), /En caso de que no haya un riesgo|If there is no immediate wildfire risk/, name);
  // Ours asks for all three, and says where the advice comes from.
  for (const name of ["humo.html", "hoja.html"]) {
    const words = part(name, "stay");
    assert.match(words, /Solo si sabes que el incendio está lejos, no hay orden ni ninguna de las señales de arriba y el interior te protege del humo exterior, quédate adentro/, name);
    assert.match(words, /Fuentes: SENAPRED y MINSAL\./, name);
  }
  assert.match(part("humo.html", "stay-en"), /Only if you know the wildfire is far away, .*stay inside.*Sources: SENAPRED and MINSAL/);
});

const breathing = "Si presentas dificultad para respirar tras haberte expuesto al humo del incendio, concurre a un servicio de urgencias.";
const breathingEn = "If you have trouble breathing after smoke exposure but no severe signs, go to an emergency department by a safe route, even if it is asthma.";
const lesser = "La falta de aire sin signos graves va a urgencias, incluso si es asma.";

test("whoever got out and still cannot breathe well finds where to go beside the 131, not only in part B", () => {
  const sheets = read("hoja.html").split('<section class="wildfire"').slice(1);
  for (const place of [read("humo.html").split("<h2>")[0]!, ...sheets]) {
    const sos = [...place.matchAll(/<p class="[^"]*"(?: id="sos")?><strong>(?:Emergencia vital|Con dolor de pecho)[\s\S]*?<\/p>/g)].map((m) => bare(m[0])).filter((words) => words.includes(lesser));
    assert.equal(sos.length, 1);
    assert.ok(sos[0]!.includes(breathing), sos[0]);
    assert.match(sos[0]!, /SENAPRED/);
  }
  assert.ok(bare(read("humo.html").split("<h2>")[0]!).includes(breathingEn));
  // Pinned up alone, the first side of A has the page and date of that quote too.
  assert.match(bare(sheets[0]!.split("A, sigue")[0]!), /Fuentes, consultadas el 30 de diciembre de 2026: SENAPRED[^·]*senapred\.cl\/humo-de-incendio-forestal/);
});

const out = "salgan ya a respirar aire fresco al aire libre, lejos del generador, del motor y de cualquier escape.";
const monoxide = `Si suena el detector de monóxido, aunque todos se sientan bien, o sospechas monóxido, ${out} Haz lo mismo si alguien se desmaya o tiene dolor de cabeza, mareos, náuseas, confusión o debilidad y hay o hubo encendido un calefón, una estufa a gas, parafina o leña, una cocina, una parrilla, una chimenea, un brasero, un fuego, un auto, un motor o un generador, incluso afuera cerca de una puerta o ventana. Si alguien se desmaya o está grave, no suena el detector y no hay ni hubo nada encendido, llama ya al 131 desde donde estés. Si no lo sabes, salgan a aire fresco y llama al 131. Desde aire fresco llama al 132 y, si hay síntomas o sospecha de intoxicación, también al 131. Si no hay salida segura, llama ya al 132 desde donde estés y al 131 si alguien está grave. No se queden a apagar ni a ventilar. Ayuden solo a quien puedan llevar al salir. No entren a buscar a nadie. Si alguien queda dentro, avisen al 132 desde aire fresco y pidan rescate. No vuelvan a entrar hasta que Bomberos o el equipo de emergencia lo autorice.`;
const outEn = "get everyone outside into fresh air now, away from the generator, engine and any exhaust.";
const monoxideEn = `If the carbon monoxide alarm sounds, even if everyone feels well, or you suspect carbon monoxide, ${outEn} Do the same if anyone passes out or has a headache, dizziness, nausea, confusion or weakness and a water heater, a gas, paraffin or wood stove, a cooker, a barbecue, a fireplace, a brazier, a fire, a car, an engine or a generator is or was running, even outside near a door or window. If anyone passes out or is seriously ill, no alarm is sounding and nothing that burns is or was running, call 131 now from where you are. If you do not know, get outside into fresh air and call 131. From fresh air, call the fire service (132). If anyone has symptoms or you suspect poisoning, also call 131 for an ambulance. If there is no safe way out, call 132 now from where you are, and also call 131 if anyone is seriously ill. Do not stay to switch anything off or air the place out. Help only people you can take with you as you leave. Do not go back in to look for anyone. If anyone is still inside, call 132 from fresh air, say who is inside and ask for a rescue. Do not go back in until the fire service or the emergency crew says it is safe.`;

test("carbon monoxide: the whole order in the guide and on both sides of the firewood sheet, none shorter", () => {
  assert.equal(said("humo.html").split(monoxide).length, 2);
  assert.equal(said("hoja.html").split(monoxide).length, 3);
  assert.equal(said("humo.html").split(monoxideEn).length, 2);
});

test("on paper, the page of the signs carries its own source and date: it may be pinned up alone", () => {
  const first = part("hoja.html", "go").split("A, sigue")[0]!;
  assert.match(first, /Fuentes, consultadas el 30 de diciembre de 2026: SENAPRED, senapred\.cl\/evacuacion-ante-incendios-forestales/);
});

// Somebody may read only one of these places, or find only that sheet on the wall.
const leaveNow = {
  es: "Evacúa ya por una ruta segura, sin humo ni baja visibilidad, si te lo piden (también por Alerta SAE), el fuego está cerca o avanza hacia ti, llegan cenizas, brasas o pavesas, aparecen focos cerca, sientes calor intenso u oyes el fuego, un viento fuerte o que cambia de golpe empuja humo o cenizas hacia ti, hay baja visibilidad, o el humo denso avanza hacia ti o entra donde estás.",
  en: "Evacuate now by a safe route with no smoke and clear visibility if you are told to leave, including by an SAE alert, or if fire is nearby or moving towards you, ash, embers or burning fragments are reaching you, new fires start nearby, you feel intense heat or hear the fire, a strong or suddenly changing wind pushes smoke or ash towards you, visibility is poor, or dense smoke is moving towards you or getting inside."
};
const warnings = "Si un incendio forestal puede llegar a tu sector o no sabes dónde está, evacúa también si hay olor fuerte a humo, te cuesta respirar o te arden los ojos o la garganta; y si cuidas a otros, necesitas más tiempo o tienes una sola salida, sal ya por una ruta segura, sin esperar señales. ¿Nada de eso, pero no sabes dónde está el fuego? No lo des por lejano: llama ya al 132 o a CONAF (130), di dónde estás y pregunta si debes salir.";

test("the line that sends people out is one and the same wherever it stands, and names every sign", () => {
  const all = (name: string) => [...read(name).matchAll(/<p class="[^"]*\bleave-now\b[^>]*>([\s\S]*?)<\/p>/g)].map((m) => bare(m[1]!));
  const spanish = ["humo.html", "hoja.html"].flatMap(all).filter((words) => words.startsWith("Evacúa"));
  assert.ok(spanish.length >= 5);
  for (const words of spanish) assert.equal(words, leaveNow.es);
  const english = all("humo.html").filter((words) => words.startsWith("Evacuate"));
  assert.ok(english.length >= 3);
  for (const words of english) assert.equal(words, leaveNow.en);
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
const also = "Pídela también por quien no pueda moverse solo.";
const dry = "Use siempre leña seca", smoking = "No fume al interior de su casa", draught = "Nunca cierre completamente el tiraje de su calefactor.";
const heat = "Si no se puede estar al interior del inmueble por altas temperaturas";
const rescue = "¿Debes evacuar y no puedes salir a salvo o sin ayuda? Llama ya a Bomberos (132) desde donde estés.";
const braziers = "No uses braseros en lugares cerrados, los gases de la combustión podrían ser fatales.";
const kept = [
  [rescue, "131 (SAMU)", "Se recomienda en días de preemergencia", draught, dry, smoking, symptoms, out, braziers, "es un gas venenoso", "No se queden a apagar ni a ventilar."],
  [rescue, "131 (SAMU)", breathing, ...signs, inside, embers, "Pavesas: Corresponden", "EVACUE", "130", "132", "133", "No regreses por objetos personales", "Pide ayuda o transporte", "Solo ante peligro forestal inmediato"],
  [rescue, leaveNow.es, warnings, "131 (SAMU)", "quédate adentro", heat, "En lo posible, intenta trasladarse", "Protege tus vías respiratorias (boca y nariz), usa mascarill", "concurre a un servicio de urgencias", breathing, "dolor de pecho"]
];
const onThePage = [
  rescue, leaveNow.es, warnings, "131 (SAMU)", symptoms, out, braziers, draught, dry, smoking, also, heat, breathing, inside, embers, "No se queden a apagar ni a ventilar.",
  leaveNow.en, "headache, dizziness, nausea, confusion or weakness", outEn,
  "Do not use braziers in closed places: the gases from combustion can be fatal.", "Ask for help for anyone who cannot move on their own.", "high temperatures of summer", breathingEn, insideEn, embersEn, "Do not stay to switch anything off or air the place out."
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
  for (const [name, a, b, first] of [["humo.html", "go", "stay", leaveNow.es], ["hoja.html", "go", "stay", leaveNow.es], ["humo.html", "go-en", "stay-en", leaveNow.en]] as const) {
    const html = read(name);
    assert.ok(html.indexOf(`id="${a}"`) < html.indexOf(`id="${b}"`), name);
    const words = advising(part(name, b));
    const at = words.indexOf(first);
    assert.ok(at >= 0 && at < words.search(advice), `${name} #${b}`);
    // No quoted advice comes before it.
    assert.ok(!words.slice(0, at).replaceAll(doorQuote, "").replaceAll(`«${breathing}»`, "").includes("«"), `${name} #${b}`);
  }
});

test("on every page, leaving comes first and no advice to shut oneself in precedes the condition of part B", () => {
  for (const name of pages) {
    const words = advising(said(name));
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
  assert.ok(a.includes(rescue) && a.includes("Avisa también a los vecinos, CONAF (130) o Carabineros (133). Sigue."), a);
  const b = bare(html.split("B, sigue")[1]!);
  assert.ok(b.indexOf("Con dolor de pecho, mucha dificultad para respirar, labios morados, confusión, desmayo u otra emergencia vital, llama ya al 131 (SAMU), también si estás atrapado.") >= 0 && b.includes(`${lesser} «${breathing}»`), b);
});

test("the carbon monoxide order does not wait for symptoms, and says when to go back in", () => {
  for (const name of ["humo.html", "hoja.html"]) {
    const words = said(name);
    const order = words.indexOf(out);
    for (const cause of ["Si suena el detector de monóxido, aunque todos se sientan bien", "o sospechas monóxido"])
      assert.ok(words.includes(cause) && words.indexOf(cause) < order, `${name}: ${cause}`);
    assert.match(words, /Haz lo mismo si alguien se desmaya o tiene dolor de cabeza, mareos/, name);
    assert.match(words, /No vuelvan a entrar hasta que Bomberos o el equipo de emergencia lo autorice\./, name);
  }
  assert.match(said("humo.html"), /If the carbon monoxide alarm sounds, even if everyone feels well.*get everyone outside.*Do not go back in until the fire service/);
});

test("the map gives the 131 before the number for questions, in both languages", () => {
  const home = read("index.html");
  const at = home.indexOf('href="tel:131"');
  assert.ok(at > 0 && at < home.indexOf('href="tel:6003607777"'));
  assert.match(bare(home), /Emergencia vital: SAMU 131/);
  assert.match(read("src/i18n.ts"), /sos: "Life-threatening emergency: ambulance \(SAMU\)"/);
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
  assert.match(part("humo.html", "go-en"), /chest pain.*does not protect a child from smoke.*Nor for a pet\..*Do not return to the affected area/);
});

test("the second side of B, pinned up alone, sends people out before it speaks of masks", () => {
  const side = bare(read("hoja.html").split("B, sigue")[1]!);
  assert.ok(side.indexOf(leaveNow.es) >= 0 && side.indexOf(leaveNow.es) < side.indexOf("mascarillas"), side.slice(0, 80));
});

const grave = "Con dolor de pecho, mucha dificultad para respirar, labios morados, confusión o desmayo, llama al 131 de inmediato, desde un lugar seguro o donde estés atrapado.";
const graveEn = "With chest pain, great trouble breathing, blue lips, confusion or fainting, call 131 at once, from a safe place or wherever you are trapped.";

const service = /servicio de urgencias|centro asistencial|emergency service|emergency department|health centre/;

test("wherever a page sends somebody with symptoms to a health service, the grave ones get the 131 first", () => {
  const sides = [...read("hoja.html").split(/<section class="wildfire"|<h2 class="next">/).filter((side) => service.test(side)),
    ...[read("humo.html").split("<h2>")[0]!, read("humo.html").split('<h2 id="incendio">')[1]!.split('id="go"')[0]!, ...["go", "stay", "go-en", "stay-en"].map((id) => read("humo.html").split(`id="${id}"`)[1]!)]];
  assert.ok(sides.length >= 9);
  for (const side of sides) {
    const words = bare(side);
    const to = words.search(service);
    const at = words.search(/Con dolor de pecho.{0,110}llama(?: ya)? al 131|En una emergencia vital, como dolor de pecho.{0,90}llama ya al 131|[Ww]ith chest pain.{0,90}call 131/);
    assert.ok(to >= 0 && at >= 0 && at < to, words.slice(0, 90));
  }
});

test("the back of the firewood sheet says what to do about carbon monoxide, not only what it is", () => {
  const back = bare(read("hoja.html").split("Humo de leña, sigue")[1]!.split("</main>")[0]!);
  // The back may hang alone: it gives the whole order of the front, not a shorter one.
  assert.ok(back.includes(monoxide), back);
  assert.ok(back.indexOf(rescue) >= 0 && back.indexOf(rescue) < back.indexOf(out), back);
});

const doorQuote = "«Antes de abrir una puerta, debes palparla con el dorso de la mano. Si está caliente, no la abras y sal por otro camino.»";
const house = `¿Fuego en tu casa? Sal ya: agáchate, gatea y busca una salida sin fuego ni humo. Llama al 132 desde afuera y no vuelvas a entrar. ¿Humo en el pasillo o la escalera del edificio y tu casa no se quema? Sepas o no de dónde viene, no lo cruces: cierra la puerta y llama al 132 desde donde estés. En los dos casos, nunca uses el ascensor. ${doorQuote}`;
const after = "Si al abrirla entra humo o calor, ciérrala y busca otra salida sin fuego ni humo. ¿No la hay? Llama ya al 132 desde donde estés y pide rescate. Cierra las puertas entre tú y el fuego y tapa las rendijas con toallas o ropa mojadas.";
const houseEn = "Is there a fire in your home? Get out now: get low, crawl and look for a way out with no fire and no smoke. Call 132 from outside and do not go back in. Is there smoke in the building hallway or stairs and your home is not burning? Whether or not you know where it comes from, do not go through it: close your door and call 132 from where you are.";

test("the wildfire steps are named as such, and a building on fire is sent elsewhere", () => {
  for (const name of pages) assert.doesNotMatch(said(name), /[Hh]umo de (un )?incendio\b(?! forestal)/, name);
  assert.doesNotMatch(read("src/i18n.ts"), /Humo de incendio:/);
  const landing = bare(read("humo.html").split('<h2 id="incendio">')[1]!.split('id="go"')[0]!);
  assert.match(landing, /^Si el humo es de un incendio forestal/);
  assert.ok(landing.includes(house) && landing.includes(after), landing);
  assert.ok(bare(read("humo.html").split('id="wildfire"')[1]!.split('id="go-en"')[0]!).includes(houseEn));
  // Each side may be alone on the wall.
  for (const side of read("hoja.html").split(/<section class="wildfire"|<h2 class="next">[AB], sigue/).slice(1)) {
    const words = bare(side);
    assert.ok(words.includes(house) && words.includes(after), words.slice(0, 80));
  }
});

test("whoever opens the wildfire part with their own house on fire reads that first, before the 131", () => {
  const guide = read("humo.html");
  const es = bare(guide.split('<h2 id="incendio">')[1]!.split('id="go"')[0]!);
  assert.ok(es.indexOf("¿Fuego en tu casa?") >= 0 && es.indexOf("¿Fuego en tu casa?") < es.indexOf("Emergencia vital"), es);
  const en = bare(guide.split('id="wildfire"')[1]!.split('id="go-en"')[0]!);
  assert.ok(en.indexOf("Is there a fire in your home?") >= 0 && en.indexOf("Is there a fire in your home?") < en.indexOf("Life-threatening emergency"), en);
});

test("dense smoke is a reason to leave wherever the reader lands, outside or already indoors", () => {
  const guide = read("humo.html");
  assert.ok(bare(guide.split('<h2 id="incendio">')[1]!.split('id="go"')[0]!).includes(leaveNow.es));
  assert.ok(bare(guide.split('id="wildfire"')[1]!.split('id="go-en"')[0]!).includes(leaveNow.en));
});

test("the first side of A says where to go only when there is no way out", () => {
  const first = part("hoja.html", "go").split("A, sigue")[0]!;
  assert.ok(first.includes("Solo si el fuego amenaza ya y no hay ruta de evacuación, ve a un lugar amplio, abierto, despejado y con poca vegetación si puedes llegar sin cruzar humo ni fuego."), first);
});

test("part B sends nobody through more smoke, nor lets an adult trust a surgical mask or a cloth", () => {
  for (const name of ["humo.html", "hoja.html"]) {
    const words = part(name, "stay");
    assert.match(words, /Si puedes llegar sin exponerte a más humo, ve a un lugar sin humo: «En lo posible/, name);
    assert.doesNotMatch(words, /Si puedes, vete/, name);
    assert.match(words, /usa un paño húmedo\.».{0,120}A un adulto, la quirúrgica lo protege solo en parte y el paño no basta \(EPA, Estados Unidos\): no te confíes\./, name);
  }
  assert.match(part("humo.html", "stay-en"), /If you can get somewhere smoke-free without breathing more smoke on the way, move there: .*For an adult, a surgical mask protects only in part and a cloth is not enough \(US EPA\): do not rely on them\./);
});

const milder = "Sin falta de aire ni signos graves, si tienes tos";
const milderEn = "If you have no trouble breathing or severe signs, but have a cough";

test("a grave sign is never listed among the mild ones, and the back of A has the 131 (SAMU)", () => {
  for (const name of ["humo.html", "hoja.html"]) {
    const mild = [...bare(read(name)).matchAll(/(?:Sin falta de aire ni signos graves, |If you have no trouble breathing or severe signs, )(.{0,200})/g)].map((m) => m[1]!.split("«")[0]!.split("If there is")[0]!);
    assert.ok(mild.length >= 2, name);
    for (const words of mild) assert.doesNotMatch(words, /dolor de pecho|chest pain|labios morados|blue lips/, `${name}: ${words}`);
  }
  assert.match(bare(read("hoja.html").split("A, sigue")[1]!.split("</section>")[0]!), /llama ya al 131 \(SAMU\), estés atrapado o hayas salido/);
});

test("part A tells an adult too not to trust the damp cloth", () => {
  for (const name of ["humo.html", "hoja.html"]) assert.match(part(name, "go"), /A un adulto el paño no le basta: no cruces humo confiando en él\./, name);
  assert.match(part("humo.html", "go-en"), /For an adult a cloth is not enough: do not go through smoke relying on it\./);
});

test("lesser breathing trouble has a line of its own, apart from the mild signs", () => {
  for (const [name, first, line, count] of [["humo.html", milder, breathing, 2], ["hoja.html", milder, breathing, 2], ["humo.html", milderEn, breathingEn, 2]] as const) {
    const blocks = [...read(name).matchAll(/<(p|li)\b[^>]*>([\s\S]*?)<\/\1>/g)].map((m) => m[2]!);
    const mild = blocks.filter((block) => bare(block).includes(first));
    assert.equal(mild.length, count, `${name}: ${mild.length}`);
    for (const block of mild) {
      const lines = block.split("<br>").map(bare);
      const at = lines.findIndex((words) => words.startsWith(first));
      assert.ok(at > 0, `${name}: ${bare(block).slice(0, 120)}`);
      assert.ok(lines.slice(0, at).some((words) => words.includes(line)), `${name}: no line of its own for breathing`);
      assert.doesNotMatch(lines[at]!, /urgencias|emergency department/, name);
    }
  }
});

test("the carbon monoxide order goes for any fire, and names a faint beside whatever burns", () => {
  for (const words of ["un brasero", "un fuego", "una estufa a gas, parafina o leña", "un motor o un generador", "si alguien se desmaya"]) assert.ok(monoxide.includes(words), words);
  assert.doesNotMatch(read("hoja.html"), /Monóxido de carbono, estufas a gas y parafina/);
});

test("a house on fire: the guide opens with the 132 before the 131, and no door is opened unfelt", () => {
  const top = bare(read("humo.html").split("<h2>")[0]!);
  assert.ok(top.includes(rescue) && top.indexOf(rescue) < top.indexOf("Emergencia vital"), "es");
  assert.ok(top.includes(rescueEn) && top.indexOf(rescueEn) < top.indexOf("Life-threatening emergency"), "en");
  for (const name of ["humo.html", "hoja.html"]) assert.doesNotMatch(said(name), /Si la puerta está caliente|If the door is hot/, name);
});

const rescueEn = "Do you need to evacuate but have no safe way out or need help getting out? Call the fire service (132) now from where you are.";

test("on the sheets, breathing trouble that is not grave never runs on from the grave signs", () => {
  assert.doesNotMatch(read("hoja.html"), /llama al 131\.<\/strong> (<strong>)?La falta de aire/);
  assert.equal([...read("hoja.html").matchAll(/<br><strong>La falta de aire sin signos graves/g)].length, 2);
});

test("on each of the four sides of the wildfire sheets, the house on fire is read before the 131 (SAMU)", () => {
  const sides = read("hoja.html").split(/(?=<section class="wildfire"|<h2 class="next">[AB], sigue)/).slice(1);
  assert.equal(sides.length, 4);
  for (const side of sides) {
    const words = bare(side);
    const at = words.indexOf("¿Fuego en tu casa?");
    assert.ok(at >= 0 && at < words.indexOf("131 (SAMU)"), words.slice(0, 90));
  }
});

test("carbon monoxide: nobody goes in to fetch anybody, in either language", () => {
  assert.match(monoxide, /Ayuden solo a quien puedan llevar al salir\. No entren a buscar a nadie\. Si alguien queda dentro, avisen al 132 desde aire fresco/);
  assert.match(monoxideEn, /Do not go back in to look for anyone\. If anyone is still inside, call 132 from fresh air/);
  for (const name of pages) assert.doesNotMatch(said(name), /no pueden sacarlo|you cannot take them with you/, name);
});

test("part B, after the order to leave: the last resort never through smoke or fire, and whom to tell", () => {
  const last = "Solo si el incendio forestal te amenaza de inmediato, no puedes evacuar y puedes llegar sin cruzar humo ni fuego";
  const sides = [...read("hoja.html").split('id="stay"')[1]!.split("B, sigue"), read("humo.html").split('<section id="stay">')[1]!.split("</section>")[0]!];
  for (const words of sides.map(bare)) {
    assert.ok(words.indexOf(leaveNow.es) >= 0 && words.indexOf(leaveNow.es) < words.indexOf(last), words.slice(0, 80));
    assert.ok(words.includes("Avisa también a los vecinos, CONAF (130) o Carabineros (133)."), words.slice(0, 80));
  }
});

test("part B says when to call 131 before it speaks of masks", () => {
  const sides = [read("hoja.html").split("B, sigue")[1]!, read("humo.html").split('<section id="stay">')[1]!.split("</section>")[0]!];
  for (const words of sides.map(bare)) {
    const at = words.search(/Con dolor de pecho.{0,110}llama(?: ya)? al 131/);
    assert.ok(at >= 0 && at < words.indexOf("usa mascarillas N95"), words.slice(0, 80));
  }
  const english = bare(read("humo.html").split('id="stay-en"')[1]!);
  assert.ok(english.search(/With chest pain/) >= 0 && english.search(/With chest pain/) < english.indexOf("Protect your airways"));
});

test("no call waits for whoever cannot get out: from where they are, 132, and 131 if someone is badly off", () => {
  const plain = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8").replace(/<[^>]+>/g, "");
  const guide = plain("humo.html"), sheets = plain("hoja.html");
  const count = (text: string, part: string) => text.split(part).length - 1;
  for (const page of [guide, sheets]) {
    assert.equal(count(page, "desde un lugar seguro"), count(page, "desde un lugar seguro o donde estés atrapado"));
    assert.ok(count(page, "llama al 132 y, si hay síntomas") >= 1);
    assert.equal(count(page, "llama al 132 y, si hay síntomas"), count(page, "Si no hay salida segura, llama ya al 132 desde donde estés y al 131 si alguien está grave."));
  }
  assert.ok(guide.includes("Llama ya a Bomberos (132) desde donde estés.") && guide.includes("Si alguien está grave, llama también al 131."));
  assert.equal(count(guide, "from a safe place"), count(guide, "from a safe place or wherever you are trapped"));
  assert.equal(count(guide, "From fresh air, call the fire service"), count(guide, "If there is no safe way out, call 132 now from where you are"));
});
