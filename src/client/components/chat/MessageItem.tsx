import { memo, useMemo } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Check, DotsThree, PushPin, ShareFat } from "@phosphor-icons/react";
import type { ChatMessage } from "../../../shared/types";
import { FormattedText, stripFormatting } from "../../lib/formatText";
import { fastEase, gentleSpring, snappySpring } from "../../lib/motion";
import type { FileTransferState } from "../../hooks/useFileTransfer";
import type { RoomFileItem } from "../../lib/fileTransfer";
import { Avatar } from "../ui/Avatar";
import { EmbedCard } from "./EmbedCard";
import { FileTransferCard } from "./FileTransferCard";

const AUTHOR_COLORS = [
  "text-blue-700 dark:text-blue-400",
  "text-emerald-700 dark:text-emerald-400",
  "text-violet-700 dark:text-violet-400",
  "text-amber-700 dark:text-amber-400",
  "text-cyan-700 dark:text-cyan-400",
  "text-rose-700 dark:text-rose-400",
] as const;

const TIME_FORMATTER = new Intl.DateTimeFormat(undefined, {
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

function getAuthorColorClass(userId: string): string {
  let hash = 0;
  for (let i = 0; i < userId.length; i++) {
    hash = (hash * 31 + userId.charCodeAt(i)) | 0;
  }
  return AUTHOR_COLORS[Math.abs(hash) % AUTHOR_COLORS.length];
}

export interface AlbumImageItem {
  messageId: string;
  src: string;
}

interface AlbumGridProps {
  images: AlbumImageItem[];
  onOpenImage?: (messageId: string, src: string) => void;
}

function AlbumGrid({ images, onOpenImage }: AlbumGridProps) {
  const MAX_VISIBLE = 4;
  const visibleImages = images.slice(0, MAX_VISIBLE);
  const extraCount = images.length - visibleImages.length;
  const count = visibleImages.length;

  const getTileClass = (index: number) => {
    if (count === 2) return "aspect-[4/3]";
    if (count === 3) {
      return index === 0 ? "row-span-2 h-full min-h-[140px]" : "aspect-square";
    }
    return "aspect-square";
  };

  return (
    <div className="grid grid-cols-2 gap-1 rounded-xl overflow-hidden bg-black/90 ring-1 ring-black/10 dark:ring-white/10 w-64 sm:w-72 max-w-full">
      {visibleImages.map((img, index) => {
        const showOverflow = extraCount > 0 && index === MAX_VISIBLE - 1;
        return (
          <button
            key={img.messageId}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenImage?.(img.messageId, img.src);
            }}
            title={showOverflow ? `View all ${images.length} images` : "Click to enlarge"}
            className={`group/tile relative overflow-hidden bg-black cursor-zoom-in focus:outline-none focus-visible:ring-2 focus-visible:ring-cobalt-400 ${getTileClass(
              index
            )}`}
          >
            <img
              src={img.src}
              alt={`Album image ${index + 1}`}
              loading="lazy"
              decoding="async"
              className="w-full h-full object-cover transition-transform duration-200 group-hover/tile:scale-[1.03]"
            />
            {showOverflow && (
              <div className="absolute inset-0 bg-black/55 backdrop-blur-[1px] flex items-center justify-center transition-colors group-hover/tile:bg-black/45">
                <span className="text-xl font-bold tracking-tight text-white tabular-nums drop-shadow-sm">
                  +{extraCount}
                </span>
              </div>
            )}
          </button>
        );
      })}
    </div>
  );
}

interface MessageItemProps {
  message: ChatMessage;
  albumImages?: AlbumImageItem[];
  currentUserId: string;
  isFirstMessage: boolean;
  isFirstInGroup: boolean;
  isLastInGroup: boolean;
  enterDelay?: number;
  selectMode: boolean;
  isSelected: boolean;
  isHighlighted: boolean;
  compact?: boolean;
  splitView?: boolean;
  registerRef: (id: string, el: HTMLDivElement | null) => void;
  onToggleSelect: (id: string) => void;
  onOpenContextMenu: (messageId: string, x: number, y: number) => void;
  onJumpToMessage: (messageId: string) => void;
  onToggleReaction: (messageId: string, emoji: string, reacted: boolean) => void;
  onOpenImage?: (messageId: string, src: string) => void;
  fileTransfers?: Record<string, FileTransferState>;
  checkFileAvailable?: (fileId: string, senderId: string) => boolean;
  onDownloadFile?: (item: RoomFileItem) => void;
  onCancelFileTransfer?: (fileId: string) => void;
}

