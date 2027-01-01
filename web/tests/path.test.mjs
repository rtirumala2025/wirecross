/** The daily path: drills, order, unlocking and when questions come back. */
import assert from "node:assert/strict";
import { test } from "node:test";
import "./loader.mjs";

const { CATALOG } = await import("@/lib/curriculum/catalog");
const { loadDrill, loadQuestions } = await import("@/lib/path/load-drills");
const { addDays, dueCards, emptyPath, gradeCard, mix, nextDue, practiceCards, shuffleOptions } = await import("@/lib/path/session");
const { PATH, nextStep, stepStates } = await import("@/lib/path/steps");
const { buildLesson } = await import("@/lib/path/build-lesson");

const drills = Object.fromEntries(await Promise.all(CATALOG.map(async ({ slug }) => [slug, await loadDrill(slug)])));
const base = { version: 2, ownerSub: null, profile: null, labs: {}, streakDays: 0, lastActiveOn: null, path: emptyPath() };
const done = { status: "completed", xpEarned: 1 };
const step = (best = 100) => ({ doneAt: "2027-01-01T00:00:00Z", best });
/** Repeatable dice. */
const dice = (seed = 7) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

test("every lab has a well-formed drill", () => {
  const ids = new Set();
  for (const { slug } of CATALOG) {
    const drill = drills[slug];
    assert.ok(drill, slug);
    for (const part of ["idea", "picture", "remember"]) assert.ok(drill.primer[part].length > 20, `${slug} ${part}`);
    assert.ok(drill.questions.length >= 4, slug);
    for (const question of drill.questions) {
      assert.ok(question.id.startsWith(`${slug}.`) && !ids.has(question.id), question.id);
      ids.add(question.id);
      assert.ok(question.why.length >= 40, question.id);
      if (question.kind === "line") {
        assert.ok(question.code.split("\n")[question.answer]?.trim(), question.id);
        assert.doesNotMatch(question.why, /\bline \d/i, `${question.id} names a line number`);
      } else {
        assert.equal(new Set(question.options).size, question.options.length, question.id);
        assert.ok(question.options[question.answer], question.id);
      }
    }
  }
});

test("the right answer cannot be guessed from its length", () => {
  const choices = Object.values(drills).flatMap((drill) => drill.questions.filter((q) => q.kind === "choice"));
  const longest = choices.filter((q) => q.options[q.answer].length === Math.max(...q.options.map((o) => o.length)));
  assert.ok(longest.length / choices.length < 0.3, `${longest.length} of ${choices.length}`);
});

test("no drill gives away a lab's answer", async () => {
  const { LABS } = await import("@/lib/curriculum/all-labs");
  const text = JSON.stringify(drills);
  for (const lab of LABS) assert.ok(!text.includes(lab.challenge.answer), lab.slug);
});

test("the path runs drill, lab, a review every two labs, a check, then any project", () => {
  assert.deepEqual(
    PATH.filter((s) => s.unitId === "u3").map((s) => s.kind),
    ["drill", "lab", "drill", "lab", "review", "drill", "lab", "drill", "lab", "review", "drill", "lab", "check", "project"],
  );
  assert.equal(new Set(PATH.map((s) => s.id)).size, PATH.length);
});

test("steps open in order, and a failed check stays next", () => {
  assert.equal(nextStep(base, false).id, "drill-uart-snooping");
  const drilled = { ...base, path: { ...emptyPath(), steps: { "drill-uart-snooping": step() } } };
  assert.equal(nextStep(drilled, false).id, "lab-uart-snooping");
  assert.equal(stepStates(base, false).get("review-u1-1").state, "locked");

  // Someone who solved labs before drills existed is not sent back to warm-ups.
  const unit1 = CATALOG.filter((lab) => lab.unitId === "u1");
  const labs = Object.fromEntries(unit1.map((lab) => [lab.slug, done]));
  assert.equal(nextStep({ ...base, labs }, false).id, "review-u1-1");
  const steps = { "review-u1-1": step(), "review-u1-2": step(), "check-u1": step(60) };
  assert.equal(nextStep({ ...base, labs, path: { ...emptyPath(), steps } }, false).id, "check-u1");
  const passed = { ...steps, "check-u1": step(80) };
  assert.equal(nextStep({ ...base, labs, path: { ...emptyPath(), steps: passed } }, false).id, "drill-ssh-default-creds");
  // A guest who finished Unit 1 has nothing open next, and is asked to sign in.
  const guest = { ...base, labs, path: { ...emptyPath(), steps: passed } };
  assert.equal(nextStep(guest, true), undefined);
  assert.ok(stepStates(guest, true).get("drill-ssh-default-creds").needsSignIn);
});

test("questions come back sooner when missed and later when remembered", () => {
  const day = "2027-02-27";
  assert.equal(addDays(day, 3), "2027-03-02");
  const missed = gradeCard(undefined, false, day);
  assert.deepEqual(missed, { box: 0, due: "2027-02-28", missed: 1 });
  const first = gradeCard(missed, true, missed.due);
  assert.equal(first.due, addDays(missed.due, 3));
  const second = gradeCard(first, true, first.due);
  assert.equal(second.due, addDays(first.due, 7));
  assert.deepEqual(gradeCard(second, true, first.due), second, "early practice does not push it away");
  assert.equal(gradeCard(second, false, second.due).box, 0);

  const path = { ...emptyPath(), cards: { a: { box: 2, due: "2027-03-09", missed: 0 }, b: missed, c: { box: 1, due: "2027-02-20", missed: 0 } } };
  assert.deepEqual(dueCards(path, "2027-02-28"), ["c", "b"]);
  assert.deepEqual(practiceCards(path, "2027-02-28", 5), ["c", "b", "a"]);
});

