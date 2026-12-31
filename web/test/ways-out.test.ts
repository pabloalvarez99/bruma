// Smoke kills before the flames do. Read in fear and at night, no line may send somebody through it,
// keep somebody where the danger is, or put anything before the call that saves them.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";

const read = (name: string) => readFileSync(new URL(`../${name}`, import.meta.url), "utf8");
const bare = (markup: string) => markup.replace(/<head>[\s\S]*<\/head>/, "").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
const pages = readdirSync(new URL("..", import.meta.url)).filter((file) => file.endsWith(".html"));
const sides = read("hoja.html").replace(/<head>[\s\S]*<\/head>/, "").split(/(?=<section class="wildfire"|<h2 class="next">)/).map(bare);
const guide = read("humo.html");
const landing = bare(guide.split('<h2 id="incendio">')[1]!.split('id="go"')[0]!);
const landingEn = bare(guide.split('id="wildfire"')[1]!.split('id="go-en"')[0]!);

test("a way out is one with neither fire nor smoke, whoever knows where the smoke comes from or not", () => {
  for (const name of pages) {
    const words = bare(read(name));
    // «Without fire» alone lets a stairwell full of smoke pass for a way out.
    assert.doesNotMatch(words, /sin fuego(?! ni humo)|without fire|no fire(?! and no smoke)/i, name);
    // Whoever knows that the neighbour's flat is burning is not excused from the rule.
    assert.doesNotMatch(words, /de origen desconocido|of unknown origin/i, name);
  }
  assert.equal(sides.length, 6);
  for (const words of [landing, ...sides.slice(2)]) {
    assert.match(words, /busca una salida sin fuego ni humo\./);
    assert.match(words, /¿Humo en el pasillo o la escalera del edificio y tu casa no se quema\? Sepas o no de dónde viene, no lo cruces: cierra la puerta y llama al 132 desde donde estés\./);
  }
  assert.match(landingEn, /look for a way out with no fire and no smoke\./);
  assert.match(landingEn, /Is there smoke in the building hallway or stairs and your home is not burning\? Whether or not you know where it comes from, do not go through it: close your door and call 132 from where you are\./);
  assert.match(bare(guide.split('<section id="stay">')[1]!), /Si hay humo en el pasillo o la escalera y tu casa no se quema, no lo cruces, sepas o no de dónde viene/);
  assert.match(bare(guide.split('id="stay-en"')[1]!), /If there is smoke in the hallway or stairs and your home is not burning, do not go through it, whether or not you know where it comes from/);
});

test("with no way out of a house on fire, one calls first, as MINSAL puts it, and then shuts out the smoke; the lift is never a way out", () => {
  for (const words of [landing, ...sides.slice(2)]) {
    assert.match(words, /nunca uses el ascensor/);
    assert.match(words, /¿No la hay\? Llama ya al 132 desde donde estés y pide rescate\. Cierra las puertas entre tú y el fuego y tapa las rendijas con toallas o ropa mojadas\./);
  }
  assert.match(landingEn, /never use the lift \(elevator\)/);
  assert.match(landingEn, /Is there none\? Call 132 now from where you are and ask to be rescued\. Close the doors between you and the fire and block the gaps with wet towels or clothes\./);
});

test("a faint calls the 131 at once; carbon monoxide, or not knowing, has everybody taken outside first", () => {
  const es = [bare(guide.split('id="co-any"')[1]!.split('id="co-en"')[0]!), ...sides.slice(0, 2)];
  for (const words of es) {
    // The gas has no smell and no colour: «no sign of it» reads as «I see nothing».
    assert.doesNotMatch(words, /sin causa clara|ninguna señal de monóxido/);
    // The faint and the other symptoms share one condition: something that burns is or was on.
    assert.match(words, /Haz lo mismo si alguien se desmaya o tiene dolor de cabeza, mareos, náuseas, confusión o debilidad y hay o hubo encendido /);
    assert.match(words, /Si alguien se desmaya o está grave, no suena el detector y no hay ni hubo nada encendido, llama ya al 131 desde donde estés\. Si no lo sabes, salgan a aire fresco y llama al 131\./);
  }
  const en = bare(guide.split('id="co-en"')[1]!.split('id="stoves"')[0]!);
  assert.doesNotMatch(en, /for no clear reason|no sign of carbon monoxide/);
  assert.match(en, /Do the same if anyone passes out or has a headache, dizziness, nausea, confusion or weakness and .* is or was running/);
  assert.match(en, /If anyone passes out or is seriously ill, no alarm is sounding and nothing that burns is or was running, call 131 now from where you are\. If you do not know, get outside into fresh air and call 131\./);
});

