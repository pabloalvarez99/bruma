// Wildfire smoke: leave first, shut yourself in only if you cannot. These words are in
// the HTML, so the order holds with no script and on paper, which nobody can correct.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";

const read = (name: string) => readFileSync(new URL(`../${name}`, import.meta.url), "utf8");
const said = (name: string) => read(name).replace(/<head>[\s\S]*<\/head>/, "").replace(/<[^>]+>/g, "").replace(/\s+/g, " ");
const { confine } = JSON.parse(read("scripts/safety.json")) as { confine: { pattern: string; leave: string[] } };
const advice = new RegExp(confine.pattern, "i");

test("the pattern knows the advice that shuts somebody in, however it is worded", () => {
  for (const words of ["deben permanecer en sus domicilios", "Cierre puertas y ventanas", "con puertas y ventanas cerradas", "quédese adentro",
    "eviten salir de su domicilio", "no salir al exterior", "close the windows", "stay inside"]) assert.match(words, advice);
  for (const words of ["Nunca cierre completamente el tiraje", "No fume al interior de su casa", "en espacios cerrados"]) assert.doesNotMatch(words, advice);
});

test("on every page the line about leaving comes before any advice to shut oneself in", () => {
  for (const name of readdirSync(new URL("..", import.meta.url)).filter((file) => file.endsWith(".html"))) {
    const words = said(name);
    const at = words.search(advice);
    if (at < 0) continue;
    const leave = Math.min(...confine.leave.map((line) => words.indexOf(line)).filter((i) => i >= 0));
    assert.ok(leave < at, `${name}: ${words.slice(at, at + 60)}`);
  }
});

test("the guide and the sheet give the wildfire steps in one order: leave, go, only then stay, mask, emergency", () => {
  const steps = ["Si te piden evacuar o el fuego está cerca, sal.", "Si puedes, vete a donde no haya humo:", "En lo posible, intenta trasladarse a otras zonas sin la presencia de humo.", "Solo si no puedes irte, quédate adentro con puertas y ventanas cerradas, sin quemar nada.", "En caso de que no haya un riesgo de incendio forestal inmediato o una indicación de evacuación, cierra puertas y ventanas y permanece al interior del inmueble en el que estés.", "Los grupos de riesgo como embarazadas, niños, niñas, personas mayores, asmáticas o con EPOC, deben permanecer en sus domicilios y evitar la exposición directa al humo", "Protege tus vías respiratorias", "concurre a un servicio de urgencias", "131 (SAMU)"];
  for (const name of ["humo.html", "hoja.html"]) {
    const words = said(name);
    // Whoever reads only the number 1 must not stay: it is leaving, and nothing else.
    const first = read(name).match(/<ol[^>]*(?:id|class)="fire"[^>]*>\s*<li>(.*?)<\/li>/)![1]!;
    assert.equal(first.replace(/<[^>]+>/g, ""), confine.leave[0], name);
    // From where the wildfire part begins, past the strip at the top of the guide.
    let from = words.indexOf("Si el humo es de un incendio");
    for (const step of steps) {
      const at = words.indexOf(step, from);
      assert.ok(at >= 0, `${name}: "${step}" is missing or out of order`);
      from = at + step.length;
    }
    // Said once, and inside the step for those who cannot leave.
    assert.equal(words.split("deben permanecer").length, 2, name);
    assert.ok(words.indexOf("deben permanecer") > words.indexOf("Solo si no puedes irte"), name);
  }
});
