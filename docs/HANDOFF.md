# WireCross handoff (2027-01-01)

Read this with `CLAUDE.md`, which holds the architecture, design system and rules.

## Where things stand

`main` is the working branch and deploys to https://wirecross.vercel.app. Run `git log -n 1` for the latest commit.

| Item | State |
| --- | --- |
| Labs (42), path, drills, courses, words, projects (3), challenges, daily lock, workshop, help panel, offline support | Done |
| `backend/` (SAM, Lambda, DSQL) and sign-in | Deployed 2026-12-26. Deploys are manual (`sam deploy`) |
| `pi-bridge/` FastAPI bridge | Done, with unit tests. Not run against a real Arduino |
| `firmware/` Arduino sketches | Written. Not compiled or flashed |
| Live Hardware mode in the web app | Hidden until the WebSocket client is written |

## Open items

- **Owner decision:** on the live site guests are stopped after Unit 1 (`padStates` in `web/lib/curriculum/progression.ts`), so the path past it, all three projects and Units 2 to 8 need sign-in. Daily locks, challenges, words, courses and the workshop stay open.
- The server now forgives one missed day, like the browser (`STREAK_GAP` in `backend/src/handler.py`), but only in the repo: it needs `sam deploy`.
- Path, drill, project, workshop and challenge data stay in the browser (there is a file backup). Syncing them needs a schema change and a backend deploy.
- A signed-in save of a Unit 7 or 8 lab has not been tested.
- Challenge submissions arrive as public GitHub issues. Review each with `npm run review:challenge`.
- The paid assistant in `docs/ASSISTANT_DESIGN.md` needs a provider, budget, deploy and privacy decision.

## Setup

Needs Node 20.9 or newer (`npm run test:labs` needs 23.6 or newer). No `.env` files are needed.

```bash
cd web && npm install && npm run dev
```

Checks:

```bash
cd web && npm run test:labs && npm run lint && npm run build
```

```bash
cd backend && python3 -m unittest discover -s tests
```

## How we work

- `.github/workflows/checks.yml` runs the web and backend checks on every push to `main`.
- Check UI changes in the browser, in both themes.
- Keep UI changes small and inside the Copper PCB tokens.

## Scenario 3 and the pi-bridge

- The `signal-replay` lab replaces the old Scenario 3; its actions are scripted and nothing in the browser reads a serial port.
- `pi-bridge/main.py` serves `GET /health`, `WS /ws` and `WS /ws/hardware`. Quickstart is in the README. `SERIAL_PORT=auto` finds a USB Arduino on macOS or Linux. `SIM_MODE=true` wins over `SERIAL_PORT`.
- Bridge choices beyond the spec: the WebSocket checks the `Origin` header against the CORS list (a browser from another origin gets close code 1008; clients without an `Origin` header are refused too). Write data is capped at 256 characters and must be one line.
- Next step for Live Hardware: add a WebSocket client in `web/` that follows `BridgeServerMessage` and `BridgeClientMessage` in `web/lib/types.ts`, then compile and flash the sketches with `arduino-cli` and check the 5V and 3.3V rules in `CLAUDE.md`.

## Known limits

- Patch checks read text; they do not compile or run it, so a determined student can get around them.
- Completion is reported by the client. The server computes XP but does not re-check patches.
- `uart-snooping` accepts weak protection such as `sha256(ADMIN_PIN)`, although a 4-digit PIN is easy to brute-force.
- Live Hardware mode has never been run.
- The offline worker keeps only pages a learner has already opened.

## Notes from 2027-01-01

- Undeployed: the backend streak fix (one missed day forgiven) needs `sam deploy`.
- Untested: saving a Unit 7 or 8 lab while signed in.
- Path, word, project and workshop progress stays in one browser; the backup file is the only way to move it.
- Open decision: a paid assistant needs a provider, a budget and a privacy choice.
- 42 review questions were added and checked by models only; a human spot check is worthwhile.
