# WireCross — Project Memory

Interactive hardware/IoT cybersecurity learning platform: "TryHackMe for Hardware, built for Hardware & IoT Security". Learners inspect a device topology, attack it, patch it, and verify the fix.

## Two-Mode Architecture

| Mode | Path | Backend |
| --- | --- | --- |
| **Browser Simulation** | Entirely client-side TypeScript in `web/` | None |
| **Live Hardware-in-the-Loop** (Task 6, bridge and firmware written; the web client is not wired yet) | `web/` ⇄ WebSocket ⇄ FastAPI on Raspberry Pi 3B+ or Mac mini ⇄ USB/UART ⇄ Arduino Uno | `pi-bridge/` (`SIM_MODE=true` runs without hardware) |

Simulation Mode must keep working with no network and no environment variables.

## Monorepo Structure

| Folder | Responsibility |
| --- | --- |
| `web/` | Next.js App Router + TypeScript + Tailwind v4 + React Flow UI and the simulation engine |
| `pi-bridge/` | FastAPI + WebSocket + pyserial bridge. Runs on a Raspberry Pi 3B+ (Linux) or a Mac mini (macOS). `SERIAL_PORT=auto` finds a USB Arduino (`/dev/ttyACM*`, `/dev/ttyUSB*`, `/dev/cu.usbmodem*`, `/dev/cu.usbserial*`). Without a serial device it runs in simulation. Tests: `test_bridge.py`. |
| `firmware/` | Arduino C++ sketches, one folder per scenario: `scenario1_serial/` (UART leak, with a vulnerable debug line) and `scenario3_replay/` (static unlock frame). Neither has been compiled or flashed; no `arduino-cli` was available. The Scenario 1 starter firmware also lives as `defaultPatchCode` in `web/lib/scenarios/registry.ts`. |
| `docs/` | Project documentation |

### `web/` layout

- `lib/types.ts` — all shared contracts (scenarios, graph, reducer, WebSocket frames).
- `lib/scenarios/registry.ts` — scenario data and behaviour hooks. **Tasks 3–6 extend scenarios here (or in modules it imports), not in components.**
- `lib/storage.ts` — SSR-safe `localStorage` access.
- `lib/frames.ts` — builds every `PacketFrame`. Call it from handlers and timers only.
- `lib/scenarios/<name>.ts` — one scenario's behaviour, imported by the registry.
- `lib/scenarios/stream.ts` — timed, cancellable log output shared by scenario modules.
- `context/LabContext.tsx` — single source of truth (Context + `useReducer`).
- `components/` — presentational only. No scenario-specific branching.

Rules:

- Node type key is always `hardwareNode`; edge type key is always `signalEdge`. Declare `nodeTypes`/`edgeTypes` outside component bodies.
- Selection lives in `selectedElement` in `LabContext`. React Flow's `selected` flag is derived from it.
- `run(api, context)` reads lab state from `context` and schedules output with `api.schedule`, never `setTimeout`, so a reset or scenario switch cancels it.
- A passing `verifyPatch` hardens the ids listed in `hardening`. "Submit what you recovered" prompts use `challenge`, not custom components.
- Scenario actions and deploys do nothing in Live Hardware mode until the bridge exists.
- A scenario action with no `run` handler renders disabled. A scenario with no `verifyPatch` never reports success.
- Never touch `window`/`localStorage` during render; hydrate inside `useEffect`.
- `cacheComponents` is on: no `Date.now()`, `Math.random()` or locale formatting during render.
- This Next.js and React Flow are newer than most references. Read `web/node_modules/next/dist/docs/` and the installed type definitions before using an API (React Flow 13: `onNodesChange` receives a changeset; apply it with `changes.applyTo(nodes)`; a numeric `fitView` padding means pixels, so use `"8%"`).

## Copper PCB Design System

A precision oscilloscope/PCB workstation: matte dark surfaces, hairline 1px borders, calm and spacious. Radii: 6px (`rounded-md`) small controls, 8px (`rounded-lg`) panels and primary buttons, 12px (`rounded-xl`) hardware nodes.

