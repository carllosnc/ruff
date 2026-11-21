import { motion } from "motion/react";
import { Hash, MagnifyingGlass, SidebarSimple, UserPlus, UsersThree } from "@phosphor-icons/react";
import { Avatar } from "../ui/Avatar";

interface ChatHeaderProps {
  roomName: string;
  isDm?: boolean;
  dmUsername?: string | null;
  dmAvatarUrl?: string | null;
  status: "connecting" | "connected" | "disconnected";
  onlineCount: number;
  showMembers: boolean;
  sidebarCollapsed?: boolean;
  onToggleSidebar?: () => void;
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
  sidebarCollapsed = false,
  onToggleSidebar,
  onOpenSearch,
  onOpenInvite,
  onToggleMembers,
}: ChatHeaderProps) {
  return (
    <header className="h-14 shrink-0 px-3 sm:px-5 flex items-center justify-between gap-2 bg-sapphire-925/70 backdrop-blur-xl">
      <div className="flex items-center gap-2.5 min-w-0">
        {sidebarCollapsed && onToggleSidebar && (
          <motion.button
            type="button"
            whileTap={{ scale: 0.9 }}
            onClick={onToggleSidebar}
            title="Expand sidebar (Ctrl+\)"
            aria-label="Expand sidebar"
            className="p-1.5 -ml-1.5 rounded-lg text-sapphire-300 hover:text-sapphire-50 hover:bg-sapphire-800/70 transition-colors cursor-pointer shrink-0"
          >
            <SidebarSimple size={19} />
          </motion.button>
        )}
        {isDm ? (
          <Avatar
            name={roomName}
            src={dmAvatarUrl}
            size="sm"
            variant="accent"
            rounded="full"
          />
        ) : (
          <Hash size={21} weight="duotone" className="text-cobalt-300 shrink-0" />
        )}
        <div className="min-w-0 flex items-baseline gap-2">
          <h2 className="font-semibold text-base tracking-[-0.02em] text-sapphire-50 truncate">
            {roomName}
          </h2>
          {isDm && dmUsername && (
            <span className="text-xs font-mono text-sapphire-300 truncate hidden sm:inline">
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

      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        <motion.button
          type="button"
          whileTap={{ scale: 0.95 }}
          onClick={onOpenSearch}
          title="Search messages (Ctrl+K)"
          aria-label="Search messages"
          className="px-2.5 sm:px-3 py-1.5 rounded-lg bg-sapphire-800/70 hover:bg-sapphire-800 text-xs text-sapphire-200 flex items-center gap-2 cursor-pointer transition-colors"
        >
          <MagnifyingGlass size={16} className="text-sapphire-300" />
          <span className="hidden md:inline text-sapphire-200">Search</span>
          <kbd className="hidden md:inline px-1.5 py-0.5 rounded bg-sapphire-900/90 text-[11px] font-mono text-sapphire-200">
            Ctrl K
          </kbd>
        </motion.button>

        {!isDm && (
          <motion.button
            type="button"
            whileTap={{ scale: 0.95 }}
            onClick={onOpenInvite}
            title="Invite to room"
            aria-label="Invite to room"
            className="px-2.5 sm:px-3 py-1.5 rounded-lg bg-cobalt-500 hover:bg-cobalt-400 text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <UserPlus size={16} weight="bold" />
            <span className="hidden sm:inline">Invite</span>
          </motion.button>
        )}

        <motion.button
          type="button"
          whileTap={{ scale: 0.94 }}
          onClick={onToggleMembers}
          className={`px-2.5 py-1.5 rounded-lg text-xs flex items-center gap-1.5 cursor-pointer transition-colors ${
            showMembers
              ? "bg-sapphire-800 text-sapphire-50"
              : "text-sapphire-300 hover:bg-sapphire-800 hover:text-sapphire-100"
          }`}
          title="Toggle Member List"
          aria-label="Toggle member list"
          aria-expanded={showMembers}
        >
          <UsersThree size={18} weight={showMembers ? "fill" : "duotone"} />
          <span className="tabular-nums font-medium">{onlineCount}</span>
        </motion.button>
      </div>
    </header>
  );
}
