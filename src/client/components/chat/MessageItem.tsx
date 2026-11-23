import { memo, useMemo } from "react";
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
  compact?: boolean;
  registerRef: (id: string, el: HTMLDivElement | null) => void;
  onToggleSelect: (id: string) => void;
  onOpenContextMenu: (messageId: string, x: number, y: number) => void;
  onJumpToMessage: (messageId: string) => void;
  onToggleReaction: (messageId: string, emoji: string, reacted: boolean) => void;
  onOpenImage?: (messageId: string, src: string) => void;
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
  compact = false,
  registerRef,
  onToggleSelect,
  onOpenContextMenu,
  onJumpToMessage,
  onToggleReaction,
  onOpenImage,
}: MessageItemProps) {
  const isOwn = message.user_id === currentUserId;

  const timeStr = new Date(message.created_at).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

  const displayContent = useMemo(() => {
    if (!message.content || !message.embeds || message.embeds.length === 0) {
      return message.content;
    }
    let text = message.content;
    for (const embed of message.embeds) {
      if (embed.url) {
        text = text.split(embed.url).join("");
      }
    }
    return text.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  }, [message.content, message.embeds]);

  const isEmbedOnlyFollowUp =
    !isFirstInGroup &&
    !displayContent &&
    !message.reply_to &&
    !message.forwarded_from &&
    Boolean(message.embeds && message.embeds.length > 0);

  const hasWideEmbed = Boolean(
    message.embeds?.some(
      (e) => e.type === "iframe" || e.type === "link" || e.type === "video"
    )
  );

  const getCardRadiusClass = () => {
    const padding = isEmbedOnlyFollowUp
      ? "p-2"
      : compact
      ? "px-3 py-1.5"
      : isFirstInGroup && isLastInGroup
      ? "px-3.5 py-2.5"
      : "px-3.5 py-2";

    if (isFirstInGroup && isLastInGroup) {
      return `rounded-2xl ${padding}`;
    }

    if (isOwn) {
      const corners = isFirstInGroup
        ? "rounded-2xl rounded-br-md"
        : isLastInGroup
        ? "rounded-2xl rounded-tr-md"
        : "rounded-2xl rounded-r-md";
      return `${corners} ${padding}`;
    }

    const corners = isFirstInGroup
      ? "rounded-2xl rounded-bl-md"
      : isLastInGroup
      ? "rounded-2xl rounded-tl-md"
      : "rounded-2xl rounded-l-md";
    return `${corners} ${padding}`;
  };

  const cardRadiusClass = getCardRadiusClass();

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.97, transition: { duration: 0.14 } }}
      transition={enterDelay > 0 ? { ...gentleSpring, delay: enterDelay } : gentleSpring}
      ref={(el) => registerRef(message.id, el)}
      className={`group flex w-full items-start gap-2 ${
        isOwn ? "flex-row-reverse justify-start" : "flex-row justify-start"
      } ${
        isFirstMessage
          ? ""
          : isFirstInGroup
          ? compact
            ? "mt-1.5"
            : "mt-3"
          : "mt-0.5"
      }`}
    >
      {/* Selection Checkbox (outside bubble, shown once per group) */}
      <AnimatePresence initial={false}>
        {selectMode && (
          <motion.div
            initial={{ opacity: 0, width: 0, scale: 0.6 }}
            animate={{ opacity: 1, width: 24, scale: 1 }}
            exit={{ opacity: 0, width: 0, scale: 0.6 }}
            transition={snappySpring}
            onClick={() => onToggleSelect(message.id)}
            className="shrink-0 flex items-center justify-center pt-2 overflow-hidden cursor-pointer"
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

      {/* Avatar Gutter (outside bubble, aligned with group edge) */}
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

      {/* Colored Message Bubble (tightly wraps content) */}
      <div
        onClick={selectMode ? () => onToggleSelect(message.id) : undefined}
        onContextMenu={(e) => {
          if (selectMode) return;
          e.preventDefault();
          onOpenContextMenu(message.id, e.clientX, e.clientY);
        }}
        className={`${
          hasWideEmbed
            ? "w-full max-w-[85%] sm:max-w-[76%]"
            : "max-w-[78%] sm:max-w-[70%]"
        } min-w-0 transition-colors duration-200 ${cardRadiusClass} ${
          selectMode ? "cursor-pointer" : ""
        } ${
          isSelected
            ? "bg-cobalt-500/15 ring-1 ring-inset ring-cobalt-400/50"
            : isHighlighted
            ? "bg-cobalt-500/20 ring-1 ring-inset ring-cobalt-400/60"
            : isOwn
            ? "bg-gradient-to-r from-[#bfdbfe] via-[#99f6e4] to-[#a7f3d0] dark:from-[#183d7a] dark:via-[#145075] dark:to-[#106665]"
            : "bg-[#e2e8f0] dark:bg-[#111c32]"
        }`}
      >
        <div className="w-full max-w-[65ch] min-w-0">
          {isFirstInGroup && (
            <div
              className={`flex items-center gap-2 mb-1 ${
                isOwn ? "flex-row-reverse justify-start" : "flex-row"
              }`}
            >
              <span
                className={`text-[0.9375rem] font-semibold tracking-[-0.01em] leading-none ${getAuthorColorClass(
                  message.user_id
                )}`}
              >
                {message.user_name}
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

          {displayContent && (
            <div className="text-[0.9375rem] leading-[1.55] tracking-[-0.006em] text-sapphire-100 text-left whitespace-pre-wrap [overflow-wrap:anywhere]">
              {isOwn && (
                <span className="inline-block mr-2 align-baseline text-[11px] font-mono tabular-nums text-slate-600/80 dark:text-slate-300/75 select-none leading-none">
                  {timeStr}
                </span>
              )}
              <FormattedText text={displayContent} />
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
              {!isOwn && (
                <span className="inline-block ml-2 align-baseline text-[11px] font-mono tabular-nums text-slate-600/80 dark:text-slate-300/75 select-none leading-none">
                  {timeStr}
                </span>
              )}
            </div>
          )}

          {/* Link / Image Embeds */}
          {message.embeds && message.embeds.length > 0 && (
            <div className={`flex flex-col gap-2 ${isEmbedOnlyFollowUp ? "" : "mt-2"}`}>
              {message.embeds.map((embed) => (
                <EmbedCard
                  key={embed.url}
                  embed={embed}
                  onOpenImage={
                    onOpenImage
                      ? (src) => onOpenImage(message.id, src)
                      : undefined
                  }
                />
              ))}
            </div>
          )}

          {!displayContent && (
            <div className={`flex mt-1 ${isOwn ? "justify-start" : "justify-end"}`}>
              <span className="text-[11px] font-mono tabular-nums text-slate-600/80 dark:text-slate-300/75 select-none leading-none">
                {timeStr}
              </span>
            </div>
          )}

          {/* Reactions */}
          {message.reactions.length > 0 && (
            <div
              className={`flex flex-wrap items-center gap-1.5 mt-1.5 ${
                isOwn ? "justify-end" : "justify-start"
              }`}
            >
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
                      className={`px-2 py-1 rounded-lg text-sm flex items-center gap-1.5 cursor-pointer transition-colors ${
                        reacted
                          ? "bg-cobalt-600/25 hover:bg-cobalt-600/35 text-cobalt-950 dark:bg-cobalt-500/40 dark:hover:bg-cobalt-500/50 dark:text-white"
                          : "bg-white/85 hover:bg-white text-slate-900 dark:bg-white/[0.14] dark:hover:bg-white/[0.22] dark:text-slate-100"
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
      </div>

      {/* Hover action menu trigger (outside bubble on the inner side) */}
      {!selectMode && (
        <motion.button
          type="button"
          whileTap={{ scale: 0.88 }}
          onClick={(e) => {
            e.stopPropagation();
            const rect = e.currentTarget.getBoundingClientRect();
            onOpenContextMenu(message.id, rect.left, rect.top - 52);
          }}
          className="opacity-0 group-hover:opacity-100 p-1 rounded-md text-sapphire-300 hover:text-sapphire-50 hover:bg-sapphire-800 transition cursor-pointer shrink-0 self-center"
          title="Message options"
          aria-label="Message options"
        >
          <DotsThree size={20} weight="bold" />
        </motion.button>
      )}
    </motion.div>
  );
});
