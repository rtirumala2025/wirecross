/** Workshop boards: templates run, links survive a round trip, and bad links are refused. */
import assert from "node:assert/strict";
import { test } from "node:test";
import "./loader.mjs";

const { BLANK, TEMPLATES } = await import("@/lib/workshop/templates");
const { cleanBoard } = await import("@/lib/workshop/board-data");
const { pack, unpack } = await import("@/lib/workshop/link");
const { Machine } = await import("@/lib/sim/machine");

function board({ code }, inputs = []) {
  let text = "";
  const machine = new Machine(code, { onEvent: (event) => event.kind === "tx" && (text += event.text) });
  for (const [pin, value] of inputs) machine.setInput(pin, value);
  const ms = (n) => machine.advance(n * 1000);
  ms(100);
  return { machine, ms, text: () => text, hold: (pin, time) => (machine.setInput(pin, 0), ms(time), machine.setInput(pin, null), ms(50)) };
}
const template = (id) => TEMPLATES.find((item) => item.id === id);

test("every template is a valid board that runs", () => {
  for (const item of [BLANK, ...TEMPLATES]) {
    const clean = cleanBoard(item);
    assert.deepEqual(clean.parts, item.parts, item.title);
    const { machine, ms } = board(item);
    ms(2000);
    assert.equal(machine.fault, null, `${item.title}: ${machine.fault?.message}`);
  }
});

test("the knock lock opens for its rhythm only", () => {
  const lock = board(template("secret-knock"));
  for (const time of [100, 100, 100]) lock.hold(4, time);
  lock.ms(1500);
  assert.equal(lock.machine.pins[8], 0);
  for (const time of [100, 100, 500]) lock.hold(4, time);
  lock.ms(1500);
  assert.equal(lock.machine.pins[8], 255, lock.text());
});

test("the tripwire trips and resets", () => {
  const wire = board(template("tripwire"), [[14, 512]]);
  wire.ms(500);
  assert.equal(wire.machine.pins[13], 0);
  wire.machine.setInput(14, 900);
  wire.ms(200);
  assert.equal(wire.machine.pins[13], 255);
  wire.hold(4, 200);
  wire.ms(200);
  assert.equal(wire.machine.pins[13], 0);
});

test("the remote refuses its own recording", () => {
  const remote = board(template("signed-button"));
  remote.hold(4, 100);
  remote.ms(2000);
  assert.match(remote.text(), /Car: unlocked/);
  remote.machine.send(`${/\d+:\d+/.exec(remote.text())[0]}\n`);
  remote.ms(500);
  assert.match(remote.text(), /seen that one before/);
  remote.machine.send("2:12345\n");
  remote.ms(500);
  assert.match(remote.text(), /bad tag/);
});

test("links survive a round trip and damaged ones are refused", async () => {
  const { title, code, parts } = template("morse");
  const link = await pack({ title, code, parts });
  assert.match(link, /^[\w-]+$/);
  assert.deepEqual(cleanBoard(await unpack(link)), { title, code, parts });
  assert.equal(await unpack(link.slice(0, 40)), null);
  assert.equal(await unpack("not a link!"), null);
  assert.equal(await unpack(await pack("x".repeat(300_000))), null, "a link must not expand without limit");
});

test("boards from outside are cleaned", () => {
  assert.equal(cleanBoard(null), null);
  assert.equal(cleanBoard({ code: " " }), null);
  assert.equal(cleanBoard({ code: "x".repeat(20_001) }), null);
  const clean = cleanBoard({
    title: "t".repeat(100),
    code: "void setup() {}",
    parts: [{ kind: "led", pin: 13, label: "a" }, { kind: "led", pin: 13, label: "same pin" }, { kind: "laser", pin: 2, label: "b" }, { kind: "sensor", pin: 2, label: "not analog" }, { kind: "toString", pin: 3, label: "c" }, 7],
  });
  assert.equal(clean.title.length, 60);
  assert.deepEqual(clean.parts, [{ kind: "led", pin: 13, label: "a" }]);
});
