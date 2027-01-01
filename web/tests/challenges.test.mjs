/** Challenges: every published one is solvable, and the checks catch ones that are not. */
import assert from "node:assert/strict";
import { test } from "node:test";
import "./loader.mjs";

const { PUBLISHED } = await import("@/lib/challenges/published/index");
const { vet } = await import("@/lib/challenges/vet");
const { cleanChallenge, sameAnswer } = await import("@/lib/challenges/clean");
const { parseScript, runTests } = await import("@/lib/challenges/script");

const failures = (challenge) => vet(challenge).filter(({ passed }) => !passed).map(({ label, detail }) => `${label}: ${detail}`);

for (const [slug, challenge] of Object.entries(PUBLISHED)) {
  test(`${slug} is complete and its solution works`, () => {
    assert.match(slug, /^[a-z0-9]+(-[a-z0-9]+)*$/);
    assert.deepEqual(cleanChallenge(JSON.parse(JSON.stringify(challenge))), challenge, "survives a link unchanged");
    assert.deepEqual(failures(challenge), []);
  });
}

const safe = PUBLISHED["vending-machine"];
const door = PUBLISHED["gossiping-door"];

test("a break-in that wins itself or cannot be won is caught", () => {
  assert.match(failures({ ...safe, win: { says: "SnackBox" } }).join(), /does not solve itself/);
  assert.match(failures({ ...safe, solution: "send SERVICE 1" }).join(), /Your solution wins/);
  assert.match(failures({ ...safe, solution: "" }).join(), /Write the steps/);
  assert.match(failures({ ...safe, solution: "on 7" }).join(), /Use only send/);
  assert.match(failures({ ...safe, code: "void setup() {" }).join(), /sketch runs/);
});

test("a repair with nothing to fix, or a broken answer, is caught", () => {
  assert.match(failures({ ...door, code: door.solution }).join(), /nothing to fix/);
  assert.match(failures({ ...door, solution: door.code }).join(), /passes every test/);
  assert.match(failures({ ...door, tests: "send 1" }).join(), /needs an on, off/);
  assert.match(failures({ ...door, tests: "" }).join(), /at least one test/);
  assert.match(failures({ ...door, tests: "jump 3" }).join(), /Line 1/);
});

test("what a sketch prints at startup counts", () => {
  const halfFixed = door.code.replace('"No. Wanted " + PIN + " but got " + typed', '"No"');
  assert.ok(runTests(halfFixed, door.tests).some(({ passed, detail }) => !passed && detail.includes("6042")));
});

test("scripts refuse bad steps and runaway waits", () => {
  for (const bad of ["on 44", "on 0", "set A0 5000", "wait soon", "says", "# only a name", "wait 120000\nwait 120000\nwait 120000", "send x\n".repeat(81)]) {
    assert.throws(() => parseScript(bad), { name: "Error" }, bad);
  }
  assert.equal(parseScript("# a\nsend 1\n\n# b\npower").length, 2);
});

test("a sketch that crashes fails its test with a reason", () => {
  const [result] = runTests("void setup() {} void loop() { int a[2]; a[5] = 1; }", "wait 100\noff 8");
  assert.equal(result.passed, false);
  assert.match(result.detail, /stopped on line/);
});

test("junk is refused or trimmed", () => {
  for (const junk of [null, 4, [], {}, { kind: "toString" }, { kind: "evil" }]) assert.equal(cleanChallenge(junk), null);
  const clean = cleanChallenge({ kind: "break", title: "x".repeat(999), level: 99, win: { on: 99 }, hints: [1, "a", "b", "c", "d"], parts: [{ kind: "led", pin: 400, label: "x" }] });
  assert.equal(clean.title.length, 60);
  assert.equal(clean.level, 1);
  assert.deepEqual(clean.win, { on: 13 });
  assert.deepEqual(clean.parts, []);
});

test("typed answers are compared forgivingly", () => {
  assert.ok(sameAnswer(" 1,023 ".replace(",", ""), "1023"));
  assert.ok(sameAnswer("Yes!", "yes"));
  assert.ok(!sameAnswer("", ""));
});
