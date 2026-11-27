import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  DotsThreeVertical,
  FilePdf,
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
import { snappySpring } from "../../lib/motion";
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

  return (
    <header className="h-14 shrink-0 px-3 sm:px-5 flex items-center justify-between gap-2 sm:grid sm:grid-cols-[1fr_auto_1fr] bg-sapphire-925/85 backdrop-blur-xl border-b border-sapphire-800/80">
      {/* Left: Ruff Logo (desktop/tablet) */}
      <div className="hidden sm:flex items-center gap-2 min-w-0 shrink-0 sm:justify-self-start">
        <RuffLogo className="h-5.5 w-auto" />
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
        <h2 className="font-semibold text-base tracking-[-0.02em] text-sapphire-50 truncate">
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
            className="hidden sm:flex h-7 w-7 rounded-lg bg-cobalt-500/15 hover:bg-cobalt-500/25 text-blue-600 dark:text-cobalt-300 items-center justify-center cursor-pointer transition-colors shrink-0"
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
            className={`h-9 px-2.5 rounded-lg text-sm flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-default ${
              inCall
                ? "bg-emerald-500/18 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/28 ring-1 ring-inset ring-emerald-500/35"
                : callCount > 0
                ? "bg-cobalt-500/15 text-cobalt-600 dark:text-cobalt-300 hover:bg-cobalt-500/25 ring-1 ring-inset ring-cobalt-500/30"
                : "text-sapphire-300 hover:bg-sapphire-800 hover:text-sapphire-100"
            }`}
          >
            {inCall ? (
              <PhoneDisconnect size={21} weight="bold" />
            ) : (
              <PhoneCall size={21} weight="bold" />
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
            className={`hidden sm:flex h-9 w-9 rounded-lg items-center justify-center transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-default ${
              isPresentingScreen
                ? "bg-rose-500/18 text-rose-600 dark:text-rose-400 hover:bg-rose-500/28 ring-1 ring-inset ring-rose-500/35"
                : "text-sapphire-300 hover:bg-sapphire-800 hover:text-sapphire-100"
            }`}
          >
            <Screencast size={22} weight="bold" />
          </motion.button>
        )}

        {onTogglePdfPresentation && (
          <motion.button
            type="button"
            whileTap={{ scale: 0.94 }}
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
            className={`hidden sm:flex h-9 w-9 rounded-lg items-center justify-center transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-default ${
              isPresentingPdf
                ? "bg-rose-500/18 text-rose-600 dark:text-rose-400 hover:bg-rose-500/28 ring-1 ring-inset ring-rose-500/35"
                : "text-sapphire-300 hover:bg-sapphire-800 hover:text-sapphire-100"
            }`}
          >
            <FilePdf size={22} weight="bold" />
          </motion.button>
        )}

        {(onToggleCall || (canShareScreen && onToggleScreenShare)) && (
          <div
            aria-hidden="true"
            className={`h-5 w-px bg-sapphire-700/70 mx-0.5 sm:mx-1 shrink-0 ${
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
            className={`relative h-9 px-2.5 rounded-lg text-sm flex items-center gap-1.5 cursor-pointer transition-colors ${
              showFiles
                ? "bg-cobalt-500/18 text-cobalt-600 dark:text-cobalt-300 hover:bg-cobalt-500/28 ring-1 ring-inset ring-cobalt-500/35"
                : hasActiveDownload
                ? "bg-blue-500/15 text-blue-600 dark:text-blue-300 hover:bg-blue-500/25 ring-1 ring-inset ring-blue-500/30"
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
              <span className="h-1.5 w-1.5 rounded-full bg-blue-500 dark:bg-blue-400 animate-pulse" />
            )}
          </motion.button>
        )}

        <motion.button
          type="button"
          whileTap={{ scale: 0.94 }}
          onClick={onToggleMembers}
          className={`h-9 px-2.5 rounded-lg text-sm flex items-center gap-1.5 cursor-pointer transition-colors ${
            showMembers
              ? "bg-cobalt-500/18 text-cobalt-600 dark:text-cobalt-300 hover:bg-cobalt-500/28 ring-1 ring-inset ring-cobalt-500/35"
              : "text-sapphire-300 hover:bg-sapphire-800 hover:text-sapphire-100"
          }`}
          title="Toggle Member List"
          aria-label="Toggle member list"
          aria-expanded={showMembers}
        >
          <UsersThree size={22} weight="bold" />
          <span className="tabular-nums font-medium">{onlineCount}</span>
        </motion.button>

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
            whileTap={{ scale: 0.94 }}
            onClick={onToggleTheme}
            title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            className="hidden sm:flex h-9 w-9 rounded-lg text-sapphire-300 hover:bg-sapphire-800 hover:text-sapphire-100 items-center justify-center cursor-pointer transition-colors"
          >
            {theme === "dark" ? <Sun size={22} /> : <Moon size={22} />}
          </motion.button>
        )}

        {onOpenSettings && (
          <motion.button
            type="button"
            whileTap={{ scale: 0.94 }}
            onClick={onOpenSettings}
            title="Settings"
            aria-label="Open settings"
            className="hidden sm:flex h-9 w-9 rounded-lg text-sapphire-300 hover:bg-sapphire-800 hover:text-sapphire-100 items-center justify-center cursor-pointer transition-colors"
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
              className="hidden sm:flex h-9 w-9 rounded-lg text-sapphire-300 hover:bg-rose-500/15 hover:text-rose-600 dark:hover:text-rose-300 items-center justify-center cursor-pointer transition-colors"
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
              className={`h-9 w-9 rounded-lg flex items-center justify-center cursor-pointer transition-colors ${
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
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium text-cobalt-300 hover:bg-sapphire-800/80 transition-colors cursor-pointer text-left"
                    >
                      <UserPlus size={16} weight="bold" />
                      <span>Invite to room</span>
                    </button>
                  )}

                  {onTogglePdfPresentation && (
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
                      <FilePdf size={16} weight="bold" className={isPresentingPdf ? "text-rose-400" : ""} />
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
    </header>
  );
}
