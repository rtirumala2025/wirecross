# WireCross — TryHackMe for Hardware.

WireCross is a hands-on offensive and defensive hardware and IoT security lab that runs in the browser. You inspect a device topology, attack it, patch the firmware or configuration, and check that the fix holds. Simulation mode needs no hardware and no network.

**Live demo:** https://wirecross.io

## Scenarios

| Scenario | Attack vector | What the exploit does | Remediation |
| --- | --- | --- | --- |
| **01 · UART Snooping** (Arduino Uno to Raspberry Pi, 115200 8N1) | Serial link between a door keypad controller and its host, readable with a logic sniffer on TX/RX | The firmware prints the admin PIN at boot and prints each keypad attempt next to the PIN in a debug line. Attaching the sniffer or resetting the board exposes it. | Stop writing secrets to serial. The patch check accepts only string literals, or values that pass through a hash, mask or cipher, and it still requires the PIN comparison. |
| **02 · Open SSH / Hardcoded Creds** (Raspberry Pi, TCP 22) | SSH on a hub on the workshop LAN with password logins and root login enabled | A port scan shows password authentication and root login are allowed. A default account and password that ship with the setup script give a shell, `sudo` gives root, and the flag is in `flag.txt`. | Set `PasswordAuthentication no` and `PermitRootLogin no` (or `prohibit-password`) in `sshd_config`. The patch check uses sshd's first-value-wins rule, does not count directives inside `Match` blocks as global, does not count commented-out lines, and rejects leftover insecure copies. |
| **03 · Smart Lock Replay** (Raspberry Pi gateway to Arduino Uno over UART) | Unlock frames on the TCP and UART links of a smart lock. A logic sniffer on the TX/RX clip records one legitimate frame. | The lock accepts the same frame forever (`CMD:UNLOCK;SEQ:NONE;CRC:A1F2`). Replaying the captured frame unlocks it and reveals `FLAG{replay_static_frame}`. | Make every unlock frame single-use with a rolling sequence number or challenge, checked on the device. The patch check rejects a static frame and accepts a counter, nonce, last-sequence or HMAC guard. |

## Architecture

- **`web/`**: Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4 and a React Flow (`@xyflow/react`) topology canvas. This is the browser simulation and the only part that runs today. Scenario logic is in `web/lib/scenarios/`, and lab state is a single reducer in `web/context/LabContext.tsx`.
- **`pi-bridge/`**: FastAPI and WebSocket bridge that reads an Arduino Uno over USB serial at 115200 baud. It runs on a Raspberry Pi 3B+ (Linux) or a Mac mini (macOS), and in simulation mode when no hardware is attached.
- **`firmware/`**: Arduino sketches, one folder per scenario: `scenario1_serial/` and `scenario3_replay/`. They are not compiled or flashed in this repo yet.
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

### Pi bridge (optional)

The bridge runs on a Raspberry Pi 3B+ or a Mac mini. Simulation mode needs no hardware:

```bash
cd pi-bridge
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
SIM_MODE=true .venv/bin/python main.py      # serves on http://localhost:8000
curl http://localhost:8000/health
```

With an Arduino Uno attached over USB, use `SERIAL_PORT=auto` on a Mac mini (finds `/dev/cu.usbmodem*` or `/dev/cu.usbserial*`) or on a Raspberry Pi (finds `/dev/ttyACM*` or `/dev/ttyUSB*`). You can also name the port, for example `SERIAL_PORT=/dev/ttyACM0`.

Run the bridge tests:

```bash
cd pi-bridge && .venv/bin/python -m unittest test_bridge -v
```

## Status

**Works now (browser simulation):**

- Topology canvas with live vulnerable, inspecting and hardened states
- Scenarios 01, 02 and 03: run the actions, edit the firmware or config, deploy it, and submit the recovered PIN or flag
- Landing page at `/` and the lab workspace at `/lab?scenario=uart`, `/lab?scenario=ssh` and `/lab?scenario=replay`
- Light and dark themes
- Completed scenarios and saved code drafts stay after a reload
- Pi bridge: `/health`, a `/ws` WebSocket that streams simulated or serial frames, and tests

**Not built yet:**

- Live Hardware mode in the web app. The bridge exists, but the lab has no WebSocket client, so the mode shows a disconnected notice.
- Compiling and flashing the Arduino sketches. No `arduino-cli` run has been done.
- Aurora DSQL workshop metrics
- Automated tests for the web app. The bridge has its own unit tests.

Patch checks read the text of the code or config. They do not compile or run it. No physical Arduino or Raspberry Pi has been used with this project.

## Roadmap

- **Live Hardware mode (Task 6).** Connect the lab's WebSocket client to `pi-bridge/`, so the same scenario actions run against an Arduino Uno over USB serial at 115200 baud. The bridge side is in place on a Raspberry Pi 3B+ or a Mac mini.
- **Workshop metrics (Task 7).** Optional workshop metrics in Aurora DSQL, accessed server-side with IAM authentication. Without AWS environment variables it falls back to `localStorage`. Not started.

### Ideas, not planned

These are ideas for later scenarios. None of them is scheduled.

- I2C and SPI replay
- Firmware extraction
- Simulated JTAG
