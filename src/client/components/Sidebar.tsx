import { useState, type FormEvent } from "react";
import { motion } from "motion/react";
import { Hash, Moon, Plus, SidebarSimple, SignOut, Sun, Ticket, UsersThree } from "@phosphor-icons/react";
import type { Room, User } from "../../shared/types";
import { popSpring, snappySpring } from "../lib/motion";
import type { ThemeMode } from "../lib/theme";
import { Avatar } from "./ui/Avatar";

interface Props {
  user: User;
  rooms: Room[];
  activeView: { type: "friends" } | { type: "room"; roomId: string };
  pendingRequestsCount: number;
  theme: ThemeMode;
  collapsed: boolean;
  onToggleCollapse: () => void;
  onToggleTheme: () => void;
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
  theme,
  collapsed,
  onToggleCollapse,
  onToggleTheme,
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
    <motion.aside
      initial={false}
      animate={{ width: collapsed ? 0 : 284, opacity: collapsed ? 0 : 1 }}
      transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
      aria-hidden={collapsed}
      className="shrink-0 overflow-hidden h-full"
    >
      <div className="w-[284px] h-full p-3 pr-0">
        <div className="ruff-sidebar w-full h-full flex flex-col rounded-2xl bg-gradient-to-b from-cobalt-600 via-[#1b45b8] to-[#112769] shadow-[0_14px_34px_-10px_rgba(29,78,216,0.42),0_4px_12px_-2px_rgba(15,23,42,0.18)] dark:shadow-[0_16px_40px_-10px_rgba(2,6,23,0.75)] overflow-hidden">
        {/* Header */}
        <div className="h-14 px-4 flex items-center justify-between border-b border-sapphire-700/50">
          <div className="flex items-center gap-2">
            <span className="font-bold text-[18px] tracking-[-0.03em] text-sapphire-50">Ruff</span>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-mono px-2 py-0.5 rounded-full bg-sapphire-800 text-sapphire-200">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              v1.0
            </span>
          </div>
          <motion.button
            type="button"
            whileTap={{ scale: 0.9 }}
            onClick={onToggleCollapse}
            title="Collapse sidebar (Ctrl+\)"
            aria-label="Collapse sidebar"
            className="p-1.5 rounded-lg text-sapphire-300 hover:text-sapphire-50 hover:bg-sapphire-800/70 transition-colors cursor-pointer"
          >
            <SidebarSimple size={18} />
          </motion.button>
        </div>

