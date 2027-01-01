/** The daily board: the same for everyone, always solvable, never solved by accident. */
import assert from "node:assert/strict";
import { test } from "node:test";
import "./loader.mjs";

const { dailyBoard, dailyNumber } = await import("@/lib/challenges/daily");
const { cleanChallenge } = await import("@/lib/challenges/clean");
const { play } = await import("@/lib/challenges/script");
const { vet } = await import("@/lib/challenges/vet");
const { addDays } = await import("@/lib/path/session");

const DAYS = Array.from({ length: 400 }, (_, index) => addDays("2027-01-01", index - 5));

test("400 days can all be solved, and none solves itself", () => {
  for (const day of DAYS) {
    const board = dailyBoard(day);
    const bad = vet(board).filter(({ passed }) => !passed);
    assert.deepEqual(bad, [], `${day} ${board.title}\n${board.code}`);
    assert.deepEqual(cleanChallenge(board), board, day);
  }
});

test("a day is always the same board, and neighbours differ", () => {
  assert.deepEqual(dailyBoard("2027-03-04"), dailyBoard("2027-03-04"));
  for (let i = 1; i < DAYS.length; i++) assert.notEqual(dailyBoard(DAYS[i]).title, dailyBoard(DAYS[i - 1]).title);
  assert.equal(dailyNumber("2027-01-01"), 1);
  assert.equal(dailyNumber("2028-01-01"), 366);
  const ten = (from) => new Set(DAYS.slice(from, from + 60).map((day) => dailyBoard(day).code));
  assert.equal(ten(5).size, 60, "no board repeats within two months");
});

test("a few blind guesses do not open it", () => {
  const steps = ["1", "0000", "HELLO", "OPEN", "CODE 1234", "500"].map((text) => ({ do: "send", text }));
  for (const day of DAYS.slice(0, 60)) assert.ok(!play(dailyBoard(day).code, steps).rose.has(8), day);
});
