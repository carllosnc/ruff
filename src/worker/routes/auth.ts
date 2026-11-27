import { Hono } from "hono";
import { deleteCookie, setCookie } from "hono/cookie";
import { sign } from "hono/jwt";
import type { AppEnv } from "../env";
import { GUEST_COOKIE_NAME, getGuestSession } from "../middleware/auth";
import { rateLimit } from "../middleware/rateLimit";

export const authRoutes = new Hono<AppEnv>();

authRoutes.get("/auth/guest", async (c) => {
  const session = await getGuestSession(c);
  if (!session) {
    return c.json({ guest: null });
  }
  return c.json({
    guest: {
      id: session.sub,
      displayName: session.displayName,
      roomIds: session.roomIds,
      isGuest: true as const,
    },
  });
});

authRoutes.patch(
  "/auth/guest/profile",
  rateLimit({ bucket: "auth_profile", capacity: 10, refillPerSec: 10 / 60 }),
  async (c) => {
  const body = await c.req
    .json<{ displayName?: string }>()
    .catch(() => ({} as { displayName?: string }));

  const existing = await getGuestSession(c);
  const displayName = (body.displayName ?? existing?.displayName ?? "").trim();

  if (!displayName || displayName.length > 40) {
    return c.json({ error: "Display name must be 1-40 characters" }, 400);
  }

  if (!c.env.JWT_SECRET) {
    return c.json({ error: "Server auth misconfiguration" }, 500);
  }

  const guestId = existing?.sub ?? `guest_${crypto.randomUUID()}`;
  const roomIds = existing?.roomIds ?? [];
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

  return c.json({
    guest: {
      id: guestId,
      displayName,
      roomIds,
      isGuest: true as const,
    },
  });
});

authRoutes.post(
  "/auth/guest/logout",
  rateLimit({ bucket: "auth_logout", capacity: 10, refillPerSec: 10 / 60 }),
  (c) => {
    deleteCookie(c, GUEST_COOKIE_NAME, { path: "/" });
    return c.json({ ok: true });
  }
);
