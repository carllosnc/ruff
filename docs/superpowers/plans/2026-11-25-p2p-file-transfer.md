# P2P File Transfer Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add on-demand P2P file transfer in Ruff rooms via WebRTC DataChannels, with interactive chat file cards, a right-side Files panel with "Download All", and animated microinteractions on both the file cards and the download bar.

**Architecture:** Reuse Ruff's `RoomDO` WebSocket `RTC_SIGNAL` relay with a new `"file"` `RtcChannel`. File metadata (`P2PFileMeta`) travels in `ChatMessage.embeds` (`type: "file"`), while file bytes stay in the sender's `Map<string, File>` and stream on demand via `File.slice()` over `RTCDataChannel` using `showSaveFilePicker` when available (with a 500 MB `Blob` fallback).

**Tech Stack:** React 19, TypeScript, Cloudflare Durable Objects (`RoomDO`), WebRTC (`RTCPeerConnection` + `RTCDataChannel`), `motion/react`, `@phosphor-icons/react`, Tailwind CSS v4, `bun test`.

**Spec:** `docs/superpowers/specs/2026-11-25-p2p-file-transfer-design.md`

## Global Constraints
- Package manager & runner: always use `bun` and `bunx`.
- All new UI copy in English to match the existing Ruff interface.
- Max 10 files per message; 500 MB cap for in-memory `Blob` fallback when `showSaveFilePicker` is unavailable or during queued `Download All`.
- STUN-only WebRTC (`ICE_SERVERS`) with explicit ICE failure / 8s offer-timeout handling.
- Ephemeral availability: when the sender leaves or reloads, files become unavailable; `MESSAGES_DELETED` aborts active transfers and clears local `File` references; forwarded messages strip P2P file embeds.

---

### Task 1: Shared Types & RoomDO Signaling / Validation
**Files:**
- Modify: `src/shared/types.ts`
- Modify: `src/worker/durable-objects/RoomDO.ts`
- Test: `src/shared/p2pFile.test.ts` (pure helpers & validation)

- [ ] Add `P2PFileMeta`, extend `RtcChannel` with `"file"`, extend `MessageEmbed["type"]` with `"file"` and optional `file?: P2PFileMeta`, and add `files?: P2PFileMeta[]` to `SEND_MESSAGE` in `WsClientEvent`.
- [ ] Update `RoomDO.ts`:
  - Allow `channel === "file"` in `RTC_SIGNAL`.
  - Validate `event.files` (max 10 items, non-empty `id` and `name`, finite non-negative `size`, `mimeType` string) in `SEND_MESSAGE` and attach `{ type: "file", url: "p2p://" + f.id, title: f.name, file: f }` embeds.
  - Strip `type === "file"` embeds when forwarding messages (`forwardedFrom`).
- [ ] Run `bun run typecheck`.

### Task 2: P2P File Transfer Engine & Formatting Utilities
**Files:**
- Create: `src/client/lib/fileTransfer.ts` (pure helpers: `formatFileSize`, `getFileCategory`, `buildFileChunkHeader`, `parseFileChunkHeader`, `isFileAvailable`)
- Create: `src/client/hooks/useFileTransfer.ts`
- Modify: `src/client/hooks/useRoomSocket.ts` (preserve `"file"` channel in `RTC_SIGNAL` and pass `files` in `sendMessage`)
- Test: `src/client/lib/fileTransfer.test.ts`

- [ ] Implement pure helpers and unit tests with `bun test`.
- [ ] Implement `useFileTransfer`:
  - `registerFiles(files: File[]) => P2PFileMeta[]`
  - `removeFilesByIds(fileIds: string[])` (called on `MESSAGES_DELETED` to abort active transfers and clear `Map<fileId, File>`)
  - Sender `RTC_SIGNAL` listener: ignore offers for unknown `fileId` (supports multi-tab), stream `File.slice()` in 64 KB chunks with `bufferedAmountLowThreshold` backpressure.
  - Receiver `downloadFile(file, senderId)` and `downloadAll(items)` queue: hybrid `showSaveFilePicker` streaming + 500 MB `Blob` fallback, 8s offer timeout, ICE failure handling, live `progress`, `speedBps`, `status`, and `cancelTransfer(fileId)` / `cancelAll()`.

### Task 3: Chat Composer Upload, Drag-and-Drop & Chat File Card Microinteractions
**Files:**
- Create: `src/client/components/chat/FileTransferCard.tsx`
- Modify: `src/client/components/chat/ChatComposer.tsx`
- Modify: `src/client/components/chat/MessageItem.tsx`
- Modify: `src/client/components/RoomChatView.tsx`

- [ ] Add file attach button (`<input type="file" multiple>`) and pending-files chip strip (with remove button and max-10 guard) to `ChatComposer.tsx`.
- [ ] Add drag-and-drop overlay to `RoomChatView.tsx` for dropping files onto the chat.
- [ ] Build `FileTransferCard.tsx` with `motion/react` microinteractions:
  - File-type icon, filename, size, sender online/offline pill.
  - State transitions: `idle` (`Download`) → `connecting` (pulsing P2P badge) → `transferring` (smooth animated progress bar, live `%` and `MB/s`, `Cancel` button) → `completed` (animated checkmark celebration + `Download again`) / `error` / `unavailable`.
- [ ] Wire `FileTransferCard` into `MessageItem.tsx` for `embed.type === "file"`.

### Task 4: FilesPanel Drawer, ChatHeader Trigger & Animated Download Bar
**Files:**
- Create: `src/client/components/chat/FilesPanel.tsx`
- Create: `src/client/components/chat/DownloadBar.tsx`
- Modify: `src/client/components/chat/ChatHeader.tsx`
- Modify: `src/client/components/RoomChatView.tsx`

- [ ] Add **Files** toggle button with available-files count badge in `ChatHeader.tsx`.
- [ ] Build `FilesPanel.tsx` matching `MembersPanel.tsx` drawer styling: lists all files from loaded messages (newest first), search filter, availability status, per-file download/cancel, and **Download All** button.
- [ ] Build `DownloadBar.tsx` with animated progress bar, queue counter (`2 / 5`), live speed, cancel button, and completion microinteraction—docked in `FilesPanel` and shown as a compact floating pill when downloads are active while `FilesPanel` is closed.
- [ ] Wire everything into `RoomChatView.tsx` (mutually exclusive `FilesPanel` / `MembersPanel`, `MESSAGES_DELETED` cleanup).

### Task 5: Verification
- [ ] Run `bun test`, `bun run typecheck`, and `bun run build`.
