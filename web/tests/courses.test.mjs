/** Course sketches run, and every lab has a chapter. */
import assert from "node:assert/strict";
import { test } from "node:test";
import "./loader.mjs";

const { COURSES, loadChapter } = await import("@/lib/courses/catalog");
const { BASICS } = await import("@/lib/courses/basics");
const { Machine } = await import("@/lib/sim/machine");
const { LABS } = await import("@/lib/curriculum/all-labs");

test("every chapter loads with text", async () => {
  const slugs = new Set();
  for (const course of COURSES) {
    for (const { slug } of course.chapters) {
      const chapter = await loadChapter(course.slug, slug);
      assert.ok(chapter?.blocks.length > 5, `${course.slug}/${slug}`);
      assert.ok(!slugs.has(slug), `${slug} is used twice`);
      slugs.add(slug);
      for (const block of chapter.blocks) if (block.k === "ask") assert.ok(block.options[block.answer], slug);
    }
  }
  for (const lab of LABS) assert.ok(slugs.has(lab.slug), lab.slug);
});

test("chapters never give away a lab's answer", async () => {
  for (const course of COURSES) for (const { slug } of course.chapters) {
    const text = JSON.stringify(await loadChapter(course.slug, slug));
    for (const lab of LABS) assert.ok(!text.includes(lab.challenge.answer), `${slug} contains the answer to ${lab.slug}`);
  }
});

const say = (source, ...lines) => {
  let text = "";
  const machine = new Machine(source, { onEvent: (event) => event.kind === "tx" && (text += event.text) });
  machine.advance(200_000);
  for (const line of lines) {
    machine.send(`${line}\n`);
    machine.advance(1_200_000);
  }
  assert.equal(machine.fault, null, machine.fault?.message);
  return text;
};
const sketch = (slug) => BASICS.find((chapter) => chapter.slug === slug).blocks.find((block) => block.k === "sketch").code;

test("the basics sketches do what the chapter says", () => {
  for (const chapter of BASICS) for (const block of chapter.blocks) if (block.k === "sketch") say(block.code, ...(block.tryLines ?? []));
  assert.match(say(sketch("bits-and-bytes"), "7"), /7 {2}55 {2}0x37/);
  assert.match(say(sketch("reading-a-sketch"), "7"), /Welcome/);
  const fixed = sketch("reading-a-sketch").replace("guess = SECRET", "guess == SECRET");
  assert.match(say(fixed, "7"), /Go away/);
  assert.match(say(fixed, "42"), /Welcome/);
  assert.match(say(sketch("talking-over-serial"), "DEBUG"), /sunflower9/);

  let text = "";
  const memory = new Machine(sketch("what-a-chip-remembers"), { onEvent: (event) => event.kind === "tx" && (text += event.text) });
  for (let i = 0; i < 3; i++) {
    memory.advance(200_000);
    if (i < 2) memory.reset();
  }
  assert.match(text, /EEPROM says start number 3/);
  assert.doesNotMatch(text, /RAM says start number 2/);

  const alarm = new Machine(sketch("buttons-and-sensors"));
  alarm.setInput(14, 512);
  alarm.advance(1_000_000);
  assert.equal(alarm.pins[13], 0);
  alarm.setInput(4, 0);
  alarm.advance(1_000_000);
  assert.equal(alarm.pins[13], 255);
});
