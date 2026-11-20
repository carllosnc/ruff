import { useState, type FormEvent } from "react";
import { motion } from "motion/react";
import { Hash, Plus, SignOut, Ticket, UsersThree } from "@phosphor-icons/react";
import type { Room, User } from "../../shared/types";
import { popSpring, snappySpring } from "../lib/motion";
import { Avatar } from "./ui/Avatar";

interface Props {
  user: User;
  rooms: Room[];
  activeView: { type: "friends" } | { type: "room"; roomId: string };
  pendingRequestsCount: number;
  onSelectFriends: () => void;
  onSelectRoom: (roomId: string) => void;
  onOpenCreateRoom: () => void;
  onJoinByCode: (code: string) => Promise<void>;
  onLogout: () => void;
}

export function Sidebar({
  user,
  rooms,
  activeView,
  pendingRequestsCount,
  onSelectFriends,
  onSelectRoom,
  onOpenCreateRoom,
  onJoinByCode,
  onLogout,
}: Props) {
  const [inviteCode, setInviteCode] = useState("");
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);

  const handleJoin = async (e: FormEvent) => {
    e.preventDefault();
    const code = inviteCode.trim();
    if (!code) return;
    setJoinError(null);
    setJoining(true);
    try {
      await onJoinByCode(code);
      setInviteCode("");
    } catch (err) {
      setJoinError(err instanceof Error ? err.message : "Invalid code");
    } finally {
      setJoining(false);
    }
  };

  const dmRooms = rooms.filter((r) => r.type === "dm");
  const groupRooms = rooms.filter((r) => r.type !== "dm");

  return (
    <aside className="w-68 shrink-0 flex flex-col border-r border-slate-800 bg-slate-900/70">
      {/* Header */}
      <div className="h-14 px-4 flex items-center justify-between border-b border-slate-800">
        <span className="font-bold text-[18px] tracking-[-0.03em] text-white">Ruff</span>
        <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
          Phase 1
        </span>
      </div>

      {/* Navigation */}
      <div className="flex-1 overflow-y-auto p-3 space-y-5">
        <motion.button
          whileTap={{ scale: 0.98 }}
          onClick={onSelectFriends}
          className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
            activeView.type === "friends"
              ? "bg-indigo-600 text-white"
              : "text-slate-300 hover:bg-slate-800"
          }`}
        >
          <span className="flex items-center gap-2.5">
            <UsersThree
              size={19}
              weight={activeView.type === "friends" ? "fill" : "duotone"}
            />
            Friends
          </span>
          {pendingRequestsCount > 0 && (
            <motion.span
              initial={{ scale: 0.6, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={popSpring}
              className="px-1.5 py-0.5 text-[11px] rounded-full bg-rose-500 text-white font-semibold tabular-nums"
            >
              {pendingRequestsCount}
            </motion.span>
          )}
        </motion.button>

        {/* Direct Messages */}
        {dmRooms.length > 0 && (
          <div>
            <div className="flex items-center justify-between px-2 mb-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Direct Messages
              </span>
            </div>
            <div className="space-y-1">
              {dmRooms.map((room) => {
                const isActive =
                  activeView.type === "room" && activeView.roomId === room.id;
                return (
                  <motion.button
                    key={room.id}
                    whileTap={{ scale: 0.985 }}
                    onClick={() => onSelectRoom(room.id)}
                    className={`relative w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-sm transition-colors truncate cursor-pointer ${
                      isActive
                        ? "text-white font-medium"
                        : "text-slate-400 hover:bg-slate-800/60 hover:text-slate-200"
                    }`}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="active-room-pill"
                        transition={snappySpring}
                        className="absolute inset-0 rounded-lg bg-slate-800"
                      />
                    )}
                    <span className="relative z-10 shrink-0">
                      <Avatar
                        name={room.name}
                        src={room.dm_peer?.avatar_url}
                        size="sm"
                        variant={isActive ? "accent" : "neutral"}
                        rounded="full"
                      />
                    </span>
                    <span className="relative z-10 truncate">{room.name}</span>
                  </motion.button>
                );
              })}
            </div>
          </div>
        )}

        {/* Chat Rooms */}
        <div>
          <div className="flex items-center justify-between px-2 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Chat Rooms
            </span>
            <motion.button
              whileHover={{ rotate: 90 }}
              whileTap={{ scale: 0.88 }}
              transition={snappySpring}
              onClick={onOpenCreateRoom}
              title="Create Room"
              className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-white transition-colors cursor-pointer"
            >
              <Plus size={16} weight="bold" />
            </motion.button>
          </div>

          <div className="space-y-1">
            {groupRooms.length === 0 ? (
              <p className="px-3 py-2 text-xs text-slate-500">
                No rooms yet. Create one or join with a code.
              </p>
            ) : (
              groupRooms.map((room) => {
                const isActive =
                  activeView.type === "room" && activeView.roomId === room.id;
                return (
                  <motion.button
                    key={room.id}
                    whileTap={{ scale: 0.985 }}
                    onClick={() => onSelectRoom(room.id)}
                    className={`relative w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm transition-colors truncate cursor-pointer ${
                      isActive
                        ? "text-white font-medium"
                        : "text-slate-400 hover:bg-slate-800/60 hover:text-slate-200"
                    }`}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="active-room-pill"
                        transition={snappySpring}
                        className="absolute inset-0 rounded-lg bg-slate-800"
                      />
                    )}
                    <Hash
                      size={18}
                      weight={isActive ? "bold" : "duotone"}
                      className={`relative z-10 shrink-0 ${
                        isActive ? "text-indigo-300" : "text-slate-400"
                      }`}
                    />
                    <span className="relative z-10 truncate">{room.name}</span>
                  </motion.button>
                );
              })
            )}
          </div>
        </div>

        {/* Join via Invite Code */}
        <form onSubmit={handleJoin} className="pt-2 border-t border-slate-800/80 space-y-1.5">
          <label className="block px-1 text-[11px] font-medium text-slate-400">
            Join via Invite Code
          </label>
          <div className="flex gap-1.5">
            <input
              type="text"
              value={inviteCode}
              onChange={(e) => setInviteCode(e.target.value)}
              placeholder="e.g. A1B2C3D4"
              className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white placeholder-slate-600 focus:border-indigo-500 focus:outline-none uppercase"
            />
            <button
              type="submit"
              disabled={joining || !inviteCode.trim()}
              className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium disabled:opacity-40 cursor-pointer flex items-center gap-1"
            >
              <Ticket size={16} />
              Join
            </button>
          </div>
          {joinError && <p className="px-1 text-[11px] text-rose-400">{joinError}</p>}
        </form>
      </div>

      {/* User Badge */}
      <div className="p-3 border-t border-slate-800 flex items-center justify-between gap-2 bg-slate-900">
        <div className="flex items-center gap-2.5 min-w-0">
          <Avatar
            name={user.display_name || user.email || "?"}
            src={user.avatar_url}
            variant="accent"
            rounded="full"
          />
          <div className="min-w-0">
            <p className="text-sm font-medium text-white truncate">
              {user.display_name}
            </p>
            <p className="text-xs text-slate-400 truncate">@{user.username}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onLogout}
          title="Sign out"
          aria-label="Sign out"
          className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
        >
          <SignOut size={19} />
        </button>
      </div>
    </aside>
  );
}
