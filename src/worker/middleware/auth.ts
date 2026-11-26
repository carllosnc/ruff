import type { Context } from "hono";
import { getCookie } from "hono/cookie";
import { verify } from "hono/jwt";
import type { AppEnv } from "../env";

export const GUEST_COOKIE_NAME = "ruff_guest";

export interface GuestJwtPayload {
  sub: string;
  displayName: string;
  roomIds: string[];
  isGuest: true;
}

export async function getGuestSession(
  c: Context<AppEnv>
): Promise<GuestJwtPayload | null> {
  const token = getCookie(c, GUEST_COOKIE_NAME);
  if (!token || !c.env.JWT_SECRET) return null;

  try {
    const payload = await verify(token, c.env.JWT_SECRET, "HS256");
    if (
      payload.isGuest === true &&
      typeof payload.sub === "string" &&
      typeof payload.displayName === "string" &&
      Array.isArray(payload.roomIds)
    ) {
      return {
        sub: payload.sub,
        displayName: payload.displayName,
        roomIds: payload.roomIds.filter((r): r is string => typeof r === "string"),
        isGuest: true,
      };
    }
    return null;
  } catch {
    return null;
  }
}
