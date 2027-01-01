/** Backups: they come back whole, merging loses nothing, and a strange file changes nothing. */
import assert from "node:assert/strict";
import { test } from "node:test";
import "./loader.mjs";

const { mergeProgress, readBackup, writeBackup } = await import("@/lib/storage/backup");
const { emptyProgress } = await import("@/lib/storage/clean");

const lab = (change) => ({ status: "in_progress", attempts: 1, coachTier: 0, xpEarned: 0, bestPatchCode: null, draft: null, deployedCode: null, flagCaptured: false, completedAt: null, updatedAt: "2027-01-01T00:00:00.000Z", ...change });
const board = (id) => ({ id, title: "Lamp", code: "void setup() {}\nvoid loop() {}", parts: [], from: null, updatedAt: "2027-01-01" });

const A = {
  ...emptyProgress(),
  ownerSub: "someone",
  labs: { "uart-snooping": lab({ status: "completed", xpEarned: 100, bestPatchCode: "good", completedAt: "2026-12-30" }) },
  streakDays: 9,
  lastActiveOn: "2026-12-30",
  path: {
    steps: { one: { doneAt: "2026-12-29", best: 50 } },
    cards: { q1: { box: 3, due: "2027-01-20", missed: 0 } },
    activeDays: ["2026-12-29", "2026-12-30"],
    projects: { "door-lock": { code: "old", stage: 3 } },
  },
};
const B = {
  ...emptyProgress(),
  labs: { "uart-snooping": lab({ attempts: 4, draft: "my draft" }) },
  streakDays: 1,
  lastActiveOn: "2027-01-01",
  path: {
    steps: { one: { doneAt: "2027-01-01", best: 90 }, two: { doneAt: "2027-01-01", best: 100 } },
    cards: { q1: { box: 0, due: "2027-01-02", missed: 1 } },
    activeDays: ["2027-01-01"],
    projects: { "door-lock": { code: "new", stage: 1 } },
  },
};

test("a backup comes back as it was, without the account", () => {
  const text = writeBackup({ progress: A, boards: [board("x")], challengeDraft: null });
  assert.ok(!text.includes("someone"));
  assert.deepEqual(readBackup(text), { progress: { ...A, ownerSub: null }, boards: [board("x")], challengeDraft: null });
});

test("merging keeps the best of both, in either direction", () => {
  for (const merged of [mergeProgress(A, B), mergeProgress(B, A)]) {
    const entry = merged.labs["uart-snooping"];
    assert.deepEqual([entry.status, entry.attempts, entry.xpEarned, entry.bestPatchCode, entry.draft], ["completed", 4, 100, "good", "my draft"]);
    assert.deepEqual(merged.path.steps, { one: { doneAt: "2026-12-29", best: 90 }, two: { doneAt: "2027-01-01", best: 100 } });
    assert.equal(merged.path.cards.q1.box, 0, "the newer side decides what is due");
    assert.deepEqual(merged.path.activeDays, ["2026-12-29", "2026-12-30", "2027-01-01"]);
    assert.deepEqual(merged.path.projects["door-lock"], { code: "old", stage: 3 });
    assert.deepEqual([merged.streakDays, merged.lastActiveOn], [1, "2027-01-01"]);
  }
  assert.equal(mergeProgress(A, B).ownerSub, "someone");
  assert.equal(mergeProgress(B, A).ownerSub, null);
  assert.deepEqual(mergeProgress(A, A), A);
});

test("a strange or damaged file is refused or cleaned", () => {
  for (const text of ["", "hello", "null", "[]", "{}", '{"app":"other","progress":{"version":2,"labs":{}}}', '{"app":"wirecross-backup","progress":{}}']) assert.equal(readBackup(text), null, text);
  const odd = readBackup('{"app":"wirecross-backup","progress":{"version":2,"labs":{"nope":{},"uart-snooping":{"xpEarned":-5}},"path":{"cards":{"q":{"due":"soon"}},"__proto__":{"bad":1}}},"boards":[1,{"id":"a","code":""}],"challengeDraft":7}');
  assert.deepEqual(Object.keys(odd.progress.labs), ["uart-snooping"]);
  assert.equal(odd.progress.labs["uart-snooping"].xpEarned, 0);
  assert.deepEqual([odd.progress.path.cards, odd.boards, odd.challengeDraft], [{}, [], null]);
});

test("odd keys are dropped instead of changing what the object is", async () => {
  const { parseProgress } = await import("../lib/storage/clean.ts");
  const saved = JSON.parse('{"version":2,"labs":{},"path":{"steps":{"__proto__":{"doneAt":"2027-01-01","best":100}}}}');
  const { steps } = parseProgress(saved).path;
  assert.equal(steps.doneAt, undefined);
  assert.deepEqual(Object.keys(steps), []);
});

test("merging keeps project code and misses in either order", () => {
  const mine = emptyProgress();
  const theirs = emptyProgress();
  mine.path.projects.door = { code: "my code", stage: 3 };
  theirs.path.projects.door = { code: null, stage: 4 };
  mine.path.cards.q = { box: 3, due: "2027-01-20", missed: 0 };
  theirs.path.cards.q = { box: 0, due: "2027-01-02", missed: 2 };
  for (const merged of [mergeProgress(mine, theirs), mergeProgress(theirs, mine)]) {
    assert.deepEqual(merged.path.projects.door, { code: "my code", stage: 4 });
    assert.equal(merged.path.cards.q.missed, 2);
  }
});
