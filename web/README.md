# WireCross web

The browser lab: a Next.js App Router app with a React Flow topology canvas and the simulation engine for Scenarios 1 and 2.

For what WireCross is, the curriculum and the quickstart, see the [root README](../README.md).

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
- **Environment variables:** none for Simulation Mode. Sign-in and cloud sync use the variables in `.env.example`.
- **Domain:** `wirecross.vercel.app`.

No `vercel.json` is needed. The app has no custom routing or headers.

## Where things live

- `lib/curriculum/` holds the labs as data; `lib/engine/` verifies, coaches and simulates them.
- `context/LabContext.tsx` holds the state of the open lab; `lib/storage/progress-store.ts` saves progress.
- `components/` is presentational only.

The architecture rules and design tokens are in the root [`CLAUDE.md`](../CLAUDE.md).
