import { motion } from "motion/react";
import { Hash, MagnifyingGlass, UserPlus, UsersThree } from "@phosphor-icons/react";
import { Avatar } from "../ui/Avatar";

interface ChatHeaderProps {
  roomName: string;
  isDm?: boolean;
  dmUsername?: string | null;
  dmAvatarUrl?: string | null;
  status: "connecting" | "connected" | "disconnected";
  onlineCount: number;
  showMembers: boolean;
  onOpenSearch: () => void;
  onOpenInvite: () => void;
  onToggleMembers: () => void;
}

export function ChatHeader({
  roomName,
  isDm = false,
  dmUsername,
  dmAvatarUrl,
  status,
  onlineCount,
  showMembers,
  onOpenSearch,
  onOpenInvite,
  onToggleMembers,
}: ChatHeaderProps) {
  return (
    <header className="h-14 shrink-0 px-5 border-b border-slate-800 flex items-center justify-between bg-slate-900/40">
      <div className="flex items-center gap-2.5 min-w-0">
        {isDm ? (
          <Avatar
            name={roomName}
            src={dmAvatarUrl}
            size="sm"
            variant="accent"
            rounded="full"
          />
        ) : (
          <Hash size={21} weight="duotone" className="text-indigo-300/90 shrink-0" />
        )}
        <div className="min-w-0 flex items-baseline gap-2">
          <h2 className="font-semibold text-[15px] tracking-[-0.02em] text-white truncate">
            {roomName}
          </h2>
          {isDm && dmUsername && (
            <span className="text-xs text-slate-500 truncate hidden sm:inline">
              @{dmUsername}
            </span>
          )}
        </div>
        <span
          className={`ml-1.5 h-2 w-2 rounded-full transition-colors shrink-0 ${
            status === "connected"
              ? "bg-emerald-400"
              : status === "connecting"
              ? "bg-amber-400 animate-pulse"
              : "bg-rose-500"
          }`}
          title={`WebSocket: ${status}`}
          aria-label={`WebSocket status: ${status}`}
        />
      </div>

      <div className="flex items-center gap-2">
        <motion.button
          type="button"
          whileTap={{ scale: 0.95 }}
          onClick={onOpenSearch}
          title="Search messages (Ctrl+K)"
          aria-label="Search messages"
          className="px-3 py-1.5 rounded-lg border border-slate-800 bg-slate-900/70 hover:bg-slate-800 text-xs text-slate-300 flex items-center gap-2 cursor-pointer transition-colors"
        >
          <MagnifyingGlass size={17} className="text-slate-300" />
          <span className="hidden md:inline text-slate-300">Search</span>
          <kbd className="hidden md:inline px-1.5 py-0.5 rounded bg-slate-800/90 text-[10px] font-mono text-slate-400">
            Ctrl K
          </kbd>
        </motion.button>

        {!isDm && (
          <motion.button
            type="button"
            whileTap={{ scale: 0.95 }}
            onClick={onOpenInvite}
            className="px-3 py-1.5 rounded-lg bg-indigo-600/20 border border-indigo-500/30 hover:bg-indigo-600/30 text-xs font-medium text-indigo-300 flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <UserPlus size={17} />
            Invite
          </motion.button>
        )}

        <motion.button
          type="button"
          whileTap={{ scale: 0.94 }}
          onClick={onToggleMembers}
          className={`px-2.5 py-1.5 rounded-lg border text-xs flex items-center gap-1.5 cursor-pointer transition-colors ${
            showMembers
              ? "border-slate-700 bg-slate-800 text-white"
              : "border-transparent text-slate-300 hover:bg-slate-800"
          }`}
          title="Toggle Member List"
          aria-label="Toggle member list"
          aria-expanded={showMembers}
        >
          <UsersThree size={19} weight={showMembers ? "fill" : "duotone"} />
          <span className="tabular-nums font-medium">{onlineCount}</span>
        </motion.button>
      </div>
    </header>
  );
}
