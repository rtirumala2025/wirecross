/** Line diffs between starter code and a learner's edit. */
import assert from "node:assert/strict";
import { test } from "node:test";
import "./loader.mjs";

const { diffLines } = await import("@/lib/diff");

test("kept, removed and added lines stay in order", () => {
  assert.deepEqual(diffLines("a\nb\nc", "a\nx\nc\nd"), [
    { kind: "same", text: "a" },
    { kind: "removed", text: "b" },
    { kind: "added", text: "x" },
    { kind: "same", text: "c" },
    { kind: "added", text: "d" },
  ]);
  assert.deepEqual(diffLines("a\nb", "a\nb"), [
    { kind: "same", text: "a" },
    { kind: "same", text: "b" },
  ]);
});
