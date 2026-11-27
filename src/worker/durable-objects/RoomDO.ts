import { DurableObject } from "cloudflare:workers";
import type { Env } from "../env";
import type {
  CallParticipant,
  ChatMessage,
  MessageEmbed,
  OnlineMember,
  PdfPresentationState,
  ReactionGroup,
  ReplyPreview,
  RtcChannel,
  ScreenShareState,
  WsClientEvent,
  WsServerEvent,
} from "../../shared/types";
import { validateP2PFiles } from "../../shared/p2pFile";
import { unfurlMessageUrls } from "../lib/unfurl";

interface SocketAttachment {
  userId: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  role: string;
  roomType: string;
}

interface TokenBucketState {
  tokens: number;
  lastRefill: number;
}

const MAX_SOCKETS_PER_USER = 5;
const MAX_PENDING_JOIN_REQUESTS = 50;
const MAX_SEARCH_QUERY_CHARS = 120;
const MAX_WS_PAYLOAD_CHARS = 512_000;
const MAX_IMAGE_DATA_URL_CHARS = 450_000;
const IMAGE_DATA_URL_RE = /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/;
const MAX_AUDIO_DATA_URL_CHARS = 450_000;
const AUDIO_DATA_URL_RE =
  /^data:audio\/(?:webm|ogg|mp4|mpeg|wav|aac)(?:;[a-z0-9.+-]+=[a-z0-9.+_-]+)*;base64,[A-Za-z0-9+/=]+$/i;
const TYPING_COOLDOWN_MS = 2_000;
const MAX_FORWARDED_FROM_LEN = 80;
const EPHEMERAL_GRACE_MS = 30 * 60 * 1000; // 30 minutes after everyone leaves

interface RoomMeta {
  id: string;
  name: string;
  invite_code: string;
  created_at: number;
  owner_id: string;
  require_approval?: boolean;
}

const RATE_LIMITS = {
  message: { capacity: 15, refillPerSec: 1.5 },
  reaction: { capacity: 15, refillPerSec: 1.5 },
  search: { capacity: 5, refillPerSec: 0.5 },
  general: { capacity: 20, refillPerSec: 2 },
  rtc: { capacity: 60, refillPerSec: 15 },
} as const;

type RateLimitKind = keyof typeof RATE_LIMITS;

function isValidRtcSignal(signal: unknown): boolean {
  if (!signal || typeof signal !== "object" || Array.isArray(signal)) {
    return false;
  }
  const s = signal as Record<string, unknown>;
  if (s.kind === "offer" || s.kind === "answer") {
    return typeof s.sdp === "string" && s.sdp.length > 0;
  }
  if (s.kind === "ice") {
    if (!s.candidate || typeof s.candidate !== "object" || Array.isArray(s.candidate)) {
      return false;
    }
    const cand = s.candidate as Record<string, unknown>;
    return typeof cand.candidate === "string";
  }
  return false;
}

interface RawMessageRow {
  [key: string]: SqlStorageValue;
  id: string;
  user_id: string;
  user_name: string;
  user_avatar: string | null;
  content: string;
  parent_id: string | null;
  pinned_at: number | null;
  forwarded_from: string | null;
  created_at: number;
  updated_at: number | null;
  embeds_json: string | null;
}

interface RawReactionRow {
  [key: string]: SqlStorageValue;
  message_id: string;
  user_id: string;
  emoji: string;
}

interface RawReplyRow {
  [key: string]: SqlStorageValue;
  id: string;
  user_name: string;
  content: string;
}

export class RoomDO extends DurableObject<Env> {
  private sql: SqlStorage;
  private rateBuckets = new Map<string, TokenBucketState>();
  private typingLastSentAt = new Map<string, number>();

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;

    // Zero-compute keepalive: handle "ping" -> "pong" without waking the DO
    this.ctx.setWebSocketAutoResponse(
      new WebSocketRequestResponsePair("ping", "pong")
    );

    this.ctx.blockConcurrencyWhile(async () => {
      this.sql.exec(`
        CREATE TABLE IF NOT EXISTS messages (
          id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL,
          user_name TEXT NOT NULL,
          user_avatar TEXT,
          content TEXT NOT NULL,
          parent_id TEXT NULL,
          pinned_at INTEGER NULL,
          forwarded_from TEXT NULL,
          created_at INTEGER NOT NULL,
          updated_at INTEGER NULL,
          embeds_json TEXT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_messages_created ON messages(created_at DESC);
        CREATE TABLE IF NOT EXISTS reactions (
          message_id TEXT NOT NULL,
          user_id TEXT NOT NULL,
          emoji TEXT NOT NULL,
          PRIMARY KEY (message_id, user_id, emoji)
        );
        CREATE TABLE IF NOT EXISTS join_requests (
          guest_id TEXT PRIMARY KEY,
          display_name TEXT NOT NULL,
          status TEXT NOT NULL,
          created_at INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS kicked_users (
          user_id TEXT PRIMARY KEY,
          kicked_at INTEGER NOT NULL
        );
      `);

      // Safe column migration for existing DO SQLite instances
      const cols = this.sql
        .exec<{ [key: string]: SqlStorageValue; name: string }>(
          "PRAGMA table_info(messages)"
        )
        .toArray()
        .map((c) => c.name);

      if (!cols.includes("pinned_at")) {
        this.sql.exec("ALTER TABLE messages ADD COLUMN pinned_at INTEGER NULL");
      }
      if (!cols.includes("forwarded_from")) {
        this.sql.exec("ALTER TABLE messages ADD COLUMN forwarded_from TEXT NULL");
      }
      if (!cols.includes("embeds_json")) {
        this.sql.exec("ALTER TABLE messages ADD COLUMN embeds_json TEXT NULL");
      }
    });
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    // Initialize ephemeral room metadata
    if (request.method === "POST" && url.pathname === "/init") {
      const existingMeta = await this.ctx.storage.get<RoomMeta>("room_meta");
      if (existingMeta) {
        return new Response(JSON.stringify({ error: "Room already initialized" }), {
          status: 409,
          headers: { "Content-Type": "application/json" },
        });
      }

      const payload = (await request.json().catch(() => null)) as {
        name?: string;
        inviteCode?: string;
        ownerId?: string;
        requireApproval?: boolean;
      } | null;

      if (!payload?.name || !payload?.inviteCode) {
        return new Response("Invalid room init payload", { status: 400 });
      }

      const meta: RoomMeta = {
        id: payload.inviteCode,
        name: payload.name,
        invite_code: payload.inviteCode,
        created_at: Date.now(),
        owner_id: payload.ownerId ?? "",
        require_approval: true,
      };
      await this.ctx.storage.put("room_meta", meta);
      await this.ctx.storage.setAlarm(Date.now() + EPHEMERAL_GRACE_MS);

      return new Response(JSON.stringify({ room: meta }), {
        headers: { "Content-Type": "application/json" },
      });
    }

