import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";
import { mayAlarm, sendAlarm } from "../src/alarm.ts";

function phone() {
  const calls: string[] = [];
  return { calls, ask: async () => (calls.push("ask"), "granted"), show: () => void calls.push("show") };
}

test("a real day is refused: no permission asked, nothing shown", async () => {
  // "reconstruction" is what the pipeline writes for a measured night.
  for (const kind of ["reconstruction", "forecast", "illustration", ""]) {
    const p = phone();
    assert.equal(mayAlarm(kind), false, kind);
    assert.equal(await sendAlarm(kind, "title", "body", p), "refused", kind);
    assert.deepEqual(p.calls, [], kind);
  }
});

test("the made-up night can raise its test notification", async () => {
  const p = phone();
  const example = JSON.parse(readFileSync(new URL("../public/data/temuco/example/manifest.json", import.meta.url), "utf8"));
  assert.equal(await sendAlarm(example.kind, "title", "body", p), "sent");
  assert.deepEqual(p.calls, ["ask", "show"]);
});

test("nothing else in the page can notify around that check", () => {
  const src = new URL("../src/", import.meta.url);
  for (const file of readdirSync(src)) {
    if (file === "alarm.ts" || !file.endsWith(".ts")) continue;
    assert.doesNotMatch(readFileSync(new URL(file, src), "utf8"), /showNotification|new Notification|requestPermission|thisPhone\./, file);
  }
});
