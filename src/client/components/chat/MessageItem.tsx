import { memo } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Check, DotsThree, PushPin, ShareFat } from "@phosphor-icons/react";
import type { ChatMessage } from "../../../shared/types";
import { FormattedText, stripFormatting } from "../../lib/formatText";
import { gentleSpring, snappySpring } from "../../lib/motion";
import { Avatar } from "../ui/Avatar";
import { EmbedCard } from "./EmbedCard";

const AUTHOR_COLORS = [
  "text-blue-700 dark:text-blue-400",
  "text-emerald-700 dark:text-emerald-400",
  "text-violet-700 dark:text-violet-400",
  "text-amber-700 dark:text-amber-400",
  "text-cyan-700 dark:text-cyan-400",
  "text-rose-700 dark:text-rose-400",
] as const;

function getAuthorColorClass(userId: string): string {
  let hash = 0;
  for (let i = 0; i < userId.length; i++) {
    hash = (hash * 31 + userId.charCodeAt(i)) | 0;
  }
  return AUTHOR_COLORS[Math.abs(hash) % AUTHOR_COLORS.length];
}

interface MessageItemProps {
  message: ChatMessage;
  currentUserId: string;
  isFirstMessage: boolean;
  isFirstInGroup: boolean;
  isLastInGroup: boolean;
  enterDelay?: number;
  selectMode: boolean;
  isSelected: boolean;
  isHighlighted: boolean;
  registerRef: (id: string, el: HTMLDivElement | null) => void;
  onToggleSelect: (id: string) => void;
  onOpenContextMenu: (messageId: string, x: number, y: number) => void;
  onJumpToMessage: (messageId: string) => void;
  onToggleReaction: (messageId: string, emoji: string, reacted: boolean) => void;
}

