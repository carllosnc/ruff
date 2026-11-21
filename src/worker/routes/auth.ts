import { Hono } from "hono";
import { deleteCookie, setCookie } from "hono/cookie";
import { sign } from "hono/jwt";
import type { AppEnv } from "../env";
import { AUTH_COOKIE_NAME, requireAuth } from "../middleware/auth";
import type { User } from "../../shared/types";

export const authRoutes = new Hono<AppEnv>();

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USERNAME_RE = /^[a-z0-9_]{3,24}$/;

// Dev-friendly email login (issues signed HTTP-only JWT cookie)
authRoutes.post("/auth/login", async (c) => {
  const body = await c.req.json<{ email?: string }>().catch(() => ({} as { email?: string }));
  const email = (body.email ?? "").trim().toLowerCase();

  if (!EMAIL_RE.test(email)) {
    return c.json({ error: "Please enter a valid email address" }, 400);
  }

  let user = await c.env.DB.prepare("SELECT * FROM users WHERE email = ?")
    .bind(email)
    .first<User>();

  if (!user) {
    const id = crypto.randomUUID();
    const now = Date.now();
    await c.env.DB.prepare(
      `INSERT INTO users (id, email, is_onboarded, created_at) VALUES (?, ?, 0, ?)`
    )
      .bind(id, email, now)
      .run();

    user = {
      id,
      email,
      username: null,
      display_name: null,
      avatar_url: null,
      bio: null,
      is_onboarded: 0,
      created_at: now,
    };
  }

  const exp = Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 7; // 7 days
  const token = await sign(
    { sub: user.id, email: user.email, exp },
    c.env.JWT_SECRET,
    "HS256"
  );

  const isSecure = new URL(c.req.url).protocol === "https:";
  setCookie(c, AUTH_COOKIE_NAME, token, {
    httpOnly: true,
    secure: isSecure,
    sameSite: "Lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });

  return c.json({ user });
});

authRoutes.post("/auth/logout", (c) => {
  deleteCookie(c, AUTH_COOKIE_NAME, { path: "/" });
  return c.json({ ok: true });
});

authRoutes.get("/me", requireAuth, async (c) => {
  const { userId } = c.get("auth");
  const user = await c.env.DB.prepare("SELECT * FROM users WHERE id = ?")
    .bind(userId)
    .first<User>();

  if (!user) {
    return c.json({ error: "User not found" }, 404);
  }
  return c.json({ user });
});

authRoutes.patch("/me/profile", requireAuth, async (c) => {
  const { userId } = c.get("auth");
  const body = await c.req
    .json<{ username?: string; display_name?: string; bio?: string; avatar_url?: string }>()
    .catch(() => ({} as { username?: string; display_name?: string; bio?: string; avatar_url?: string }));

  const username = (body.username ?? "").trim().replace(/^@/, "").toLowerCase();
  const displayName = (body.display_name ?? "").trim();
  const bio = (body.bio ?? "").trim().slice(0, 160) || null;
  const rawAvatarUrl = (body.avatar_url ?? "").trim();
  let avatarUrl: string | null = null;
  if (rawAvatarUrl) {
    if (rawAvatarUrl.length > 500) {
      return c.json({ error: "Avatar URL must be 500 characters or fewer" }, 400);
    }
    try {
      const parsed = new URL(rawAvatarUrl);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
        return c.json({ error: "Avatar URL must use http or https" }, 400);
      }
      avatarUrl = parsed.toString();
    } catch {
      return c.json({ error: "Avatar URL must be a valid URL" }, 400);
    }
  }

  if (!USERNAME_RE.test(username)) {
    return c.json(
      { error: "Username must be 3-24 characters (lowercase letters, numbers, underscores)" },
      400
    );
  }

  if (!displayName || displayName.length > 40) {
    return c.json({ error: "Display name must be 1-40 characters" }, 400);
  }

  const existing = await c.env.DB.prepare(
    "SELECT id FROM users WHERE username = ? AND id != ?"
  )
    .bind(username, userId)
    .first<{ id: string }>();

  if (existing) {
    return c.json({ error: "That @username is already taken" }, 409);
  }

  await c.env.DB.prepare(
    `UPDATE users
     SET username = ?, display_name = ?, bio = ?, avatar_url = ?, is_onboarded = 1
     WHERE id = ?`
  )
    .bind(username, displayName, bio, avatarUrl, userId)
    .run();

  const updated = await c.env.DB.prepare("SELECT * FROM users WHERE id = ?")
    .bind(userId)
    .first<User>();

  return c.json({ user: updated });
});
