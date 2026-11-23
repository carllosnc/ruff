import { useEffect, useState, type FormEvent } from "react";
import { ArrowLeft, CircleNotch, Hash, ShieldCheck, UserCircle } from "@phosphor-icons/react";
import type { GuestSession, PublicRoomInfo, Room } from "../../shared/types";
import { api } from "../lib/api";
import { NotFoundView } from "./NotFoundView";
import { RuffLogo } from "./ui/RuffLogo";

interface GuestJoinViewProps {
  inviteCode: string;
  existingGuest: GuestSession | null;
  onJoined: (room: Room, guest: GuestSession) => void;
  onBackToLogin: () => void;
}

export function GuestJoinView({
  inviteCode,
  existingGuest,
  onJoined,
  onBackToLogin,
}: GuestJoinViewProps) {
  const [roomInfo, setRoomInfo] = useState<PublicRoomInfo | null>(null);
  const [loadingRoom, setLoadingRoom] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [displayName, setDisplayName] = useState(existingGuest?.displayName ?? "");
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [pendingGuestId, setPendingGuestId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoadingRoom(true);
    setLoadError(null);

    api
      .getRoomByInvite(inviteCode)
      .then(({ room }) => {
        if (cancelled) return;
        setRoomInfo(room);
      })
      .catch((err) => {
        if (cancelled) return;
        setLoadError(
          err instanceof Error ? err.message : "Room not found or invite link is invalid."
        );
      })
      .finally(() => {
        if (!cancelled) setLoadingRoom(false);
      });

    return () => {
      cancelled = true;
    };
  }, [inviteCode]);

  useEffect(() => {
    if (!pendingGuestId) return;
    let cancelled = false;

    const poll = async () => {
      try {
        const res = await api.getGuestJoinStatus(inviteCode, pendingGuestId);
        if (cancelled) return;
        if (res.status === "approved") {
          setPendingGuestId(null);
          onJoined(res.room, res.guest);
        } else if (res.status === "denied") {
          setPendingGuestId(null);
          setJoinError("The host declined your request to join this room.");
        }
      } catch {
        // Keep polling on transient network errors
      }
    };

    const interval = window.setInterval(poll, 1200);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [pendingGuestId, inviteCode, onJoined]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = displayName.trim();
    if (!trimmed) return;
    setJoinError(null);
    setJoining(true);
    try {
      const res = await api.joinRoomAsGuest(inviteCode, trimmed);
      if (res.status === "joined") {
        onJoined(res.room, res.guest);
      } else {
        setPendingGuestId(res.guestId);
      }
    } catch (err) {
      setJoinError(err instanceof Error ? err.message : "Failed to join room");
    } finally {
      setJoining(false);
    }
  };

  if (!loadingRoom && (loadError || !roomInfo)) {
    return (
      <NotFoundView
        mode="room"
        roomCode={inviteCode}
        message={loadError}
        onBackToHome={onBackToLogin}
      />
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-sapphire-925 px-4">
      <div className="w-full max-w-md rounded-2xl border border-sapphire-700/80 bg-slate-50 dark:bg-sapphire-900 p-8 shadow-2xl">
        <div className="flex items-center justify-between mb-6">
          <div>
            <RuffLogo className="h-6 w-auto" />
            <p className="text-xs font-medium text-sapphire-200 mt-1.5">
              Join room without an account
            </p>
          </div>

          <button
            type="button"
            onClick={onBackToLogin}
            className="px-3 py-1.5 rounded-lg border border-sapphire-700/70 bg-slate-200/80 hover:bg-slate-200 dark:bg-sapphire-800 dark:hover:bg-sapphire-750 text-xs font-medium text-sapphire-100 flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <ArrowLeft size={14} />
            Home
          </button>
        </div>

        {loadingRoom || !roomInfo ? (
          <div className="py-10 text-center text-sm text-sapphire-200">
            Loading room details...
          </div>
        ) : (
          <>
            <div className="mb-6 rounded-xl border border-cobalt-400/30 bg-blue-50/90 dark:bg-sapphire-850 p-4">
              <div className="flex items-center justify-between gap-2 mb-3">
                <span className="text-[11px] font-mono font-semibold uppercase tracking-wider text-cobalt-700 dark:text-cobalt-200">
                  Invited to room
                </span>
                {roomInfo.requireApproval ? (
                  <span className="px-2.5 py-0.5 rounded-full bg-amber-500/20 dark:bg-amber-400/20 text-[11px] font-semibold text-amber-800 dark:text-amber-200 flex items-center gap-1">
                    <ShieldCheck size={12} weight="fill" />
                    Ask to join
                  </span>
                ) : (
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 dark:bg-emerald-400/20 text-[11px] font-semibold text-emerald-800 dark:text-emerald-200">
                    Guest access
                  </span>
                )}
              </div>
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-xl border border-cobalt-400/35 bg-cobalt-500/20 flex items-center justify-center text-cobalt-600 dark:text-cobalt-300 shrink-0">
                  <Hash size={20} weight="bold" />
                </div>
                <div className="min-w-0">
                  <p className="text-base font-bold text-sapphire-50 truncate">
                    {roomInfo.name}
                  </p>
                  <p className="text-xs font-mono text-sapphire-200 mt-0.5">
                    #{roomInfo.invite_code}
                  </p>
                </div>
              </div>
            </div>

            {pendingGuestId ? (
              <div className="rounded-xl border border-sapphire-700/70 bg-white dark:bg-sapphire-850 p-6 text-center space-y-3">
                <CircleNotch
                  size={30}
                  weight="bold"
                  className="mx-auto text-cobalt-400 animate-spin"
                />
                <div>
                  <p className="text-sm font-semibold text-sapphire-50">
                    Asking to join…
                  </p>
                  <p className="text-xs text-sapphire-200 mt-1">
                    Waiting for the host to approve your request.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPendingGuestId(null)}
                  className="px-3.5 py-1.5 rounded-lg border border-sapphire-700/80 bg-slate-200/80 hover:bg-slate-200 dark:bg-sapphire-800 dark:hover:bg-sapphire-750 text-xs font-medium text-sapphire-100 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="block text-sm font-semibold text-sapphire-100 mb-1.5">
                    Your name
                  </label>
                  <div className="relative">
                    <UserCircle
                      size={18}
                      className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sapphire-300"
                    />
                    <input
                      type="text"
                      required
                      autoFocus
                      maxLength={40}
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="Enter your display name"
                      className="w-full rounded-xl border border-sapphire-700 bg-white dark:bg-sapphire-950 pl-10 pr-3.5 py-3 text-sm text-sapphire-50 placeholder-sapphire-300 shadow-xs focus:border-cobalt-400 focus:ring-2 focus:ring-cobalt-500/20 focus:outline-none transition-colors"
                    />
                  </div>
                </div>

                {joinError && (
                  <p className="rounded-xl border border-rose-500/35 bg-rose-500/15 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-200">
                    {joinError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={joining || !displayName.trim()}
                  className="w-full rounded-xl bg-cobalt-500 px-4 py-3 text-sm font-semibold text-white hover:bg-cobalt-400 disabled:bg-slate-300 disabled:text-slate-600 dark:disabled:bg-sapphire-800 dark:disabled:text-sapphire-300 disabled:cursor-not-allowed transition cursor-pointer"
                >
                  {joining
                    ? roomInfo.requireApproval
                      ? "Sending request..."
                      : "Joining room..."
                    : roomInfo.requireApproval
                    ? "Ask to join"
                    : "Join Chat"}
                </button>
              </form>
            )}
          </>
        )}
      </div>
    </div>
  );
}
