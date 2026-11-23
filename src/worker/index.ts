import { Hono } from "hono";
import type { AppEnv } from "./env";
import { getGuestSession } from "./middleware/auth";
import { authRoutes } from "./routes/auth";
import { roomsRoutes } from "./routes/rooms";

export { RoomDO } from "./durable-objects/RoomDO";

const app = new Hono<AppEnv>();

app.route("/api", authRoutes);
app.route("/api/rooms", roomsRoutes);

function isPrivateLanHost(host: string): boolean {
  if (host.endsWith(".local")) return true;
  const parts = host.split(".");
  if (parts.length !== 4) return false;
  const nums = parts.map((p) => (/^\d{1,3}$/.test(p) ? Number(p) : -1));
  if (nums.some((n) => n < 0 || n > 255)) return false;
  const [a, b] = nums;
  return a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
}

function isAllowedWsOrigin(originHeader: string | undefined, requestUrl: string): boolean {
  if (!originHeader) return false;
  try {
    const origin = new URL(originHeader);
    const req = new URL(requestUrl);
    if (origin.origin === req.origin) return true;

    const isLocalhost = (host: string) =>
      host === "localhost" || host === "127.0.0.1" || host === "[::1]";
    if (!isLocalhost(req.hostname)) return false;

    return (
      isLocalhost(origin.hostname) ||
      (origin.protocol === "http:" && isPrivateLanHost(origin.hostname))
    );
  } catch {
    return false;
  }
}

// WebSocket Gateway -> RoomDO
app.get("/ws/rooms/:roomId", async (c) => {
  if (c.req.header("Upgrade") !== "websocket") {
    return c.json({ error: "Expected WebSocket upgrade" }, 426);
  }

  if (!isAllowedWsOrigin(c.req.header("Origin"), c.req.url)) {
    return c.json({ error: "Forbidden: invalid WebSocket origin" }, 403);
  }

  const roomId = c.req.param("roomId").trim().toUpperCase();
  const guest = await getGuestSession(c);
  if (!guest || !guest.roomIds.includes(roomId)) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  const id = c.env.ROOM_DO.idFromName(roomId);
  const stub = c.env.ROOM_DO.get(id);

  const headers = new Headers(c.req.raw.headers);
  headers.set("x-user-id", guest.sub);
  headers.set("x-username", "guest");
  headers.set("x-display-name", guest.displayName);
  headers.set("x-user-role", "member");
  headers.set("x-room-type", "private_room");
  headers.delete("x-user-avatar");

  return stub.fetch(new Request(c.req.url, { headers }));
});

app.all("*", (c) => {
  if (c.env.ASSETS) {
    return c.env.ASSETS.fetch(c.req.raw);
  }
  return c.json({ error: "Not found" }, 404);
});

export default app;
