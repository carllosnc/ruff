import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowBendUpLeft,
  CaretDown,
  CheckCircle,
  Copy,
  Image,
  PencilSimple,
  PushPin,
  PushPinSlash,
  ShareFat,
  Trash,
} from "@phosphor-icons/react";
import type { ChatMessage } from "../../shared/types";
import { fastEase, popSpring, snappySpring } from "../lib/motion";

const PRIMARY_EMOJIS = ["❤️", "👍", "👎", "🔥", "🥰", "👏"];
const EXTRA_EMOJIS = [
  "😂",
  "🎉",
  "😮",
  "😢",
  "🙏",
  "💯",
  "🚀",
  "👀",
  "🤔",
  "⚡",
  "✅",
  "🤯",
];

interface Props {
  message: ChatMessage;
  currentUserId: string;
  canEdit: boolean;
  canDelete: boolean;
  position: { x: number; y: number };
  onClose: () => void;
  onToggleReaction: (emoji: string, alreadyReacted: boolean) => void;
  onReply: () => void;
  onEdit: () => void;
  onPin: () => void;
  onCopy: () => void;
  onExportImage: () => void;
  onForward: () => void;
  onDelete: () => void;
  onSelect: () => void;
}

export function MessageContextMenu({
  message,
  currentUserId,
  canEdit,
  canDelete,
  position,
  onClose,
  onToggleReaction,
  onReply,
  onEdit,
  onPin,
  onCopy,
  onExportImage,
  onForward,
  onDelete,
  onSelect,
}: Props) {
  const menuRef = useRef<HTMLDivElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [coords, setCoords] = useState(position);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  useLayoutEffect(() => {
    const el = menuRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const pad = 12;
    let nextX = position.x;
    let nextY = position.y;

    if (nextX + rect.width > window.innerWidth - pad) {
      nextX = Math.max(pad, window.innerWidth - rect.width - pad);
    }
    if (nextY + rect.height > window.innerHeight - pad) {
      nextY = Math.max(pad, window.innerHeight - rect.height - pad);
    }
    if (nextX < pad) nextX = pad;
    if (nextY < pad) nextY = pad;

    setCoords({ x: nextX, y: nextY });
  }, [position]);

  const isPinned = Boolean(message.pinned_at);

  const hasReacted = (emoji: string) =>
    message.reactions.some(
      (r) => r.emoji === emoji && r.userIds.includes(currentUserId)
    );

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.12 }}
      className="fixed inset-0 z-50"
      onClick={onClose}
      onContextMenu={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <div
        ref={menuRef}
        style={{ left: coords.x, top: coords.y }}
        onClick={(e) => e.stopPropagation()}
        onContextMenu={(e) => e.stopPropagation()}
        className="fixed flex flex-col items-center select-none"
      >
        {/* Top Floating Quick-Reactions Pill (expands over the menu without shifting it) */}
        <div className="relative h-[46px] w-[272px] flex justify-center z-20">
          <motion.div
            layout
            initial={{ opacity: 0, scale: 0.86, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9, y: 4 }}
            transition={snappySpring}
            className={`absolute top-0 bg-sapphire-850/95 backdrop-blur-xl border border-sapphire-700/80 shadow-2xl overflow-hidden ${
              expanded ? "rounded-2xl p-2.5" : "rounded-full px-2.5 py-1.5"
            }`}
          >
            <div className="flex items-center justify-center gap-1">
              {PRIMARY_EMOJIS.map((emoji, idx) => {
                const reacted = hasReacted(emoji);
                return (
                  <motion.button
                    key={emoji}
                    type="button"
                    initial={{ opacity: 0, scale: 0.5, y: 4 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    transition={{ ...popSpring, delay: idx * 0.022 }}
                    whileTap={{ scale: 0.92 }}
                    onClick={() => {
                      onToggleReaction(emoji, reacted);
                      onClose();
                    }}
                    className={`h-8 w-8 rounded-full flex items-center justify-center text-lg transition-colors cursor-pointer ${
                      reacted
                        ? "bg-cobalt-500/25 ring-1 ring-inset ring-cobalt-400/70"
                        : "hover:bg-sapphire-800/80"
                    }`}
                    title={`React with ${emoji}`}
                  >
                    {emoji}
                  </motion.button>
                );
              })}
              <motion.button
                type="button"
                whileTap={{ scale: 0.9 }}
                onClick={() => setExpanded((v) => !v)}
                className="h-7 w-7 ml-0.5 rounded-full bg-sapphire-800/80 hover:bg-sapphire-750 text-sapphire-200 flex items-center justify-center transition-colors cursor-pointer"
                title={expanded ? "Fewer reactions" : "More reactions"}
              >
                <motion.span
                  animate={{ rotate: expanded ? 180 : 0 }}
                  transition={fastEase}
                  className="flex items-center justify-center"
                >
                  <CaretDown size={16} weight="bold" />
                </motion.span>
              </motion.button>
            </div>

            <AnimatePresence initial={false}>
              {expanded && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={fastEase}
                  className="overflow-hidden"
                >
                  <div className="grid grid-cols-6 justify-items-center gap-1.5 mt-2 pt-2 px-1 pb-1.5 border-t border-white/10">
                    {EXTRA_EMOJIS.map((emoji, idx) => {
                      const reacted = hasReacted(emoji);
                      return (
                        <motion.button
                          key={emoji}
                          type="button"
                          initial={{ opacity: 0, scale: 0.6 }}
                          animate={{ opacity: 1, scale: 1 }}
                          transition={{ ...popSpring, delay: idx * 0.012 }}
                          whileTap={{ scale: 0.92 }}
                          onClick={() => {
                            onToggleReaction(emoji, reacted);
                            onClose();
                          }}
                          className={`h-8 w-8 rounded-full flex items-center justify-center text-lg transition-colors cursor-pointer ${
                            reacted
                              ? "bg-cobalt-500/25 ring-1 ring-inset ring-cobalt-400/70"
                              : "hover:bg-sapphire-800/80"
                          }`}
                        >
                          {emoji}
                        </motion.button>
                      );
                    })}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        </div>

        {/* Action Menu Card */}
        <motion.div
          initial={{ opacity: 0, scale: 0.92, y: -6 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.94, y: -4 }}
          transition={{ ...snappySpring, delay: 0.025 }}
          style={{ transformOrigin: "top center" }}
          className="relative z-10 mt-1.5 w-48 rounded-xl bg-sapphire-850/95 backdrop-blur-xl border border-sapphire-700/80 shadow-2xl py-1.5 text-[13px] text-sapphire-100"
        >
          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            onClick={() => {
              onReply();
              onClose();
            }}
            className="w-full px-3.5 py-2 flex items-center gap-3 hover:bg-sapphire-800/80 transition-colors cursor-pointer text-left"
          >
            <ArrowBendUpLeft size={18} className="text-sapphire-200" />
            <span>Reply</span>
          </motion.button>

          {canEdit && (
            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              onClick={() => {
                onEdit();
                onClose();
              }}
              className="w-full px-3.5 py-2 flex items-center gap-3 hover:bg-sapphire-800/80 transition-colors cursor-pointer text-left"
            >
              <PencilSimple size={18} className="text-sapphire-200" />
              <span>Edit</span>
            </motion.button>
          )}

          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            onClick={() => {
              onPin();
              onClose();
            }}
            className="w-full px-3.5 py-2 flex items-center gap-3 hover:bg-sapphire-800/80 transition-colors cursor-pointer text-left"
          >
            {isPinned ? (
              <>
                <PushPinSlash size={18} className="text-sapphire-200" />
                <span>Unpin</span>
              </>
            ) : (
              <>
                <PushPin size={18} className="text-sapphire-200" />
                <span>Pin</span>
              </>
            )}
          </motion.button>

          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            onClick={() => {
              onCopy();
              onClose();
            }}
            className="w-full px-3.5 py-2 flex items-center gap-3 hover:bg-sapphire-800/80 transition-colors cursor-pointer text-left"
          >
            <Copy size={18} className="text-sapphire-200" />
            <span>Copy Text</span>
          </motion.button>

          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            onClick={() => {
              onExportImage();
              onClose();
            }}
            className="w-full px-3.5 py-2 flex items-center gap-3 hover:bg-sapphire-800/80 transition-colors cursor-pointer text-left"
          >
            <Image size={18} className="text-sapphire-200" />
            <span>Export Image</span>
          </motion.button>

          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            onClick={() => {
              onForward();
              onClose();
            }}
            className="w-full px-3.5 py-2 flex items-center gap-3 hover:bg-sapphire-800/80 transition-colors cursor-pointer text-left"
          >
            <ShareFat size={18} className="text-sapphire-200" />
            <span>Forward</span>
          </motion.button>

          {canDelete && (
            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              onClick={() => {
                onDelete();
                onClose();
              }}
              className="w-full px-3.5 py-2 flex items-center gap-3 hover:bg-rose-500/15 text-rose-600 dark:text-rose-400 transition-colors cursor-pointer text-left"
            >
              <Trash size={18} className="text-rose-600 dark:text-rose-400" />
              <span>Delete</span>
            </motion.button>
          )}

          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            onClick={() => {
              onSelect();
              onClose();
            }}
            className="w-full px-3.5 py-2 flex items-center gap-3 hover:bg-sapphire-800/80 transition-colors cursor-pointer text-left"
          >
            <CheckCircle size={18} className="text-sapphire-200" />
            <span>Select</span>
          </motion.button>
        </motion.div>
      </div>
    </motion.div>
  );
}
