# PinBreach — Project Memory

Interactive hardware/IoT cybersecurity learning platform: "Tinkercad meets TryHackMe, built for Hardware & IoT Security". Learners inspect a device topology, attack it, patch it, and verify the fix.

## Two-Mode Architecture

| Mode | Path | Backend |
| --- | --- | --- |
| **Browser Simulation** | Entirely client-side TypeScript in `web/` | None |
| **Live Hardware-in-the-Loop** (Task 6) | `web/` ⇄ WebSocket ⇄ FastAPI on Raspberry Pi 3B+ ⇄ USB/UART ⇄ Arduino Uno | `pi-bridge/` |

Simulation Mode must keep working with no network and no environment variables.

## Monorepo Structure

| Folder | Responsibility |
| --- | --- |
| `web/` | Next.js App Router + TypeScript + Tailwind v4 + React Flow UI and the simulation engine |
| `pi-bridge/` | FastAPI + WebSocket + pyserial bridge running on the Raspberry Pi 3B+ |
| `firmware/` | Arduino C++ sketches, one folder per scenario |
| `docs/` | Project documentation |

### `web/` layout

- `lib/types.ts` — all shared contracts (scenarios, graph, reducer, WebSocket frames).
- `lib/scenarios/registry.ts` — scenario data and behaviour hooks. **Tasks 3–6 extend scenarios here (or in modules it imports), not in components.**
- `lib/storage.ts` — SSR-safe `localStorage` access.
- `context/LabContext.tsx` — single source of truth (Context + `useReducer`).
- `components/` — presentational only. No scenario-specific branching.

Rules:

- Node type key is always `hardwareNode`; edge type key is always `signalEdge`. Declare `nodeTypes`/`edgeTypes` outside component bodies.
- Selection lives in `selectedElement` in `LabContext`. React Flow's `selected` flag is derived from it.
- A scenario action with no `run` handler renders disabled. A scenario with no `verifyPatch` never reports success.
- Never touch `window`/`localStorage` during render; hydrate inside `useEffect`.
- `cacheComponents` is on: no `Date.now()`, `Math.random()` or locale formatting during render.
- This Next.js and React Flow are newer than most references. Read `web/node_modules/next/dist/docs/` and the installed type definitions before using an API (React Flow 13: `onNodesChange` receives a changeset; apply it with `changes.applyTo(nodes)`; a numeric `fitView` padding means pixels, so use `"8%"`).

## Copper PCB Design System

A precision oscilloscope/PCB workstation: matte dark surfaces, hairline 1px borders, `rounded-md` (6px) panels, `rounded-lg` (8px) hardware nodes.

| Token (Tailwind) | Hex | Use |
| --- | --- | --- |
| `canvas` | `#0A0B0A` | Canvas and status bar |
| `panel` | `#121512` | Panels, nodes, top bar |
| `elevated` | `#181D18` | Elevated surfaces |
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

**Color usage contract**

- Copper is brand UI only: active tab underlines, the primary CTA, selected node/wire rings.
- Red and green are live security state only (vulnerable vs. hardened, including completion marks).
- The default Tailwind palette is removed (`--color-*: initial`). Add colors only as tokens in `web/app/globals.css`.

**Typography**

- `Inter` (`font-sans`) for UI labels and headings.
- `JetBrains Mono` (`font-mono`) for hex dumps, packet frames, pin labels, the code editor and status badges.
- `tabular-nums` on all timestamps, hex bytes and counters.
- Both load through `next/font/google` in `web/app/layout.tsx`.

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
- Default bridge URL: `ws://raspberrypi.local:8000/ws/hardware`. Browsers block `ws://` from an `https://` page, so Task 6 needs local hosting or `wss://`.
- Frame contract: see `PacketFrame` in `web/lib/types.ts`. `timestamp` is ISO-8601 UTC.

## Verification Commands

These must pass before finishing any frontend task:

```bash
cd web && npm run lint && npm run build
```

Keep React Flow's stylesheet imported inside `@layer base` directly below `@import "tailwindcss";` in `web/app/globals.css`.
