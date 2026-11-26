import { motion } from "motion/react";
import {
  FolderOpen,
  GearSix,
  Moon,
  PhoneCall,
  PhoneDisconnect,
  Screencast,
  SignOut,
  Sun,
  UserPlus,
  UsersThree,
} from "@phosphor-icons/react";
import type { ThemeMode } from "../../lib/theme";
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
  showFiles?: boolean;
  availableFileCount?: number;
  hasActiveDownload?: boolean;
  canShareScreen?: boolean;
  isPresentingScreen?: boolean;
  otherPresenterName?: string | null;
  inCall?: boolean;
  callCount?: number;
  theme?: ThemeMode;
  onToggleTheme?: () => void;
  onToggleCall?: () => void;
  onToggleScreenShare?: () => void;
  onOpenInvite: () => void;
  onToggleMembers: () => void;
  onToggleFiles?: () => void;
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
  showFiles = false,
  availableFileCount = 0,
  hasActiveDownload = false,
  canShareScreen = false,
  isPresentingScreen = false,
  otherPresenterName = null,
  inCall = false,
  callCount = 0,
  theme = "dark",
  onToggleTheme,
  onToggleCall,
  onToggleScreenShare,
  onOpenInvite,
  onToggleMembers,
  onToggleFiles,
  onOpenSettings,
  onLeaveGuestRoom,
}: ChatHeaderProps) {
  return (
    <header className="h-14 shrink-0 px-2.5 sm:px-5 flex items-center justify-between gap-2 sm:grid sm:grid-cols-[1fr_auto_1fr] bg-sapphire-925/85 backdrop-blur-xl border-b border-sapphire-800/80">
      {/* Left: Ruff Logo */}
      <div className="flex items-center gap-2 min-w-0 shrink-0 sm:justify-self-start">
        <RuffLogo className="h-4 sm:h-5.5 w-auto" />
      </div>

      {/* Center: Room Name & Invite */}
      <div className="flex items-center justify-start sm:justify-center gap-1.5 sm:gap-2 min-w-0 flex-1 sm:flex-none sm:max-w-md sm:justify-self-center">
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
            className="h-6.5 w-6.5 sm:h-7 sm:w-7 rounded-lg bg-cobalt-500/15 hover:bg-cobalt-500/25 text-sky-600 dark:text-cobalt-300 flex items-center justify-center cursor-pointer transition-colors shrink-0"
          >
            <UserPlus size={15} weight="bold" />
          </motion.button>
        )}
      </div>

      {/* Right: Actions */}
      <div className="flex items-center gap-0.5 sm:gap-1 shrink-0 sm:justify-self-end">
        {/* Media: Call & Screen Share */}
        {onToggleCall && (
          <motion.button
            type="button"
            whileTap={{ scale: 0.94 }}
            onClick={onToggleCall}
            disabled={status !== "connected"}
            title={inCall ? "Leave call" : "Join audio/video call"}
            aria-label={inCall ? "Leave call" : "Join audio/video call"}
            className={`h-8 px-2 rounded-lg text-xs flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-default ${
              inCall
                ? "bg-emerald-500/18 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/28 ring-1 ring-inset ring-emerald-500/35"
                : callCount > 0
                ? "bg-cobalt-500/15 text-cobalt-600 dark:text-cobalt-300 hover:bg-cobalt-500/25 ring-1 ring-inset ring-cobalt-500/30"
                : "text-sapphire-300 hover:bg-sapphire-800 hover:text-sapphire-100"
            }`}
          >
            {inCall ? (
              <PhoneDisconnect size={17} weight="bold" />
            ) : (
              <PhoneCall size={17} weight="bold" />
            )}
            {callCount > 0 && (
              <span className="tabular-nums font-medium">{callCount}</span>
            )}
          </motion.button>
        )}

        {canShareScreen && onToggleScreenShare && (
          <motion.button
            type="button"
            whileTap={{ scale: 0.94 }}
            onClick={onToggleScreenShare}
            disabled={status !== "connected" || (Boolean(otherPresenterName) && !isPresentingScreen)}
            title={
              isPresentingScreen
                ? "Stop sharing screen"
                : otherPresenterName
                ? `${otherPresenterName} is sharing`
                : "Share screen"
            }
            aria-label={isPresentingScreen ? "Stop sharing screen" : "Share screen"}
            className={`hidden sm:flex h-8 w-8 rounded-lg items-center justify-center transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-default ${
              isPresentingScreen
                ? "bg-rose-500/18 text-rose-600 dark:text-rose-400 hover:bg-rose-500/28 ring-1 ring-inset ring-rose-500/35"
                : "text-sapphire-300 hover:bg-sapphire-800 hover:text-sapphire-100"
            }`}
          >
            <Screencast size={18} weight="bold" />
          </motion.button>
        )}

        {(onToggleCall || (canShareScreen && onToggleScreenShare)) && (
          <div
            aria-hidden="true"
            className={`h-4 w-px bg-sapphire-700/70 mx-0.5 sm:mx-1 shrink-0 ${
              onToggleCall ? "" : "hidden sm:block"
            }`}
          />
        )}

        {/* Room: Files & Members */}
        {onToggleFiles && (
          <motion.button
            type="button"
            whileTap={{ scale: 0.94 }}
            onClick={onToggleFiles}
            className={`relative h-8 px-2 rounded-lg text-xs flex items-center gap-1.5 cursor-pointer transition-colors ${
              showFiles
                ? "bg-cobalt-500/18 text-cobalt-600 dark:text-cobalt-300 hover:bg-cobalt-500/28 ring-1 ring-inset ring-cobalt-500/35"
                : hasActiveDownload
                ? "bg-sky-500/15 text-sky-600 dark:text-sky-300 hover:bg-sky-500/25 ring-1 ring-inset ring-sky-500/30"
                : "text-sapphire-300 hover:bg-sapphire-800 hover:text-sapphire-100"
            }`}
            title="Toggle Room Files"
            aria-label="Toggle room files"
            aria-expanded={showFiles}
          >
            <FolderOpen size={18} weight="bold" />
            {availableFileCount > 0 && (
              <span className="tabular-nums font-medium">{availableFileCount}</span>
            )}
            {hasActiveDownload && (
              <span className="h-1.5 w-1.5 rounded-full bg-sky-500 dark:bg-sky-400 animate-pulse" />
            )}
          </motion.button>
        )}

        <motion.button
          type="button"
          whileTap={{ scale: 0.94 }}
          onClick={onToggleMembers}
          className={`h-8 px-2 rounded-lg text-xs flex items-center gap-1.5 cursor-pointer transition-colors ${
            showMembers
              ? "bg-cobalt-500/18 text-cobalt-600 dark:text-cobalt-300 hover:bg-cobalt-500/28 ring-1 ring-inset ring-cobalt-500/35"
              : "text-sapphire-300 hover:bg-sapphire-800 hover:text-sapphire-100"
          }`}
          title="Toggle Member List"
          aria-label="Toggle member list"
          aria-expanded={showMembers}
        >
          <UsersThree size={18} weight="bold" />
          <span className="tabular-nums font-medium">{onlineCount}</span>
        </motion.button>

        {(onToggleTheme || onOpenSettings) && (
          <div
            aria-hidden="true"
            className="h-4 w-px bg-sapphire-700/70 mx-0.5 sm:mx-1 shrink-0"
          />
        )}

        {/* Preferences: Theme & Settings */}
        {onToggleTheme && (
          <motion.button
            type="button"
            whileTap={{ scale: 0.94 }}
            onClick={onToggleTheme}
            title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            className="h-8 w-8 rounded-lg text-sapphire-300 hover:bg-sapphire-800 hover:text-sapphire-100 flex items-center justify-center cursor-pointer transition-colors"
          >
            {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
          </motion.button>
        )}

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
          <>
            <div
              aria-hidden="true"
              className="h-4 w-px bg-sapphire-700/70 mx-0.5 sm:mx-1 shrink-0"
            />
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
          </>
        )}
      </div>
    </header>
  );
}
