import { Hono } from "hono";
import type { AppEnv } from "../env";
import { requireAuth } from "../middleware/auth";
import type { Room } from "../../shared/types";

export const roomsRoutes = new Hono<AppEnv>();

roomsRoutes.use("*", requireAuth);

function generateInviteCode(): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(36).padStart(2, "0"))
    .join("")
    .slice(0, 8)
    .toUpperCase();
}

interface RoomRow extends Omit<Room, "dm_peer"> {
  peer_id: string | null;
  peer_username: string | null;
  peer_display_name: string | null;
  peer_avatar_url: string | null;
}

function mapRoomRow(row: RoomRow): Room {
  const isDm = row.type === "dm";
  const dm_peer =
    isDm && row.peer_id
      ? {
          id: row.peer_id,
          username: row.peer_username,
          display_name: row.peer_display_name,
          avatar_url: row.peer_avatar_url,
        }
      : null;

  return {
    id: row.id,
    name: isDm
      ? dm_peer?.display_name ?? dm_peer?.username ?? row.name
      : row.name,
    type: row.type,
    workspace_id: row.workspace_id,
    owner_id: row.owner_id,
    invite_code: row.invite_code,
    created_at: row.created_at,
    role: row.role,
    dm_peer,
  };
}

roomsRoutes.get("/", async (c) => {
  const { userId } = c.get("auth");
  const { results } = await c.env.DB.prepare(
    `SELECT r.*, rm.role,
            u2.id AS peer_id,
            u2.username AS peer_username,
            u2.display_name AS peer_display_name,
            u2.avatar_url AS peer_avatar_url
     FROM rooms r
     JOIN room_members rm ON rm.room_id = r.id
     LEFT JOIN room_members rm2 ON r.type = 'dm' AND rm2.room_id = r.id AND rm2.user_id != ?
     LEFT JOIN users u2 ON u2.id = rm2.user_id
     WHERE rm.user_id = ?
     ORDER BY r.created_at DESC`
  )
    .bind(userId, userId)
    .all<RoomRow>();

  return c.json({ rooms: results.map(mapRoomRow) });
});

roomsRoutes.post("/dm", async (c) => {
  const { userId } = c.get("auth");
  const body = await c.req
    .json<{ friendId?: string }>()
    .catch(() => ({} as { friendId?: string }));
  const friendId = (body.friendId ?? "").trim();

  if (!friendId || friendId === userId) {
    return c.json({ error: "Valid friendId is required" }, 400);
  }

  const [u1, u2] = userId < friendId ? [userId, friendId] : [friendId, userId];
  const friendship = await c.env.DB.prepare(
    "SELECT status FROM friendships WHERE user_id = ? AND friend_id = ? AND status = 'accepted'"
  )
    .bind(u1, u2)
    .first<{ status: string }>();

  if (!friendship) {
    return c.json({ error: "You can only start direct messages with accepted friends" }, 403);
  }

  const peer = await c.env.DB.prepare(
    "SELECT id, username, display_name, avatar_url FROM users WHERE id = ?"
  )
    .bind(friendId)
    .first<{
      id: string;
      username: string | null;
      display_name: string | null;
      avatar_url: string | null;
    }>();

  if (!peer) {
    return c.json({ error: "Friend not found" }, 404);
  }

  const dmKey = `DM:${u1}:${u2}`;
  const existing = await c.env.DB.prepare(
    "SELECT * FROM rooms WHERE invite_code = ? AND type = 'dm'"
  )
    .bind(dmKey)
    .first<Room>();

  const now = Date.now();

  if (existing) {
    await c.env.DB.batch([
      c.env.DB.prepare(
        `INSERT INTO room_members (room_id, user_id, role, joined_at)
         VALUES (?, ?, 'member', ?)
         ON CONFLICT(room_id, user_id) DO NOTHING`
      ).bind(existing.id, userId, now),
      c.env.DB.prepare(
        `INSERT INTO room_members (room_id, user_id, role, joined_at)
         VALUES (?, ?, 'member', ?)
         ON CONFLICT(room_id, user_id) DO NOTHING`
      ).bind(existing.id, friendId, now),
    ]);

    return c.json({
      room: {
        ...existing,
        name: peer.display_name ?? peer.username ?? "Direct Message",
        role: "member" as const,
        dm_peer: peer,
      },
    });
  }

  const roomId = crypto.randomUUID();

  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO rooms (id, name, type, workspace_id, owner_id, invite_code, created_at)
       VALUES (?, 'Direct Message', 'dm', NULL, ?, ?, ?)`
    ).bind(roomId, userId, dmKey, now),
    c.env.DB.prepare(
      `INSERT INTO room_members (room_id, user_id, role, joined_at)
       VALUES (?, ?, 'member', ?)`
    ).bind(roomId, userId, now),
    c.env.DB.prepare(
      `INSERT INTO room_members (room_id, user_id, role, joined_at)
       VALUES (?, ?, 'member', ?)`
    ).bind(roomId, friendId, now),
  ]);

  const room: Room = {
    id: roomId,
    name: peer.display_name ?? peer.username ?? "Direct Message",
    type: "dm",
    workspace_id: null,
    owner_id: userId,
    invite_code: dmKey,
    created_at: now,
    role: "member",
    dm_peer: peer,
  };

  return c.json({ room }, 201);
});

roomsRoutes.post("/", async (c) => {
  const { userId } = c.get("auth");
  const body = await c.req.json<{ name?: string }>().catch(() => ({} as { name?: string }));
  const name = (body.name ?? "").trim();

  if (!name || name.length > 60) {
    return c.json({ error: "Room name must be 1-60 characters" }, 400);
  }

  const roomId = crypto.randomUUID();
  const inviteCode = generateInviteCode();
  const now = Date.now();

  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO rooms (id, name, type, workspace_id, owner_id, invite_code, created_at)
       VALUES (?, ?, 'private_room', NULL, ?, ?, ?)`
    ).bind(roomId, name, userId, inviteCode, now),
    c.env.DB.prepare(
      `INSERT INTO room_members (room_id, user_id, role, joined_at)
       VALUES (?, ?, 'owner', ?)`
    ).bind(roomId, userId, now),
  ]);

  const room: Room = {
    id: roomId,
    name,
    type: "private_room",
    workspace_id: null,
    owner_id: userId,
    invite_code: inviteCode,
    created_at: now,
    role: "owner",
  };

  return c.json({ room }, 201);
});

