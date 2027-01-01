/** Curriculum and engine checks. Run with `npm run test:labs` (Node 23.6 or newer). */
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";
import "./loader.mjs";
import { SOLUTIONS } from "./lab-solutions.mjs";

const { LABS } = await import("@/lib/curriculum/all-labs");
const { UNITS } = await import("@/lib/curriculum/units");
const { verifyPatch } = await import("@/lib/engine/verifier");
const { checkAnswer, xpFor } = await import("@/lib/engine/coach");
const { actionLines } = await import("@/lib/engine/simulator");
const { CATALOG } = await import("@/lib/curriculum/catalog");
const { loadLab } = await import("@/lib/curriculum/load-lab");
const { EMPTY_QUERY, activity, filterLabs, labOfTheDay, milestoneFor } = await import("@/lib/curriculum/discover");

const failures = (result) => result.checks.filter((c) => !c.passed).map((c) => `${c.id}: ${c.detail}`);

test("every unit is a numbered run of plain-JSON labs ending in a boss", () => {
  assert.equal(new Set(LABS.map((l) => l.slug)).size, LABS.length);
  assert.equal(new Set(LABS.map((l) => l.challenge.answer)).size, LABS.length);
  assert.deepEqual(JSON.parse(JSON.stringify(LABS)), LABS);
  for (const lab of LABS) assert.ok(UNITS.some((u) => u.id === lab.unitId), `${lab.slug} has no unit`);
  for (const unit of UNITS) {
    const labs = LABS.filter((l) => l.unitId === unit.id);
    assert.deepEqual(labs.map((l) => l.order), labs.map((_, i) => i + 1), unit.id);
    assert.equal(labs.at(-1)?.difficulty, "boss", unit.id);
  }
});

test("topology and action references resolve", () => {
  for (const lab of LABS) {
    const nodes = new Set(lab.nodes.map((n) => n.id));
    const edges = new Set(lab.edges.map((e) => e.id));
    for (const edge of lab.edges) assert.ok(nodes.has(edge.from) && nodes.has(edge.to), `${lab.slug} ${edge.id}`);
    for (const id of lab.hardening.nodeIds) assert.ok(nodes.has(id), `${lab.slug} hardens ${id}`);
    for (const id of lab.hardening.edgeIds) assert.ok(edges.has(id), `${lab.slug} hardens ${id}`);
    assert.ok(nodes.has(lab.brief.start.nodeId), lab.slug);
    const captured = new Set(lab.actions.map((a) => a.capture?.key));
    for (const action of lab.actions) {
      for (const id of action.traffic ?? []) assert.ok(edges.has(id), `${lab.slug} traffic ${id}`);
      if (action.needs) assert.ok(captured.has(action.needs.key), `${lab.slug} needs ${action.needs.key}`);
    }
  }
});

test("every answer can be captured before the patch and not after", () => {
  for (const lab of LABS) {
    const captures = Object.fromEntries(lab.actions.filter((a) => a.capture).map((a) => [a.capture.key, a.capture.value]));
    const output = (patched) =>
      lab.actions.flatMap((a) => actionLines(a, { patched, captures }).map((line) => line[1])).join("\n");
    assert.ok(output(false).includes(lab.challenge.answer), `${lab.slug} never leaks its answer`);
    assert.ok(!output(true).includes(lab.challenge.answer), `${lab.slug} leaks after patching`);
  }
});

test("starter code and coach text do not print the answer", () => {
  for (const lab of LABS) {
    for (const text of [lab.patch.starter, ...lab.coach, lab.brief.context]) {
      assert.ok(!text.includes(lab.challenge.answer), `${lab.slug} spoils its answer`);
    }
  }
});

for (const lab of LABS) {
  test(`${lab.slug}: starter fails, reference fixes pass`, () => {
    assert.equal(verifyPatch(lab.patch, lab.patch.starter).passed, false);
    assert.equal(verifyPatch(lab.patch, "").passed, false, "an empty file must not pass");
    const solutions = SOLUTIONS[lab.slug];
    assert.ok(solutions?.length, "no reference solution");
    solutions.forEach((solve, i) => {
      assert.deepEqual(failures(verifyPatch(lab.patch, solve(lab.patch.starter))), [], `solution ${i}`);
    });
  });
}

