import { Hono } from "hono";
import { getCookie } from "hono/cookie";
import { verify } from "hono/jwt";
import type { AppEnv } from "./env";
import { AUTH_COOKIE_NAME } from "./middleware/auth";
import { authRoutes } from "./routes/auth";
import { friendsRoutes } from "./routes/friends";
import { roomsRoutes } from "./routes/rooms";
import type { User } from "../shared/types";

export { RoomDO } from "./durable-objects/RoomDO";

const app = new Hono<AppEnv>();

app.route("/api", authRoutes);
app.route("/api/friends", friendsRoutes);
app.route("/api/rooms", roomsRoutes);

// WebSocket Gateway -> RoomDO
app.get("/ws/rooms/:roomId", async (c) => {
  if (c.req.header("Upgrade") !== "websocket") {
    return c.json({ error: "Expected WebSocket upgrade" }, 426);
  }

  const token = getCookie(c, AUTH_COOKIE_NAME);
  if (!token) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  let userId: string;
  try {
    const payload = await verify(token, c.env.JWT_SECRET, "HS256");
    if (typeof payload.sub !== "string") {
      return c.json({ error: "Invalid token" }, 401);
    }
    userId = payload.sub;
  } catch {
    return c.json({ error: "Invalid or expired session" }, 401);
  }

  const roomId = c.req.param("roomId");

  const member = await c.env.DB.prepare(
    `SELECT u.username, u.display_name, u.avatar_url, rm.role
     FROM room_members rm
     JOIN users u ON u.id = rm.user_id
     WHERE rm.room_id = ? AND rm.user_id = ?`
  )
    .bind(roomId, userId)
    .first<Pick<User, "username" | "display_name" | "avatar_url"> & { role: string }>();

  if (!member) {
    return c.json({ error: "Forbidden: not a member of this room" }, 403);
  }

  const id = c.env.ROOM_DO.idFromName(roomId);
  const stub = c.env.ROOM_DO.get(id);

  const headers = new Headers(c.req.raw.headers);
  headers.set("x-user-id", userId);
  headers.set("x-username", member.username ?? "user");
  headers.set("x-display-name", member.display_name ?? member.username ?? "User");
  headers.set("x-user-role", member.role ?? "member");
  if (member.avatar_url) {
    headers.set("x-user-avatar", member.avatar_url);
  } else {
    headers.delete("x-user-avatar");
  }

  return stub.fetch(new Request(c.req.url, { headers }));
});

app.all("*", (c) => {
  if (c.env.ASSETS) {
    return c.env.ASSETS.fetch(c.req.raw);
  }
  return c.json({ error: "Not found" }, 404);
});

export default app;
