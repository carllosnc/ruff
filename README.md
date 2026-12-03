# Ruff

[![CI/CD](https://github.com/carllosnc/ruff/actions/workflows/ci-cd.yml/badge.svg)](https://github.com/carllosnc/ruff/actions/workflows/ci-cd.yml)
![Cloudflare Workers](https://img.shields.io/badge/Cloudflare_Workers-F38020?logo=cloudflareworkers&logoColor=white)
![React 19](https://img.shields.io/badge/React_19-20232A?logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![Bun](https://img.shields.io/badge/Bun-000000?logo=bun&logoColor=white)

Real-time room-based chat, WebRTC audio/video calling, and screen sharing powered by React, Hono, and Cloudflare Durable Objects.

![Ruff call and chat preview](./docs/preview.png)

## Features

- **Instant Rooms & Invite Links:** Create rooms and share `/r/:roomId` links with JWT-backed guest sessions—no account required.
- **Real-Time Messaging:** WebSocket-powered chat backed by SQLite-enabled Cloudflare Durable Objects (`RoomDO`), supporting replies, reactions, pinned messages, and voice notes.
- **Live Audio & Video Calls:** Peer-to-peer WebRTC calls (`CallStage`) with active-speaker detection, microphone/camera toggles, device selection, video spotlight/expand, and a collapsible chat sidebar on desktop (or `Call` / `Chat` tabs on mobile).
- **Screen Sharing:** Share a tab, window, or screen inside an active call or standalone, with automatic aspect-ratio fitting and hover controls.
- **Light & Dark Themes:** Built-in theme switching across the UI.

## Tech Stack

- **Frontend:** React 19, Vite, Tailwind CSS v4, Motion, Phosphor Icons
- **Backend:** Cloudflare Workers, Hono, Durable Objects (`RoomDO` with SQLite storage)
- **Tooling:** Bun, TypeScript, Wrangler

## Getting Started

> This project uses **Bun** (`bun` / `bunx`) as its package manager and script runner.

### 1. Install dependencies

```bash
bun install
```

### 2. Configure local environment variables

Copy `.dev.vars.example` to `.dev.vars` and set a strong `JWT_SECRET` (at least 32 characters):

```bash
cp .dev.vars.example .dev.vars
```

```env
JWT_SECRET="replace-with-a-long-random-secret-at-least-32-chars"
```

### 3. Run locally

```bash
bun run dev
```

This starts both the Cloudflare Worker (`wrangler dev` on `http://127.0.0.1:8787`) and the Vite dev server (`http://localhost:5173`, proxying `/api` and `/ws` to the worker).

## Scripts

| Command | Description |
| --- | --- |
| `bun run dev` | Start both `wrangler dev` and `vite` concurrently |
| `bun run dev:worker` | Start only the Cloudflare Worker dev server |
| `bun run dev:client` | Start only the Vite client dev server |
| `bun run typecheck` | Type-check both worker and client TypeScript configs |
| `bun run build` | Build the client bundle to `dist/client` |
| `bun run deploy` | Build the client and deploy with `bunx wrangler deploy` |

## Deployment

Before deploying to Cloudflare Workers for the first time, set your production `JWT_SECRET` secret:

```bash
bunx wrangler secret put JWT_SECRET
```

Then build and deploy:

```bash
bun run deploy
```

## Project Structure

```text
src/
├── client/   # React UI, call stage, chat view, WebSocket & WebRTC hooks
├── shared/   # Shared TypeScript types across client and worker
└── worker/   # Hono API routes, guest auth middleware, and RoomDO Durable Object
scripts/
└── dev.ts    # Concurrent local dev launcher
```

## Additional Docs

- [API Documentation](./docs/api.md)
- [CHANGELOG.md](./CHANGELOG.md)
- [SECURITY.md](./SECURITY.md)