export const MessageItem = memo(function MessageItem({
  message,
  albumImages,
  currentUserId,
  isFirstMessage,
  isFirstInGroup,
  isLastInGroup,
  enterDelay = 0,
  selectMode,
  isSelected,
  isHighlighted,
  compact = false,
  splitView = false,
  registerRef,
  onToggleSelect,
  onOpenContextMenu,
  onJumpToMessage,
  onToggleReaction,
  onOpenImage,
  fileTransfers,
  checkFileAvailable,
  onDownloadFile,
  onCancelFileTransfer,
}: MessageItemProps) {
  const isOwn = message.user_id === currentUserId;

  const timeStr = useMemo(
    () => TIME_FORMATTER.format(message.created_at),
    [message.created_at]
  );

  const displayContent = useMemo(() => {
    if (!message.content || !message.embeds || message.embeds.length === 0) {
      return message.content;
    }
    let text = message.content;
    for (const embed of message.embeds) {
      if (embed.type !== "file" && embed.url) {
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

  const hasAlbum = Boolean(albumImages && albumImages.length > 1);

  const hasWideEmbed = Boolean(
    message.embeds?.some(
      (e) => e.type === "iframe" || e.type === "link" || e.type === "video"
    )
  );

  const getCardRadiusClass = () => {
    const outerRadius = isEmbedOnlyFollowUp && hasWideEmbed ? "rounded-[20px]" : "rounded-2xl";
    const padding = isEmbedOnlyFollowUp
      ? "p-2"
      : compact
      ? "px-3 py-1.5"
      : isFirstInGroup && isLastInGroup
      ? "px-3.5 py-2.5"
      : "px-3.5 py-2";

    if (isFirstInGroup && isLastInGroup) {
      return `${outerRadius} ${padding}`;
    }

    if (isOwn) {
      const corners = isFirstInGroup
        ? `${outerRadius} rounded-br-md`
        : isLastInGroup
        ? `${outerRadius} rounded-tr-md`
        : `${outerRadius} rounded-r-md`;
      return `${corners} ${padding}`;
    }

    const corners = isFirstInGroup
      ? `${outerRadius} rounded-bl-md`
      : isLastInGroup
      ? `${outerRadius} rounded-tl-md`
      : `${outerRadius} rounded-l-md`;
    return `${corners} ${padding}`;
  };

  const cardRadiusClass = getCardRadiusClass();
  const collapseTransition = {
    duration: 0.22,
    delay: 0.06,
    ease: [0.32, 0.72, 0, 1] as const,
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{
        opacity: 0,
        scale: 0.94,
        x: isOwn ? 18 : -18,
        height: 0,
        marginTop: 0,
        paddingTop: 0,
        paddingBottom: 0,
        overflow: "hidden",
        transition: {
          opacity: { duration: 0.16, ease: "easeOut" },
          scale: { duration: 0.18, ease: "easeOut" },
          x: { duration: 0.2, ease: [0.32, 0.72, 0, 1] },
          height: collapseTransition,
          marginTop: collapseTransition,
          paddingTop: collapseTransition,
          paddingBottom: collapseTransition,
        },
      }}
      transition={enterDelay > 0 ? { ...gentleSpring, delay: enterDelay } : gentleSpring}
      ref={(el) => registerRef(message.id, el)}
      role={selectMode ? "checkbox" : undefined}
      aria-checked={selectMode ? isSelected : undefined}
      tabIndex={selectMode ? 0 : undefined}
      onClick={
        selectMode
          ? (e) => {
              if (
                e.target instanceof Element &&
                e.target.closest("a, button, input, textarea, [role='button']")
              ) {
                return;
              }
              onToggleSelect(message.id);
            }
          : undefined
      }
      onKeyDown={
        selectMode
          ? (e) => {
              if (e.key === " " || e.key === "Enter") {
                e.preventDefault();
                onToggleSelect(message.id);
              }
            }
          : undefined
      }
      className={`group flex w-full items-start gap-2 ${
        isOwn ? "flex-row-reverse justify-start" : "flex-row justify-start"
      } ${
        selectMode
          ? `cursor-pointer px-1.5 -mx-1.5 py-0.5 rounded-xl transition-colors ${
              isSelected
                ? "bg-cobalt-500/10 dark:bg-cobalt-400/12"
                : "hover:bg-sapphire-800/20 dark:hover:bg-white/[0.04]"
            }`
          : ""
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
      {/* Selection Checkbox (shown for every message in select mode) */}
      <AnimatePresence initial={false}>
        {selectMode && (
          <motion.div
            initial={{ opacity: 0, width: 0 }}
            animate={{ opacity: 1, width: 28 }}
            exit={{ opacity: 0, width: 0 }}
            transition={fastEase}
            className="shrink-0 self-center flex items-center justify-center py-1"
          >
            <motion.div
              animate={{ scale: isSelected ? [1, 1.1, 1] : 1 }}
              transition={{ duration: 0.18, ease: "easeOut" }}
              className={`h-5 w-5 rounded-full border-[1.5px] flex items-center justify-center transition-colors ${
                isSelected
                  ? "bg-sapphire-50 border-sapphire-50 text-sapphire-950 shadow-xs"
                  : "border-sapphire-500/70 bg-transparent group-hover:border-sapphire-200"
              }`}
            >
              {isSelected && (
                <motion.span
                  initial={{ scale: 0.5, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ duration: 0.14, ease: "easeOut" }}
                  className="flex items-center justify-center"
                >
                  <Check size={12} weight="bold" />
                </motion.span>
              )}
            </motion.div>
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
        onContextMenu={(e) => {
          if (selectMode) return;
          e.preventDefault();
          onOpenContextMenu(message.id, e.clientX, e.clientY);
        }}
        className={`${
          hasWideEmbed
            ? splitView
              ? "w-full max-w-[92%]"
              : "w-full max-w-[85%] sm:max-w-[76%]"
            : splitView
            ? "max-w-[88%]"
            : "max-w-[84%] sm:max-w-[70%]"
        } min-w-0 transition-all duration-200 ${cardRadiusClass} ${
          isHighlighted
            ? "bg-cobalt-500/20 ring-1 ring-inset ring-cobalt-400/60"
            : isOwn
            ? "bg-gradient-to-r from-[#dbeafe] via-[#bfdbfe] to-[#bae6fd] dark:from-[#183d7a] dark:via-[#1b4992] dark:to-[#1d56ad]"
            : "bg-zinc-200/85 dark:bg-zinc-800"
        } ${
          isSelected ? "ring-2 ring-cobalt-500 dark:ring-cobalt-400 shadow-xs" : ""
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
                className={`text-[0.9375rem] font-semibold tracking-[-0.01em] leading-none ${
                  isOwn
                    ? "text-blue-950 dark:text-blue-200"
                    : getAuthorColorClass(message.user_id)
                }`}
              >
                {message.user_name}
              </span>
              {message.pinned_at && (
                <PushPin size={12} weight="bold" className="text-cobalt-300 self-center" />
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
              {isOwn && (!message.embeds || message.embeds.length === 0) && (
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
                  weight="bold"
                  className="inline-block ml-1.5 text-cobalt-300 align-middle"
                />
              )}
              {!isOwn && (!message.embeds || message.embeds.length === 0) && (
                <span className="inline-block ml-2 align-baseline text-[11px] font-mono tabular-nums text-slate-600/80 dark:text-slate-300/75 select-none leading-none">
                  {timeStr}
                </span>
              )}
            </div>
          )}

          {/* Link / Image / P2P File Embeds */}
          {(hasAlbum || (message.embeds && message.embeds.length > 0)) && (
            <div className={`flex flex-col gap-2 ${isEmbedOnlyFollowUp ? "" : "mt-2"}`}>
              {hasAlbum && albumImages && (
                <AlbumGrid images={albumImages} onOpenImage={onOpenImage} />
              )}
              {message.embeds?.map((embed) => {
                if (hasAlbum && embed.type === "image") {
                  return null;
                }
                return embed.type === "file" && embed.file ? (
                  <FileTransferCard
                    key={embed.file.id}
                    file={embed.file}
                    available={
                      checkFileAvailable
                        ? checkFileAvailable(embed.file.id, message.user_id)
                        : false
                    }
                    isOwn={isOwn}
                    transfer={fileTransfers?.[embed.file.id]}
                    onDownload={() =>
                      onDownloadFile?.({
                        file: embed.file!,
                        messageId: message.id,
                        senderId: message.user_id,
                        senderName: message.user_name,
                        createdAt: message.created_at,
                      })
                    }
                    onCancel={() => onCancelFileTransfer?.(embed.file!.id)}
                  />
                ) : (
                  <EmbedCard
                    key={embed.url}
                    embed={embed}
                    onOpenImage={
                      onOpenImage
                        ? (src) => onOpenImage(message.id, src)
                        : undefined
                    }
                  />
                );
              })}
            </div>
          )}

          {(!displayContent || (message.embeds && message.embeds.length > 0)) && (
            <div className={`flex mt-1.5 ${isOwn ? "justify-start" : "justify-end"}`}>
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
                          ? "bg-blue-500/20 hover:bg-blue-500/30 text-blue-900 dark:bg-blue-400/25 dark:hover:bg-blue-400/35 dark:text-blue-100"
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
          className="opacity-70 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100 p-1 rounded-md text-sapphire-300 hover:text-sapphire-50 hover:bg-sapphire-800 transition cursor-pointer shrink-0 self-center"
          title="Message options"
          aria-label="Message options"
        >
          <DotsThree size={20} weight="bold" />
        </motion.button>
      )}
    </motion.div>
  );
});
