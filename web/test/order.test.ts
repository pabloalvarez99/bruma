// Whoever may have to leave and may have to stay reads, wherever they land, what to do if they
// cannot get out before any order to move.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const read = (name: string) => readFileSync(new URL(`../${name}`, import.meta.url), "utf8");
const bare = (markup: string) => markup.replace(/<head>[\s\S]*<\/head>/, "").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
const guide = read("humo.html");
const between = (from: string, to: string) => {
  const a = guide.indexOf(from), b = guide.indexOf(to, a + 1);
  assert.ok(a >= 0 && b > a, `${from} … ${to}`);
  return bare(guide.slice(a, b));
};
const faces = () => {
  const all = read("hoja.html").replace(/<head>[\s\S]*<\/head>/, "").split(/(?=<section class="wildfire"|<h2 class="next">)/).map(bare);
  assert.equal(all.length, 6);
  return { wood1: all[0]!, wood2: all[1]!, a1: all[2]!, a2: all[3]!, b1: all[4]!, b2: all[5]! };
};
const places = {
  top: () => between("</h1>", "<h2>"),
  fire: () => between('id="incendio"', 'id="wildfire"'),
  stay: () => between('<section id="stay">', 'id="wildfire"'),
  wildfire: () => between('id="wildfire"', 'id="restrictions"'),
  coAny: () => between('id="co-any"', 'id="stoves"'),
  coEn: () => between('id="co-en"', 'id="stoves"'),
};

const rescue = "¿El fuego o el humo te tienen atrapado? ¿Debes evacuar y no puedes salir a salvo o sin ayuda? Llama ya a Bomberos (132) desde donde estés. Da la ubicación y pide rescate. Si alguien está grave, llama también al 131.";
const rescueEn = "Are you trapped by fire or smoke? Do you need to evacuate but have no safe way out or need help getting out? Call the fire service (132) now from where you are. Give your location and ask to be rescued. If anyone is seriously ill, also call 131 for an ambulance.";
// Orders to get out, to move or to look for an open place.
const orders = /(?<![\p{L}])(sal|salgan|salga|evacúa|evacua|evacúen|vete|ve|dirígete|aléjate|agáchate|sácalo|trasládate|busca)(?![\p{L}])/iu;
const ordersEn = /\b(get out(side)?|get everyone outside|get the child out|get low|evacuate now|leave|go to|go where|move there|seek temporary)\b/i;

const rescueFirst = (name: string, words: string, notice: string, order: RegExp) => {
  const at = words.indexOf(notice), moved = words.search(order);
  assert.ok(at >= 0, `${name}: no rescue notice`);
  assert.ok(moved < 0 || at < moved, `${name}: «${words.slice(moved, moved + 50)}» comes before the rescue notice`);
};

test("in the guide, wherever one lands, the rescue notice comes before any order to leave or move", () => {
  for (const place of ["top", "fire", "coAny"] as const) rescueFirst(place, places[place](), rescue, orders);
  for (const place of ["top", "wildfire", "coEn"] as const) rescueFirst(`${place}, English`, places[place](), rescueEn, ordersEn);
  // Part A reads alike in both: the grave signs come before the lines about transport.
  for (const [from, grave, transport] of [['id="go">', "Con dolor de pecho", "te falta transporte"], ['id="go-en">', "With chest pain", "If you need transport"]] as const) {
    const words = between(from, "<ul");
    assert.ok(words.indexOf(grave) >= 0 && words.indexOf(grave) < words.indexOf(transport), words.slice(0, 80));
  }
});

test("on each of the six sides of paper, the rescue notice comes before any order to leave or move", () => {
  for (const [side, words] of Object.entries(faces())) rescueFirst(side, words, rescue, orders);
});

