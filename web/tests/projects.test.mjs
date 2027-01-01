/** Each project can be finished, and each stage catches the sketch from the stage before. */
import assert from "node:assert/strict";
import { test } from "node:test";
import "./loader.mjs";

const { loadProject, PROJECTS } = await import("@/lib/projects/catalog");
const { problemWith } = await import("@/lib/projects/bench");

const lock = await loadProject("serial-door-lock");
const failed = (stage, source) => stage.check(source).filter((c) => !c.passed).map((c) => `${c.label}: ${c.detail}`);

const head = `#include <EEPROM.h>
const int LOCK_PIN = 8;
const String CODE = "7316";
`;
const openDoor = "void openDoor() { Serial.println(\"OPEN\"); digitalWrite(LOCK_PIN, HIGH); delay(3000); digitalWrite(LOCK_PIN, LOW); }\n";
const begin = 'Serial.begin(115200); pinMode(LOCK_PIN, OUTPUT); Serial.println("READY");';
const read = "if (!Serial.available()) return; String entry = Serial.readStringUntil('\\n'); entry.trim();";

const SOLUTIONS = [
  `${head}${openDoor}void setup() { ${begin} }
void loop() { ${read} if (entry == CODE) openDoor(); else Serial.println("DENIED"); }`,
  `${head}${openDoor}int wrong = 0; unsigned long lockedAt = 0;
void setup() { ${begin} }
void loop() { ${read}
  if (wrong >= 4) { if (millis() - lockedAt < 60000UL) { Serial.println("LOCKED"); return; } wrong = 0; }
  if (entry == CODE) { wrong = 0; openDoor(); } else { wrong++; lockedAt = millis(); Serial.println("DENIED"); } }`,
  `${head}${openDoor}int wrong = 0; unsigned long lockedAt = 0;
void setup() { ${begin} wrong = EEPROM.read(0); if (wrong == 255) wrong = 0; }
void loop() { ${read}
  if (wrong >= 4) { if (millis() - lockedAt < 60000UL) { Serial.println("LOCKED"); return; } wrong = 0; EEPROM.update(0, 0); }
  if (entry == CODE) { wrong = 0; EEPROM.update(0, 0); openDoor(); } else { wrong++; EEPROM.update(0, wrong); lockedAt = millis(); Serial.println("DENIED"); } }`,
  `${head}${openDoor}int wrong = 0; unsigned long lockedAt = 0;
bool sameCode(String a, String b) { if (a.length() != b.length()) return false; byte diff = 0; for (unsigned int i = 0; i < a.length(); i++) diff |= a[i] ^ b[i]; return diff == 0; }
void setup() { ${begin} wrong = EEPROM.read(0); if (wrong == 255) wrong = 0; }
void loop() { ${read}
  if (wrong >= 4) { if (millis() - lockedAt < 60000UL) { Serial.println("LOCKED"); return; } wrong = 0; EEPROM.update(0, 0); }
  if (sameCode(entry, CODE)) { wrong = 0; EEPROM.update(0, 0); openDoor(); } else { wrong++; EEPROM.update(0, wrong); lockedAt = millis(); Serial.println("DENIED"); } }`,
  `${head}${openDoor}const char* KEY = "copper-fox-29"; int wrong = 0; unsigned long lockedAt = 0; unsigned long challenge = 0; bool waiting = false;
void setup() { ${begin} wrong = EEPROM.read(0); if (wrong == 255) wrong = 0; }
void loop() { ${read}
  if (wrong >= 4) { if (millis() - lockedAt < 60000UL) { Serial.println("LOCKED"); return; } wrong = 0; EEPROM.update(0, 0); }
  if (entry == "HELLO") { EEPROM.get(4, challenge); challenge++; EEPROM.put(4, challenge); waiting = true; Serial.print("CHALLENGE "); Serial.println(challenge); return; }
  bool good = waiting && entry.startsWith("ANSWER ") && entry.substring(7) == String(keyedTag(KEY, challenge));
  waiting = false;
  if (good) { wrong = 0; EEPROM.update(0, 0); openDoor(); } else { wrong++; EEPROM.update(0, wrong); lockedAt = millis(); Serial.println("DENIED"); } }`,
];

test("every listed project loads and its starter runs", async () => {
  for (const { slug } of PROJECTS) {
    const project = await loadProject(slug);
    assert.equal(project.slug, slug);
    assert.equal(problemWith(project.starter), null);
    assert.notDeepEqual(failed(project.stages[0], project.starter), []);
  }
});

test("door lock: each stage passes its solution and fails the one before", () => {
  assert.equal(lock.stages.length, SOLUTIONS.length);
  lock.stages.forEach((stage, index) => {
    assert.deepEqual(failed(stage, SOLUTIONS[index]), [], stage.id);
    if (index > 0) assert.notDeepEqual(failed(stage, SOLUTIONS[index - 1]), [], `${stage.id} should need new work`);
  });
});

test("door lock: each attack wins before its stage and loses after", () => {
  lock.stages.forEach((stage, index) => {
    if (!stage.attack) return;
    const before = stage.attack.run(SOLUTIONS[index - 1]);
    assert.ok(before.broken, `${stage.id}: ${JSON.stringify(before.lines)}`);
    const after = stage.attack.run(SOLUTIONS[index]);
    assert.ok(!after.broken, `${stage.id}: ${JSON.stringify(after.lines)}`);
  });
});

test("door lock: shortcuts are caught", () => {
  const [, lockout, power, timing, replay] = lock.stages;
  const random = SOLUTIONS[4].replace("EEPROM.get(4, challenge); challenge++; EEPROM.put(4, challenge);", "challenge = random(1, 1000000);");
  assert.match(failed(replay, random).join(), /power cut/);
  const noise = random.replace("wrong = EEPROM.read(0);", "randomSeed(analogRead(A0)); wrong = EEPROM.read(0);");
  assert.match(failed(replay, noise).join(), /power cut/, "40 noise values are not enough");
  const reusable = SOLUTIONS[4].replace("\n  waiting = false;\n", "\n");
  assert.match(failed(replay, reusable).join(), /second time/);
  const late = SOLUTIONS[1].replace("if (wrong >= 4)", "if (wrong >= 4 && entry != CODE)");
  assert.match(failed(lockout, late).join(), /lockout/);
  const forever = SOLUTIONS[1].replace("60000UL", "6000000UL");
  assert.match(failed(lockout, forever).join(), /still refused/);
  const factory = SOLUTIONS[2].replace("if (wrong == 255) wrong = 0;", "");
  assert.match(failed(power, factory).join(), /never went HIGH/);
  const early = SOLUTIONS[3].replace("diff |= a[i] ^ b[i];", "if (a[i] != b[i]) return false;");
  assert.match(failed(timing, early).join(), /microseconds/);
});
