import { Hono, type Context } from "hono";
import { setCookie } from "hono/cookie";
import { sign } from "hono/jwt";
import type { AppEnv } from "../env";
import { GUEST_COOKIE_NAME, getGuestSession } from "../middleware/auth";
import { rateLimit } from "../middleware/rateLimit";
import type { GuestSession, PublicRoomInfo, Room } from "../../shared/types";

export const roomsRoutes = new Hono<AppEnv>();

async function issueGuestSessionCookie(
  c: Context<AppEnv>,
  guestId: string,
  displayName: string,
  roomIds: string[]
): Promise<GuestSession> {
  if (!c.env.JWT_SECRET) {
    throw new Error("JWT_SECRET is not configured");
  }
  const exp = Math.floor(Date.now() / 1000) + 60 * 60 * 24;
  const token = await sign(
    {
      sub: guestId,
      displayName,
      roomIds,
      isGuest: true,
      exp,
    },
    c.env.JWT_SECRET,
    "HS256"
  );

  const isSecure = new URL(c.req.url).protocol === "https:";
  setCookie(c, GUEST_COOKIE_NAME, token, {
    httpOnly: true,
    secure: isSecure,
    sameSite: "Lax",
    path: "/",
  });

  return {
    id: guestId,
    displayName,
    roomIds,
    isGuest: true,
  };
}

function generateInviteCode(): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(36).padStart(2, "0"))
    .join("")
    .slice(0, 8)
    .toUpperCase();
}

interface DoRoomInfoResponse {
  exists: boolean;
  room?: {
    id: string;
    name: string;
    invite_code: string;
    created_at: number;
    owner_id: string;
    require_approval?: boolean;
  };
}

// Instant ephemeral room creation (no login, no DB)
roomsRoutes.post(
  "/instant",
  rateLimit({ bucket: "rooms_create", capacity: 5, refillPerSec: 5 / 60 }),
  async (c) => {
  const body = await c.req
    .json<{ name?: string; displayName?: string; requireApproval?: boolean }>()
    .catch(() => ({} as { name?: string; displayName?: string; requireApproval?: boolean }));
  const name = (body.name ?? "").trim();
  const displayName = (body.displayName ?? "").trim();
  const requireApproval = true;

  if (!name || name.length > 60) {
    return c.json({ error: "Room name must be 1-60 characters" }, 400);
  }
  if (!displayName || displayName.length > 40) {
    return c.json({ error: "Your name must be 1-40 characters" }, 400);
  }

  const existingGuest = await getGuestSession(c);
  const guestId = existingGuest?.sub ?? `guest_${crypto.randomUUID()}`;
  const inviteCode = generateInviteCode();
  const roomIds = Array.from(
    new Set([...(existingGuest?.roomIds ?? []), inviteCode])
  ).slice(-20);

  const id = c.env.ROOM_DO.idFromName(inviteCode);
  const stub = c.env.ROOM_DO.get(id);
  const initRes = await stub.fetch("http://do/init", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, inviteCode, ownerId: guestId, requireApproval }),
  });

  if (!initRes.ok) {
    return c.json({ error: "Failed to initialize room" }, 500);
  }

  const { room: meta } = (await initRes.json()) as {
    room: NonNullable<DoRoomInfoResponse["room"]>;
  };

  const guest = await issueGuestSessionCookie(c, guestId, displayName, roomIds);

  const room: Room = {
    id: meta.id,
    name: meta.name,
    type: "private_room",
    workspace_id: null,
    owner_id: guestId,
    invite_code: meta.invite_code,
    created_at: meta.created_at,
    role: "owner",
  };

  return c.json({ room, guest }, 201);
});

// Public room metadata lookup by invite code
roomsRoutes.get(
  "/invite/:inviteCode",
  rateLimit({ bucket: "rooms_lookup", capacity: 20, refillPerSec: 20 / 60 }),
  async (c) => {
  const inviteCode = c.req.param("inviteCode").trim().toUpperCase();
  if (!inviteCode) {
    return c.json({ error: "Invite code is required" }, 400);
  }

  const id = c.env.ROOM_DO.idFromName(inviteCode);
  const stub = c.env.ROOM_DO.get(id);
  const infoRes = await stub.fetch("http://do/info");

  if (!infoRes.ok) {
    return c.json({ error: "Room not found or has expired" }, 404);
  }

  const data = (await infoRes.json()) as DoRoomInfoResponse;
  if (!data.exists || !data.room) {
    return c.json({ error: "Room not found or has expired" }, 404);
  }

  const room: PublicRoomInfo = {
    id: data.room.id,
    name: data.room.name,
    type: "private_room",
    invite_code: data.room.invite_code,
    created_at: data.room.created_at,
    requireApproval: true,
  };

  return c.json({ room });
});

