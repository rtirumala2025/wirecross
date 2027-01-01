/** The harbor light project can be finished, and each stage catches the sketch from the stage before. */
import assert from "node:assert/strict";
import { test } from "node:test";
import "./loader.mjs";

const { loadProject } = await import("@/lib/projects/catalog");
const light = await loadProject("harbor-light");
const failed = (stage, source) => stage.check(source).filter((c) => !c.passed).map((c) => `${c.label}: ${c.detail}`);

const sketch = ({ parse, write, base = "0", play }) => `#include <EEPROM.h>
const int LAMP_PIN = 9; const int HATCH_PIN = 7; const int VERSION_AT = 0; const int LENGTH_AT = 1; const int STEPS_AT = 2; const int MAX_STEPS = 16; const int HATCH_AT = 18;
const int SLOT_B = 32; const int ACTIVE_AT = 60; const char* KEY = "amber-tide-28";
int active() { return ${base}; }
void setup() { Serial.begin(9600); pinMode(LAMP_PIN, OUTPUT); pinMode(HATCH_PIN, OUTPUT); Serial.println("READY"); }
bool install(String line) {
  if (!line.startsWith("UPDATE ")) return false;
  int a = line.indexOf(' ', 7); if (a < 0) return false;
  int version = line.substring(7, a).toInt();
  ${parse}
  ${write}
  return true;
}
void loop() {
  if (Serial.available()) { String line = Serial.readStringUntil('\\n'); line.trim(); Serial.println(install(line) ? "OK" : "REFUSED"); }
  int length = EEPROM.read(active() + LENGTH_AT);
  ${play ?? "digitalWrite(LAMP_PIN, length <= MAX_STEPS && EEPROM.read(active() + STEPS_AT + (millis() / 250) % length) == '1' ? HIGH : LOW);"}
  digitalWrite(HATCH_PIN, EEPROM.read(HATCH_AT) == '1' ? HIGH : LOW);
}`;
const write = "EEPROM.update(VERSION_AT, version); EEPROM.update(LENGTH_AT, steps.length()); for (int i = 0; i < steps.length(); i++) EEPROM.update(STEPS_AT + i, steps.charAt(i));";
const bounds = "if (steps.length() < 1 || steps.length() > MAX_STEPS) return false; for (int i = 0; i < steps.length(); i++) if (steps.charAt(i) != '0' && steps.charAt(i) != '1') return false;";
const tagged = `int b = line.indexOf(' ', a + 1); if (b < 0) return false; String steps = line.substring(a + 1, b); ${bounds}
  unsigned long tag = keyedTag(KEY, version * 100 + steps.length()); for (int i = 0; i < steps.length(); i++) tag = keyedTag(KEY, tag ^ steps.charAt(i));
  if (line.substring(b + 1) != String(tag)) return false;`;
const newer = "int installed = EEPROM.read(active() + VERSION_AT); if (installed == 255) installed = 0; if (version <= installed) return false;";
const slots = "int other = active() == 0 ? SLOT_B : 0; EEPROM.update(other + VERSION_AT, version); EEPROM.update(other + LENGTH_AT, steps.length()); for (int i = 0; i < steps.length(); i++) EEPROM.update(other + STEPS_AT + i, steps.charAt(i)); EEPROM.update(ACTIVE_AT, other == 0 ? 0 : 1);";
const base = "EEPROM.read(ACTIVE_AT) == 1 ? SLOT_B : 0";
const SOLUTIONS = [
  sketch({ parse: "String steps = line.substring(a + 1);", write }),
  sketch({ parse: `String steps = line.substring(a + 1); ${bounds}`, write }),
  sketch({ parse: tagged, write }),
  sketch({ parse: tagged + newer, write }),
  sketch({ parse: tagged + newer, write: slots, base }),
];

test("harbor light: each stage passes its solution and fails the one before", () => {
  light.stages.forEach((stage, index) => {
    assert.deepEqual(failed(stage, SOLUTIONS[index]), [], stage.id);
    if (index > 0) assert.notDeepEqual(failed(stage, SOLUTIONS[index - 1]), [], `${stage.id} should need new work`);
  });
});

test("harbor light: each attack wins before its stage and loses after", () => {
  light.stages.forEach((stage, index) => {
    if (!stage.attack) return;
    const before = stage.attack.run(SOLUTIONS[index - 1]);
    assert.ok(before.broken, `${stage.id}: ${JSON.stringify(before.lines)}`);
    const after = stage.attack.run(SOLUTIONS[index]);
    assert.ok(!after.broken, `${stage.id}: ${JSON.stringify(after.lines)}`);
  });
});

test("harbor light: a player that waits with delay() is fine too", () => {
  const play = "for (int i = 0; length <= MAX_STEPS && i < length; i++) { digitalWrite(LAMP_PIN, EEPROM.read(active() + STEPS_AT + i) == '1' ? HIGH : LOW); delay(250); }";
  assert.deepEqual(failed(light.stages[0], sketch({ parse: "String steps = line.substring(a + 1);", write, play })), []);
});

test("harbor light: shortcuts are caught", () => {
  const [, boundsStage, signedStage, rollback, plug] = light.stages;
  assert.match(failed(boundsStage, SOLUTIONS[1].replace("> MAX_STEPS", "> MAX_STEPS + 1")).join(), /hatch/);
  assert.match(failed(signedStage, SOLUTIONS[2].replace("version * 100 +", "")).join(), /was installed|did not repeat/);
  assert.match(failed(rollback, SOLUTIONS[3].replace("version <= installed", "version < installed")).join(), /Version 5 replaced/);
  assert.match(failed(rollback, SOLUTIONS[3].replace("version <= installed", "version != installed + 1")).join(), /200/);
  const early = SOLUTIONS[4].replace(" EEPROM.update(ACTIVE_AT, other == 0 ? 0 : 1);", "").replace("int other = active() == 0 ? SLOT_B : 0;", "int other = active() == 0 ? SLOT_B : 0; EEPROM.update(ACTIVE_AT, other == 0 ? 0 : 1);");
  assert.match(failed(plug, early).join(), /Power cut/);
});
