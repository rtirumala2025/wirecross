# WireCross handoff (2026-12-24)

Read this with `CLAUDE.md`, which holds the architecture, design system and rules.

## Where things stand

`main` is the working branch. Latest commit when this note was written: `f83c804`.

| Item | State |
| --- | --- |
| UI shell, topology canvas, side panel, light/dark mode | Done |
| Scenario contracts (`run`, `verifyPatch`, `hardening`, `challenge`) | Done |
| Scenario 1: UART Snooping | Done |
| Scenario 2: Open SSH / default credentials | Done |
| Scenario 3: Smart Lock Replay | Topology and brief only. No action logic, patch check or challenge |
| Live Hardware mode, `pi-bridge/`, `firmware/` | Not started (Task 6). Python and `.ino` files are empty |
| Aurora DSQL workshop metrics | Not started (Task 7) |

`ui-clarity-polish` is an older branch that is also on GitHub.

## Setup

Needs Node 20.9 or newer. No `.env` files are needed for simulation mode.

```bash
cd web && npm install && npm run dev
```

Before finishing any frontend change:

```bash
cd web && npm run lint && npm run build
```

## How we work

- Check UI changes in the browser, in both themes.
- Commit to `main` only when asked, and push only when asked.
- Keep UI changes small and inside the Copper PCB tokens.
- Phone layout, saving code drafts and automated tests were deferred for the scenario contract work.

## Building Scenario 3

Follow `web/lib/scenarios/sshCredentials.ts`:

1. Add `web/lib/scenarios/lockReplay.ts` with actions, `verifyPatch`, `hardening` and, if useful, `challenge`.
2. Use `stream()` from `stream.ts` for log output.
3. Spread the behaviour into `lockReplay` in `registry.ts`, replacing its placeholder `actions`.

The brief already sets the goal: capture one unlock frame, replay it, then make every frame single-use (counter or challenge). The graph has a router, a Pi and an Uno, with edges `lan-link` and `uart-link`.

## Known limits

- Patch checks read text; they do not compile or run it, so a determined student can get around them.
- Scenario 1 accepts weak protection such as `sha256(ADMIN_PIN)`, although a 4-digit PIN is easy to brute-force. Its brief does not mention the hashing or masking rule.
- After a reload, completed scenarios show a hardened board, but the editor shows the original insecure file.
- The log's hex column makes long network lines hard to read.
- Phone widths are unusable. Reset popups do not take focus or have a dialog name.
- `web/README.md` and `web/public/*.svg` are starter leftovers.
- There is no automated test suite. Verification is lint, build and manual browser checks.
- Live Hardware mode has never been run. No physical Arduino or Raspberry Pi has been used with this project.
