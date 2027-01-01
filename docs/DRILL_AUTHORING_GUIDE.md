# Drill authoring guide

Each lab has one drill in `web/lib/path/drills/unit-0N.ts`, keyed by the lab's slug. Learners do it
before the lab, so the primer teaches the idea from zero. Reviews, unit checks and practice reuse
the same questions.

## Primer

| Field | Content |
| --- | --- |
| `idea` | What it is and why it is weak. Define every acronym. About 70 words. |
| `picture` | One everyday comparison that is accurate, not cute. |
| `remember` | The one rule to keep. |

## Questions

At least four per lab, one of them a `line` question (tap the one bad line of code, config or log).

- `id` is `<slug>.<number>`. Never reuse or renumber one: review dates are saved by id. Add new ones at the end.
- Use a different device than the lab, and never give away its answer or its fix.
- Exactly one option is right to an expert. Wrong options are mistakes a beginner would make.
- Keep options similar in length. The tests fail if the right answer is too often the longest.
- `why` teaches something. Do not mention line or option numbers: options are shuffled.

Run `npm run test:labs` from `web/` after any change.