test("fixes that only look safe are rejected", () => {
  const fails = (slug, from, to) => {
    const lab = LABS.find((l) => l.slug === slug);
    const [solve] = SOLUTIONS[slug];
    const code = solve(lab.patch.starter);
    assert.ok(code.includes(from), `${slug}: ${from}`);
    assert.equal(verifyPatch(lab.patch, code.replace(from, () => to)).passed, false, `${slug}: ${to}`);
  };
  fails("uart-snooping", `Serial.println("[BOOT] keypad ready");`, "Serial.println(ADMIN_PIN);");
  fails("uart-snooping", `Serial.println("[BOOT] keypad ready");`, "String copy = ADMIN_PIN; Serial.println(copy);");
  fails("uart-snooping", `Serial.println("[BOOT] keypad ready");`, `Serial.println("4829");`);
  fails("baud-rate-mismatch", "maint.begin(9600);", "maint.begin(1200); maint.println(SERVICE_KEY);");
  fails("ssh-default-creds", "PasswordAuthentication no", "PasswordAuthentication no\nPasswordAuthentication yes");
  fails("ssh-default-creds", "PasswordAuthentication no", "# PasswordAuthentication no");
  fails("serial-buffer-overflow", "len < sizeof(cmd) - 1", "len < sizeof(cmd)");
  fails("unsigned-ota-update", `raise ValueError("bad signature")`, "print('bad signature')");
  fails("wifi-default-ap", "maple-orbit-quartz-91", "password1234567");
  fails("can-bus-spoofing", "if (counter <= lastCounter) return;", "// if (counter <= lastCounter) return;");
});

test("rule failures always carry a message", () => {
  // `any` treats an empty message as a pass, so a blank one would let everything through.
  const walk = (rule) => [rule, ...(rule.rules ?? []).flatMap(walk)];
  for (const lab of LABS) for (const rule of lab.patch.rules.flatMap(walk)) assert.ok(rule.fail, `${lab.slug} ${rule.id}`);
});

test("flag attempts are told apart", () => {
  const lab = LABS.find((l) => l.slug === "open-telnet-daemon");
  const status = (input) => checkAnswer(lab, input, CATALOG).status;
  assert.equal(status("  "), "empty");
  assert.equal(status("telnet_sends_it_all"), "malformed");
  assert.equal(status("FLAG{ssh_default_creds_pwned}"), "other-lab");
  assert.equal(status("FLAG{nope}"), "incorrect");
  assert.equal(status(` ${lab.challenge.answer} `), "correct");
});

test("coach penalties use the deepest tier only", () => {
  assert.deepEqual([0, 1, 2, 3].map((tier) => xpFor(200, tier)), [200, 200, 180, 150]);
});

test("the backend curriculum export is current", async () => {
  const { curriculumJson, OUTPUT, catalogSource, CATALOG_OUTPUT, fixturesJson, FIXTURES_OUTPUT } = await import("../scripts/export-curriculum.mjs");
  assert.equal(readFileSync(OUTPUT, "utf8"), await curriculumJson(), "run `npm run export:curriculum`");
  assert.equal(readFileSync(CATALOG_OUTPUT, "utf8"), await catalogSource(), "run `npm run export:curriculum`");
  assert.equal(readFileSync(FIXTURES_OUTPUT, "utf8"), await fixturesJson(), "run `npm run export:curriculum`");
});

test("each lab loads from its unit's module and carries tags and a CWE", async () => {
  for (const lab of LABS) {
    assert.equal(await loadLab(lab.slug), lab, lab.slug);
    assert.ok(lab.tags.length > 0, lab.slug);
    assert.match(lab.debrief.cwe.id, /^CWE-\d+$/, lab.slug);
    assert.equal(lab.coach.length, 3, lab.slug);
  }
  assert.equal(await loadLab("no-such-lab"), undefined);
});

test("app code never pulls every lab spec into a bundle", () => {
  for (const dir of ["app", "components", "context", "lib"]) {
    for (const file of readdirSync(new URL(`../${dir}`, import.meta.url), { recursive: true })) {
      if (!/\.tsx?$/.test(file) || file.endsWith("all-labs.ts")) continue;
      const source = readFileSync(new URL(`../${dir}/${file}`, import.meta.url), "utf8");
      assert.ok(!/from\s+["'][^"']*all-labs["']/.test(source), `${dir}/${file}`);
    }
  }
});

/** Processor time, not wall time, so a busy machine does not fail the limit. */
function cpuMs(since) {
  const { user, system } = process.cpuUsage(since);
  return (user + system) / 1000;
}

test("no rule backtracks badly on a long, hostile file", () => {
  const words = ["MAX", "key", "fail", "speed", "token", "window", "verify", "if not ", "listener 1883 ", "a ", "(", "\n"];
  const rules = (rule) => [rule, ...(rule.rules ?? []).flatMap(rules)];
  for (const word of words) {
    const code = word.repeat(Math.floor(19_900 / word.length));
    for (const lab of LABS) {
      for (const rule of lab.patch.rules.flatMap(rules)) {
        const started = process.cpuUsage();
        verifyPatch({ ...lab.patch, rules: [rule] }, code);
        const took = cpuMs(started);
        assert.ok(took < 750, `${lab.slug} ${rule.id} took ${Math.round(took)} ms on repeated ${JSON.stringify(word)}`);
      }
    }
  }
});

