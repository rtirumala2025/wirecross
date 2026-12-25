# WireCross — TryHackMe for Hardware.

WireCross is a hands-on offensive and defensive hardware and IoT security lab that runs in the browser. You inspect a device topology, attack it, patch the firmware or configuration, and check that the fix holds. Simulation mode needs no hardware and no network.

**Live demo:** https://wirecross.io

## Scenarios

| Scenario | Attack vector | What the exploit does | Remediation |
| --- | --- | --- | --- |
| **01 · UART Snooping** (Arduino Uno to Raspberry Pi, 115200 8N1) | Serial link between a door keypad controller and its host, readable with a logic sniffer on TX/RX | The firmware prints the admin PIN at boot and prints each keypad attempt next to the PIN in a debug line. Attaching the sniffer or resetting the board exposes it. | Stop writing secrets to serial. The patch check accepts only string literals, or values that pass through a hash, mask or cipher, and it still requires the PIN comparison. |
| **02 · Open SSH / Hardcoded Creds** (Raspberry Pi, TCP 22) | SSH on a hub on the workshop LAN with password logins and root login enabled | A port scan shows password authentication and root login are allowed. A default account and password that ship with the setup script give a shell, `sudo` gives root, and the flag is in `flag.txt`. | Set `PasswordAuthentication no` and `PermitRootLogin no` (or `prohibit-password`) in `sshd_config`. The patch check uses sshd's first-value-wins rule, does not count directives inside `Match` blocks as global, does not count commented-out lines, and rejects leftover insecure copies. |
| **03 · Smart Lock Replay** | Unlock frames sent over TCP and forwarded to a serial-connected lock | Not playable yet. The topology and mission brief exist; the actions and patch check do not. | Planned: make every unlock frame single-use with a counter or challenge. |

## Architecture

- **`web/`**: Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4 and a React Flow (`@xyflow/react`) topology canvas. This is the browser simulation and the only part that runs today. Scenario logic is in `web/lib/scenarios/`, and lab state is a single reducer in `web/context/LabContext.tsx`.
- **`pi-bridge/`**: planned FastAPI and WebSocket bridge that would read an Arduino over USB serial. Not built yet.
- **`firmware/`**: planned Arduino sketches, one folder per scenario. Not built yet.
- **`docs/`**: project documentation and handoff notes.

## Quickstart

Needs Node 20.9 or newer.

```bash
cd web
npm install
npm run dev
```

Next.js serves on http://localhost:3000 by default. No environment variables are needed.

To run the checks used on this project:

```bash
cd web && npm run lint && npm run build
```

## Status

**Works now (browser simulation):**

- Topology canvas with live vulnerable, inspecting and hardened states
- Scenario 01 and 02: run the actions, edit the firmware or config, deploy it, and submit the recovered PIN or flag
- Light and dark themes
- Completed scenarios stay hardened after a reload

**Not built yet:**

- Scenario 03 actions, patch check and challenge
- Live Hardware mode: `pi-bridge/` and `firmware/` hold only empty placeholder files
- Aurora DSQL workshop metrics
- Automated tests. The project has none.

Patch checks read the text of the code or config. They do not compile or run it. No physical Arduino or Raspberry Pi has been used with this project.

## Roadmap

- **Scenario 03: Smart Lock Replay.** Capture one unlock frame, replay it, then make every frame single-use.
- **Live Hardware mode (Task 6).** A FastAPI and WebSocket bridge on a Raspberry Pi 3B+ that talks to an Arduino Uno over USB serial at 115200 baud, so the same scenario actions run against real hardware. Not started.
- **Workshop metrics (Task 7).** Optional workshop metrics in Aurora DSQL, accessed server-side with IAM authentication. Without AWS environment variables it falls back to `localStorage`. Not started.

### Ideas, not planned

These are ideas for later scenarios. None of them is scheduled.

- I2C and SPI replay
- Firmware extraction
- Simulated JTAG
