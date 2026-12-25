# WireCross web

The browser lab: a Next.js App Router app with a React Flow topology canvas and the simulation engine for Scenarios 1 and 2.

For what WireCross is, the scenarios and the quickstart, see the [root README](../README.md).

## Commands

```bash
npm install
npm run dev      # http://localhost:3000
npm run lint
npm run build
```

Simulation Mode needs no environment variables and no network.

## Deploying to Vercel

- **Root Directory:** `web` (the repo root holds the docs and the planned bridge, not the app).
- **Framework Preset:** Next.js, detected automatically. Build command `npm run build`, default output.
- **Environment variables:** none. Simulation Mode runs without them.
- **Domain:** `wirecross.io`, attached to the Vercel project.

No `vercel.json` is needed. The app has no custom routing or headers.

## Where things live

- `lib/scenarios/` holds each scenario's behaviour. `registry.ts` wires them into the scenario data.
- `context/LabContext.tsx` is the single state store.
- `components/` is presentational only.

The architecture rules and design tokens are in the root [`CLAUDE.md`](../CLAUDE.md).