export const MessageItem = memo(function MessageItem({
  message,
  currentUserId,
  isFirstMessage,
  isFirstInGroup,
  isLastInGroup,
  enterDelay = 0,
  selectMode,
  isSelected,
  isHighlighted,
  registerRef,
  onToggleSelect,
  onOpenContextMenu,
  onJumpToMessage,
  onToggleReaction,
}: MessageItemProps) {
  const isOwn = message.user_id === currentUserId;

  const timeStr = new Date(message.created_at).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

  const cardRadiusClass =
    isFirstInGroup && isLastInGroup
      ? "rounded-xl py-3.5"
      : isFirstInGroup
      ? "rounded-t-xl pt-3.5 pb-1.5"
      : isLastInGroup
      ? "rounded-b-xl pt-1.5 pb-3.5"
      : "py-1.5";

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.97, transition: { duration: 0.14 } }}
      transition={enterDelay > 0 ? { ...gentleSpring, delay: enterDelay } : gentleSpring}
      ref={(el) => registerRef(message.id, el)}
      onClick={selectMode ? () => onToggleSelect(message.id) : undefined}
      onContextMenu={(e) => {
        if (selectMode) return;
        e.preventDefault();
        onOpenContextMenu(message.id, e.clientX, e.clientY);
      }}
      className={`group flex items-start gap-3 px-4 transition-colors duration-200 ${cardRadiusClass} ${
        isFirstMessage ? "" : isFirstInGroup ? "mt-1.5" : "mt-0"
      } ${selectMode ? "cursor-pointer" : ""} ${
        isSelected
          ? "bg-cobalt-500/15 ring-1 ring-inset ring-cobalt-400/50"
          : isHighlighted
          ? "bg-cobalt-500/20 ring-1 ring-inset ring-cobalt-400/60"
          : isOwn
          ? "bg-gradient-to-r from-[#dbeafe] to-[#c7ddff] dark:from-[#1f396d] dark:to-[#172b54]"
          : "bg-sapphire-900 dark:bg-[#111c32]"
      }`}
    >
      {/* Selection Checkbox (shown once per card, spacer on subsequent rows) */}
      <AnimatePresence initial={false}>
        {selectMode && (
          <motion.div
            initial={{ opacity: 0, width: 0, scale: 0.6 }}
            animate={{ opacity: 1, width: 24, scale: 1 }}
            exit={{ opacity: 0, width: 0, scale: 0.6 }}
            transition={snappySpring}
            className="shrink-0 flex items-center justify-center pt-1.5 overflow-hidden"
          >
            {isFirstInGroup && (
              <motion.div
                animate={{ scale: isSelected ? [1, 1.15, 1] : 1 }}
                transition={{ duration: 0.2 }}
                className={`h-4.5 w-4.5 rounded-full border flex items-center justify-center transition-colors ${
                  isSelected
                    ? "bg-cobalt-500 border-cobalt-400 text-white"
                    : "border-sapphire-600 bg-sapphire-900/80"
                }`}
              >
                {isSelected && <Check size={12} weight="bold" />}
              </motion.div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Avatar / Hover Timestamp Gutter */}
      <div className="w-8 shrink-0 flex items-start justify-center pt-0.5">
        {isFirstInGroup ? (
          <Avatar
            name={message.user_name}
            src={message.user_avatar}
            title={message.user_name}
            variant={isOwn ? "own" : "guest"}
          />
        ) : (
          <span className="text-xs font-mono tabular-nums text-sapphire-300 opacity-0 group-hover:opacity-100 transition-opacity pt-0.5 select-none">
            {timeStr}
          </span>
        )}
      </div>

      {/* Flat Editorial Content Column (constrained to 65ch for comfortable reading) */}
      <div className="flex-1 min-w-0 flex items-start gap-2">
        <div className="w-full max-w-[65ch] min-w-0">
          {isFirstInGroup && (
            <div className="flex items-center gap-2 mb-1">
              <span
                className={`text-[0.9375rem] font-semibold tracking-[-0.01em] leading-none ${getAuthorColorClass(
                  message.user_id
                )}`}
              >
                {message.user_name}
              </span>
              {isOwn && (
                <span className="px-1.5 py-0.5 rounded bg-cobalt-500/12 dark:bg-cobalt-500/20 border border-cobalt-500/30 dark:border-cobalt-400/35 text-[10px] font-mono font-semibold uppercase tracking-wider text-cobalt-700 dark:text-cobalt-100 leading-none select-none">
                  you
                </span>
              )}
              <span className="text-xs font-mono tabular-nums text-sapphire-300 select-none">
                {timeStr}
              </span>
              {message.pinned_at && (
                <PushPin size={12} weight="fill" className="text-cobalt-300 self-center" />
              )}
            </div>
          )}

          {/* Forwarded label */}
          {message.forwarded_from && (
            <div className="flex items-center gap-1 text-xs text-slate-600 dark:text-cobalt-200/80 italic mb-1">
              <ShareFat size={13} className="shrink-0" />
              <span>Forwarded from {message.forwarded_from}</span>
            </div>
          )}

          {/* Quoted Reply Preview */}
          {message.reply_to && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onJumpToMessage(message.reply_to!.id);
              }}
              className="w-full text-left border border-slate-900/12 border-l-2 border-l-cobalt-600 bg-slate-900/[0.06] hover:bg-slate-900/[0.1] dark:border-sapphire-700/40 dark:border-l-cobalt-400 dark:bg-sapphire-950/60 dark:hover:bg-sapphire-950/85 rounded-r-md px-3 py-1.5 mb-1.5 transition-colors cursor-pointer"
            >
              <div className="text-xs font-semibold text-cobalt-700 dark:text-cobalt-200 leading-tight truncate">
                {message.reply_to.user_name}
              </div>
              <div className="text-sm text-slate-700 dark:text-sapphire-200 truncate max-w-[420px]">
                {stripFormatting(message.reply_to.content)}
              </div>
            </button>
          )}

          <div className="text-sm leading-[1.58] tracking-[-0.006em] text-sapphire-100 whitespace-pre-wrap [overflow-wrap:anywhere]">
            <FormattedText text={message.content} />
            {message.updated_at && (
              <span className="ml-1.5 text-xs font-mono italic text-sapphire-300 select-none">
                (edited)
              </span>
            )}
            {!isFirstInGroup && message.pinned_at && (
              <PushPin
                size={12}
                weight="fill"
                className="inline-block ml-1.5 text-cobalt-300 align-middle"
              />
            )}
          </div>

          {/* Link / Image Embeds */}
          {message.embeds && message.embeds.length > 0 && (
            <div className="flex flex-col gap-2 mt-2">
              {message.embeds.map((embed) => (
                <EmbedCard key={embed.url} embed={embed} />
              ))}
            </div>
          )}

          {/* Reactions */}
          {message.reactions.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
              <AnimatePresence initial={false}>
                {message.reactions.map((r) => {
                  const reacted = r.userIds.includes(currentUserId);
                  return (
                    <motion.button
                      type="button"
                      key={r.emoji}
                      initial={{ opacity: 0, scale: 0.8 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.8, transition: { duration: 0.12 } }}
                      transition={snappySpring}
                      whileHover={{ scale: 1.05 }}
                      whileTap={{ scale: 0.92 }}
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleReaction(message.id, r.emoji, reacted);
                      }}
                      className={`px-2 py-1 rounded-lg text-sm flex items-center gap-1.5 cursor-pointer transition-colors border ${
                        reacted
                          ? "bg-cobalt-600/18 hover:bg-cobalt-600/26 border-cobalt-600/40 text-cobalt-900 dark:bg-cobalt-500/25 dark:hover:bg-cobalt-500/35 dark:border-cobalt-400/30 dark:text-cobalt-100"
                          : "bg-slate-900/[0.07] hover:bg-slate-900/[0.12] border-slate-900/12 text-slate-800 dark:bg-sapphire-800/80 dark:hover:bg-sapphire-750 dark:border-transparent dark:text-sapphire-100"
                      }`}
                    >
                      <span className="text-[17px] leading-none">{r.emoji}</span>
                      <span className="text-[13px] font-semibold tabular-nums leading-none">
                        {r.userIds.length}
                      </span>
                    </motion.button>
                  );
                })}
              </AnimatePresence>
            </div>
          )}
        </div>

        {/* Hover action menu trigger */}
        {!selectMode && (
          <motion.button
            type="button"
            whileTap={{ scale: 0.88 }}
            onClick={(e) => {
              e.stopPropagation();
              const rect = e.currentTarget.getBoundingClientRect();
              onOpenContextMenu(message.id, rect.left, rect.top - 52);
            }}
            className="opacity-0 group-hover:opacity-100 p-1 rounded-md text-sapphire-300 hover:text-sapphire-50 hover:bg-sapphire-800 transition cursor-pointer shrink-0 self-start"
            title="Message options"
            aria-label="Message options"
          >
            <DotsThree size={20} weight="bold" />
          </motion.button>
        )}
      </div>
    </motion.div>
  );
});
