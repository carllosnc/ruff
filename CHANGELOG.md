# Changelog

All notable changes to **Ruff** will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.0] - Initial Base (Functional MVP)

Initial version of **Ruff**, a real-time messaging application built with React 19, Tailwind CSS v4, Motion, Cloudflare Workers, Hono, D1, and Durable Objects (`RoomDO` with SQLite).

### Added

#### Infrastructure & Backend (`src/worker`)
- **Routing & REST API (`Hono`):** Endpoints for authentication (`routes/auth.ts`), friendships (`routes/friends.ts`), rooms/DMs (`routes/rooms.ts`), and authentication middleware (`middleware/auth.ts`).
- **D1 Persistence (`schema.sql`):** Tables for `users`, `friendships` (canonical pairs with `pending`, `accepted`, `blocked` status), `rooms` (base support for `private_room`, `dm`, `group`, `company_channel`, and `workspace_id`), and `room_members` (`owner`, `admin`, `member`).
- **Real-Time with Durable Objects (`RoomDO.ts`):**
  - Per-room SQLite storage (`messages` and `reactions`) with safe column migrations (`pinned_at`, `forwarded_from`, `embeds_json`).
  - Zero-compute keepalive (`ping` -> `pong` via `setWebSocketAutoResponse`).
  - Full WebSocket event suite: `INIT`, `NEW_MESSAGE`, `MESSAGE_EDITED`, `MESSAGES_DELETED`, `MESSAGE_PINNED`, `REACTION_UPDATED`, `MESSAGE_EMBEDS_UPDATED`, `USER_JOINED`, `USER_LEFT`, `USER_TYPING`, `OLDER_MESSAGES`, and `SEARCH_RESULTS`.
  - Internal `/forward` HTTP endpoint for forwarding messages between rooms.
- **Asynchronous URL Unfurling (`lib/unfurl.ts`):** OpenGraph metadata extraction, direct media detection (`image`, `video`, `audio`), and `iframe` embeds for providers such as YouTube, Twitter, Spotify, Deezer, Vimeo, Twitch, Loom, SoundCloud, Apple Music, TikTok, Instagram, Figma, and CodePen.

#### Chat & Real-Time Experience (`src/client/components/chat`)
- **Message Feed (`RoomChatView.tsx`, `MessageItem.tsx`):**
  - Minute-level message card grouping and date separators (`DateSeparator.tsx`).
  - Smart scroll with jump-to-latest button and local unread counter while browsing history.
  - Incremental pagination for older messages (`LOAD_OLDER`) and direct jump-to-message (`LOAD_UNTIL_MESSAGE`).
  - Replies with preview (`ReplyPreview`), message editing, pinning (`PinnedMessageBanner.tsx`), forwarding (`ForwardMessagesModal`), grouped reactions, and batch deletion (`SelectionActionBar.tsx`, `MessageContextMenu.tsx`).
  - Typing indicator (`TypingIndicator.tsx`) and online members panel (`MembersPanel.tsx`).
- **Composer (`ChatComposer.tsx` & `formatText.tsx`):**
  - Compact auto-expanding composer with formatting toolbar (`bold`, `italic`, `underline`, `strike`, `highlight`, `code`, `codeblock`).
  - Live inline formatting preview while typing.
- **Embeds & Export:**
  - `EmbedCard.tsx` for rendering OpenGraph links, images, audio/video, and embedded players.
  - `ExportImageModal.tsx` to export messages as images (`html-to-image`).
- **Search:** `SearchMessagesModal.tsx` integrated with `RoomDO` WebSockets.

#### UI, Navigation & Themes (`src/client`)
- **Themes (`lib/theme.ts`):** Support for **Nordic Slate Light** and **Midnight Sapphire Dark** themes, initialized before root render.
- **Collapsible Sidebar (`Sidebar.tsx`):** Floating sidebar with primary cobalt gradient, header expand toggle, and `Ctrl+\` keyboard shortcut.
- **Social & Account Flows:** `LoginView.tsx`, `OnboardingView.tsx`, `FriendsView.tsx`, `Modals.tsx` (member invites and message forwarding), and base UI components (`Avatar.tsx`, `ModalShell.tsx`, `Toast.tsx`).

### Changed & Fixed
- **Vite Dev Proxy:** Suppressed benign socket errors (`ECONNABORTED`/`ECONNRESET`) in the development WebSocket proxy.
- **Design System & Contrast:** Continuous refinement of surface tokens, borders, and light/dark theme contrast across all modals, auth/friend views, and chat components.