test("the carbon monoxide order names what people have at home: water heaters, gas and paraffin too", () => {
  const top = bare(guide.split("<h2>")[0]!);
  for (const words of [bare(guide.split('id="co-any"')[1]!.split('id="co-en"')[0]!), ...sides.slice(0, 2)])
    assert.match(words, /encendido un calefón, una estufa a gas, parafina o leña, una cocina, una parrilla, una chimenea, un brasero, un fuego, un auto, un motor o un generador, incluso afuera cerca de una puerta o ventana\./);
  assert.match(bare(guide.split('id="co-en"')[1]!), /a water heater, a gas, paraffin or wood stove, a cooker, a barbecue, a fireplace, a brazier, a fire, a car, an engine or a generator is or was running, even outside near a door or window\./);
  // The short line at the top says what to suspect it by.
  assert.match(top, /sospechas monóxido \(dolor de cabeza, mareos o desmayo con un calefón, estufa, brasero o motor encendido\)/);
  assert.match(top, /you suspect carbon monoxide \(headache, dizziness or fainting with a water heater, stove, brazier or engine running\)/);
});

test("the order to take a child out carries its condition with it: a way with neither smoke nor fire", () => {
  const go = (html: string) => bare(html.split('id="go"')[1]!.split("</section>")[0]!);
  for (const words of [go(guide), sides[3]!]) {
    assert.doesNotMatch(words, /sácalo ya/i);
    assert.match(words, /Si debes evacuar, sal ya con el niño por una ruta sin humo ni fuego; si no la hay, no cruces: llama al 132 desde donde estés\./);
  }
  const en = bare(guide.split('id="go-en"')[1]!.split('id="stay-en"')[0]!);
  assert.doesNotMatch(en, /get the child out now/i);
  assert.match(en, /If you must evacuate, leave now with the child by a way with no smoke or fire; if there is none, do not go through it: call 132 from where you are\./);
});

const occurrences = (words: string, of: string) => [...words.matchAll(new RegExp(of, "g"))].map((m) => m.index);

test("wherever people are sent out, ash and a wind that brings smoke are reasons to go, as SENAPRED says", () => {
  for (const [words, line, least] of [[bare(guide), "Evacúa ya por una ruta segura.*?\\.", 3], [sides[3]!, "Evacúa ya por una ruta segura.*?\\.", 1], [sides[4]!, "Evacúa ya por una ruta segura.*?\\.", 1], [sides[5]!, "Evacúa ya por una ruta segura.*?\\.", 1]] as const) {
    const lines = words.match(new RegExp(line, "g")) ?? [];
    assert.ok(lines.length >= least, words.slice(0, 80));
    for (const said of lines) {
      assert.match(said, /llegan cenizas, brasas o pavesas/);
      assert.match(said, /un viento fuerte o que cambia de golpe empuja humo o cenizas hacia ti/);
      assert.match(said, /hay baja visibilidad, o el humo denso avanza hacia ti o entra donde estás/);
    }
  }
  const en = bare(guide).match(/Evacuate now by a safe route.*?\./g) ?? [];
  assert.ok(en.length >= 3);
  for (const said of en) assert.match(said, /ash, embers or burning fragments are reaching you.*a strong or suddenly changing wind pushes smoke or ash towards you.*visibility is poor, or dense smoke is moving towards you or getting inside/);
  // SENAPRED: «viento fuerte o un cambio repentino». A breeze is no reason to go, and a sign may not be left out either.
  for (const words of [bare(guide), ...sides]) assert.doesNotMatch(words.replace(/«[^»]*»/g, ""), /viento (?:suave )?que empuja|(?<!strong or suddenly changing )wind (?:that )?pushes/);
  // Never again a danger sign that only «warns», with the advice to stay in right after it.
  for (const name of pages) assert.doesNotMatch(bare(read(name)), /alertan de peligro|are warning signs/, name);
});

