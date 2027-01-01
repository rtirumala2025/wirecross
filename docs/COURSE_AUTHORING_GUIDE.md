# Course authoring guide

Courses live in `web/lib/courses/` and are plain data. All chapters are open to everyone.

- `basics.ts` is the course for complete beginners. A chapter is a list of blocks (`types.ts`): text,
  lists, tables, code, a runnable `sketch` and a question. Sketches run on the simulated board, and
  `tests/courses.test.mjs` runs each of them.
- `units/unit-0N.ts` adds one chapter per lab, keyed by the lab's slug. The page puts the drill's
  primer in front of it, so do not repeat the primer.

Rules for a lab chapter:

- Use a different device and different values than the lab, and never print its answer. A test checks this.
- Explain how the mechanism works, where the weakness comes from, what an attacker sees, and what fixes it.
- `myth` is a fix that beginners believe in and that does not work.
- Leave out any fact, date or product you are not sure of. Define each acronym once.