// Guest join without login
roomsRoutes.post(
  "/join/:inviteCode/guest",
  rateLimit({ bucket: "rooms_join", capacity: 10, refillPerSec: 10 / 60 }),
  async (c) => {
  const inviteCode = c.req.param("inviteCode").trim().toUpperCase();
  const body = await c.req
    .json<{ displayName?: string }>()
    .catch(() => ({} as { displayName?: string }));
  const displayName = (body.displayName ?? "").trim();

  if (!displayName || displayName.length > 40) {
    return c.json({ error: "Display name must be 1-40 characters" }, 400);
  }

  const id = c.env.ROOM_DO.idFromName(inviteCode);
  const stub = c.env.ROOM_DO.get(id);
  const infoRes = await stub.fetch("http://do/info");

  if (!infoRes.ok) {
    return c.json({ error: "Room not found or has expired" }, 404);
  }

  const data = (await infoRes.json()) as DoRoomInfoResponse;
  if (!data.exists || !data.room) {
    return c.json({ error: "Room not found or has expired" }, 404);
  }

  const existingGuest = await getGuestSession(c);
  const guestId = existingGuest?.sub ?? `guest_${crypto.randomUUID()}`;
  const isHost = Boolean(data.room.owner_id && guestId === data.room.owner_id);

  if (!isHost) {
    const knockRes = await stub.fetch("http://do/knock", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ guestId, displayName }),
    });
    if (!knockRes.ok) {
      return c.json({ error: "Failed to request room access" }, 500);
    }
    const knockData = (await knockRes.json()) as { status: "pending" | "approved" };
    if (knockData.status === "pending") {
      await issueGuestSessionCookie(
        c,
        guestId,
        displayName,
        existingGuest?.roomIds ?? []
      );

      return c.json({
        status: "pending" as const,
        guestId,
        room: {
          id: data.room.id,
          name: data.room.name,
          type: "private_room" as const,
          invite_code: data.room.invite_code,
          created_at: data.room.created_at,
          requireApproval: true,
        },
      });
    }
  }

  const roomIds = Array.from(
    new Set([...(existingGuest?.roomIds ?? []), inviteCode])
  ).slice(-20);

  const guest = await issueGuestSessionCookie(c, guestId, displayName, roomIds);

  const room: Room = {
    id: data.room.id,
    name: data.room.name,
    type: "private_room",
    workspace_id: null,
    owner_id: isHost ? guestId : "",
    invite_code: data.room.invite_code,
    created_at: data.room.created_at,
    role: isHost ? "owner" : "member",
  };

  return c.json({
    status: "joined" as const,
    room,
    guest,
  });
});

// Poll approval status for a pending guest knock
roomsRoutes.get(
  "/join/:inviteCode/status",
  rateLimit({ bucket: "rooms_status", capacity: 45, refillPerSec: 45 / 60 }),
  async (c) => {
  const inviteCode = c.req.param("inviteCode").trim().toUpperCase();
  const existingGuest = await getGuestSession(c);
  if (!existingGuest?.sub) {
    return c.json({ error: "Unauthorized" }, 401);
  }
  const guestId = existingGuest.sub;

  const id = c.env.ROOM_DO.idFromName(inviteCode);
  const stub = c.env.ROOM_DO.get(id);
  const statusRes = await stub.fetch(
    `http://do/knock-status?guestId=${encodeURIComponent(guestId)}`
  );

  if (!statusRes.ok) {
    return c.json({ error: "Room not found or has expired" }, 404);
  }

  const data = (await statusRes.json()) as {
    status: "pending" | "approved" | "denied" | "none";
    displayName?: string | null;
    room: NonNullable<DoRoomInfoResponse["room"]>;
  };

  if (data.status !== "approved") {
    return c.json({ status: data.status });
  }

  const displayName =
    (data.displayName ?? existingGuest?.displayName ?? "Guest").trim().slice(0, 40) || "Guest";
  const roomIds = Array.from(
    new Set([...(existingGuest?.roomIds ?? []), inviteCode])
  ).slice(-20);

  const guest = await issueGuestSessionCookie(c, guestId, displayName, roomIds);

  const room: Room = {
    id: data.room.id,
    name: data.room.name,
    type: "private_room",
    workspace_id: null,
    owner_id: "",
    invite_code: data.room.invite_code,
    created_at: data.room.created_at,
    role: "member",
  };

  return c.json({
    status: "approved" as const,
    room,
    guest,
  });
});

// Members are tracked live in RoomDO via onlineMembers
roomsRoutes.get("/:roomId/members", async (c) => {
  const roomId = c.req.param("roomId").trim().toUpperCase();
  const guest = await getGuestSession(c);
  if (!guest || !guest.roomIds.includes(roomId)) {
    return c.json({ error: "Unauthorized" }, 401);
  }
  return c.json({ members: [] });
});
