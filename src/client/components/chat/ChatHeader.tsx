import { useEffect, useRef, useState } from "react";
import { AnimatePresence, LayoutGroup, motion } from "motion/react";
import {
  DotsThreeVertical,
  FilePdf,
  FolderOpen,
  GearSix,
  Moon,
  PhoneCall,
  Screencast,
  SignOut,
  Sun,
  UserPlus,
  UsersThree,
} from "@phosphor-icons/react";
import { fastEase, snappySpring } from "../../lib/motion";
import type { ThemeMode } from "../../lib/theme";
import { Avatar } from "../ui/Avatar";
import { RuffMark } from "../ui/RuffLogo";

export interface OnlineHeaderMember {
  id: string;
  name: string;
  avatarUrl?: string | null;
}

interface ChatHeaderProps {
  roomName: string;
  isDm?: boolean;
  dmUsername?: string | null;
  dmAvatarUrl?: string | null;
  status: "connecting" | "connected" | "disconnected";
  onlineCount: number;
  onlineMembers?: OnlineHeaderMember[];
  showMembers: boolean;
  showFiles?: boolean;
  availableFileCount?: number;
  hasActiveDownload?: boolean;
  canShareScreen?: boolean;
  isPresentingScreen?: boolean;
  isPresentingPdf?: boolean;
  otherPresenterName?: string | null;
  inCall?: boolean;
  callCount?: number;
  theme?: ThemeMode;
  onToggleTheme?: () => void;
  onToggleCall?: () => void;
  onToggleScreenShare?: () => void;
  onTogglePdfPresentation?: () => void;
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
  onlineMembers = [],
  showMembers,
  showFiles = false,
  availableFileCount = 0,
  hasActiveDownload = false,
  canShareScreen = false,
  isPresentingScreen = false,
  isPresentingPdf = false,
  otherPresenterName = null,
  inCall = false,
  callCount = 0,
  theme = "dark",
  onToggleTheme,
  onToggleCall,
  onToggleScreenShare,
  onTogglePdfPresentation,
  onOpenInvite,
  onToggleMembers,
  onToggleFiles,
  onOpenSettings,
  onLeaveGuestRoom,
}: ChatHeaderProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const mobileMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!mobileMenuRef.current?.contains(e.target as Node)) {
        setMobileMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileMenuOpen(false);
    };
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [mobileMenuOpen]);

  const hasOverflowActions = Boolean(onToggleTheme || onOpenSettings || onLeaveGuestRoom);
  const callHasMeta = inCall || callCount > 0;
  const filesHasMeta = availableFileCount > 0 || hasActiveDownload;
  const visibleOnlineMembers = onlineMembers.slice(0, 3);

  return (
    <header className="h-14 shrink-0 px-3 sm:px-5 flex items-center justify-between gap-2 sm:grid sm:grid-cols-[1fr_auto_1fr] bg-sapphire-925/85 backdrop-blur-xl border-b border-sapphire-800/80">
      {/* Left: Ruff Logo (desktop/tablet) */}
      <div className="hidden sm:flex items-center gap-2 min-w-0 shrink-0 sm:justify-self-start">
        <RuffMark className="h-9 w-auto" />
      </div>

      {/* Center: Room Name, Presence & Invite */}
      <div className="flex items-center justify-start sm:justify-center gap-1.5 sm:gap-2 min-w-0 flex-1 sm:flex-none sm:max-w-lg sm:justify-self-center">
        {isDm && (
          <Avatar
            name={roomName}
            src={dmAvatarUrl}
            size="sm"
            variant="accent"
            rounded="full"
          />
        )}
        <h2 className="font-semibold text-base tracking-[-0.02em] text-sapphire-50 truncate">
          {roomName}
        </h2>
        {isDm && dmUsername && (
          <span className="text-xs font-mono text-sapphire-300 truncate hidden sm:inline">
            @{dmUsername}
          </span>
        )}
        <motion.button
          layout
          transition={snappySpring}
          type="button"
          whileTap={{ scale: 0.94 }}
          onClick={onToggleMembers}
          className={`group h-8 rounded-full text-sm flex items-center gap-1.5 cursor-pointer transition-colors shrink-0 ${
            visibleOnlineMembers.length > 0 ? "pl-1 pr-2.5" : "px-2.5"
          } ${
            showMembers
              ? "bg-sapphire-50 text-sapphire-950 hover:bg-sapphire-200"
              : "bg-zinc-100 hover:bg-zinc-200/80 text-zinc-900 dark:bg-sapphire-850 dark:hover:bg-sapphire-800 dark:text-sapphire-100"
          }`}
          title={`${onlineCount} online — Toggle Member List`}
          aria-label={`Toggle member list (${onlineCount} online)`}
          aria-expanded={showMembers}
        >
          {visibleOnlineMembers.length > 0 ? (
            <span className="flex items-center -space-x-2">
              {visibleOnlineMembers.map((member) => (
                <Avatar
                  key={member.id}
                  name={member.name}
                  src={member.avatarUrl}
                  seed={member.name}
                  variant="neutral"
                  rounded="full"
                  className={`h-6 w-6 text-[10px] font-semibold ring-2 transition-colors ${
                    showMembers
                      ? "ring-sapphire-50 group-hover:ring-sapphire-200"
                      : "ring-zinc-100 group-hover:ring-zinc-200/80 dark:ring-sapphire-850 dark:group-hover:ring-sapphire-800"
                  }`}
                />
              ))}
            </span>
          ) : (
            <UsersThree size={16} weight="bold" className="shrink-0 opacity-75" />
          )}
          <span className="flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className={`h-1.5 w-1.5 rounded-full shrink-0 ${
                onlineCount > 0 ? "bg-emerald-500" : "bg-zinc-400 dark:bg-sapphire-500"
              }`}
            />
            <span className="tabular-nums font-semibold text-[13px] leading-none">
              {onlineCount}
            </span>
          </span>
        </motion.button>
        {!isDm && (
          <motion.button
            type="button"
            onClick={onOpenInvite}
            title="Invite to room"
            aria-label="Invite to room"
            className="hidden sm:flex h-9 w-9 rounded-full text-sapphire-300 hover:bg-sapphire-800 hover:text-sapphire-100 items-center justify-center cursor-pointer transition-colors shrink-0"
          >
            <UserPlus size={22} weight="bold" />
          </motion.button>
        )}
      </div>

      {/* Right: Actions */}
      <LayoutGroup>
      <div className="flex items-center gap-0.5 sm:gap-1 shrink-0 sm:justify-self-end">
        {/* Media: Call & Screen Share */}
        {onToggleCall && (
          <motion.button
            layout
            transition={snappySpring}
            type="button"
            onClick={onToggleCall}
            disabled={status !== "connected"}
            title={inCall ? "Leave call" : "Join audio/video call"}
            aria-label={inCall ? "Leave call" : "Join audio/video call"}
            className={`h-9 rounded-full text-sm flex items-center transition-colors duration-200 cursor-pointer disabled:opacity-45 disabled:cursor-default overflow-hidden shrink-0 ${
              callHasMeta ? "px-3" : "w-9 justify-center"
            } ${
              inCall
                ? "bg-sapphire-50 text-sapphire-950 hover:bg-sapphire-200"
                : callCount > 0
                ? "bg-sapphire-50 text-sapphire-950 hover:bg-sapphire-200"
                : "text-sapphire-300 hover:bg-sapphire-800 hover:text-sapphire-100"
            }`}
          >
            <AnimatePresence initial={false}>
              {inCall && (
                <motion.span
                  key="live-dot"
                  initial={{ opacity: 0, width: 0, marginRight: 0, scale: 0.5 }}
                  animate={{ opacity: 1, width: 8, marginRight: 6, scale: 1 }}
                  exit={{ opacity: 0, width: 0, marginRight: 0, scale: 0.5 }}
                  transition={fastEase}
                  className="h-2 rounded-full bg-emerald-500 shrink-0"
                />
              )}
            </AnimatePresence>
            <PhoneCall size={20} weight="bold" className="shrink-0" />
            <AnimatePresence initial={false}>
              {callCount > 0 && (
                <motion.span
                  key="call-count"
                  initial={{ opacity: 0, width: 0, marginLeft: 0 }}
                  animate={{ opacity: 1, width: "auto", marginLeft: 6 }}
                  exit={{ opacity: 0, width: 0, marginLeft: 0 }}
                  transition={fastEase}
                  className="tabular-nums font-medium overflow-hidden whitespace-nowrap"
                >
                  {callCount}
                </motion.span>
              )}
            </AnimatePresence>
          </motion.button>
        )}

        <AnimatePresence initial={false}>
          {!inCall && canShareScreen && onToggleScreenShare && (
            <motion.button
              key="header-screen-share"
              layout
              type="button"
              initial={{ opacity: 0, width: 0, scale: 0.8 }}
              animate={{ opacity: 1, width: 36, scale: 1 }}
              exit={{ opacity: 0, width: 0, scale: 0.8 }}
              transition={fastEase}
              onClick={onToggleScreenShare}
              disabled={
                status !== "connected" ||
                (Boolean(otherPresenterName) && !isPresentingScreen) ||
                isPresentingPdf
              }
              title={
                isPresentingScreen
                  ? "Stop sharing screen"
                  : isPresentingPdf
                  ? "Stop PDF presentation first"
                  : otherPresenterName
                  ? `${otherPresenterName} is sharing`
                  : "Share screen"
              }
              aria-label={isPresentingScreen ? "Stop sharing screen" : "Share screen"}
              className={`hidden sm:flex h-9 rounded-full items-center justify-center transition-colors duration-200 cursor-pointer disabled:opacity-45 disabled:cursor-default overflow-hidden shrink-0 ${
                isPresentingScreen
                  ? "bg-sapphire-50 text-sapphire-950 hover:bg-sapphire-200"
                  : "text-sapphire-300 hover:bg-sapphire-800 hover:text-sapphire-100"
              }`}
            >
              <Screencast size={22} weight="bold" className="shrink-0" />
            </motion.button>
          )}
        </AnimatePresence>

        <AnimatePresence initial={false}>
          {!inCall && onTogglePdfPresentation && (
            <motion.button
              key="header-pdf-present"
              layout
              type="button"
              initial={{ opacity: 0, width: 0, scale: 0.8 }}
              animate={{ opacity: 1, width: 36, scale: 1 }}
              exit={{ opacity: 0, width: 0, scale: 0.8 }}
              transition={fastEase}
              onClick={onTogglePdfPresentation}
              disabled={
                status !== "connected" ||
                (Boolean(otherPresenterName) && !isPresentingPdf) ||
                isPresentingScreen
              }
              title={
                isPresentingPdf
                  ? "Stop PDF presentation"
                  : isPresentingScreen
                  ? "Stop screen share first"
                  : otherPresenterName
                  ? `${otherPresenterName} is presenting`
                  : "Present PDF"
              }
              aria-label={isPresentingPdf ? "Stop PDF presentation" : "Present PDF"}
              className={`hidden sm:flex h-9 rounded-full items-center justify-center transition-colors duration-200 cursor-pointer disabled:opacity-45 disabled:cursor-default overflow-hidden shrink-0 ${
                isPresentingPdf
                  ? "bg-sapphire-50 text-sapphire-950 hover:bg-sapphire-200"
                  : "text-sapphire-300 hover:bg-sapphire-800 hover:text-sapphire-100"
              }`}
            >
              <FilePdf size={22} weight="bold" className="shrink-0" />
            </motion.button>
          )}
        </AnimatePresence>

        {/* Room Files */}
        {onToggleFiles && (
          <motion.button
            layout
            transition={snappySpring}
            type="button"
            onClick={onToggleFiles}
            className={`relative h-9 rounded-full text-sm flex items-center cursor-pointer transition-colors duration-200 shrink-0 ${
              filesHasMeta ? "px-3 gap-1.5" : "w-9 justify-center"
            } ${
              showFiles
                ? "bg-sapphire-50 text-sapphire-950 hover:bg-sapphire-200"
                : hasActiveDownload
                ? "bg-sapphire-50 text-sapphire-950 hover:bg-sapphire-200"
                : "text-sapphire-300 hover:bg-sapphire-800 hover:text-sapphire-100"
            }`}
            title="Toggle Room Files"
            aria-label="Toggle room files"
            aria-expanded={showFiles}
          >
            <FolderOpen size={22} weight="bold" />
            {availableFileCount > 0 && (
              <span className="tabular-nums font-medium">{availableFileCount}</span>
            )}
            {hasActiveDownload && (
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
            )}
          </motion.button>
        )}

        {(onToggleTheme || onOpenSettings) && (
          <div
            aria-hidden="true"
            className="hidden sm:block h-5 w-px bg-sapphire-700/70 mx-1 shrink-0"
          />
        )}

        {/* Preferences: Theme & Settings (Desktop) */}
        {onToggleTheme && (
          <motion.button
            type="button"
            onClick={onToggleTheme}
            title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            className="hidden sm:flex h-9 w-9 rounded-full text-sapphire-300 hover:bg-sapphire-800 hover:text-sapphire-100 items-center justify-center cursor-pointer transition-colors"
          >
            {theme === "dark" ? <Sun size={22} /> : <Moon size={22} />}
          </motion.button>
        )}

        {onOpenSettings && (
          <motion.button
            type="button"
            onClick={onOpenSettings}
            title="Settings"
            aria-label="Open settings"
            className="hidden sm:flex h-9 w-9 rounded-full text-sapphire-300 hover:bg-sapphire-800 hover:text-sapphire-100 items-center justify-center cursor-pointer transition-colors"
          >
            <GearSix size={22} />
          </motion.button>
        )}

        {onLeaveGuestRoom && (
          <>
            <div
              aria-hidden="true"
              className="hidden sm:block h-5 w-px bg-sapphire-700/70 mx-1 shrink-0"
            />
            <motion.button
              type="button"
              whileTap={{ scale: 0.94 }}
              onClick={onLeaveGuestRoom}
              title="Leave room"
              aria-label="Leave room"
              className="hidden sm:flex h-9 w-9 rounded-full text-sapphire-300 hover:bg-rose-500/15 hover:text-rose-600 dark:hover:text-rose-300 items-center justify-center cursor-pointer transition-colors"
            >
              <SignOut size={22} />
            </motion.button>
          </>
        )}

        {/* Mobile Overflow Menu (Theme, Settings, Leave) */}
        {hasOverflowActions && (
          <div ref={mobileMenuRef} className="relative sm:hidden">
            <motion.button
              type="button"
              whileTap={{ scale: 0.94 }}
              onClick={() => setMobileMenuOpen((v) => !v)}
              title="More options"
              aria-label="More options"
              aria-expanded={mobileMenuOpen}
              className={`h-9 w-9 rounded-full flex items-center justify-center cursor-pointer transition-colors ${
                mobileMenuOpen
                  ? "bg-sapphire-800 text-sapphire-100"
                  : "text-sapphire-300 hover:bg-sapphire-800 hover:text-sapphire-100"
              }`}
            >
              <DotsThreeVertical size={22} weight="bold" />
            </motion.button>

            <AnimatePresence>
              {mobileMenuOpen && (
                <motion.div
                  initial={{ opacity: 0, y: -6, scale: 0.95 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -6, scale: 0.95 }}
                  transition={snappySpring}
                  className="absolute right-0 top-full mt-2 z-50 w-44 rounded-xl border border-sapphire-700/80 bg-sapphire-900/95 backdrop-blur-xl shadow-2xl p-1.5 flex flex-col gap-0.5"
                >
                  {!isDm && (
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        onOpenInvite();
                      }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium text-sapphire-100 hover:bg-sapphire-800/80 transition-colors cursor-pointer text-left"
                    >
                      <UserPlus size={16} weight="bold" />
                      <span>Invite to room</span>
                    </button>
                  )}

                  {!inCall && onTogglePdfPresentation && (
                    <button
                      type="button"
                      disabled={
                        status !== "connected" ||
                        (Boolean(otherPresenterName) && !isPresentingPdf) ||
                        isPresentingScreen
                      }
                      onClick={() => {
                        setMobileMenuOpen(false);
                        onTogglePdfPresentation();
                      }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium text-sapphire-100 hover:bg-sapphire-800/80 transition-colors cursor-pointer text-left disabled:opacity-45"
                    >
                      <FilePdf size={16} weight="bold" className={isPresentingPdf ? "text-sapphire-50" : ""} />
                      <span>{isPresentingPdf ? "Stop PDF" : "Present PDF"}</span>
                    </button>
                  )}

                  {onToggleTheme && (
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        onToggleTheme();
                      }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium text-sapphire-100 hover:bg-sapphire-800/80 transition-colors cursor-pointer text-left"
                    >
                      {theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
                      <span>{theme === "dark" ? "Light mode" : "Dark mode"}</span>
                    </button>
                  )}

                  {onOpenSettings && (
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        onOpenSettings();
                      }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium text-sapphire-100 hover:bg-sapphire-800/80 transition-colors cursor-pointer text-left"
                    >
                      <GearSix size={16} />
                      <span>Settings</span>
                    </button>
                  )}

                  {onLeaveGuestRoom && (
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        onLeaveGuestRoom();
                      }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium text-rose-500 dark:text-rose-400 hover:bg-rose-500/15 transition-colors cursor-pointer text-left"
                    >
                      <SignOut size={16} />
                      <span>Leave room</span>
                    </button>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}
      </div>
      </LayoutGroup>
    </header>
  );
}