test("no rule backtracks badly on the shape of ordinary code", () => {
  const rules = (rule) => [rule, ...(rule.rules ?? []).flatMap(rules)];
  const shapes = [
    "def apply_update():\n" + "    x = 1\n".repeat(60),
    "def apply_update():\n" + "    \n".repeat(60),
    "def apply_update():\n    if not verify(a):" + " print()".repeat(40),
    "def update():\n    if not verify_signature(a):" + " log.warn()".repeat(40),
    "bool a = " + "a&&".repeat(400) + "a;\nif (a) { x(); }",
    "/* " + "a ".repeat(2000),
    "if (counter)" + " ".repeat(8000) + "x",
  ];
  for (const code of shapes) {
    for (const lab of LABS) {
      for (const rule of lab.patch.rules.flatMap(rules)) {
        const started = process.cpuUsage();
        verifyPatch({ ...lab.patch, rules: [rule] }, code);
        const took = cpuMs(started);
        assert.ok(took < 750, `${lab.slug} ${rule.id} took ${Math.round(took)} ms on ${JSON.stringify(code.slice(0, 60))}`);
      }
    }
  }
});

test("frame checksums shown in telemetry are real", () => {
  const crc8 = (text) => {
    let c = 0;
    for (const char of text) {
      c ^= char.charCodeAt(0);
      for (let bit = 0; bit < 8; bit++) c = (c & 0x80 ? (c << 1) ^ 0x07 : c << 1) & 0xff;
    }
    return c.toString(16).toUpperCase().padStart(2, "0");
  };
  const lab = LABS.find((l) => l.slug === "missing-crc-integrity");
  const [good] = lab.actions[0].lines[0][1].split("\n");
  const [, body, sent] = /^(.*);CRC:(\w+)$/.exec(good);
  assert.equal(sent, crc8(body));
});

const saved = (completedAt, xpEarned) => ({ status: "completed", completedAt, xpEarned });
const progressOf = (labs) => ({ version: 2, ownerSub: null, profile: null, labs, streakDays: 0, lastActiveOn: null });

test("search matches titles, tags and unit names, and respects each filter", () => {
  const progress = progressOf({ "uart-snooping": saved("2026-01-02T10:00:00.000Z", 100) });
  const find = (query) => filterLabs(CATALOG, UNITS, { ...EMPTY_QUERY, ...query }, progress).map((lab) => lab.slug);
  assert.equal(find({}).length, CATALOG.length);
  assert.ok(find({ text: "i2c" }).includes("i2c-bus-sniffing"));
  assert.ok(find({ tag: "MQTT" }).every((slug) => CATALOG.find((l) => l.slug === slug).tags.includes("MQTT")));
  assert.deepEqual(find({ status: "completed" }), ["uart-snooping"]);
  assert.equal(find({ text: "uart snoop", status: "todo" }).length, 0);
  assert.equal(find({ difficulty: "boss" }).length, UNITS.length);
});

test("the lab of the day is stable for a day and only picks open labs", () => {
  const pick = (day, open = () => true) => labOfTheDay(CATALOG, day, open)?.slug;
  assert.equal(pick("2026-03-04"), pick("2026-03-04"));
  assert.equal(pick("2026-03-04", (slug) => slug === "ble-open-gatt"), "ble-open-gatt");
  assert.equal(pick("2026-03-04", () => false), undefined);
  assert.ok(new Set(Array.from({ length: 30 }, (_, i) => pick(`2026-04-${i + 1}`))).size > 10);
});

test("activity counts completions per local day", () => {
  const now = new Date(2026, 4, 10, 12);
  const at = (day) => new Date(2026, 4, day, 9).toISOString();
  const strip = activity(progressOf({ a: saved(at(10), 1), b: saved(at(10), 1), c: saved(at(4), 1), d: saved(at(1), 1) }), 7, now);
  assert.equal(strip.length, 7);
  assert.deepEqual(strip.map((entry) => entry.count), [1, 0, 0, 0, 0, 0, 2]);
});

test("milestones mark bosses and new ranks only", () => {
  const boss = CATALOG.find((lab) => lab.unitId === "u1" && lab.difficulty === "boss");
  const progress = progressOf({
    "uart-snooping": saved("2026-01-01T00:00:00.000Z", 100),
    "baud-rate-mismatch": saved("2026-01-02T00:00:00.000Z", 450),
    "i2c-bus-sniffing": saved("2026-01-03T00:00:00.000Z", 10),
    [boss.slug]: saved("2026-01-04T00:00:00.000Z", 250),
  });
  const milestone = (slug) => milestoneFor(CATALOG, UNITS, progress, slug);
  assert.equal(milestone("uart-snooping"), null);
  assert.match(milestone("baud-rate-mismatch").title, /New rank: Signal Analyst/);
  assert.equal(milestone("i2c-bus-sniffing"), null);
  assert.match(milestone(boss.slug).title, /Unit 1 boss beaten/);
});