roomsRoutes.get("/:roomId/members", async (c) => {
  const { userId } = c.get("auth");
  const roomId = c.req.param("roomId");

  const membership = await c.env.DB.prepare(
    "SELECT role FROM room_members WHERE room_id = ? AND user_id = ?"
  )
    .bind(roomId, userId)
    .first<{ role: string }>();

  if (!membership) {
    return c.json({ error: "Forbidden" }, 403);
  }

  const { results } = await c.env.DB.prepare(
    `SELECT u.id, u.username, u.display_name, u.avatar_url, rm.role, rm.joined_at
     FROM room_members rm
     JOIN users u ON u.id = rm.user_id
     WHERE rm.room_id = ?
     ORDER BY rm.joined_at ASC`
  )
    .bind(roomId)
    .all();

  return c.json({ members: results });
});

roomsRoutes.post("/:roomId/invite", async (c) => {
  const { userId } = c.get("auth");
  const roomId = c.req.param("roomId");
  const body = await c.req.json<{ friendId?: string }>().catch(() => ({} as { friendId?: string }));
  const friendId = body.friendId;

  if (!friendId) {
    return c.json({ error: "friendId is required" }, 400);
  }

  const membership = await c.env.DB.prepare(
    `SELECT rm.role, r.type
     FROM room_members rm
     JOIN rooms r ON r.id = rm.room_id
     WHERE rm.room_id = ? AND rm.user_id = ?`
  )
    .bind(roomId, userId)
    .first<{ role: string; type: string }>();

  if (!membership) {
    return c.json({ error: "You are not a member of this room" }, 403);
  }

  if (membership.type === "dm") {
    return c.json({ error: "Cannot invite other users to a direct message" }, 400);
  }

  const [u1, u2] = userId < friendId ? [userId, friendId] : [friendId, userId];
  const friendship = await c.env.DB.prepare(
    "SELECT status FROM friendships WHERE user_id = ? AND friend_id = ? AND status = 'accepted'"
  )
    .bind(u1, u2)
    .first<{ status: string }>();

  if (!friendship) {
    return c.json({ error: "You can only directly invite accepted friends" }, 403);
  }

  await c.env.DB.prepare(
    `INSERT INTO room_members (room_id, user_id, role, joined_at)
     VALUES (?, ?, 'member', ?)
     ON CONFLICT(room_id, user_id) DO NOTHING`
  )
    .bind(roomId, friendId, Date.now())
    .run();

  return c.json({ ok: true });
});

roomsRoutes.post("/join/:inviteCode", async (c) => {
  const { userId } = c.get("auth");
  const inviteCode = c.req.param("inviteCode").trim().toUpperCase();

  const room = await c.env.DB.prepare(
    "SELECT * FROM rooms WHERE invite_code = ? AND type != 'dm'"
  )
    .bind(inviteCode)
    .first<Room>();

  if (!room) {
    return c.json({ error: "Invalid invite code" }, 404);
  }

  await c.env.DB.prepare(
    `INSERT INTO room_members (room_id, user_id, role, joined_at)
     VALUES (?, ?, 'member', ?)
     ON CONFLICT(room_id, user_id) DO NOTHING`
  )
    .bind(room.id, userId, Date.now())
    .run();

  return c.json({ room });
});

roomsRoutes.post("/:roomId/forward", async (c) => {
  const { userId } = c.get("auth");
  const targetRoomId = c.req.param("roomId");

  const body = await c.req
    .json<{ items?: Array<{ content: string; forwardedFrom: string }> }>()
    .catch(() => ({} as { items?: Array<{ content: string; forwardedFrom: string }> }));

  const items = Array.isArray(body.items) ? body.items.slice(0, 20) : [];
  if (items.length === 0) {
    return c.json({ error: "No messages to forward" }, 400);
  }

  const member = await c.env.DB.prepare(
    `SELECT u.username, u.display_name, u.avatar_url
     FROM room_members rm
     JOIN users u ON u.id = rm.user_id
     WHERE rm.room_id = ? AND rm.user_id = ?`
  )
    .bind(targetRoomId, userId)
    .first<{ username: string | null; display_name: string | null; avatar_url: string | null }>();

  if (!member) {
    return c.json({ error: "Forbidden: not a member of target room" }, 403);
  }

  const id = c.env.ROOM_DO.idFromName(targetRoomId);
  const stub = c.env.ROOM_DO.get(id);

  const res = await stub.fetch("http://do/forward", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      userId,
      displayName: member.display_name ?? member.username ?? "User",
      avatarUrl: member.avatar_url ?? null,
      items,
    }),
  });

  if (!res.ok) {
    return c.json({ error: "Failed to forward messages" }, 500);
  }

  return c.json({ ok: true });
});
