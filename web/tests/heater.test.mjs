/** The heater project can be finished, and each stage catches the sketch from the stage before. */
import assert from "node:assert/strict";
import { test } from "node:test";
import "./loader.mjs";

const { loadProject } = await import("@/lib/projects/catalog");
const failed = (stage, source) => stage.check(source).filter((c) => !c.passed).map((c) => `${c.label}: ${c.detail}`);
const heater = await loadProject("greenhouse-heater");
const heaterSketch = ({ extra = "", setup = "", accept, heat }) => `#include <EEPROM.h>
const int HEATER_PIN = 9; const int TEMP_PIN = A0; int target = 0; unsigned long heard = 0; unsigned long last = 0; const char* KEY = "moss-lantern-51";
int celsius() { return analogRead(TEMP_PIN) / 20; }
${extra}
void setup() { Serial.begin(9600); pinMode(HEATER_PIN, OUTPUT); Serial.println("READY"); ${setup} }
void loop() {
  if (Serial.available()) { String line = Serial.readStringUntil('\\n'); line.trim(); if (take(line)) Serial.println("OK"); else Serial.println("REFUSED"); }
  digitalWrite(HEATER_PIN, ${heat} ? HIGH : LOW);
}
bool take(String line) { if (!line.startsWith("SET ")) return false; ${accept} return true; }`;
const inLimits = "long degrees = line.substring(4).toInt(); if (degrees < 5 || degrees > 30) return false; target = degrees;";
const safeHeat = "(target > 0 && millis() - heard < 90000UL && analogRead(TEMP_PIN) > 20 && analogRead(TEMP_PIN) < 1000 && celsius() < target)";
const signedAccept = `int a = line.indexOf(' ', 4); if (a < 0) return false; int b = line.indexOf(' ', a + 1); if (b < 0) return false;
  long degrees = line.substring(4, a).toInt(); unsigned long count = line.substring(a + 1, b).toInt();
  if (line.substring(b + 1) != String(keyedTag(KEY, count * 100 + degrees))) return false;
  if (count <= last) return false; if (degrees < 5 || degrees > 30) return false;
  last = count; target = degrees; heard = millis();`;
const HEATERS = [
  heaterSketch({ accept: "target = line.substring(4).toInt();", heat: "(celsius() < target)" }),
  heaterSketch({ accept: inLimits, heat: "(celsius() < target)" }),
  heaterSketch({ accept: `${inLimits} heard = millis();`, heat: safeHeat }),
  heaterSketch({ accept: signedAccept, heat: safeHeat }),
  heaterSketch({ accept: signedAccept.replace("last = count;", "last = count; EEPROM.put(0, last);"), setup: "EEPROM.get(0, last); if (last == 4294967295UL) last = 0;", heat: safeHeat }),
];

test("heater: each stage passes its solution and fails the one before", () => {
  heater.stages.forEach((stage, index) => {
    assert.deepEqual(failed(stage, HEATERS[index]), [], stage.id);
    if (index > 0) assert.notDeepEqual(failed(stage, HEATERS[index - 1]), [], `${stage.id} should need new work`);
  });
});

test("heater: each attack wins before its stage and loses after", () => {
  heater.stages.forEach((stage, index) => {
    if (!stage.attack) return;
    const before = stage.attack.run(HEATERS[index - 1]);
    assert.ok(before.broken, `${stage.id}: ${JSON.stringify(before.lines)}`);
    const after = stage.attack.run(HEATERS[index]);
    assert.ok(!after.broken, `${stage.id}: ${JSON.stringify(after.lines)}`);
  });
});

test("heater: shortcuts are caught", () => {
  const [, limits, silence, signed, power] = heater.stages;
  assert.match(failed(limits, HEATERS[1].replace("long degrees", "int degrees")).join(), /65564/);
  assert.match(failed(limits, HEATERS[1].replace("return false; target", "target = 0; target")).join(), /300|forgot/);
  assert.match(failed(silence, HEATERS[2].replace("> 20 &&", ">= 0 &&")).join(), /sensor read 0/);
  assert.match(failed(silence, HEATERS[2].replace("90000UL", "10000UL")).join(), /gave up/);
  assert.match(failed(signed, HEATERS[3].replace("if (count <= last) return false;", "")).join(), /old number/);
  assert.match(failed(signed, HEATERS[3].replace("int a =", "heard = millis(); int a =")).join(), /forged commands kept/);
  assert.match(failed(power, HEATERS[4].replace("if (last == 4294967295UL) last = 0;", "")).join(), /first command was refused/);
  const oneByte = HEATERS[4].replace("EEPROM.put(0, last)", "EEPROM.write(0, last)").replace("EEPROM.get(0, last); if (last == 4294967295UL)", "last = EEPROM.read(0); if (last == 255)");
  assert.match(failed(power, oneByte).join(), /power cut/);
});
