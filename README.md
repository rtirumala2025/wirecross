# WireCross — TryHackMe for Hardware.

WireCross is a hands-on offensive and defensive hardware and IoT security lab that runs in the browser. You inspect a device topology, attack it, patch the firmware or configuration, and check that the fix holds. Simulation mode needs no hardware and no network.

**Live demo:** https://wirecross.vercel.app

## Curriculum

42 labs in 8 units, each a JSON spec with a topology, attack actions, a flag or PIN, a patch checker, a three-tier coach and a debrief.

| Unit | Labs |
| --- | --- |
| 1 Serial & Physical Basics | UART snooping, baud rate mismatch, exposed JTAG pads |
| 2 Networked IoT & Linux | SSH default credentials, open Telnet daemon, unauthenticated MQTT broker |
| 3 Protocol & Signal Attacks | signal replay, missing CRC integrity, rolling code desync |
| 4 Firmware & Memory | secrets in rodata, serial buffer overflow, unsigned OTA update |
| 5 RF, BLE & Wireless | open BLE GATT, Wi-Fi default AP, MAC allowlist bypass |
| 6 Automotive & Industrial | CAN bus spoofing, Modbus coil injection, smart relay lockout |
| 7 Supply Chain & Hardware Forensics | debug pin enumeration, bootloader downgrade, flash dump forensics, tamper switch bypass, signed boot chain |
| 8 Cloud-to-Edge IoT Security | device shadow injection, shared fleet certificate, OTA interception, edge API IDOR, zero trust fleet |

Around the labs:

- **Path** (`/path`): short drills, spaced review, unit checks and a streak.
- **Projects** (`/project/<slug>`): guided builds after Units 3, 6 and 8, on a simulated Arduino.
- **Courses and words** (`/courses`, `/words`): reading chapters, flashcards and a matching game.
- **Challenges** (`/challenges`): puzzles to break or fix, a new daily lock, and a maker with review before publishing ([docs/CHALLENGE_GUIDE.md](docs/CHALLENGE_GUIDE.md)).
- **Build** (`/build`): your own boards, shared by link.

Add more with [docs/LAB_AUTHORING_GUIDE.md](docs/LAB_AUTHORING_GUIDE.md).

## Architecture

- **`web/`**: Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4 and a React Flow (`@xyflow/react`) topology canvas. This is the browser simulation. Labs are data in `web/lib/curriculum/`, the engine is `web/lib/engine/`, and lab state is a single reducer in `web/context/LabContext.tsx`.
- **`pi-bridge/`**: FastAPI and WebSocket bridge that reads an Arduino Uno over USB serial at 115200 baud. It runs on a Raspberry Pi 3B+ (Linux) or a Mac mini (macOS), and in simulation mode when no hardware is attached.
- **`firmware/`**: Arduino sketches, one folder per scenario: `scenario1_serial/` and `scenario3_replay/`. They are not compiled or flashed in this repo yet.
- **`backend/`**: optional cloud sync (Cognito, HTTP API, Lambda, Aurora DSQL). Deployed for the live demo. See [backend/README.md](backend/README.md).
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
cd web && npm run test:labs && npm run lint && npm run build
```

```bash
cd backend && python3 -m unittest discover -s tests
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

- The 42 labs, played at `/lab/<slug>`: run the actions, submit the flag, patch the code and see each security property pass or fail
- Onboarding at `/onboarding`, the skill map at `/learn`, XP, ranks and streaks
- Guest progress in `localStorage`; old `/lab?scenario=` links redirect
- Light and dark themes
- Pi bridge: `/health`, a `/ws` WebSocket that streams simulated or serial frames, and tests

**Not built yet:**

- Live Hardware mode in the web app. The bridge exists, but the lab has no WebSocket client, so the mode shows a disconnected notice.
- Compiling and flashing the Arduino sketches. No `arduino-cli` run has been done.
- Deployed accounts and cloud sync. Without the AWS variables sign-in is off and guest mode works.
- Browser tests for the web app. The lab engine has tests (`npm run test:labs`).

Patch checks read the text of the code or config. They do not compile or run it. No physical Arduino or Raspberry Pi has been used with this project.

## Roadmap

- **Live Hardware mode (Task 6).** Connect the lab's WebSocket client to `pi-bridge/`, so the same lab actions run against an Arduino Uno over USB serial at 115200 baud. The bridge side is in place on a Raspberry Pi 3B+ or a Mac mini.
- **Cloud sync.** Deploy `backend/` and set the variables in `web/.env.example`.

### Ideas, not planned

These are ideas for later labs. None of them is scheduled.

- I2C and SPI replay
- Firmware extraction
- Simulated JTAG
