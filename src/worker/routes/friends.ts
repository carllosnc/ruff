import { Hono } from "hono";
import type { AppEnv } from "../env";
import { requireAuth } from "../middleware/auth";
import type { FriendUser } from "../../shared/types";

export const friendsRoutes = new Hono<AppEnv>();

friendsRoutes.use("*", requireAuth);

function canonicalPair(a: string, b: string): [string, string] {
  return a < b ? [a, b] : [b, a];
}

friendsRoutes.get("/", async (c) => {
  const { userId } = c.get("auth");

  const { results } = await c.env.DB.prepare(
    `SELECT
       u.id, u.username, u.display_name, u.avatar_url, u.bio,
       f.status, f.action_user_id, f.created_at
     FROM friendships f
     JOIN users u ON u.id = CASE WHEN f.user_id = ? THEN f.friend_id ELSE f.user_id END
     WHERE (f.user_id = ? OR f.friend_id = ?) AND f.status != 'blocked'
     ORDER BY f.created_at DESC`
  )
    .bind(userId, userId, userId)
    .all<FriendUser>();

  const accepted: FriendUser[] = [];
  const incoming: FriendUser[] = [];
  const outgoing: FriendUser[] = [];

  for (const row of results) {
    if (row.status === "accepted") {
      accepted.push(row);
    } else if (row.status === "pending") {
      if (row.action_user_id === userId) {
        outgoing.push(row);
      } else {
        incoming.push(row);
      }
    }
  }

  return c.json({ accepted, incoming, outgoing });
});

friendsRoutes.post("/request", async (c) => {
  const { userId } = c.get("auth");
  const body = await c.req.json<{ identifier?: string }>().catch(() => ({} as { identifier?: string }));
  const raw = (body.identifier ?? "").trim().toLowerCase();

  if (!raw) {
    return c.json({ error: "Enter a @username or email" }, 400);
  }

  const isEmail = raw.includes("@") && !raw.startsWith("@");
  const cleanUsername = raw.replace(/^@/, "");

  const target = isEmail
    ? await c.env.DB.prepare("SELECT id FROM users WHERE email = ?")
        .bind(raw)
        .first<{ id: string }>()
    : await c.env.DB.prepare("SELECT id FROM users WHERE username = ?")
        .bind(cleanUsername)
        .first<{ id: string }>();

  if (!target) {
    return c.json({ error: "User not found" }, 404);
  }

  if (target.id === userId) {
    return c.json({ error: "You cannot add yourself as a friend" }, 400);
  }

  const [u1, u2] = canonicalPair(userId, target.id);
  const existing = await c.env.DB.prepare(
    "SELECT status, action_user_id FROM friendships WHERE user_id = ? AND friend_id = ?"
  )
    .bind(u1, u2)
    .first<{ status: string; action_user_id: string }>();

  if (existing) {
    if (existing.status === "blocked") {
      return c.json({ error: "Cannot send request to this user" }, 403);
    }
    if (existing.status === "accepted") {
      return c.json({ error: "You are already friends" }, 409);
    }
    if (existing.status === "pending") {
      // Mutual request: auto-accept
      if (existing.action_user_id !== userId) {
        await c.env.DB.prepare(
          "UPDATE friendships SET status = 'accepted', action_user_id = ? WHERE user_id = ? AND friend_id = ?"
        )
          .bind(userId, u1, u2)
          .run();
        return c.json({ status: "accepted" });
      }
      return c.json({ error: "Friend request already sent" }, 409);
    }
  }

  await c.env.DB.prepare(
    `INSERT INTO friendships (user_id, friend_id, status, action_user_id, created_at)
     VALUES (?, ?, 'pending', ?, ?)`
  )
    .bind(u1, u2, userId, Date.now())
    .run();

  return c.json({ status: "pending" }, 201);
});

friendsRoutes.post("/respond", async (c) => {
  const { userId } = c.get("auth");
  const body = await c.req
    .json<{ friendId?: string; action?: "accept" | "decline" }>()
    .catch(() => ({} as { friendId?: string; action?: "accept" | "decline" }));

  const { friendId, action } = body;
  if (!friendId || (action !== "accept" && action !== "decline")) {
    return c.json({ error: "Invalid request parameters" }, 400);
  }

  const [u1, u2] = canonicalPair(userId, friendId);
  const existing = await c.env.DB.prepare(
    "SELECT status, action_user_id FROM friendships WHERE user_id = ? AND friend_id = ?"
  )
    .bind(u1, u2)
    .first<{ status: string; action_user_id: string }>();

  if (!existing || existing.status !== "pending") {
    return c.json({ error: "Pending friend request not found" }, 404);
  }

  if (existing.action_user_id === userId) {
    return c.json({ error: "You cannot respond to your own outgoing request" }, 403);
  }

  if (action === "accept") {
    await c.env.DB.prepare(
      "UPDATE friendships SET status = 'accepted', action_user_id = ? WHERE user_id = ? AND friend_id = ?"
    )
      .bind(userId, u1, u2)
      .run();
    return c.json({ status: "accepted" });
  }

  await c.env.DB.prepare(
    "DELETE FROM friendships WHERE user_id = ? AND friend_id = ?"
  )
    .bind(u1, u2)
    .run();

  return c.json({ status: "declined" });
});
