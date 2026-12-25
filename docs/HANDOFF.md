# WireCross handoff (2026-12-24)

Read this with `CLAUDE.md`, which holds the architecture, design system and rules.

## Where things stand

`main` is the working branch. Run `git log -n 1` for the latest commit.

| Item | State |
| --- | --- |
| Landing page at `/`, workspace at `/lab?scenario=uart\|ssh\|replay` | Done |
| UI shell, topology canvas, side panel, light/dark mode | Done |
| Scenario contracts (`run`, `verifyPatch`, `hardening`, `challenge`) | Done |
| Scenario 1: UART Snooping | Done |
| Scenario 2: Open SSH / default credentials | Done |
| Scenario 3: Smart Lock Replay (sniff, replay, sequence-guard patch check, challenge) | Done in browser simulation |
| `pi-bridge/` FastAPI bridge (sim and serial, Mac mini or Pi) | Done, with unit tests. Not run against a real Arduino |
| `firmware/` Arduino sketches (Scenario 1 and 3) | Written. Not compiled or flashed (no `arduino-cli` here) |
| Live Hardware mode in the web app | Not wired. No WebSocket client yet; the mode shows a disconnected notice |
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

## Scenario 3 and the pi-bridge

- Scenario 3 lives in `web/lib/scenarios/lockReplay.ts`. Its `sniff` and `replay` actions are scripted. `verifyReplayPatch` is a text check: it needs an unlock-frame guard (sequence, nonce, counter or challenge) and an HMAC or a constant-time compare, and it rejects the static frame. The flag is `FLAG{replay_static_frame}`.
- The sniffer is simulated. Nothing in the browser reads a real serial port.
- `pi-bridge/main.py` serves `GET /health`, `WS /ws` and `WS /ws/hardware`. Quickstart is in the README. `SERIAL_PORT=auto` finds a USB Arduino on macOS or Linux. `SIM_MODE=true` wins over `SERIAL_PORT`.
- Bridge choices beyond the spec: the WebSocket checks the `Origin` header against the CORS list (a browser from another origin gets close code 1008; clients without an `Origin` header are allowed). Write data is capped at 256 characters and must be one line.
- Next step for Live Hardware: add a WebSocket client in `web/` that follows `BridgeServerMessage` and `BridgeClientMessage` in `web/lib/types.ts`, then compile and flash the sketches with `arduino-cli` and check the 5V and 3.3V rules in `CLAUDE.md`.

## Known limits

- Patch checks read text; they do not compile or run it, so a determined student can get around them.
- Scenario 1 accepts weak protection such as `sha256(ADMIN_PIN)`, although a 4-digit PIN is easy to brute-force. Its brief does not mention the hashing or masking rule.
- The log's hex column makes long network lines hard to read.
- Phone widths are unusable. Reset popups do not take focus or have a dialog name.
- The web app has no automated test suite. Verification is lint, typecheck, build and manual browser checks. `pi-bridge/test_bridge.py` covers the bridge only.
- Live Hardware mode has never been run. No physical Arduino or Raspberry Pi has been used with this project.
