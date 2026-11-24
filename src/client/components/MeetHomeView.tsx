import { useEffect, useState, type FormEvent } from "react";
import {
  ArrowRight,
  GearSix,
  Hash,
  LinkSimple,
  Moon,
  Plus,
  ShieldCheck,
  Sun,
  UserCircle,
} from "@phosphor-icons/react";
import type { GuestSession, Room, User } from "../../shared/types";
import { api } from "../lib/api";
import { generateFakeName } from "../lib/fakeName";
import { extractInviteCode } from "../lib/invite";
import type { ThemeMode } from "../lib/theme";
import { Avatar } from "./ui/Avatar";
import { RuffLogo } from "./ui/RuffLogo";

interface MeetHomeViewProps {
  user: User | null;
  guestSession: GuestSession | null;
  theme?: ThemeMode;
  onToggleTheme?: () => void;
  onOpenSettings: () => void;
  onRoomCreated: (room: Room, guest?: GuestSession) => void;
  onJoinWithCode: (inviteCode: string) => void;
}

export function MeetHomeView({
  user,
  guestSession,
  theme = "dark",
  onToggleTheme,
  onOpenSettings,
  onRoomCreated,
  onJoinWithCode,
}: MeetHomeViewProps) {
  const [roomName, setRoomName] = useState("");
  const [displayName, setDisplayName] = useState(
    user?.display_name ?? user?.username ?? guestSession?.displayName ?? ""
  );

  useEffect(() => {
    const nextName = user?.display_name ?? user?.username ?? guestSession?.displayName;
    if (nextName) {
      setDisplayName(nextName);
    }
  }, [user?.display_name, user?.username, guestSession?.displayName]);
  const [creating, setCreating] = useState(false);
  const [requireApproval, setRequireApproval] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [inviteInput, setInviteInput] = useState("");

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    const trimmedRoom = roomName.trim();
    const resolvedName = displayName.trim() || generateFakeName();
    if (!trimmedRoom) return;

    setError(null);
    setCreating(true);
    try {
      const res = await api.createInstantRoom(trimmedRoom, resolvedName, requireApproval);
      onRoomCreated(res.room, res.guest);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create room");
    } finally {
      setCreating(false);
    }
  };

  const handleJoin = (e: FormEvent) => {
    e.preventDefault();
    const code = extractInviteCode(inviteInput);
    if (!code) return;
    onJoinWithCode(code);
  };

  return (
    <div className="min-h-screen flex flex-col bg-sapphire-925 text-sapphire-100">
      {/* Minimal Top Bar */}
      <header className="h-16 px-5 sm:px-8 flex items-center justify-end gap-2">
        {onToggleTheme && (
          <button
            type="button"
            onClick={onToggleTheme}
            title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            className="h-8.5 w-8.5 rounded-xl border border-sapphire-700/80 bg-slate-100 hover:bg-slate-200 dark:bg-sapphire-850 dark:hover:bg-sapphire-800 text-sapphire-100 shadow-xs flex items-center justify-center transition-colors cursor-pointer"
          >
            {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
          </button>
        )}
        <button
          type="button"
          onClick={onOpenSettings}
          title="Settings"
          aria-label="Open settings"
          className="px-3 py-1.5 rounded-xl border border-sapphire-700/80 bg-slate-100 hover:bg-slate-200 dark:bg-sapphire-850 dark:hover:bg-sapphire-800 text-sapphire-100 shadow-xs flex items-center gap-2 transition-colors cursor-pointer"
        >
          {(user?.display_name || guestSession?.displayName) && (
            <Avatar
              name={user?.display_name ?? guestSession?.displayName ?? "Guest"}
              size="xs"
              variant="own"
            />
          )}
          <span className="text-xs font-medium hidden sm:inline">
            {user?.display_name ?? guestSession?.displayName ?? "Settings"}
          </span>
          <GearSix size={18} />
        </button>
      </header>

      {/* Center Create / Join Card */}
      <main className="flex-1 flex flex-col items-center justify-center px-4 pb-12">
        <RuffLogo className="h-9 w-auto mb-6" />
        <div className="w-full max-w-md rounded-2xl border border-sapphire-700/75 bg-zinc-50 dark:bg-sapphire-900 p-7 sm:p-8">
          <div className="mb-6">
            <h1 className="text-2xl font-bold tracking-tight text-sapphire-50">
              Create a room
            </h1>
          </div>

          <form onSubmit={handleCreate} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-sapphire-100 mb-1.5">
                Room name
              </label>
              <div className="relative">
                <Hash
                  size={16}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sapphire-300"
                />
                <input
                  type="text"
                  required
                  autoFocus
                  maxLength={60}
                  value={roomName}
                  onChange={(e) => setRoomName(e.target.value)}
                  placeholder="e.g. Daily Sync"
                  className="w-full rounded-xl border border-zinc-300/80 dark:border-sapphire-700/75 bg-zinc-200/75 dark:bg-sapphire-950 pl-10 pr-3.5 py-2.5 text-sm text-sapphire-50 placeholder-sapphire-300 focus:border-cobalt-400 focus:ring-2 focus:ring-cobalt-500/20 focus:outline-none transition-colors"
                />
              </div>
            </div>

            {!user && (
              <div>
                <label className="block text-xs font-semibold text-sapphire-100 mb-1.5">
                  Your name
                </label>
                <div className="relative">
                  <UserCircle
                    size={16}
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sapphire-300"
                  />
                  <input
                    type="text"
                    maxLength={40}
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="How others will see you (optional)"
                    className="w-full rounded-xl border border-zinc-300/80 dark:border-sapphire-700/75 bg-zinc-200/75 dark:bg-sapphire-950 pl-10 pr-3.5 py-2.5 text-sm text-sapphire-50 placeholder-sapphire-300 focus:border-cobalt-400 focus:ring-2 focus:ring-cobalt-500/20 focus:outline-none transition-colors"
                  />
                </div>
              </div>
            )}

            <button
              type="button"
              role="switch"
              aria-checked={requireApproval}
              onClick={() => setRequireApproval((v) => !v)}
              className="w-full flex items-center justify-between gap-3 rounded-xl border border-sapphire-700/80 bg-white hover:bg-slate-100 dark:bg-sapphire-850 dark:hover:bg-sapphire-800 px-3.5 py-2.5 text-left shadow-xs transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <ShieldCheck
                  size={18}
                  weight={requireApproval ? "fill" : "duotone"}
                  className={
                    requireApproval ? "text-cobalt-400 shrink-0" : "text-sapphire-300 shrink-0"
                  }
                />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-sapphire-50">
                    Require host approval
                  </p>
                  <p className="text-[11px] text-sapphire-200 truncate">
                    Guests must ask to join before entering
                  </p>
                </div>
              </div>
              <span
                className={`relative inline-flex h-5 w-9 shrink-0 rounded-full transition-colors ${
                  requireApproval ? "bg-cobalt-500" : "bg-slate-300 dark:bg-sapphire-700"
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform mt-0.5 ${
                    requireApproval ? "translate-x-4.5" : "translate-x-0.5"
                  }`}
                />
              </span>
            </button>

            {error && (
              <p className="rounded-xl border border-rose-500/35 bg-rose-500/15 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-200">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={creating || !roomName.trim()}
              className="w-full rounded-xl bg-cobalt-500 px-4 py-3 text-sm font-semibold text-white hover:bg-cobalt-400 disabled:bg-slate-300 disabled:text-slate-600 dark:disabled:bg-sapphire-800 dark:disabled:text-sapphire-300 disabled:cursor-not-allowed flex items-center justify-center gap-2 transition cursor-pointer"
            >
              <Plus size={16} weight="bold" />
              {creating ? "Creating room..." : "Create Room"}
            </button>
          </form>

          <div className="my-6 flex items-center gap-3">
            <div className="h-px flex-1 bg-sapphire-800" />
            <span className="text-[11px] font-mono uppercase tracking-wider text-sapphire-300">
              or join with a code
            </span>
            <div className="h-px flex-1 bg-sapphire-800" />
          </div>

          <form onSubmit={handleJoin} className="flex gap-2">
            <div className="relative flex-1">
              <LinkSimple
                size={16}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sapphire-300"
              />
              <input
                type="text"
                value={inviteInput}
                onChange={(e) => setInviteInput(e.target.value)}
                placeholder="Enter code or invite link"
                className="w-full rounded-xl border border-zinc-300/80 dark:border-sapphire-700/75 bg-zinc-200/75 dark:bg-sapphire-950 pl-10 pr-3 py-2.5 text-sm text-sapphire-50 placeholder-sapphire-300 focus:border-cobalt-400 focus:ring-2 focus:ring-cobalt-500/20 focus:outline-none transition-colors"
              />
            </div>
            <button
              type="submit"
              disabled={!inviteInput.trim()}
              className="pl-4 pr-3.5 py-2.5 rounded-xl border border-sapphire-700/80 bg-slate-200 hover:bg-slate-300 dark:bg-sapphire-800 dark:hover:bg-sapphire-750 text-sm font-semibold text-sapphire-50 disabled:bg-slate-200/70 disabled:text-slate-500 dark:disabled:bg-sapphire-850 dark:disabled:text-sapphire-400 disabled:cursor-not-allowed flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              Join
              <ArrowRight size={15} weight="bold" />
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}
