# WireCross handoff (2026-12-25)

Read this with `CLAUDE.md`, which holds the architecture, design system and rules.

## Where things stand

`main` is the working branch. Run `git log -n 1` for the latest commit.

| Item | State |
| --- | --- |
| Landing, `/onboarding`, `/learn`, `/lab/<slug>`, `/login` | Done |
| 18 labs, engine, coach, progress in `localStorage` | Done |
| `backend/` (SAM, Lambda, DSQL schema and role) | Written, unit tested. Never deployed |
| Google and email sign-in | Waits on deploying `backend/` and setting the web variables |
| `pi-bridge/` FastAPI bridge | Done, with unit tests. Not run against a real Arduino |
| `firmware/` Arduino sketches | Written. Not compiled or flashed |
| Live Hardware mode in the web app | Not wired. No WebSocket client yet |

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

- Check UI changes in the browser, in both themes.
- Keep UI changes small and inside the Copper PCB tokens.

## Scenario 3 and the pi-bridge

- The `signal-replay` lab replaces the old Scenario 3; its actions are scripted and nothing in the browser reads a serial port.
- `pi-bridge/main.py` serves `GET /health`, `WS /ws` and `WS /ws/hardware`. Quickstart is in the README. `SERIAL_PORT=auto` finds a USB Arduino on macOS or Linux. `SIM_MODE=true` wins over `SERIAL_PORT`.
- Bridge choices beyond the spec: the WebSocket checks the `Origin` header against the CORS list (a browser from another origin gets close code 1008; clients without an `Origin` header are allowed). Write data is capped at 256 characters and must be one line.
- Next step for Live Hardware: add a WebSocket client in `web/` that follows `BridgeServerMessage` and `BridgeClientMessage` in `web/lib/types.ts`, then compile and flash the sketches with `arduino-cli` and check the 5V and 3.3V rules in `CLAUDE.md`.

## Known limits

- Patch checks read text; they do not compile or run it, so a determined student can get around them.
- Completion is reported by the client. The server computes XP but does not re-check patches.
- `uart-snooping` accepts weak protection such as `sha256(ADMIN_PIN)`, although a 4-digit PIN is easy to brute-force.
- `SITE_URL` in `web/app/layout.tsx` is `https://wirecross.io`, which did not resolve on 2026-12-25.
- Live Hardware mode has never been run.
