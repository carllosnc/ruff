import { memo } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Check, Checks, DotsThree, PushPin, ShareFat } from "@phosphor-icons/react";
import type { ChatMessage } from "../../../shared/types";
import { FormattedText, stripFormatting } from "../../lib/formatText";
import { gentleSpring, popSpring, snappySpring } from "../../lib/motion";
import { Avatar } from "../ui/Avatar";

interface MessageItemProps {
  message: ChatMessage;
  currentUserId: string;
  isFirstMessage: boolean;
  isFirstInGroup: boolean;
  isLastInGroup: boolean;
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

  const cardStyle = isOwn
    ? "bg-[#1a2c47] text-[#d4dfee]"
    : "bg-[#283850] text-[#d8e2f0]";

  const cardRadius =
    isFirstInGroup && isLastInGroup
      ? "rounded-lg"
      : isFirstInGroup
      ? "rounded-lg rounded-bl-[4px]"
      : isLastInGroup
      ? "rounded-lg rounded-tl-[4px]"
      : "rounded-md rounded-l-[4px]";

  return (
    <motion.div
      initial={{ opacity: 0, y: 10, scale: 0.985 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, scale: 0.95, transition: { duration: 0.14 } }}
      transition={gentleSpring}
      ref={(el) => registerRef(message.id, el)}
      onClick={selectMode ? () => onToggleSelect(message.id) : undefined}
      className={`group flex items-start gap-2.5 rounded-lg px-1.5 -mx-1.5 py-0.5 transition-colors duration-300 ${
        isFirstMessage ? "" : isFirstInGroup ? "mt-3" : "mt-0.5"
      } ${selectMode ? "cursor-pointer hover:bg-white/[0.03]" : ""} ${
        isSelected ? "bg-indigo-500/15" : ""
      } ${isHighlighted ? "bg-indigo-500/25" : ""}`}
    >
      {/* Selection Checkbox */}
      <AnimatePresence initial={false}>
        {selectMode && (
          <motion.div
            initial={{ opacity: 0, width: 0, scale: 0.6 }}
            animate={{ opacity: 1, width: 24, scale: 1 }}
            exit={{ opacity: 0, width: 0, scale: 0.6 }}
            transition={snappySpring}
            className="shrink-0 flex items-center justify-center pt-2 overflow-hidden"
          >
            <motion.div
              animate={{ scale: isSelected ? [1, 1.15, 1] : 1 }}
              transition={{ duration: 0.2 }}
              className={`h-4.5 w-4.5 rounded-full border flex items-center justify-center transition-colors ${
                isSelected
                  ? "bg-indigo-500 border-indigo-400 text-white"
                  : "border-slate-600 bg-slate-900/60"
              }`}
            >
              {isSelected && <Check size={12} weight="bold" />}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Avatar column */}
      <div className="w-8 shrink-0 flex items-start justify-center pt-0.5">
        {isFirstInGroup && (
          <Avatar
            name={message.user_name}
            src={message.user_avatar}
            title={message.user_name}
            variant={isOwn ? "own" : "guest"}
          />
        )}
      </div>

      {/* Card + Reactions + Hover Menu Trigger */}
      <div className="flex flex-col items-start max-w-[min(75%,65ch)] min-w-0">
        <div className="flex items-center gap-1.5 max-w-full min-w-0">
          <div
            onContextMenu={(e) => {
              if (selectMode) return;
              e.preventDefault();
              onOpenContextMenu(message.id, e.clientX, e.clientY);
            }}
            className={`relative min-w-0 max-w-full px-3.5 py-2.5 text-[14.5px] leading-[1.48] tracking-[-0.006em] shadow-xs [overflow-wrap:anywhere] transition-colors ${cardStyle} ${cardRadius}`}
          >
            {isFirstInGroup && (
              <div className="flex items-center gap-2 mb-1">
                <span
                  className={`text-[12px] font-semibold tracking-[-0.01em] leading-none ${
                    isOwn ? "text-indigo-300" : "text-sky-400/90"
                  }`}
                >
                  {message.user_name}
                </span>
              </div>
            )}

            {/* Forwarded label */}
            {message.forwarded_from && (
              <div className="flex items-center gap-1 text-[11px] text-indigo-300/80 italic mb-1">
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
                className="w-full text-left border-l-2 border-indigo-400/80 bg-black/20 hover:bg-black/30 rounded-r px-2.5 py-1 mb-1.5 transition-colors cursor-pointer"
              >
                <div className="text-[11px] font-semibold text-indigo-300 leading-tight truncate">
                  {message.reply_to.user_name}
                </div>
                <div className="text-xs text-slate-300/85 truncate max-w-[340px]">
                  {stripFormatting(message.reply_to.content)}
                </div>
              </button>
            )}

            <div className="whitespace-pre-wrap [overflow-wrap:anywhere]">
              <span>
                <FormattedText text={message.content} />
              </span>
              <span
                className={`float-right ml-3 mt-1.5 inline-flex items-center gap-1 text-[11px] leading-none tabular-nums select-none ${
                  isOwn ? "text-indigo-200/70" : "text-slate-300/75"
                }`}
              >
                {message.pinned_at && (
                  <PushPin size={12} weight="fill" className="text-indigo-300/90" />
                )}
                {message.updated_at && (
                  <span className="italic opacity-80">edited</span>
                )}
                <span>{timeStr}</span>
                {isOwn && <Checks size={15} weight="bold" className="text-indigo-400" />}
              </span>
            </div>

            {/* Reactions inside the card */}
            {message.reactions.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 mt-2 pt-1.5 border-t border-white/5">
                <AnimatePresence initial={false}>
                  {message.reactions.map((r) => {
                    const reacted = r.userIds.includes(currentUserId);
                    return (
                      <motion.button
                        type="button"
                        layout
                        key={r.emoji}
                        initial={{ opacity: 0, scale: 0.6 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.6 }}
                        transition={popSpring}
                        whileHover={{ scale: 1.07 }}
                        whileTap={{ scale: 0.9 }}
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleReaction(message.id, r.emoji, reacted);
                        }}
                        className={`px-2 py-0.5 rounded text-xs flex items-center gap-1 cursor-pointer transition-colors ${
                          reacted
                            ? "bg-indigo-500/25 border border-indigo-400/40 text-indigo-200"
                            : "bg-black/20 hover:bg-black/35 border border-white/10 text-slate-300"
                        }`}
                      >
                        <span>{r.emoji}</span>
                        <span className="text-[11px] font-medium tabular-nums">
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
              className="opacity-0 group-hover:opacity-100 p-1.5 rounded-md text-slate-500 hover:text-slate-200 hover:bg-slate-800/80 transition cursor-pointer shrink-0"
              title="Message options"
              aria-label="Message options"
            >
              <DotsThree size={20} weight="bold" />
            </motion.button>
          )}
        </div>
      </div>
    </motion.div>
  );
});
