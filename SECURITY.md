# Ruff Security (`SECURITY.md`)

This document records the security protections already implemented in Ruff and the items still pending before a production launch.

---

## Implemented Protections

### 1. Authentication & Session
* **HTTP-only cookie with signed JWT (`HS256`)** in [auth.ts](./src/worker/routes/auth.ts) and [auth.ts (middleware)](./src/worker/middleware/auth.ts):
  * `ruff_session` cookie configured with `httpOnly: true`, `sameSite: "Lax"`, `secure: true` over HTTPS, and 7-day expiration (`maxAge`).
* **Avatar URL validation** in `PATCH /api/me/profile` ([auth.ts](./src/worker/routes/auth.ts)):
  * Accepts only `http:` / `https:` protocols and enforces a 500-character limit.

### 2. Authorization & Room Isolation
* **Room membership check** before upgrading to WebSocket ([index.ts](./src/worker/index.ts)) and across `/api/rooms/:roomId/*` routes ([rooms.ts](./src/worker/routes/rooms.ts)).
* **WebSocket `Origin` validation (anti-CSWSH)** in [index.ts](./src/worker/index.ts):
  * Rejects external-origin upgrades with `403`, allowing only same-origin (and `localhost` / `127.0.0.1` / private LAN during local development).
* **Author & role-based permissions** in [RoomDO.ts](./src/worker/durable-objects/RoomDO.ts):
  * `EDIT_MESSAGE`: only the author can edit their own message.
  * `DELETE_MESSAGE`: only the author or users with `owner` / `admin` role can delete messages.
  * `PIN_MESSAGE`: in private rooms/groups, only `owner` or `admin` can pin/unpin; in DMs both participants can pin.

### 3. Anti-Flood & Rate Limiting (Durable Object)
Implemented in memory per `userId` inside each [RoomDO.ts](./src/worker/durable-objects/RoomDO.ts) instance (with state cleanup when the last socket disconnects):
* **Concurrent connection limit:** maximum of **5 active sockets** per user in the same room (`429 Too Many Requests`).
* **Maximum WebSocket payload size:** rejects raw messages over **16 KB** before `JSON.parse`.
* **Per-event token bucket:**
  * `SEND_MESSAGE`: burst of **5 messages**, refill **1 msg/s**.
  * `ADD_REACTION` / `REMOVE_REACTION`: burst of **15 actions**, refill **1.5 actions/s**.
  * `SEARCH_MESSAGES`: burst of **5 searches**, refill **0.5 searches/s** (1 every 2s).
  * `EDIT_MESSAGE` / `DELETE_MESSAGE` / `PIN_MESSAGE` / `LOAD_OLDER` / `LOAD_UNTIL_MESSAGE`: burst of **20 actions**, refill **2 actions/s**.
* **Typing throttle (`TYPING`):** maximum of **1 event every 2 seconds** per user (extra events are silently dropped).

### 4. Input Validation, SQLi, XSS & SSRF
* **SQL Injection:** all D1 and `RoomDO` SQLite queries use prepared statements with positional parameters (`?`), including `ESCAPE '\\'` in `LIKE` searches.
* **Chat XSS:** rendering in [formatText.tsx](./src/client/lib/formatText.tsx) uses React nodes only (no `dangerouslySetInnerHTML`) and `http(s)` links with `rel="noopener noreferrer"`.
* **Message & reaction integrity** in [RoomDO.ts](./src/worker/durable-objects/RoomDO.ts):
  * Content limited to `1–4000` characters; `forwardedFrom` limited to `80` characters; batch deletion limited to `50` IDs; pagination limited to `100` items; forwarding limited to `20` items.
  * `parentId` on replies is validated against the `messages` table before saving.
  * `ADD_REACTION` verifies that `messageId` exists and rejects empty emojis, emojis over 16 characters, or emojis containing whitespace.
* **SSRF protection in Link Unfurling** ([unfurl.ts](./src/worker/lib/unfurl.ts)):
  * Blocks `localhost`, `.local`, `.internal`, and private IPv4/IPv6 ranges.
  * Uses `redirect: "manual"` with up to 4 redirects, revalidating every target with `isSafePublicUrl` before following.
  * Enforces a `5000ms` timeout and streaming parsing via `HTMLRewriter`.

---

## Pending Before Production

### Critical
- [ ] **Real authentication (replace dev-only login):** `POST /api/auth/login` in [auth.ts](./src/worker/routes/auth.ts) currently issues a session from email alone, without a password, Magic Link, OTP, or OAuth.
- [ ] **HTTP route rate limiting (`/api/*`):** apply Cloudflare Rate Limiting / WAF (especially on `/api/auth/login`, `/api/rooms/join/:inviteCode`, `/api/rooms/:roomId/forward`, and `/api/friends/*`).

### Important
- [ ] **Origin verification on `POST /api/rooms/:roomId/forward`:** currently trusts `content` and `forwardedFrom` sent by the client without verifying the messages exist in a room accessible to the user.
- [ ] **HTTP security headers / CSP:** configure `Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, and `X-Frame-Options` on Worker responses.
- [ ] **Room moderation:** member blocking/banning (`kick`/`ban`), reporting, and muting (`mute`) in private rooms.
- [ ] **Attachment security (Milestone 1 / R2):** once Cloudflare R2 uploads are implemented, validate real MIME types (magic bytes), max file size, safe `Content-Disposition`, and avoid serving executable HTML/SVG on the same origin.
- [ ] **Session revocation / secret rotation:** support invalidating tokens prior to the 7-day expiry (e.g., global sign-out or compromised account recovery).
- [ ] **Abuse auditing & logging:** record rate-limit violations, denied access attempts (`403`/`429`), and validation failures for monitoring.
