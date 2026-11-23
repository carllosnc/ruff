import { motion } from "motion/react";
import { GearSix, SignOut, UserPlus, UsersThree } from "@phosphor-icons/react";
import { Avatar } from "../ui/Avatar";
import { RuffLogo } from "../ui/RuffLogo";

interface ChatHeaderProps {
  roomName: string;
  isDm?: boolean;
  dmUsername?: string | null;
  dmAvatarUrl?: string | null;
  status: "connecting" | "connected" | "disconnected";
  onlineCount: number;
  showMembers: boolean;
  onOpenInvite: () => void;
  onToggleMembers: () => void;
  onOpenSettings?: () => void;
  onLeaveGuestRoom?: () => void;
}

export function ChatHeader({
  roomName,
  isDm = false,
  dmUsername,
  dmAvatarUrl,
  status,
  onlineCount,
  showMembers,
  onOpenInvite,
  onToggleMembers,
  onOpenSettings,
  onLeaveGuestRoom,
}: ChatHeaderProps) {
  return (
    <header className="h-14 shrink-0 px-3 sm:px-5 grid grid-cols-[1fr_auto_1fr] items-center gap-2 bg-sapphire-925/85 backdrop-blur-xl border-b border-sapphire-800/80">
      {/* Left: Ruff Logo */}
      <div className="flex items-center gap-2.5 min-w-0 justify-self-start">
        <RuffLogo className="h-5 sm:h-5.5 w-auto" />
      </div>

      {/* Center: Room Name & Invite */}
      <div className="flex items-center justify-center gap-2 min-w-0 max-w-[46vw] sm:max-w-md justify-self-center">
        {isDm && (
          <Avatar
            name={roomName}
            src={dmAvatarUrl}
            size="sm"
            variant="accent"
            rounded="full"
          />
        )}
        <h2 className="font-semibold text-sm sm:text-base tracking-[-0.02em] text-sapphire-50 truncate">
          {roomName}
        </h2>
        {isDm && dmUsername && (
          <span className="text-xs font-mono text-sapphire-300 truncate hidden sm:inline">
            @{dmUsername}
          </span>
        )}
        {!isDm && (
          <motion.button
            type="button"
            whileTap={{ scale: 0.92 }}
            onClick={onOpenInvite}
            title="Invite to room"
            aria-label="Invite to room"
            className="h-7 w-7 rounded-lg bg-cobalt-500/12 hover:bg-cobalt-500/22 text-cobalt-600 dark:text-cobalt-300 flex items-center justify-center cursor-pointer transition-colors shrink-0"
          >
            <UserPlus size={16} weight="bold" />
          </motion.button>
        )}
      </div>

      {/* Right: Actions */}
      <div className="flex items-center gap-1 sm:gap-1.5 shrink-0 justify-self-end">

        <motion.button
          type="button"
          whileTap={{ scale: 0.94 }}
          onClick={onToggleMembers}
          className={`h-8 px-2 rounded-lg text-xs flex items-center gap-1.5 cursor-pointer transition-colors ${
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

        {onOpenSettings && (
          <motion.button
            type="button"
            whileTap={{ scale: 0.94 }}
            onClick={onOpenSettings}
            title="Settings"
            aria-label="Open settings"
            className="h-8 w-8 rounded-lg text-sapphire-300 hover:bg-sapphire-800 hover:text-sapphire-100 flex items-center justify-center cursor-pointer transition-colors"
          >
            <GearSix size={18} />
          </motion.button>
        )}

        {onLeaveGuestRoom && (
          <motion.button
            type="button"
            whileTap={{ scale: 0.94 }}
            onClick={onLeaveGuestRoom}
            title="Leave room"
            aria-label="Leave room"
            className="h-8 w-8 rounded-lg text-sapphire-300 hover:bg-rose-500/15 hover:text-rose-600 dark:hover:text-rose-300 flex items-center justify-center cursor-pointer transition-colors"
          >
            <SignOut size={18} />
          </motion.button>
        )}
      </div>
    </header>
  );
}