test("whoever needs more time or has a single way out is told to go earlier, before any advice to stay in", () => {
  const early = "Si un incendio forestal puede llegar a tu sector o no sabes dónde está, evacúa también si hay olor fuerte a humo, te cuesta respirar o te arden los ojos o la garganta; y si cuidas a otros, necesitas más tiempo o tienes una sola salida, sal ya por una ruta segura, sin esperar señales\\.";
  const earlyEn = "If a wildfire could reach your area or you do not know where it is, also evacuate if there is a strong smell of smoke, you have trouble breathing or your eyes or throat sting; and if you care for others, need more time or have only one way out, leave now by a safe route, without waiting for signs\\.";
  const top = bare(guide.split("<h2>")[0]!), b = bare(guide.split('<section id="stay">')[1]!.split("</section>")[0]!);
  for (const [i, words] of [top, landing, b, sides[3]!, sides[4]!, sides[5]!].entries()) {
    const at = occurrences(words, early)[0] ?? -1;
    assert.ok(at >= 0 && at < words.indexOf(i === 3 ? "quédate a resguardo" : "quédate adentro"), words.slice(0, 80));
  }
  for (const words of [top, landingEn, bare(guide.split('id="stay-en"')[1]!)]) {
    const at = occurrences(words, earlyEn)[0] ?? -1;
    assert.ok(at >= 0 && at < words.indexOf("stay inside"), words.slice(0, 80));
  }
});

test("staying in is only for a fire known to be far away, with no order and none of the signs, and it ends when one comes", () => {
  let seen = 0;
  for (const words of [bare(guide), ...sides]) {
    for (const at of occurrences(words, "quédate (?:adentro|a resguardo)")) {
      seen++;
      assert.match(words.slice(Math.max(0, at - 160), at), /Solo si sabes que el incendio está lejos, (?:no hay orden ni ninguna de las señales de arriba y el interior te protege del humo exterior|sin orden ni señales de peligro), $/);
      assert.match(words.slice(at, at + 200), /^[^.]*sin quemar nada\. Si llega una orden o señal, evacúa sin cruzar humo\./);
    }
    for (const at of occurrences(words, "(?<!cannot )stay inside")) {
      seen++;
      assert.match(words.slice(Math.max(0, at - 200), at), /Only if you know the wildfire is far away, there is no evacuation order, none of the signs above is present and indoors you are protected from outdoor smoke, $/);
      assert.match(words.slice(at, at + 200), /^stay inside with doors and windows closed\. Do not burn anything indoors\. If an order or a sign comes, evacuate without going through smoke\./);
    }
  }
  assert.ok(seen >= 10, `${seen}`);
});

test("the EPA's two texts on children and respirators are both told, and the safer one is the advice", () => {
  const es = bare(guide.split('id="n95"')[1]!.split("</li>")[0]!), en = bare(guide.split('id="stay-en"')[1]!);
  assert.match(es, /ni siquiera la N95 están hechas para niños ni los protegen del humo.*Otra guía de la EPA dice que desde los 7 años puede haber tallas chicas que ajusten, pero no son equipos aprobados para niños\. Seguimos el texto más protector: lo primero es el aire limpio\./);
  assert.match(en, /even N95 masks are not made to fit children and do not protect them from smoke.*Another EPA guide says that from age 7 there may be small sizes that fit, but they are not approved for children\. We follow the safer text: clean air comes first\./);
  // The sheet that speaks of respirators may be the only paper on the wall.
  assert.match(sides[5]!, /ni siquiera la N95 están hechas para niños ni los protegen del humo.*Otra guía de la EPA dice que desde los 7 años puede haber tallas chicas que ajusten, no aprobadas para niños\. Seguimos el texto más protector\./);
});

test("an order that saves a life is as large and as bold in English as in Spanish", () => {
  // `.fine` is the small grey print of the sources: no order goes inside it.
  assert.doesNotMatch(guide, /<(?:div|section|p)[^>]*class="fine"[^>]*id="(?:wildfire|incendio|co-any|co-en)"|<div lang="en" class="fine"/);
  const strong = [...guide.matchAll(/<strong[^>]*>([\s\S]*?)<\/strong>/g)].map((m) => bare(m[1]!));
  const all = bare(guide);
  for (const order of [
    "¿El fuego o el humo te tienen atrapado?", "Are you trapped by fire or smoke?",
    "¿Fuego en tu casa? Sal ya", "Is there a fire in your home? Get out now",
    "Si suena el detector de monóxido, aunque", "If the carbon monoxide alarm sounds, even",
    "Si hay humo en el pasillo o la escalera", "If there is smoke in the hallway or stairs",
    "Evacúa ya por una ruta segura", "Evacuate now by a safe route",
  ]) {
    const written = all.split(order).length - 1;
    assert.ok(written > 0, order);
    assert.equal(strong.filter((words) => words.startsWith(order)).length, written, order);
  }
});