    // Fetch ephemeral room metadata
    if (request.method === "GET" && url.pathname === "/info") {
      const meta = await this.ctx.storage.get<RoomMeta>("room_meta");
      if (!meta) {
        return new Response(JSON.stringify({ exists: false }), {
          status: 404,
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response(JSON.stringify({ exists: true, room: meta }), {
        headers: { "Content-Type": "application/json" },
      });
    }

    // Guest knock (ask to join when require_approval is enabled)
    if (request.method === "POST" && url.pathname === "/knock") {
      const meta = await this.ctx.storage.get<RoomMeta>("room_meta");
      if (!meta) {
        return new Response(JSON.stringify({ error: "Room not found" }), {
          status: 404,
          headers: { "Content-Type": "application/json" },
        });
      }

      const payload = (await request.json().catch(() => null)) as {
        guestId?: string;
        displayName?: string;
      } | null;
      const guestId = (payload?.guestId ?? "").trim();
      const displayName = (payload?.displayName ?? "").trim().slice(0, 40);
      if (!guestId || !displayName) {
        return new Response(JSON.stringify({ error: "Invalid knock payload" }), {
          status: 400,
          headers: { "Content-Type": "application/json" },
        });
      }

      if (guestId !== meta.owner_id && this.isUserKicked(guestId)) {
        return new Response(JSON.stringify({ error: "You were removed from this room" }), {
          status: 403,
          headers: { "Content-Type": "application/json" },
        });
      }

      if (guestId === meta.owner_id) {
        return new Response(JSON.stringify({ status: "approved", room: meta }), {
          headers: { "Content-Type": "application/json" },
        });
      }

      const existing = this.sql
        .exec<{ [key: string]: SqlStorageValue; status: string }>(
          "SELECT status FROM join_requests WHERE guest_id = ?",
          guestId
        )
        .toArray()[0];

      if (existing?.status === "approved") {
        return new Response(JSON.stringify({ status: "approved", room: meta }), {
          headers: { "Content-Type": "application/json" },
        });
      }

      if (!existing) {
        const pendingCountRow = this.sql
          .exec<{ [key: string]: SqlStorageValue; cnt: number }>(
            "SELECT COUNT(*) AS cnt FROM join_requests WHERE status = 'pending'"
          )
          .toArray()[0];
        if (Number(pendingCountRow?.cnt ?? 0) >= MAX_PENDING_JOIN_REQUESTS) {
          return new Response(
            JSON.stringify({ error: "Too many pending join requests for this room" }),
            {
              status: 429,
              headers: { "Content-Type": "application/json" },
            }
          );
        }
      }

      const now = Date.now();
      this.sql.exec(
        `INSERT INTO join_requests (guest_id, display_name, status, created_at)
         VALUES (?, ?, 'pending', ?)
         ON CONFLICT(guest_id) DO UPDATE SET
           display_name = excluded.display_name,
           status = 'pending',
           created_at = excluded.created_at`,
        guestId,
        displayName,
        now
      );

      for (const sock of this.ctx.getWebSockets()) {
        const att = sock.deserializeAttachment() as SocketAttachment | null;
        if (att && att.userId === meta.owner_id) {
          this.sendToSocket(sock, {
            type: "JOIN_REQUEST",
            request: { id: guestId, displayName, createdAt: now },
          });
        }
      }

      return new Response(JSON.stringify({ status: "pending", room: meta }), {
        headers: { "Content-Type": "application/json" },
      });
    }

    // Check knock approval status
    if (request.method === "GET" && url.pathname === "/knock-status") {
      const meta = await this.ctx.storage.get<RoomMeta>("room_meta");
      if (!meta) {
        return new Response(JSON.stringify({ error: "Room not found" }), {
          status: 404,
          headers: { "Content-Type": "application/json" },
        });
      }

      const guestId = (url.searchParams.get("guestId") ?? "").trim();
      if (!guestId) {
        return new Response(JSON.stringify({ error: "guestId required" }), {
          status: 400,
          headers: { "Content-Type": "application/json" },
        });
      }

      if (guestId !== meta.owner_id && this.isUserKicked(guestId)) {
        return new Response(JSON.stringify({ status: "denied", room: meta }), {
          headers: { "Content-Type": "application/json" },
        });
      }

      if (guestId === meta.owner_id) {
        return new Response(JSON.stringify({ status: "approved", room: meta }), {
          headers: { "Content-Type": "application/json" },
        });
      }

      const row = this.sql
        .exec<{
          [key: string]: SqlStorageValue;
          status: string;
          display_name: string;
        }>(
          "SELECT status, display_name FROM join_requests WHERE guest_id = ?",
          guestId
        )
        .toArray()[0];

      return new Response(
        JSON.stringify({
          status: row?.status ?? "none",
          displayName: row?.display_name ?? null,
          room: meta,
        }),
        { headers: { "Content-Type": "application/json" } }
      );
    }

    // Internal HTTP endpoint for forwarding messages into this room
    if (request.method === "POST" && url.pathname === "/forward") {
      const payload = (await request.json().catch(() => null)) as {
        userId: string;
        displayName: string;
        avatarUrl: string | null;
        items: Array<{ content: string; forwardedFrom: string }>;
      } | null;

      if (!payload || !payload.userId || !Array.isArray(payload.items)) {
        return new Response("Invalid forward payload", { status: 400 });
      }

      const baseNow = Date.now();
      payload.items.slice(0, 20).forEach((item, idx) => {
        const content = (item.content ?? "").trim();
        if (!content || content.length > 4000) return;

        const id = crypto.randomUUID();
        const now = baseNow + idx;
        const forwardedFrom =
          (item.forwardedFrom ?? "").trim().slice(0, MAX_FORWARDED_FROM_LEN) || null;

        this.sql.exec(
          `INSERT INTO messages (id, user_id, user_name, user_avatar, content, parent_id, pinned_at, forwarded_from, created_at)
           VALUES (?, ?, ?, ?, ?, NULL, NULL, ?, ?)`,
          id,
          payload.userId,
          payload.displayName,
          payload.avatarUrl,
          content,
          forwardedFrom,
          now
        );

        const message: ChatMessage = {
          id,
          user_id: payload.userId,
          user_name: payload.displayName,
          user_avatar: payload.avatarUrl,
          content,
          parent_id: null,
          reply_to: null,
          pinned_at: null,
          forwarded_from: forwardedFrom,
          created_at: now,
          updated_at: null,
          reactions: [],
          embeds: [],
        };

        this.broadcast({ type: "NEW_MESSAGE", message });
        this.scheduleUnfurl(id, content);
      });

      return new Response(JSON.stringify({ ok: true }), {
        headers: { "Content-Type": "application/json" },
      });
    }

    if (request.headers.get("Upgrade") !== "websocket") {
      return new Response("Expected WebSocket upgrade", { status: 426 });
    }

    const userId = request.headers.get("x-user-id");
    const username = request.headers.get("x-username") || "unknown";
    const displayName = request.headers.get("x-display-name") || username;
    const avatarUrl = request.headers.get("x-user-avatar") || null;
    const role = request.headers.get("x-user-role") || "member";
    const roomType = request.headers.get("x-room-type") || "private_room";

    if (!userId) {
      return new Response("Missing user identity", { status: 400 });
    }

    const meta = await this.ctx.storage.get<RoomMeta>("room_meta");
    const effectiveRole = meta && meta.owner_id === userId ? "owner" : role;
    if (meta && userId !== meta.owner_id && this.isUserKicked(userId)) {
      const pair = new WebSocketPair();
      const [client, server] = Object.values(pair);
      server.accept();
      server.send(
        JSON.stringify({
          type: "KICKED",
          reason: "You were removed from this room",
        } satisfies WsServerEvent)
      );
      server.close(4003, "Removed by host");
      return new Response(null, { status: 101, webSocket: client });
    }

    const activeSockets = this.countActiveSocketsForUser(userId);
    if (activeSockets >= MAX_SOCKETS_PER_USER) {
      return new Response("Too many active connections in this room", { status: 429 });
    }

    const wasAlreadyOnline = activeSockets > 0;

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);

    this.ctx.acceptWebSocket(server);
    await this.ctx.storage.deleteAlarm();
    const attachment: SocketAttachment = {
      userId,
      username,
      displayName,
      avatarUrl,
      role: effectiveRole,
      roomType,
    };
    server.serializeAttachment(attachment);

    // Send initial history (last 50 messages) + pinned messages + deduplicated online members
    const pendingJoinRequests =
      meta && meta.owner_id === userId
        ? this.sql
            .exec<{
              [key: string]: SqlStorageValue;
              guest_id: string;
              display_name: string;
              created_at: number;
            }>(
              "SELECT guest_id, display_name, created_at FROM join_requests WHERE status = 'pending' ORDER BY created_at ASC"
            )
            .toArray()
            .map((r) => ({
              id: r.guest_id,
              displayName: r.display_name,
              createdAt: r.created_at,
            }))
        : undefined;

    const initialHistory = this.getRecentMessages(50);
    const activeScreenShare = await this.ctx.storage.get<ScreenShareState>("screen_share");
    const activePdfPresentation =
      await this.ctx.storage.get<PdfPresentationState>("pdf_presentation");
    const callParticipants = await this.getActiveCallParticipants();
    const initPayload: WsServerEvent = {
      type: "INIT",
      messages: initialHistory.messages,
      hasMore: initialHistory.hasMore,
      pinnedMessages: this.getPinnedMessages(),
      onlineMembers: this.getOnlineMembers(),
      ownerId: meta?.owner_id ?? "",
      ...(pendingJoinRequests ? { pendingJoinRequests } : {}),
      screenShare: activeScreenShare ?? null,
      pdfPresentation: activePdfPresentation ?? null,
      callParticipants,
    };
    server.send(JSON.stringify(initPayload));

    if (!wasAlreadyOnline) {
      this.broadcast(
        {
          type: "USER_JOINED",
          member: { userId, username, displayName },
        },
        server
      );
    }

    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, rawMessage: string | ArrayBuffer): Promise<void> {
    if (typeof rawMessage !== "string") return;

    const attachment = ws.deserializeAttachment() as SocketAttachment | null;
    if (!attachment) {
      ws.close(1008, "Missing session attachment");
      return;
    }

    if (rawMessage.length > MAX_WS_PAYLOAD_CHARS) {
      this.sendToSocket(ws, { type: "ERROR", error: "Payload too large" });
      return;
    }

    let event: WsClientEvent;
    try {
      event = JSON.parse(rawMessage) as WsClientEvent;
    } catch {
      this.sendToSocket(ws, { type: "ERROR", error: "Invalid JSON payload" });
      return;
    }

    switch (event.type) {
      case "SEND_MESSAGE": {
        if (!this.consumeRateLimit(attachment.userId, "message")) {
          this.sendToSocket(ws, {
            type: "ERROR",
            code: "RATE_LIMIT",
            error: "You are sending messages too fast. Please wait a moment.",
          });
          return;
        }

        const content = (event.content ?? "").trim();
        const rawImage =
          typeof event.imageDataUrl === "string" ? event.imageDataUrl.trim() : "";
        const rawAudio =
          typeof event.audioDataUrl === "string" ? event.audioDataUrl.trim() : "";
        const rawAudioDuration =
          typeof event.audioDuration === "number" &&
          Number.isFinite(event.audioDuration) &&
          event.audioDuration >= 0 &&
          event.audioDuration <= 600
            ? Math.round(event.audioDuration)
            : null;

        let imageEmbed: MessageEmbed | null = null;
        if (rawImage) {
          if (
            rawImage.length > MAX_IMAGE_DATA_URL_CHARS ||
            !IMAGE_DATA_URL_RE.test(rawImage)
          ) {
            this.sendToSocket(ws, {
              type: "ERROR",
              error: "Image is invalid or too large",
            });
            return;
          }
          imageEmbed = {
            type: "image",
            url: rawImage,
            image: rawImage,
          };
        }

        let audioEmbed: MessageEmbed | null = null;
        if (rawAudio) {
          if (
            rawAudio.length > MAX_AUDIO_DATA_URL_CHARS ||
            !AUDIO_DATA_URL_RE.test(rawAudio)
          ) {
            this.sendToSocket(ws, {
              type: "ERROR",
              error: "Audio is invalid or too large",
            });
            return;
          }
          audioEmbed = {
            type: "audio",
            url: rawAudio,
            duration: rawAudioDuration,
          };
        }

        const filesResult = validateP2PFiles(event.files);
        if (!filesResult.ok) {
          this.sendToSocket(ws, {
            type: "ERROR",
            error: filesResult.error,
          });
          return;
        }
        const fileEmbeds: MessageEmbed[] = filesResult.files.map((file) => ({
          type: "file",
          url: `p2p://${file.id}`,
          title: file.name,
          file,
        }));

        if ((!content && !imageEmbed && !audioEmbed && fileEmbeds.length === 0) || content.length > 4000) {
          this.sendToSocket(ws, {
            type: "ERROR",
            error: "Message must be between 1 and 4000 characters",
          });
          return;
        }

        const initialEmbeds: MessageEmbed[] = [
          ...(imageEmbed ? [imageEmbed] : []),
          ...(audioEmbed ? [audioEmbed] : []),
          ...fileEmbeds,
        ];
        const embedsJson = initialEmbeds.length > 0 ? JSON.stringify(initialEmbeds) : null;

        const id = crypto.randomUUID();
        const now = Date.now();
        const rawParentId =
          typeof event.parentId === "string" && event.parentId.trim()
            ? event.parentId.trim()
            : null;
        const forwardedFrom =
          typeof event.forwardedFrom === "string"
            ? event.forwardedFrom.trim().slice(0, MAX_FORWARDED_FROM_LEN) || null
            : null;

        let parentId: string | null = null;
        let replyTo: ReplyPreview | null = null;
        if (rawParentId) {
          const parentRow = this.sql
            .exec<RawReplyRow>(
              `SELECT id, user_name, content FROM messages WHERE id = ?`,
              rawParentId
            )
            .toArray()[0];
          if (parentRow) {
            parentId = parentRow.id;
            replyTo = {
              id: parentRow.id,
              user_name: parentRow.user_name,
              content: parentRow.content,
            };
          }
        }

        this.sql.exec(
          `INSERT INTO messages (id, user_id, user_name, user_avatar, content, parent_id, pinned_at, forwarded_from, created_at, embeds_json)
           VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?, ?)`,
          id,
          attachment.userId,
          attachment.displayName,
          attachment.avatarUrl,
          content,
          parentId,
          forwardedFrom,
          now,
          embedsJson
        );

        const message: ChatMessage = {
          id,
          user_id: attachment.userId,
          user_name: attachment.displayName,
          user_avatar: attachment.avatarUrl,
          content,
          parent_id: parentId,
          reply_to: replyTo,
          pinned_at: null,
          forwarded_from: forwardedFrom,
          created_at: now,
          updated_at: null,
          reactions: [],
          embeds: initialEmbeds,
        };

        this.broadcast({ type: "NEW_MESSAGE", message });
        if (content && !imageEmbed) {
          this.scheduleUnfurl(id, content);
        }
        break;
      }

      case "EDIT_MESSAGE": {
        if (!this.consumeRateLimit(attachment.userId, "general")) {
          this.sendToSocket(ws, {
            type: "ERROR",
            error: "Too many requests. Please wait a moment.",
          });
          return;
        }
        const content = (event.content ?? "").trim();
        if (!event.messageId || !content || content.length > 4000) {
          this.sendToSocket(ws, {
            type: "ERROR",
            error: "Edited message must be between 1 and 4000 characters",
          });
          return;
        }

        const row = this.sql
          .exec<{ [key: string]: SqlStorageValue; id: string; user_id: string }>(
            `SELECT id, user_id FROM messages WHERE id = ?`,
            event.messageId
          )
          .toArray()[0];

        if (!row) return;
        if (row.user_id !== attachment.userId) {
          this.sendToSocket(ws, {
            type: "ERROR",
            error: "You can only edit your own messages",
          });
          return;
        }

        const updatedAt = Date.now();
        this.sql.exec(
          `UPDATE messages SET content = ?, updated_at = ?, embeds_json = NULL WHERE id = ?`,
          content,
          updatedAt,
          event.messageId
        );

        this.broadcast({
          type: "MESSAGE_EDITED",
          messageId: event.messageId,
          content,
          updatedAt,
        });
        this.scheduleUnfurl(event.messageId, content, true);
        break;
      }

      case "DELETE_MESSAGE": {
        if (!this.consumeRateLimit(attachment.userId, "general")) {
          this.sendToSocket(ws, {
            type: "ERROR",
            error: "Too many requests. Please wait a moment.",
          });
          return;
        }
        const ids = Array.isArray(event.messageIds)
          ? event.messageIds.filter((id) => typeof id === "string" && id.length > 0).slice(0, 50)
          : [];
        if (ids.length === 0) return;

        const isPrivileged = attachment.role === "owner" || attachment.role === "admin";
        const deletedIds: string[] = [];

        for (const msgId of ids) {
          const row = this.sql
            .exec<{ [key: string]: SqlStorageValue; id: string; user_id: string }>(
              `SELECT id, user_id FROM messages WHERE id = ?`,
              msgId
            )
            .toArray()[0];

          if (!row) continue;
          if (row.user_id !== attachment.userId && !isPrivileged) continue;

          this.sql.exec(`DELETE FROM reactions WHERE message_id = ?`, msgId);
          this.sql.exec(`DELETE FROM messages WHERE id = ?`, msgId);
          deletedIds.push(msgId);
        }

        if (deletedIds.length > 0) {
          this.broadcast({ type: "MESSAGES_DELETED", messageIds: deletedIds });
        }
        break;
      }

      case "PIN_MESSAGE": {
        if (!this.consumeRateLimit(attachment.userId, "general")) {
          this.sendToSocket(ws, {
            type: "ERROR",
            error: "Too many requests. Please wait a moment.",
          });
          return;
        }
        const canPin =
          attachment.roomType === "dm" ||
          attachment.role === "owner" ||
          attachment.role === "admin";
        if (!canPin) {
          this.sendToSocket(ws, {
            type: "ERROR",
            error: "Only room owners or admins can pin messages",
          });
          return;
        }
        if (!event.messageId) return;
        const exists = this.sql
          .exec<{ [key: string]: SqlStorageValue; id: string }>(
            `SELECT id FROM messages WHERE id = ?`,
            event.messageId
          )
          .toArray()[0];
        if (!exists) return;

        const pinnedAt = event.pinned ? Date.now() : null;
        this.sql.exec(
          `UPDATE messages SET pinned_at = ? WHERE id = ?`,
          pinnedAt,
          event.messageId
        );

        this.broadcast({
          type: "MESSAGE_PINNED",
          messageId: event.messageId,
          pinnedAt,
          pinnedMessages: this.getPinnedMessages(),
        });
        break;
      }

      case "ADD_REACTION": {
        if (!this.consumeRateLimit(attachment.userId, "reaction")) {
          return;
        }
        const emoji = typeof event.emoji === "string" ? event.emoji.trim() : "";
        if (!event.messageId || !emoji || emoji.length > 16 || /\s/.test(emoji)) {
          return;
        }
        const exists = this.sql
          .exec<{ [key: string]: SqlStorageValue; id: string }>(
            `SELECT id FROM messages WHERE id = ?`,
            event.messageId
          )
          .toArray()[0];
        if (!exists) return;

        this.sql.exec(
          `INSERT OR IGNORE INTO reactions (message_id, user_id, emoji) VALUES (?, ?, ?)`,
          event.messageId,
          attachment.userId,
          emoji
        );
        this.broadcast({
          type: "REACTION_UPDATED",
          messageId: event.messageId,
          reactions: this.getReactionsForMessage(event.messageId),
        });
        break;
      }

      case "REMOVE_REACTION": {
        if (!this.consumeRateLimit(attachment.userId, "reaction")) {
          return;
        }
        const emoji = typeof event.emoji === "string" ? event.emoji.trim() : "";
        if (!event.messageId || !emoji) return;
        this.sql.exec(
          `DELETE FROM reactions WHERE message_id = ? AND user_id = ? AND emoji = ?`,
          event.messageId,
          attachment.userId,
          emoji
        );
        this.broadcast({
          type: "REACTION_UPDATED",
          messageId: event.messageId,
          reactions: this.getReactionsForMessage(event.messageId),
        });
        break;
      }

      case "LOAD_OLDER": {
        if (!this.consumeRateLimit(attachment.userId, "general")) return;
        if (typeof event.beforeCreatedAt !== "number" || !event.beforeId) return;
        const limit = Math.min(Math.max(Number(event.limit) || 40, 1), 100);
        const page = this.getOlderMessages(event.beforeCreatedAt, event.beforeId, limit);
        this.sendToSocket(ws, {
          type: "OLDER_MESSAGES",
          messages: page.messages,
          hasMore: page.hasMore,
        });
        break;
      }

      case "LOAD_UNTIL_MESSAGE": {
        if (!this.consumeRateLimit(attachment.userId, "general")) return;
        if (!event.messageId) return;
        const page = this.getMessagesUntil(event.messageId, event.beforeCreatedAt);
        if (!page) return;
        this.sendToSocket(ws, {
          type: "OLDER_MESSAGES",
          messages: page.messages,
          hasMore: page.hasMore,
          jumpToMessageId: event.messageId,
        });
        break;
      }

      case "SEARCH_MESSAGES": {
        const query = (event.query ?? "").trim();
        const requestId = event.requestId ?? "";
        if (!this.consumeRateLimit(attachment.userId, "search")) {
          this.sendToSocket(ws, {
            type: "ERROR",
            error: "Too many search requests. Please wait a moment.",
          });
          return;
        }
        if (!query) {
          this.sendToSocket(ws, {
            type: "SEARCH_RESULTS",
            requestId,
            query,
            results: [],
            total: 0,
          });
          return;
        }
        if (query.length > MAX_SEARCH_QUERY_CHARS) {
          this.sendToSocket(ws, {
            type: "ERROR",
            error: `Search query must be at most ${MAX_SEARCH_QUERY_CHARS} characters`,
          });
          return;
        }
        const { results, total } = this.searchMessages(query, 30);
        this.sendToSocket(ws, {
          type: "SEARCH_RESULTS",
          requestId,
          query,
          results,
          total,
        });
        break;
      }

      case "UPDATE_DISPLAY_NAME": {
        if (!this.consumeRateLimit(attachment.userId, "general")) return;
        const nextName =
          typeof event.displayName === "string" ? event.displayName.trim().slice(0, 40) : "";
        if (!nextName) return;

        for (const sock of this.ctx.getWebSockets()) {
          const att = sock.deserializeAttachment() as SocketAttachment | null;
          if (att && att.userId === attachment.userId) {
            att.displayName = nextName;
            sock.serializeAttachment(att);
          }
        }
        attachment.displayName = nextName;

        this.sql.exec(
          `UPDATE messages SET user_name = ? WHERE user_id = ?`,
          nextName,
          attachment.userId
        );

        this.broadcast({
          type: "USER_RENAMED",
          userId: attachment.userId,
          displayName: nextName,
        });
        break;
      }

      case "RESPOND_JOIN_REQUEST": {
        const meta = await this.ctx.storage.get<RoomMeta>("room_meta");
        if (!meta || attachment.userId !== meta.owner_id) {
          return;
        }
        const requestId =
          typeof event.requestId === "string" ? event.requestId.trim() : "";
        if (!requestId) return;

        const nextStatus = event.approved ? "approved" : "denied";
        this.sql.exec(
          `UPDATE join_requests SET status = ? WHERE guest_id = ?`,
          nextStatus,
          requestId
        );

        for (const sock of this.ctx.getWebSockets()) {
          const att = sock.deserializeAttachment() as SocketAttachment | null;
          if (att && att.userId === meta.owner_id) {
            this.sendToSocket(sock, {
              type: "JOIN_REQUEST_RESOLVED",
              requestId,
              approved: Boolean(event.approved),
            });
          }
        }
        break;
      }

      case "REMOVE_MEMBER": {
        const meta = await this.ctx.storage.get<RoomMeta>("room_meta");
        if (!meta || attachment.userId !== meta.owner_id) {
          return;
        }
        const targetUserId =
          typeof event.userId === "string" ? event.userId.trim() : "";
        if (!targetUserId || targetUserId === meta.owner_id) {
          return;
        }

        this.sql.exec(
          `INSERT INTO kicked_users (user_id, kicked_at)
           VALUES (?, ?)
           ON CONFLICT(user_id) DO UPDATE SET kicked_at = excluded.kicked_at`,
          targetUserId,
          Date.now()
        );
        this.sql.exec(
          `UPDATE join_requests SET status = 'denied' WHERE guest_id = ?`,
          targetUserId
        );

        let targetDisplayName = "";
        for (const sock of this.ctx.getWebSockets()) {
          const att = sock.deserializeAttachment() as SocketAttachment | null;
          if (att?.userId === targetUserId) {
            if (!targetDisplayName && att.displayName) {
              targetDisplayName = att.displayName;
            }
            this.sendToSocket(sock, {
              type: "KICKED",
              reason: "You were removed from this room by the host",
            });
            try {
              sock.close(4003, "Removed by host");
            } catch {
              // Socket may already be closed
            }
          }
        }

        this.clearUserRateLimitState(targetUserId);
        const activeShare = await this.ctx.storage.get<ScreenShareState>("screen_share");
        if (activeShare && activeShare.presenterId === targetUserId) {
          await this.ctx.storage.delete("screen_share");
          this.broadcast({
            type: "SCREEN_SHARE_STOPPED",
            presenterId: targetUserId,
            stoppedByHost: true,
          });
        }
        const activePdf = await this.ctx.storage.get<PdfPresentationState>("pdf_presentation");
        if (activePdf && activePdf.presenterId === targetUserId) {
          await this.ctx.storage.delete("pdf_presentation");
          this.broadcast({
            type: "PDF_PRESENTATION_STOPPED",
            presenterId: targetUserId,
            stoppedByHost: true,
          });
        }
        await this.removeCallParticipant(targetUserId);
        this.broadcast({
          type: "USER_LEFT",
          userId: targetUserId,
          removed: true,
          ...(targetDisplayName ? { displayName: targetDisplayName } : {}),
        });
        break;
      }

      case "SCREEN_SHARE_START": {
        if (!this.consumeRateLimit(attachment.userId, "general")) return;
        const activePdf = await this.ctx.storage.get<PdfPresentationState>("pdf_presentation");
        if (activePdf) {
          this.sendToSocket(ws, {
            type: "ERROR",
            error: `${activePdf.presenterName} is currently presenting a PDF.`,
          });
          return;
        }
        const existing = await this.ctx.storage.get<ScreenShareState>("screen_share");
        if (existing && existing.presenterId !== attachment.userId) {
          this.sendToSocket(ws, {
            type: "ERROR",
            error: `${existing.presenterName} is already sharing their screen.`,
          });
          return;
        }
        const screenShare: ScreenShareState = {
          presenterId: attachment.userId,
          presenterName: attachment.displayName,
          startedAt: Date.now(),
        };
        await this.ctx.storage.put("screen_share", screenShare);
        this.broadcast({ type: "SCREEN_SHARE_STARTED", screenShare });
        break;
      }

      case "SCREEN_SHARE_STOP": {
        const existing = await this.ctx.storage.get<ScreenShareState>("screen_share");
        if (!existing) return;
        const meta = await this.ctx.storage.get<RoomMeta>("room_meta");
        const isHost = Boolean(meta && meta.owner_id === attachment.userId);
        if (existing.presenterId !== attachment.userId && !isHost) {
          return;
        }
        await this.ctx.storage.delete("screen_share");
        this.broadcast({
          type: "SCREEN_SHARE_STOPPED",
          presenterId: existing.presenterId,
          stoppedByHost: isHost && existing.presenterId !== attachment.userId,
        });
        break;
      }

      case "PDF_PRESENTATION_START": {
        if (!this.consumeRateLimit(attachment.userId, "general")) return;
        const existingShare = await this.ctx.storage.get<ScreenShareState>("screen_share");
        if (existingShare) {
          this.sendToSocket(ws, {
            type: "ERROR",
            error: `${existingShare.presenterName} is already sharing their screen.`,
          });
          return;
        }
        const existingPdf = await this.ctx.storage.get<PdfPresentationState>("pdf_presentation");
        if (existingPdf && existingPdf.presenterId !== attachment.userId) {
          this.sendToSocket(ws, {
            type: "ERROR",
            error: `${existingPdf.presenterName} is already presenting a PDF.`,
          });
          return;
        }
        const id = typeof event.id === "string" ? event.id.trim().slice(0, 80) : "";
        const fileName =
          typeof event.fileName === "string"
            ? event.fileName.trim().slice(0, 255)
            : "presentation.pdf";
        const fileSize =
          typeof event.fileSize === "number" && Number.isFinite(event.fileSize) && event.fileSize > 0
            ? Math.round(event.fileSize)
            : 0;
        const totalPages =
          typeof event.totalPages === "number" &&
          Number.isInteger(event.totalPages) &&
          event.totalPages >= 1 &&
          event.totalPages <= 2000
            ? event.totalPages
            : 0;
        if (!id || !fileSize || !totalPages) {
          this.sendToSocket(ws, {
            type: "ERROR",
            error: "Invalid PDF presentation metadata.",
          });
          return;
        }
        const presentation: PdfPresentationState = {
          id,
          presenterId: attachment.userId,
          presenterName: attachment.displayName,
          fileName: fileName || "presentation.pdf",
          fileSize,
          totalPages,
          currentPage: 1,
          startedAt: Date.now(),
        };
        await this.ctx.storage.put("pdf_presentation", presentation);
        this.broadcast({ type: "PDF_PRESENTATION_STARTED", presentation });
        break;
      }

      case "PDF_PRESENTATION_PAGE": {
        if (!this.consumeRateLimit(attachment.userId, "rtc")) return;
        const existing = await this.ctx.storage.get<PdfPresentationState>("pdf_presentation");
        if (!existing || existing.presenterId !== attachment.userId) return;
        const rawPage = typeof event.page === "number" ? Math.round(event.page) : 1;
        const page = Math.max(1, Math.min(existing.totalPages, rawPage));
        if (page === existing.currentPage) return;
        await this.ctx.storage.put("pdf_presentation", {
          ...existing,
          currentPage: page,
        });
        this.broadcast({ type: "PDF_PRESENTATION_PAGE_UPDATED", page });
        break;
      }

      case "PDF_PRESENTATION_POINTER": {
        if (!this.consumeRateLimit(attachment.userId, "rtc")) return;
        const existing = await this.ctx.storage.get<PdfPresentationState>("pdf_presentation");
        if (!existing || existing.presenterId !== attachment.userId) return;
        const x = typeof event.x === "number" && Number.isFinite(event.x)
          ? Math.max(0, Math.min(1, event.x))
          : 0.5;
        const y = typeof event.y === "number" && Number.isFinite(event.y)
          ? Math.max(0, Math.min(1, event.y))
          : 0.5;
        const active = Boolean(event.active);
        this.broadcast(
          {
            type: "PDF_PRESENTATION_POINTER_UPDATED",
            presenterId: attachment.userId,
            x,
            y,
            active,
          },
          ws
        );
        break;
      }

      case "PDF_PRESENTATION_STOP": {
        const existing = await this.ctx.storage.get<PdfPresentationState>("pdf_presentation");
        if (!existing) return;
        const meta = await this.ctx.storage.get<RoomMeta>("room_meta");
        const isHost = Boolean(meta && meta.owner_id === attachment.userId);
        if (existing.presenterId !== attachment.userId && !isHost) {
          return;
        }
        await this.ctx.storage.delete("pdf_presentation");
        this.broadcast({
          type: "PDF_PRESENTATION_STOPPED",
          presenterId: existing.presenterId,
          stoppedByHost: isHost && existing.presenterId !== attachment.userId,
        });
        break;
      }

      case "CALL_JOIN": {
        if (!this.consumeRateLimit(attachment.userId, "general")) return;
        const current = await this.getActiveCallParticipants();
        const existingIdx = current.findIndex((p) => p.userId === attachment.userId);
        const participant: CallParticipant = {
          userId: attachment.userId,
          displayName: attachment.displayName,
          muted: Boolean(event.muted),
          cameraOn: Boolean(event.cameraOn),
          speaking: false,
          joinedAt: existingIdx >= 0 ? current[existingIdx].joinedAt : Date.now(),
        };
        const next =
          existingIdx >= 0
            ? current.map((p, i) => (i === existingIdx ? participant : p))
            : [...current, participant];
        await this.ctx.storage.put("call_participants", next);
        this.broadcast({ type: "CALL_PARTICIPANTS_UPDATED", participants: next });
        break;
      }

      case "CALL_LEAVE": {
        await this.removeCallParticipant(attachment.userId);
        break;
      }

      case "CALL_STATE_UPDATE": {
        if (!this.consumeRateLimit(attachment.userId, "general")) return;
        const current = await this.getActiveCallParticipants();
        const idx = current.findIndex((p) => p.userId === attachment.userId);
        if (idx === -1) break;
        const prev = current[idx];
        const nextMuted =
          typeof event.muted === "boolean" ? event.muted : prev.muted;
        const nextSpeaking = nextMuted
          ? false
          : typeof event.speaking === "boolean"
          ? event.speaking
          : Boolean(prev.speaking);
        const updated: CallParticipant = {
          ...prev,
          displayName: attachment.displayName,
          muted: nextMuted,
          cameraOn: typeof event.cameraOn === "boolean" ? event.cameraOn : prev.cameraOn,
          speaking: nextSpeaking,
        };
        const next = current.map((p, i) => (i === idx ? updated : p));
        await this.ctx.storage.put("call_participants", next);
        this.broadcast({ type: "CALL_PARTICIPANTS_UPDATED", participants: next });
        break;
      }

      case "RTC_SIGNAL": {
        if (!this.consumeRateLimit(attachment.userId, "rtc")) return;
        const targetUserId =
          typeof event.targetUserId === "string" ? event.targetUserId.trim() : "";
        if (!targetUserId || targetUserId === attachment.userId || !isValidRtcSignal(event.signal)) {
          return;
        }
        const channel: RtcChannel =
          event.channel === "call"
            ? "call"
            : event.channel === "file"
            ? "file"
            : event.channel === "pdf"
            ? "pdf"
            : "screen";
        for (const sock of this.ctx.getWebSockets()) {
          const att = sock.deserializeAttachment() as SocketAttachment | null;
          if (att?.userId === targetUserId) {
            this.sendToSocket(sock, {
              type: "RTC_SIGNAL",
              fromUserId: attachment.userId,
              signal: event.signal,
              channel,
            });
          }
        }
        break;
      }

      case "TYPING": {
        const now = Date.now();
        const last = this.typingLastSentAt.get(attachment.userId) ?? 0;
        if (now - last < TYPING_COOLDOWN_MS) return;
        this.typingLastSentAt.set(attachment.userId, now);

        this.broadcast(
          {
            type: "USER_TYPING",
            userId: attachment.userId,
            displayName: attachment.displayName,
          },
          ws
        );
        break;
      }
    }
  }

  async webSocketClose(ws: WebSocket, code: number, reason: string): Promise<void> {
    await this.handleDisconnect(ws, code, reason);
  }

  async webSocketError(ws: WebSocket): Promise<void> {
    await this.handleDisconnect(ws, 1011, "WebSocket error");
  }

  private async handleDisconnect(ws: WebSocket, code: number, reason: string): Promise<void> {
    const attachment = ws.deserializeAttachment() as SocketAttachment | null;
    try {
      ws.close(code, reason);
    } catch {
      // Socket may already be closed
    }

    if (attachment && !this.hasActiveSocketForUser(attachment.userId, ws)) {
      this.clearUserRateLimitState(attachment.userId);
      const activeShare = await this.ctx.storage.get<ScreenShareState>("screen_share");
      if (activeShare && activeShare.presenterId === attachment.userId) {
        await this.ctx.storage.delete("screen_share");
        this.broadcast({
          type: "SCREEN_SHARE_STOPPED",
          presenterId: attachment.userId,
        });
      }
      const activePdf = await this.ctx.storage.get<PdfPresentationState>("pdf_presentation");
      if (activePdf && activePdf.presenterId === attachment.userId) {
        await this.ctx.storage.delete("pdf_presentation");
        this.broadcast({
          type: "PDF_PRESENTATION_STOPPED",
          presenterId: attachment.userId,
        });
      }
      await this.removeCallParticipant(attachment.userId);
      this.broadcast({ type: "USER_LEFT", userId: attachment.userId });
    }

    // Schedule ephemeral room wipe if no active sockets remain
    const remaining = this.ctx.getWebSockets().filter((s) => s !== ws);
    if (remaining.length === 0) {
      void this.ctx.storage.setAlarm(Date.now() + EPHEMERAL_GRACE_MS);
    }
  }

  async alarm(): Promise<void> {
    if (this.ctx.getWebSockets().length > 0) return;
    this.sql.exec("DELETE FROM reactions; DELETE FROM messages; DELETE FROM join_requests; DELETE FROM kicked_users;");
    await this.ctx.storage.delete("room_meta");
    await this.ctx.storage.delete("screen_share");
    await this.ctx.storage.delete("pdf_presentation");
    await this.ctx.storage.delete("call_participants");
  }

  private async getActiveCallParticipants(): Promise<CallParticipant[]> {
    const current =
      (await this.ctx.storage.get<CallParticipant[]>("call_participants")) ?? [];
    if (current.length === 0) return [];
    const onlineIds = new Set(this.getOnlineMembers().map((m) => m.userId));
    const active = current.filter((p) => onlineIds.has(p.userId));
    if (active.length !== current.length) {
      if (active.length === 0) {
        await this.ctx.storage.delete("call_participants");
      } else {
        await this.ctx.storage.put("call_participants", active);
      }
    }
    return active;
  }

  private async removeCallParticipant(userId: string): Promise<void> {
    const current =
      (await this.ctx.storage.get<CallParticipant[]>("call_participants")) ?? [];
    if (!current.some((p) => p.userId === userId)) return;
    const next = current.filter((p) => p.userId !== userId);
    if (next.length === 0) {
      await this.ctx.storage.delete("call_participants");
    } else {
      await this.ctx.storage.put("call_participants", next);
    }
    this.broadcast({ type: "CALL_PARTICIPANTS_UPDATED", participants: next });
  }

  private isUserKicked(userId: string): boolean {
    const row = this.sql
      .exec<{ [key: string]: SqlStorageValue; user_id: string }>(
        "SELECT user_id FROM kicked_users WHERE user_id = ?",
        userId
      )
      .toArray()[0];
    return Boolean(row);
  }

  private consumeRateLimit(userId: string, kind: RateLimitKind): boolean {
    const rule = RATE_LIMITS[kind];
    const key = `${userId}:${kind}`;
    const now = Date.now();
    const current = this.rateBuckets.get(key) ?? {
      tokens: rule.capacity,
      lastRefill: now,
    };

    const elapsedSec = Math.max(0, (now - current.lastRefill) / 1000);
    const refilled = Math.min(
      rule.capacity,
      current.tokens + elapsedSec * rule.refillPerSec
    );

    if (refilled < 1) {
      this.rateBuckets.set(key, { tokens: refilled, lastRefill: now });
      return false;
    }

    this.rateBuckets.set(key, { tokens: refilled - 1, lastRefill: now });
    return true;
  }

  private clearUserRateLimitState(userId: string): void {
    for (const kind of Object.keys(RATE_LIMITS)) {
      this.rateBuckets.delete(`${userId}:${kind}`);
    }
    this.typingLastSentAt.delete(userId);
  }

  private countActiveSocketsForUser(userId: string, exclude?: WebSocket): number {
    let count = 0;
    for (const sock of this.ctx.getWebSockets()) {
      if (sock === exclude) continue;
      const att = sock.deserializeAttachment() as SocketAttachment | null;
      if (att?.userId === userId) count++;
    }
    return count;
  }

  private hasActiveSocketForUser(userId: string, exclude?: WebSocket): boolean {
    return this.countActiveSocketsForUser(userId, exclude) > 0;
  }

  private getOnlineMembers(): OnlineMember[] {
    const map = new Map<string, OnlineMember>();
    for (const sock of this.ctx.getWebSockets()) {
      const att = sock.deserializeAttachment() as SocketAttachment | null;
      if (att && !map.has(att.userId)) {
        map.set(att.userId, {
          userId: att.userId,
          username: att.username,
          displayName: att.displayName,
        });
      }
    }
    return Array.from(map.values());
  }

  private hydrateRows(rows: RawMessageRow[]): ChatMessage[] {
    if (rows.length === 0) return [];

    const placeholders = rows.map(() => "?").join(",");
    const reactionRows = this.sql
      .exec<RawReactionRow>(
        `SELECT message_id, user_id, emoji FROM reactions WHERE message_id IN (${placeholders})`,
        ...rows.map((r) => r.id)
      )
      .toArray();

    const reactionsByMsg = new Map<string, Map<string, string[]>>();
    for (const r of reactionRows) {
      let emojiMap = reactionsByMsg.get(r.message_id);
      if (!emojiMap) {
        emojiMap = new Map();
        reactionsByMsg.set(r.message_id, emojiMap);
      }
      const list = emojiMap.get(r.emoji) ?? [];
      list.push(r.user_id);
      emojiMap.set(r.emoji, list);
    }

    // Batch lookup reply_to previews for any parent_ids
    const parentIds = Array.from(
      new Set(rows.map((r) => r.parent_id).filter((id): id is string => Boolean(id)))
    );
    const replyMap = new Map<string, ReplyPreview>();
    if (parentIds.length > 0) {
      const parentPlaceholders = parentIds.map(() => "?").join(",");
      const parentRows = this.sql
        .exec<RawReplyRow>(
          `SELECT id, user_name, content FROM messages WHERE id IN (${parentPlaceholders})`,
          ...parentIds
        )
        .toArray();
      for (const p of parentRows) {
        replyMap.set(p.id, {
          id: p.id,
          user_name: p.user_name,
          content: p.content,
        });
      }
    }

    return rows.map((row) => {
      const emojiMap = reactionsByMsg.get(row.id);
      const reactions: ReactionGroup[] = emojiMap
        ? Array.from(emojiMap.entries()).map(([emoji, userIds]) => ({
            emoji,
            userIds,
          }))
        : [];

      let embeds: MessageEmbed[] = [];
      if (row.embeds_json) {
        try {
          const parsed = JSON.parse(row.embeds_json);
          if (Array.isArray(parsed)) embeds = parsed;
        } catch {
          embeds = [];
        }
      }

      return {
        id: row.id,
        user_id: row.user_id,
        user_name: row.user_name,
        user_avatar: row.user_avatar,
        content: row.content,
        parent_id: row.parent_id,
        reply_to: row.parent_id ? replyMap.get(row.parent_id) ?? null : null,
        pinned_at: row.pinned_at ?? null,
        forwarded_from: row.forwarded_from ?? null,
        created_at: row.created_at,
        updated_at: row.updated_at,
        reactions,
        embeds,
      };
    });
  }

  private static readonly MESSAGE_COLUMNS =
    "id, user_id, user_name, user_avatar, content, parent_id, pinned_at, forwarded_from, created_at, updated_at, embeds_json";

  private getRecentMessages(limit: number): { messages: ChatMessage[]; hasMore: boolean } {
    const rows = this.sql
      .exec<RawMessageRow>(
        `SELECT ${RoomDO.MESSAGE_COLUMNS}
         FROM messages
         ORDER BY created_at DESC, id DESC
         LIMIT ?`,
        limit + 1
      )
      .toArray();

    const hasMore = rows.length > limit;
    const pageRows = (hasMore ? rows.slice(0, limit) : rows).reverse();
    return {
      messages: this.hydrateRows(pageRows),
      hasMore,
    };
  }

  private getOlderMessages(
    beforeCreatedAt: number,
    beforeId: string,
    limit: number
  ): { messages: ChatMessage[]; hasMore: boolean } {
    const rows = this.sql
      .exec<RawMessageRow>(
        `SELECT ${RoomDO.MESSAGE_COLUMNS}
         FROM messages
         WHERE created_at < ? OR (created_at = ? AND id < ?)
         ORDER BY created_at DESC, id DESC
         LIMIT ?`,
        beforeCreatedAt,
        beforeCreatedAt,
        beforeId,
        limit + 1
      )
      .toArray();

    const hasMore = rows.length > limit;
    const pageRows = (hasMore ? rows.slice(0, limit) : rows).reverse();
    return {
      messages: this.hydrateRows(pageRows),
      hasMore,
    };
  }

  private getMessagesUntil(
    targetMessageId: string,
    beforeCreatedAt?: number
  ): { messages: ChatMessage[]; hasMore: boolean } | null {
    const target = this.sql
      .exec<{ [key: string]: SqlStorageValue; id: string; created_at: number }>(
        `SELECT id, created_at FROM messages WHERE id = ?`,
        targetMessageId
      )
      .toArray()[0];

    if (!target) return null;

    // Fetch messages from target up to beforeCreatedAt (or all newer than target if omitted),
    // plus a small buffer of 10 older messages before target for context.
    const newerThanTarget =
      typeof beforeCreatedAt === "number"
        ? this.sql
            .exec<RawMessageRow>(
              `SELECT ${RoomDO.MESSAGE_COLUMNS}
               FROM messages
               WHERE created_at >= ? AND created_at <= ?
               ORDER BY created_at DESC, id DESC
               LIMIT 240`,
              target.created_at,
              beforeCreatedAt
            )
            .toArray()
        : this.sql
            .exec<RawMessageRow>(
              `SELECT ${RoomDO.MESSAGE_COLUMNS}
               FROM messages
               WHERE created_at >= ?
               ORDER BY created_at DESC, id DESC
               LIMIT 240`,
              target.created_at
            )
            .toArray();

    const contextBefore = this.sql
      .exec<RawMessageRow>(
        `SELECT ${RoomDO.MESSAGE_COLUMNS}
         FROM messages
         WHERE created_at < ? OR (created_at = ? AND id < ?)
         ORDER BY created_at DESC, id DESC
         LIMIT 11`,
        target.created_at,
        target.created_at,
        target.id
      )
      .toArray();

    const hasMore = contextBefore.length > 10;
    const contextSlice = hasMore ? contextBefore.slice(0, 10) : contextBefore;

    // Deduplicate and sort chronologically
    const byId = new Map<string, RawMessageRow>();
    for (const r of [...newerThanTarget, ...contextSlice]) {
      byId.set(r.id, r);
    }
    const merged = Array.from(byId.values()).sort((a, b) =>
      a.created_at !== b.created_at ? a.created_at - b.created_at : a.id.localeCompare(b.id)
    );

    return {
      messages: this.hydrateRows(merged),
      hasMore,
    };
  }

  private searchMessages(
    query: string,
    limit: number
  ): { results: ChatMessage[]; total: number } {
    const escaped = query
      .toLowerCase()
      .replace(/\\/g, "\\\\")
      .replace(/%/g, "\\%")
      .replace(/_/g, "\\_");
    const pattern = `%${escaped}%`;

    const countRow = this.sql
      .exec<{ [key: string]: SqlStorageValue; cnt: number }>(
        `SELECT COUNT(*) AS cnt
         FROM messages
         WHERE LOWER(content) LIKE ? ESCAPE '\\' OR LOWER(user_name) LIKE ? ESCAPE '\\'`,
        pattern,
        pattern
      )
      .toArray()[0];

    const rows = this.sql
      .exec<RawMessageRow>(
        `SELECT ${RoomDO.MESSAGE_COLUMNS}
         FROM messages
         WHERE LOWER(content) LIKE ? ESCAPE '\\' OR LOWER(user_name) LIKE ? ESCAPE '\\'
         ORDER BY created_at DESC, id DESC
         LIMIT ?`,
        pattern,
        pattern,
        limit
      )
      .toArray();

    return {
      results: this.hydrateRows(rows),
      total: Number(countRow?.cnt ?? rows.length),
    };
  }

  private getPinnedMessages(): ChatMessage[] {
    const rows = this.sql
      .exec<RawMessageRow>(
        `SELECT ${RoomDO.MESSAGE_COLUMNS}
         FROM messages
         WHERE pinned_at IS NOT NULL
         ORDER BY pinned_at DESC
         LIMIT 20`
      )
      .toArray();

    return this.hydrateRows(rows);
  }

  private scheduleUnfurl(
    messageId: string,
    content: string,
    clearIfEmpty = false
  ): void {
    this.ctx.waitUntil(
      (async () => {
        try {
          const embeds = await unfurlMessageUrls(content);
          if (embeds.length === 0 && !clearIfEmpty) return;

          // Ensure message still exists and content wasn't edited again while fetching
          const current = this.sql
            .exec<{ [key: string]: SqlStorageValue; content: string }>(
              `SELECT content FROM messages WHERE id = ?`,
              messageId
            )
            .toArray()[0];

          if (!current || current.content !== content) return;

          this.sql.exec(
            `UPDATE messages SET embeds_json = ? WHERE id = ?`,
            embeds.length > 0 ? JSON.stringify(embeds) : null,
            messageId
          );

          this.broadcast({
            type: "MESSAGE_EMBEDS_UPDATED",
            messageId,
            embeds,
          });
        } catch (err) {
          console.error("Failed to unfurl message URLs:", err);
        }
      })()
    );
  }

  private getReactionsForMessage(messageId: string): ReactionGroup[] {
    const rows = this.sql
      .exec<RawReactionRow>(
        `SELECT message_id, user_id, emoji FROM reactions WHERE message_id = ?`,
        messageId
      )
      .toArray();

    const emojiMap = new Map<string, string[]>();
    for (const r of rows) {
      const list = emojiMap.get(r.emoji) ?? [];
      list.push(r.user_id);
      emojiMap.set(r.emoji, list);
    }

    return Array.from(emojiMap.entries()).map(([emoji, userIds]) => ({
      emoji,
      userIds,
    }));
  }

  private sendToSocket(ws: WebSocket, event: WsServerEvent): void {
    try {
      ws.send(JSON.stringify(event));
    } catch {
      // Ignore closed socket
    }
  }

  private broadcast(event: WsServerEvent, exclude?: WebSocket): void {
    const payload = JSON.stringify(event);
    for (const sock of this.ctx.getWebSockets()) {
      if (sock === exclude) continue;
      try {
        sock.send(payload);
      } catch {
        // Ignore broken sockets; webSocketClose/webSocketError will clean up
      }
    }
  }
}