      {/* Navigation */}
      <div className="flex-1 overflow-y-auto p-3 space-y-5">
        <motion.button
          whileTap={{ scale: 0.98 }}
          onClick={onSelectFriends}
          className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
            activeView.type === "friends"
              ? "bg-white/20 text-white"
              : "text-sapphire-200 hover:bg-sapphire-800/60 hover:text-sapphire-50"
          }`}
        >
          <span className="flex items-center gap-2.5">
            <UsersThree
              size={19}
              weight={activeView.type === "friends" ? "fill" : "duotone"}
              className={activeView.type === "friends" ? "text-cobalt-300" : "text-sapphire-300"}
            />
            Friends
          </span>
          {pendingRequestsCount > 0 && (
            <motion.span
              initial={{ scale: 0.6, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={popSpring}
              className="px-1.5 py-0.5 text-[11px] rounded-full bg-cobalt-500 text-white font-semibold tabular-nums"
            >
              {pendingRequestsCount}
            </motion.span>
          )}
        </motion.button>

        {/* Direct Messages */}
        {dmRooms.length > 0 && (
          <div>
            <div className="flex items-center justify-between px-2 mb-2">
              <span className="text-xs font-mono font-medium uppercase tracking-wider text-sapphire-300">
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
                        ? "text-cobalt-100 font-medium"
                        : "text-sapphire-200 hover:bg-sapphire-800/60 hover:text-sapphire-50"
                    }`}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="active-room-pill"
                        transition={snappySpring}
                        className="absolute inset-0 rounded-lg bg-white/20"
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
            <span className="text-xs font-mono font-medium uppercase tracking-wider text-sapphire-300">
              Chat Rooms
            </span>
            <motion.button
              whileHover={{ rotate: 90 }}
              whileTap={{ scale: 0.88 }}
              transition={snappySpring}
              onClick={onOpenCreateRoom}
              title="Create Room"
              className="p-1 rounded hover:bg-sapphire-800 text-sapphire-300 hover:text-sapphire-50 transition-colors cursor-pointer"
            >
              <Plus size={16} weight="bold" />
            </motion.button>
          </div>

          <div className="space-y-1">
            {groupRooms.length === 0 ? (
              <p className="px-3 py-2 text-xs text-sapphire-400">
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
                        ? "text-cobalt-100 font-medium"
                        : "text-sapphire-200 hover:bg-sapphire-800/60 hover:text-sapphire-50"
                    }`}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="active-room-pill"
                        transition={snappySpring}
                        className="absolute inset-0 rounded-lg bg-white/20"
                      />
                    )}
                    <Hash
                      size={18}
                      weight={isActive ? "bold" : "duotone"}
                      className={`relative z-10 shrink-0 ${
                        isActive ? "text-cobalt-300" : "text-sapphire-400"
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
        <form onSubmit={handleJoin} className="pt-3 border-t border-sapphire-700/50 space-y-1.5">
          <label className="block px-1 text-xs font-mono uppercase tracking-wider text-sapphire-300">
            Join via Invite Code
          </label>
          <div className="flex gap-1.5">
            <input
              type="text"
              value={inviteCode}
              onChange={(e) => setInviteCode(e.target.value)}
              placeholder="e.g. A1B2C3D4"
              className="min-w-0 flex-1 rounded-lg border border-sapphire-700/80 bg-sapphire-950 px-2.5 py-1.5 text-xs font-mono text-sapphire-100 placeholder-sapphire-400 focus:border-cobalt-400 focus:outline-none uppercase"
            />
            <button
              type="submit"
              disabled={joining || !inviteCode.trim()}
              className="px-2.5 py-1.5 rounded-lg bg-sapphire-800 hover:bg-sapphire-750 border border-sapphire-700/60 text-sapphire-100 text-xs font-medium disabled:opacity-40 cursor-pointer flex items-center gap-1 transition-colors"
            >
              <Ticket size={15} />
              Join
            </button>
          </div>
          {joinError && <p className="px-1 text-[11px] text-rose-400">{joinError}</p>}
        </form>
      </div>

      {/* User Badge */}
      <div className="p-3 border-t border-sapphire-700/50 flex items-center justify-between gap-2 bg-sapphire-950/50">
        <div className="flex items-center gap-2.5 min-w-0">
          <Avatar
            name={user.display_name || user.email || "?"}
            src={user.avatar_url}
            variant="accent"
            rounded="full"
            online
          />
          <div className="min-w-0">
            <p className="text-sm font-medium text-sapphire-50 truncate">
              {user.display_name}
            </p>
            <p className="text-xs font-mono text-sapphire-300 truncate">@{user.username}</p>
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onToggleTheme}
            title={theme === "dark" ? "Switch to Nordic Slate Light" : "Switch to Midnight Sapphire Dark"}
            aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
            className="p-1.5 rounded-lg text-sapphire-300 hover:text-sapphire-50 hover:bg-sapphire-800 transition-colors cursor-pointer"
          >
            {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
          </button>
          <button
            type="button"
            onClick={onLogout}
            title="Sign out"
            aria-label="Sign out"
            className="p-1.5 rounded-lg text-sapphire-300 hover:text-sapphire-50 hover:bg-sapphire-800 transition-colors cursor-pointer"
          >
            <SignOut size={18} />
          </button>
        </div>
      </div>
      </div>
      </div>
    </motion.aside>
  );
}