const shelter = "Solo si sabes que el incendio está lejos, no hay orden ni ninguna de las señales de arriba y el interior te protege del humo exterior, quédate adentro con puertas y ventanas cerradas, sin quemar nada. Si llega una orden o señal, evacúa sin cruzar humo.";
const evacuate = "Evacúa ya por una ruta segura, sin humo ni baja visibilidad, si te lo piden (también por Alerta SAE), el fuego está cerca o avanza hacia ti, llegan cenizas, brasas o pavesas, aparecen focos cerca, sientes calor intenso u oyes el fuego, un viento fuerte o que cambia de golpe empuja humo o cenizas hacia ti, hay baja visibilidad, o el humo denso avanza hacia ti o entra donde estás.";
const last = "Solo si el incendio forestal te amenaza de inmediato, no puedes evacuar y puedes llegar sin cruzar humo ni fuego, busca resguardo temporal en un lugar amplio, abierto, despejado y con poca vegetación.";
const outside = "salgan ya a respirar aire fresco al aire libre, lejos del generador, del motor y de cualquier escape.";
const call = "Llama ya a Bomberos (132) desde donde estés.";
const hallway = "¿Humo en el pasillo o la escalera del edificio y tu casa no se quema? Sepas o no de dónde viene, no lo cruces: cierra la puerta y llama al 132 desde donde estés.";
const home = "¿Fuego en tu casa? Sal ya: agáchate, gatea y busca una salida sin fuego ni humo. Llama al 132 desde afuera y no vuelvas a entrar.";
const grave = "Con dolor de pecho, mucha dificultad para respirar, labios morados, confusión o desmayo, llama al 131 de inmediato, desde un lugar seguro o donde estés atrapado.";
const gravePaper = "llama ya al 131 (SAMU)";
const breathless = "La falta de aire sin signos graves va a urgencias, incluso si es asma.";
const mild = "Sin falta de aire ni signos graves, si tienes tos, garganta irritada, latido acelerado, picor en los ojos, dolor de cabeza u otros síntomas de asma, «acuda al centro asistencial más cercano.»";

type Where = keyof typeof places | keyof ReturnType<typeof faces>;
// Ten people, what each must find, where, and what may not be read before it.
const situations: [string, Where[], string, string[]][] = [
  ["asthma, stinging eyes, clean indoors", ["top", "a1", "a2", "b1", "b2"], "quédate", []],
  ["asthma, stinging eyes: the words", ["top", "fire", "b1", "b2"], shelter, []],
  ["smoke of unknown origin in the only way out", ["fire", "a1", "a2", "b1", "b2"], call, [hallway, "Evacúa"]],
  ["smoke in the hallway: do not cross it", ["fire", "a1", "a2", "b1", "b2"], hallway, []],
  ["fire in one's own home", ["fire", "a1", "a2", "b1", "b2"], home, ["No cruces humo"]],
  ["fire on the hill, no order yet", ["top", "fire", "b1", "b2"], evacuate, ["quédate adentro"]],
  ["detector sounds beside a generator", ["coAny", "wood1", "wood2"], outside, ["puertas y ventanas cerradas"]],
  ["bedridden and told to evacuate", ["top", "fire", "a1", "a2", "b1", "b2"], call, ["Evacúa ya", "Evacua de inmediato"]],
  ["chest pain while the house still protects", ["top", "fire", "stay"], grave, ["quédate adentro", "urgencias"]],
  ["chest pain, on paper", ["a1", "a2", "b1", "b2"], gravePaper, ["quédate adentro", "urgencias"]],
  ["asthma, short of breath, no grave sign", ["top", "fire", "a1", "a2", "b1", "b2"], breathless, ["acuda al centro asistencial"]],
  ["road cut, a clearing within reach", ["top", "fire", "b1", "b2"], call, [last]],
  ["road cut: the open place, as a last resort", ["stay", "b1", "b2"], last, ["Dirígete"]],
  ["a cough and nothing else", ["fire", "a2", "b2"], mild, []],
];

test("each of the ten situations finds its sentence before any that contradicts it", () => {
  const sheet = faces();
  const wrong: string[] = [];
  for (const [who, where, sentence, not] of situations) {
    for (const place of where) {
      const words = place in places ? places[place as keyof typeof places]() : sheet[place as keyof typeof sheet];
      const at = words.indexOf(sentence);
      if (at < 0) wrong.push(`${who}, ${place}: missing`);
      else for (const other of not) if (words.slice(0, at).includes(other)) wrong.push(`${who}, ${place}: «${other}» comes first`);
    }
  }
  const en = places.wildfire();
  if (!en.includes("Call the fire service (132) now from where you are. Give your location and ask to be rescued.")) wrong.push("tourist, #wildfire: missing");
  assert.deepEqual(wrong, []);
});

test("a house on fire is not told to stay behind a door for the smoke, and every door is felt first", () => {
  for (const words of [places.fire(), ...Object.values(faces()).slice(2)]) {
    assert.ok(words.includes(`${home} ${hallway} En los dos casos, nunca uses el ascensor. «Antes de abrir una puerta, debes palparla con el dorso de la mano.`), words.slice(0, 90));
  }
  assert.ok(places.wildfire().includes("Is there a fire in your home? Get out now: get low, crawl and look for a way out with no fire and no smoke. Call 132 from outside and do not go back in. Is there smoke in the building hallway or stairs and your home is not burning? Whether or not you know where it comes from, do not go through it: close your door and call 132 from where you are. In both cases, never use the lift (elevator). Before opening a door, feel it with the back of your hand."));
});
