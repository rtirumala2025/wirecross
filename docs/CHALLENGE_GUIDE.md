# Challenge guide

A challenge is one puzzle as plain data (`web/lib/challenges/types.ts`). There are three kinds:

- **Break in**: a running board, and a goal such as "pin 7 goes on". The sketch can be hidden.
- **Fix it**: a faulty sketch and tests. It is solved when every test passes.
- **Real hardware**: parts, steps and a question whose answer shows that it was done.

Anyone can write one at `/challenges/make` and share it with a link. The whole challenge travels inside
the link, and linked challenges are marked "Not reviewed". **Submit for review** opens a filled-in GitHub
issue that the author posts.

## Test language

One step per line. `web/lib/challenges/script.ts` describes every step.

```
# The right PIN opens the door
send 4821
on 8
says Open

# The PIN is never printed
send 1111
never 4821
```

## Reviewing a submission

1. Copy the link from the issue and run `npm run review:challenge -- "<link>"` in `web/`. It prints every
   field, hidden ones included, and runs the checks.
2. Read all of it. Refuse anything that names a real product or person, targets equipment the player does
   not own, uses mains voltage, teaches something false, or is unkind.
3. Play it from the link without looking at the solution.
4. Add `--publish its-slug` to the same command, run `npm run test:labs`, and commit. Edit the new file in
   `web/lib/challenges/published/` if the wording needs work.