| Token (Tailwind) | Hex | Use |
| --- | --- | --- |
| `canvas` | `#0A0B0A` | Canvas |
| `panel` | `#121512` | Panels, nodes, top bar, status bar |
| `elevated` | `#181D18` | Elevated surfaces, segmented control track |
| `segment` | `#354035` | Selected segment (`#FFFFFF` in light) |
| `terminal` | `#060806` | Code and terminal surfaces |
| `line` | `#242B24` | Hairline borders, canvas dot grid |
| `line-hover` | `#354035` | Border hover |
| `fg` | `#E6EDF3` | Primary text |
| `muted` | `#8B949E` | Secondary text |
| `subtle` | `#6E7681` | Tertiary text |
| `copper` | `#E87A3E` | Brand accent |
| `gold` | `#D4AF37` | Secondary gold trace |
| `vulnerable` | `#EF4444` | Vulnerable / alert |
| `hardened` | `#22C55E` | Hardened / secure |
| `warning` | `#F59E0B` | Warning / inspecting |

**Light theme** (toggled with `data-theme="light"` on `<html>`, saved in `localStorage`; dark is the default). Override the same token names in `web/app/globals.css`; never add theme-specific classes to components.

`canvas #F5F5F3`, `panel #FFFFFF`, `elevated #ECEDEA`, `terminal #FAFAF8`, `line #DADCD7`, `line-hover #B8BCB4`, `fg #171A17`, `muted #4F564F`, `subtle #626A62`, `copper #A8480F`, `gold #756300`, `vulnerable #B91C1C`, `hardened #136C33`, `warning #855800`.

**Color usage contract**

- Copper is brand UI only: the active scenario underline, primary CTAs, selected node/wire rings.
- Red and green are live security state only (vulnerable vs. hardened, including completion marks).
- The default Tailwind palette is removed (`--color-*: initial`). Add colors only as tokens in `web/app/globals.css`.

**Typography**

- `Inter` (`font-sans`) for UI labels, headings, reading text and status badges (sentence case, 12px medium).
- `JetBrains Mono` (`font-mono`) only for technical data: code, hex, packet frames, pin/interface labels, file names, timestamps.
- Size floor 12px. Controls 13px, reading text 15px/22px, panel titles 22px semibold.
- `tabular-nums` on all timestamps, hex bytes and counters.
- Both load through `next/font/google` in `web/app/layout.tsx`.

**Components**

- Side panel tabs are a segmented control ordered Brief, Inspect, Patch.
- Status always pairs color with an icon shape (`components/canvas/status.ts`) and a word; wire pills carry the word for screen readers.
- Motion: hover 120ms, selection 200ms, panel entry 180ms, canvas fit 300ms, `ease-standard`; press scales to 0.98. Honour `prefers-reduced-motion`.

**Banned:** neon cyan/blue cyberpunk styling, heavy drop shadows, glow or blur effects, glassmorphism, decorative gradients.

## Database & Security Guardrails (Aurora DSQL — Task 7)

Aurora DSQL stores optional club workshop metrics.

- Server-side only. Never expose AWS credentials to the client (no `NEXT_PUBLIC_` AWS variables).
- IAM authentication with `@aws-sdk/dsql-signer`. No static database passwords.
- UUID primary keys. No `SERIAL` or sequences.
- One DDL statement per transaction.
- When AWS environment variables are unset, fall back gracefully to `localStorage`.

## Hardware Safety & Protocol Notes

- The Arduino Uno uses **5V logic**; the Raspberry Pi 3B+ GPIO uses **3.3V** and is not 5V tolerant.
- v1 connects them over **USB** (`/dev/ttyACM0` or `/dev/ttyUSB0`) at **115200 baud**.
- Direct TX/RX GPIO wiring **requires a 5V-to-3.3V logic level shifter**.
- Planned default bridge URL (not built yet): `ws://raspberrypi.local:8000/ws/hardware`. Browsers block `ws://` from an `https://` page, so Task 6 needs local hosting or `wss://`.
- Frame contract: see `PacketFrame` in `web/lib/types.ts`. `timestamp` is ISO-8601 UTC.

## Verification Commands

These must pass before finishing any frontend task:

```bash
cd web && npm run lint && npm run build
```

Keep React Flow's stylesheet imported inside `@layer base` directly below `@import "tailwindcss";` in `web/app/globals.css`.
