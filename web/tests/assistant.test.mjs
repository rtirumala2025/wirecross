/** The assistant: its examples run, common questions find the right card, and code tips are right. */
import assert from "node:assert/strict";
import { test } from "node:test";
import "./loader.mjs";

const { CARDS } = await import("@/lib/assistant/reference");
const { ask } = await import("@/lib/assistant/search");
const { reviewSketch } = await import("@/lib/assistant/review");
const { Machine } = await import("@/lib/sim/machine");
const { PUBLISHED } = await import("@/lib/challenges/published/index");
const { TEMPLATES } = await import("@/lib/workshop/templates");

test("every example runs", () => {
  assert.equal(new Set(CARDS.map(({ id }) => id)).size, CARDS.length);
  for (const { id, code } of CARDS) {
    if (!code) continue;
    const machine = new Machine(code.includes("void setup") ? code : `#include <EEPROM.h>\nvoid setup() {\n${code}\n}\nvoid loop() {}`, {});
    machine.advance(2_000_000);
    assert.equal(machine.fault, null, `${id}: ${machine.fault?.message}`);
  }
});

const QUESTIONS = {
  "why is nothing printed": "nothing-prints",
  "How do I remember something after a power cut?": "eeprom",
  "How do I wait without delay()?": "millis",
  "How do I stop people guessing?": "limit-guesses",
  "my button reads the wrong way round": "button",
  "string compare is not working": "compare-text",
  "my variable keeps resetting": "global",
  "what does analogRead return": "sensor",
  "random gives the same numbers every time": "random",
  "how to stop a replay attack": "replay",
  "make the buzzer beep": "sound",
  "expected ; before": "missing-semicolon",
  "is it legal to hack my neighbour": "legal",
  "number goes negative": "number-types",
  "connect raspberry pi to arduino uno": "voltage",
  "difference between hash and encryption": "hash-vs-encrypt",
};
for (const [question, id] of Object.entries(QUESTIONS)) {
  test(`asks: ${question}`, async () => {
    const answers = await ask(question);
    assert.ok(answers.slice(0, 2).some((answer) => answer.id === id), `got ${answers.map((answer) => answer.id)}`);
  });
}

test("course terms are found, and nonsense finds nothing", async () => {
  assert.ok((await ask("what is a baud rate")).some(({ href }) => href?.startsWith("/courses/")));
  assert.deepEqual(await ask("purple elephants dancing"), []);
  assert.deepEqual(await ask("how do I"), []);
});

const titles = (code) => reviewSketch(code).map(({ title }) => title).join("|");
const wrap = (setup, loop, top = "") => `${top}\nvoid setup() {\n${setup}\n}\nvoid loop() {\n${loop}\n}\n`;

test("slips are spotted on the right line", () => {
  assert.match(titles("void setup() {\n int a = 1\n}\nvoid loop() {}"), /Expected/);
  assert.match(titles(wrap("int x = 1; if (x = 2) x = 3;", "")), /stores a value/);
  assert.match(titles(wrap('Serial.println("hi");', "")), /never started/);
  assert.match(titles(wrap("", "digitalWrite(8, HIGH);")), /Pin 8 is written/);
  assert.match(titles(wrap("pinMode(4, INPUT);", "digitalRead(4);")), /float/);
  assert.match(titles(wrap("", "int t = millis();")), /too small/);
  assert.match(titles(wrap("", "long a = random(9);")), /repeats/);
  const door = reviewSketch(PUBLISHED["gossiping-door"].code);
  assert.deepEqual(door.map(({ line }) => line), [8, 15, 21]);
});

test("good code is left alone", () => {
  assert.equal(titles(wrap('Serial.begin(9600); // if (x = 2)\n Serial.println("if (x = 2)");', "")), "");
  for (const { title, code } of TEMPLATES) assert.ok(reviewSketch(code).length <= 1, `${title}: ${titles(code)}`);
  assert.ok(!titles(PUBLISHED["forgetful-alarm"].solution).includes("stores"));
});
