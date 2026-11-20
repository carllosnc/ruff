import { createMiddleware } from "hono/factory";
import { getCookie } from "hono/cookie";
import { verify } from "hono/jwt";
import type { AppEnv } from "../env";

export const AUTH_COOKIE_NAME = "ruff_session";

export const requireAuth = createMiddleware<AppEnv>(async (c, next) => {
  const token = getCookie(c, AUTH_COOKIE_NAME);
  if (!token) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  try {
    const payload = await verify(token, c.env.JWT_SECRET, "HS256");
    if (typeof payload.sub !== "string" || typeof payload.email !== "string") {
      return c.json({ error: "Invalid session token" }, 401);
    }
    c.set("auth", { userId: payload.sub, email: payload.email });
    await next();
  } catch {
    return c.json({ error: "Invalid or expired session" }, 401);
  }
});
