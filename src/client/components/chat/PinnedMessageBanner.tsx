import { AnimatePresence, motion } from "motion/react";
import { PushPin, X } from "@phosphor-icons/react";
import type { ChatMessage } from "../../../shared/types";
import { stripFormatting } from "../../lib/formatText";
import { fastEase } from "../../lib/motion";

interface PinnedMessageBannerProps {
  pinnedMessages: ChatMessage[];
  pinnedIndex: number;
  onSelectPinned: (messageId: string) => void;
  onUnpin: (messageId: string) => void;
}

export function PinnedMessageBanner({
  pinnedMessages,
  pinnedIndex,
  onSelectPinned,
  onUnpin,
}: PinnedMessageBannerProps) {
  const activePinned =
    pinnedMessages.length > 0
      ? pinnedMessages[pinnedIndex % pinnedMessages.length]
      : null;

  return (
    <AnimatePresence initial={false}>
      {activePinned && (
        <motion.div
          key="pinned-banner"
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: "auto" }}
          exit={{ opacity: 0, height: 0 }}
          transition={fastEase}
          className="shrink-0 overflow-hidden border-b border-sapphire-700/50 bg-sapphire-900/70 backdrop-blur-xl"
        >
          <div className="px-3 sm:px-5 py-2 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => onSelectPinned(activePinned.id)}
              className="flex items-center gap-2.5 min-w-0 flex-1 text-left group cursor-pointer"
            >
              <div className="w-0.5 h-7 rounded-full bg-sapphire-300 shrink-0" />
              <PushPin size={16} weight="bold" className="text-sapphire-200 shrink-0" />
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={activePinned.id}
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={fastEase}
                  className="min-w-0 flex-1"
                >
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-sapphire-100 leading-tight">
                    <span>
                      Pinned Message
                      {pinnedMessages.length > 1
                        ? ` #${(pinnedIndex % pinnedMessages.length) + 1} of ${pinnedMessages.length}`
                        : ""}
                    </span>
                    <span className="text-sapphire-500 font-normal">•</span>
                    <span className="text-sapphire-200 font-medium truncate">
                      {activePinned.user_name}
                    </span>
                  </div>
                  <p className="text-xs text-sapphire-300 truncate group-hover:text-sapphire-100 transition-colors">
                    {stripFormatting(activePinned.content)}
                  </p>
                </motion.div>
              </AnimatePresence>
            </button>
            <motion.button
              type="button"
              onClick={() => onUnpin(activePinned.id)}
              className="h-7 w-7 rounded-full text-sapphire-400 hover:text-sapphire-100 hover:bg-sapphire-800 flex items-center justify-center transition cursor-pointer shrink-0"
              title="Unpin message"
              aria-label="Unpin message"
            >
              <X size={16} weight="bold" />
            </motion.button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
