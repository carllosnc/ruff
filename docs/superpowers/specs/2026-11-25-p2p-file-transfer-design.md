# P2P File Transfer Design

**Date:** 2026-11-25  
**Status:** Approved

## Intent & Why

Ruff is an ephemeral real-time chat and call application without a persistent file storage backend. Users need to share files directly in a room via chat and also open a dedicated tab/panel to browse and download all files shared in the current room session, without storing file bytes on the server.

## Goals, Non-Goals, and Anti-Goals

### Goals
- Allow users to send one or multiple files directly in chat (via attach button in `ChatComposer` or drag-and-drop onto the room).
- Transfer file bytes peer-to-peer (browser-to-browser) via WebRTC `RTCDataChannel` using Ruff's existing `RTC_SIGNAL` WebSocket signaling in `RoomDO`.
- Use on-demand pull: only lightweight file metadata (`fileId`, `name`, `size`, `mimeType`, `senderId`, `senderName`) is broadcast in the chat message; actual bytes are streamed only when a receiver clicks download.
- Provide a dedicated **Files** panel/tab accessible from `ChatHeader` (with an available-files badge) listing all files shared in the room, their availability status, individual download buttons, and a **Download All** action.
- Deliver polished microinteractions on both the chat file cards and the download progress bar (animated state transitions, progress bar, transfer speed/percentage, completion feedback, and cancellation).

### Non-Goals
- Server-side file storage, S3/R2 uploads, or database persistence of file bytes.
- Re-seeding/swarming files from receivers after the original sender leaves the room.
- Folder tree uploading or ZIP archive generation on the server.

### Anti-Goals
- **Auto-pushing files to all peers on send:** Would waste bandwidth and browser RAM for peers who never asked for the file.
- **Replacing the chat view with a full-screen Files view:** Would hide the conversation while users manage or monitor downloads.
- **Passing file bytes through `RoomDO` WebSockets:** Would overload the Durable Object and violate the P2P requirement.

## Constraints
- **Ephemeral availability:** Files are held only in the sender's browser memory (`Map<string, File>`). If the sender leaves the room, disconnects, or reloads the page, their files become unavailable (`Indisponível`) for new downloads.
- **No new backend storage:** `RoomDO` only relays `RTC_SIGNAL` messages and stores lightweight file metadata in chat message embeds.
- **Existing stack:** React 19, TypeScript, Tailwind CSS v4, `motion/react` for microinteractions, `@phosphor-icons/react` for icons, and `bun`/`bunx` for scripts.

## Approaches Considered

1. **Right-side Files Panel (`ChatHeader` toggle + `FilesPanel`) + Dedicated WebRTC DataChannel (`channel: "file"`) — *Selected***
   - *How it works:* Adds a **Files** button in `ChatHeader` (alongside `Members`) that opens a right-side `FilesPanel` drawer. Files are announced via `ChatMessage` embeds and pulled on-demand over a dedicated `"file"` `RtcChannel`.
   - *Trade-offs:* Keeps the chat visible while browsing/downloading files and matches the existing `MembersPanel` layout. Sequential/queued "Download All" avoids heavy ZIP dependencies.
   - *Why picked:* Best UX continuity with Ruff's existing room layout and WebRTC signaling architecture.

2. **Full-screen Tab Switch (`Chat` | `Files`)**
   - *How it works:* Replaces the message list with a full-width file grid/table when the Files tab is active.
   - *Trade-offs:* Gives more horizontal space for tables, but hides the chat feed and breaks the side-panel pattern already established by `MembersPanel`.

## Architecture & UX Design

