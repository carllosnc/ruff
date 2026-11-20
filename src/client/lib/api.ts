import type { FriendsResponse, Room, User } from "../../shared/types";

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(res.status, (data as { error?: string }).error || "Request failed");
  }
  return data as T;
}

export const api = {
  login: (email: string) =>
    request<{ user: User }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email }),
    }),
  logout: () =>
    request<{ ok: boolean }>("/api/auth/logout", { method: "POST" }),
  me: () => request<{ user: User }>("/api/me"),
  updateProfile: (payload: {
    username: string;
    display_name: string;
    bio?: string;
    avatar_url?: string;
  }) =>
    request<{ user: User }>("/api/me/profile", {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  getFriends: () => request<FriendsResponse>("/api/friends"),
  requestFriend: (identifier: string) =>
    request<{ status: string }>("/api/friends/request", {
      method: "POST",
      body: JSON.stringify({ identifier }),
    }),
  respondFriend: (friendId: string, action: "accept" | "decline") =>
    request<{ status: string }>("/api/friends/respond", {
      method: "POST",
      body: JSON.stringify({ friendId, action }),
    }),

  getRooms: () => request<{ rooms: Room[] }>("/api/rooms"),
  createRoom: (name: string) =>
    request<{ room: Room }>("/api/rooms", {
      method: "POST",
      body: JSON.stringify({ name }),
    }),
  openDirectMessage: (friendId: string) =>
    request<{ room: Room }>("/api/rooms/dm", {
      method: "POST",
      body: JSON.stringify({ friendId }),
    }),
  getRoomMembers: (roomId: string) =>
    request<{
      members: Array<{
        id: string;
        username: string | null;
        display_name: string | null;
        avatar_url: string | null;
        role: string;
        joined_at: number;
      }>;
    }>(`/api/rooms/${roomId}/members`),
  inviteFriendToRoom: (roomId: string, friendId: string) =>
    request<{ ok: boolean }>(`/api/rooms/${roomId}/invite`, {
      method: "POST",
      body: JSON.stringify({ friendId }),
    }),
  joinRoomByCode: (inviteCode: string) =>
    request<{ room: Room }>(`/api/rooms/join/${encodeURIComponent(inviteCode)}`, {
      method: "POST",
    }),
  forwardMessages: (
    roomId: string,
    items: Array<{ content: string; forwardedFrom: string }>
  ) =>
    request<{ ok: boolean }>(`/api/rooms/${roomId}/forward`, {
      method: "POST",
      body: JSON.stringify({ items }),
    }),
};
