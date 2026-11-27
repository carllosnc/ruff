import { Hono } from "hono";
import type { AppEnv } from "./env";
import { getGuestSession } from "./middleware/auth";
import { authRoutes } from "./routes/auth";
import { roomsRoutes } from "./routes/rooms";

export { RoomDO } from "./durable-objects/RoomDO";

const app = new Hono<AppEnv>();

app.use("*", async (c, next) => {
  await next();
  if (c.res.status === 101) return;
  c.res.headers.set("X-Content-Type-Options", "nosniff");
  c.res.headers.set("X-Frame-Options", "DENY");
  c.res.headers.set("Referrer-Policy", "no-referrer");
  c.res.headers.set("Permissions-Policy", "geolocation=(), payment=(), usb=()");

  const reqUrl = new URL(c.req.url);
  const isLocalDev =
    reqUrl.hostname === "localhost" ||
    reqUrl.hostname === "127.0.0.1" ||
    reqUrl.hostname === "[::1]";
  const scriptSrc = isLocalDev ? "script-src 'self' 'unsafe-inline'" : "script-src 'self'";
  const frameSrc = [
    "https://www.youtube.com",
    "https://www.youtube-nocookie.com",
    "https://open.spotify.com",
    "https://widget.deezer.com",
    "https://platform.twitter.com",
    "https://player.vimeo.com",
    "https://clips.twitch.tv",
    "https://player.twitch.tv",
    "https://www.loom.com",
    "https://w.soundcloud.com",
    "https://embed.music.apple.com",
    "https://www.tiktok.com",
    "https://www.instagram.com",
    "https://www.figma.com",
    "https://codepen.io",
  ].join(" ");
  c.res.headers.set(
    "Content-Security-Policy",
    `default-src 'self'; ${scriptSrc}; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; media-src 'self' data: blob: https:; connect-src 'self' ws: wss: https:; frame-src ${frameSrc}; frame-ancestors 'none'; base-uri 'self'; object-src 'none'`
  );
});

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