### 1. Signaling & Shared Types (`src/shared/types.ts`, `src/worker/durable-objects/RoomDO.ts`)
- Extend `RtcChannel` to `"screen" | "call" | "file"`.
- Update `RoomDO` `RTC_SIGNAL` handler to preserve `"file"` alongside `"call"` and `"screen"`.
- Add `P2PFileMeta` (`id`, `name`, `size`, `mimeType`) and support `files?: P2PFileMeta[]` on `SEND_MESSAGE` and `MessageEmbed` (`type: "file"`), validated by `RoomDO` (max 10 files per message, name/size sanity checks, no binary data).
- On `MESSAGES_DELETED`, abort active transfers for those file IDs and remove them from the sender's `Map<fileId, File>`. On `POST /forward`, strip P2P file embeds since P2P files are ephemeral to the original room & sender session.

### 2. P2P File Transfer Engine (`src/client/hooks/useFileTransfer.ts`)
- **Sender side:** Stores `Map<fileId, File>` in memory and reads via `File.slice()` on demand (never loading whole files into RAM). Listens for incoming `"file"` `RTC_SIGNAL` offers from peers; secondary tabs of the same user that do not hold the requested `fileId` ignore the offer. The holding tab creates an `RTCPeerConnection` (STUN-only via `ICE_SERVERS`), accepts the `RTCDataChannel`, and streams chunks (e.g. 64 KB) while respecting `bufferedAmountLowThreshold` backpressure.
- **Receiver side (Hybrid Streaming):** Exposes `downloadFile(fileMeta, senderId)` and `downloadAll(items)`. Uses **File System Access API** (`showSaveFilePicker`) when available for individual downloads to stream chunks directly to disk (`FileSystemWritableFileStream`) with near-zero RAM usage for multi-GB files. Falls back to in-memory `Blob` assembly (capped at 500 MB with clear UI warning if exceeded) on browsers without `showSaveFilePicker` or during queued `Download All`.
- **ICE & Timeout Handling:** Uses STUN-only (`ICE_SERVERS`) with explicit ICE-failure / offer-timeout (e.g. 8s) handling so unavailable or unreachable files transition cleanly to an error/unavailable state in the UI.
- **Queue / Download All:** Downloads available files sequentially, updating both per-file and global download bar state (`activeIndex`, `totalCount`, `progress`, `speedBps`).

### 3. Chat Integration (`ChatComposer`, `MessageItem`, `RoomChatView`)
- **UI Language:** All new UI copy is in English to match the rest of Ruff.
- **Composer & Dropzone:** Add a paperclip/file attach button (`<input type="file" multiple>`) in `ChatComposer` (up to 10 files per message) and a drag-and-drop overlay on `RoomChatView`.
- **Chat File Card:** Render file attachments inside `MessageItem` with file-type icon, filename, formatted size, sender online/offline indicator, and action button (`Download` / `Cancel` / `Download again`).
- **Card Microinteractions:** Smooth `motion` transitions between states, animated progress bar fill, live percentage & transfer speed (`MB/s`), subtle pulse while connecting P2P, and a crisp checkmark confirmation animation on completion.

### 4. Files Tab / Panel & Download Bar (`ChatHeader`, `FilesPanel`)
- **Header Trigger:** Add a **Files** button in `ChatHeader` with a subtle badge showing the count of currently available files in the room. Clicking it toggles `FilesPanel` on the right (mutually exclusive with `MembersPanel`).
- **FilesPanel:** Lists all files shared in the currently loaded room messages (newest first), showing availability status, search/filter, individual download triggers, and a **Download All** button for all currently available files.
- **Download Bar Microinteractions:** A dedicated animated download bar (docked at the bottom of `FilesPanel`, plus a compact floating pill when downloads are active while the panel is closed) showing active file name, overall queue progress (`2/5`), animated progress bar, transfer speed, cancel button, and completion celebration state.

## Left to the Builder
- Exact chunk size (16 KB vs 64 KB) and `bufferedAmountLowThreshold` tuning for optimal WebRTC DataChannel throughput across browsers.
- Exact visual styling tokens (using Ruff's existing `sapphire-*` / `cobalt-*` Tailwind palette and `snappySpring` / `fastEase` motion presets).
- Handling edge cases like duplicate filenames, zero-byte files, and cleanup of object URLs and closed `RTCPeerConnection` instances on unmount or room change.