test("lessons ask the right questions, and shuffling keeps the answer", async () => {
  const question = drills["uart-snooping"].questions.find((q) => q.kind === "choice");
  for (let seed = 1; seed < 20; seed++) {
    const shuffled = shuffleOptions(question, dice(seed));
    assert.equal(shuffled.options[shuffled.answer], question.options[question.answer]);
  }
  const groups = [drills["uart-snooping"].questions, drills["baud-rate-mismatch"].questions];
  const picked = mix(groups, 6, dice());
  assert.equal(picked.filter((q) => q.id.startsWith("uart-snooping.")).length, 3);

  const today = "2027-01-05";
  const cards = { "uart-snooping.1": { box: 0, due: today, missed: 1 }, "gone-lab.1": { box: 0, due: today, missed: 1 } };
  const path = { ...emptyPath(), cards };
  const drill = await buildLesson("drill-baud-rate-mismatch", path, today, dice());
  assert.ok(drill.primer);
  assert.equal(drill.questions.at(-1).id, "uart-snooping.1");
  assert.equal((await buildLesson("check-u1", path, today, dice())).questions.length, 10);
  assert.deepEqual((await buildLesson("practice", path, today, dice())).questions.map((q) => q.id), ["uart-snooping.1"]);
  assert.deepEqual(await loadQuestions(["nope.1"]), []);
});

test("words become questions with one right answer, and come back in practice", async () => {
  const { COURSES } = await import("@/lib/courses/catalog");
  const { alike, loadWords, pickDistinct, wordQuestion } = await import("@/lib/path/words");
  for (const { slug } of COURSES) {
    const words = await loadWords(slug);
    assert.ok(words.length >= 12, slug);
    assert.equal(new Set(words.map(({ id }) => id)).size, words.length);
    assert.equal(pickDistinct(words, 6).length, 6, slug);
    for (const word of words) {
      const question = wordQuestion(word, words);
      assert.equal(question.options.length, 4, word.id);
      assert.equal(question.options[question.answer], word.term);
      for (const option of question.options.slice(1)) assert.ok(!alike(option, word.term), `${word.term} / ${option}`);
      assert.ok(!word.meaning.toLowerCase().startsWith(word.term.toLowerCase()), `${word.id} names itself`);
    }
  }
  const [word] = await loadWords("serial-physical");
  const path = { ...emptyPath(), cards: { [word.id]: { box: 0, due: "2027-01-01", missed: 1 }, "uart-snooping.1": { box: 1, due: "2027-01-01", missed: 0 } } };
  const { questions } = await buildLesson("practice", path, "2027-01-02", dice());
  assert.deepEqual(questions.map(({ id }) => id).sort(), ["uart-snooping.1", word.id].sort());
  assert.equal(questions.find(({ id }) => id === word.id).options.length, 4);
});

test("the next review day and its size are found", () => {
  const card = (due) => ({ box: 1, due, missed: 0 });
  const path = { ...emptyPath(), cards: { a: card("2027-01-05"), b: card("2027-01-03"), c: card("2027-01-03"), d: card("2026-12-30") } };
  assert.deepEqual(nextDue(path, "2027-01-01"), { inDays: 2, count: 2 });
  assert.equal(nextDue(emptyPath(), "2027-01-01"), null);
  assert.equal(nextDue(path, "2027-02-01"), null);
});

test("the longest streak forgives one missed day and no more", async () => {
  const { longestRun } = await import("../lib/path/record.ts");
  assert.equal(longestRun([]), 0);
  assert.equal(longestRun(["2027-01-01", "2027-01-03", "2027-01-04"]), 3);
  assert.equal(longestRun(["2027-01-01", "2027-01-04", "2027-01-05", "2027-01-05"]), 2);
});

test("the reminder is a daily event at the chosen local time", async () => {
  const { reminderFile } = await import("../lib/path/reminder.ts");
  const file = reminderFile("07:05", "2027-01-01", "2027-01-01T20:00:00.000Z", "https://example.test/path");
  assert.match(file, /DTSTART:20270101T070500\r\n/);
  assert.match(file, /DTSTAMP:20270101T200000Z\r\n/);
  assert.match(file, /RRULE:FREQ=DAILY/);
  assert.equal(reminderFile("", "2027-01-01", "x", "y"), "");
  assert.equal(reminderFile("25:00", "2027-01-01", "x", "y"), "");
});

test("minutes today add up the steps finished that day", async () => {
  const { minutesOn } = await import("../lib/path/record.ts");
  const { emptyProgress } = await import("../lib/storage/clean.ts");
  const progress = emptyProgress();
  progress.path.steps["drill-uart-snooping"] = { doneAt: "2027-01-01T10:00:00.000Z", best: 100 };
  progress.labs["uart-snooping"] = { status: "completed", completedAt: "2027-01-01T11:00:00.000Z" };
  const dayOf = (iso) => iso.slice(0, 10);
  assert.equal(minutesOn(progress, "2027-01-01", dayOf), 14);
  assert.equal(minutesOn(progress, "2027-01-02", dayOf), 0);
});

test("weak topics are ranked by misses and drop once learned", async () => {
  const { weakTopics } = await import("../lib/path/record.ts");
  const { emptyProgress } = await import("../lib/storage/clean.ts");
  const progress = emptyProgress();
  const card = (box, missed) => ({ box, due: "2027-01-02", missed });
  progress.path.cards = { "uart-snooping.1": card(1, 1), "baud-rate-mismatch.1": card(1, 3), "jtag-nothing.1": card(1, 9), "uart-snooping.2": card(4, 5), "word:hardware-basics.bit": card(1, 7) };
  assert.deepEqual(weakTopics(progress).map((step) => step.id), ["drill-baud-rate-mismatch", "drill-uart-snooping"]);
});
