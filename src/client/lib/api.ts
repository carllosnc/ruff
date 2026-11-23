import type { GuestSession, PublicRoomInfo, Room } from "../../shared/types";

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
  getGuestSession: () =>
    request<{ guest: GuestSession | null }>("/api/auth/guest"),
  updateGuestProfile: (displayName: string) =>
    request<{ guest: GuestSession }>("/api/auth/guest/profile", {
      method: "PATCH",
      body: JSON.stringify({ displayName }),
    }),
  logoutGuest: () =>
    request<{ ok: boolean }>("/api/auth/guest/logout", { method: "POST" }),

  createInstantRoom: (name: string, displayName: string, requireApproval = false) =>
    request<{ room: Room; guest: GuestSession }>("/api/rooms/instant", {
      method: "POST",
      body: JSON.stringify({ name, displayName, requireApproval }),
    }),
  getRoomByInvite: (inviteCode: string) =>
    request<{ room: PublicRoomInfo }>(
      `/api/rooms/invite/${encodeURIComponent(inviteCode)}`
    ),
  joinRoomAsGuest: (inviteCode: string, displayName: string) =>
    request<
      | { status: "joined"; room: Room; guest: GuestSession }
      | { status: "pending"; guestId: string; room: PublicRoomInfo }
    >(
      `/api/rooms/join/${encodeURIComponent(inviteCode)}/guest`,
      {
        method: "POST",
        body: JSON.stringify({ displayName }),
      }
    ),
  getGuestJoinStatus: (inviteCode: string, guestId: string) =>
    request<
      | { status: "approved"; room: Room; guest: GuestSession }
      | { status: "pending" | "denied" | "none" }
    >(
      `/api/rooms/join/${encodeURIComponent(inviteCode)}/status?guestId=${encodeURIComponent(guestId)}`
    ),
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
    }>(`/api/rooms/${encodeURIComponent(roomId)}/members`),
};
