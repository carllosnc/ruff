import { useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import { toBlob, toPng } from "html-to-image";
import { Check, Copy, DownloadSimple, Hash, Image, X } from "@phosphor-icons/react";
import type { ChatMessage } from "../../../shared/types";
import { getAvatarUrl } from "../../lib/avatar";
import { FormattedText, stripFormatting } from "../../lib/formatText";
import { fastEase, snappySpring } from "../../lib/motion";

interface ExportImageModalProps {
  message: ChatMessage;
  roomName: string;
  onClose: () => void;
  onNotify: (text: string) => void;
}

const CARD_THEME = {
  tone: "dark" as const,
  canvasBg:
    "radial-gradient(circle at 20% 15%, rgba(37, 99, 235, 0.24), transparent 52%), linear-gradient(135deg, #050811 0%, #0b1222 55%, #070b14 100%)",
  cardBg: "rgba(15, 26, 48, 0.94)",
  cardBorder: "rgba(147, 197, 253, 0.14)",
  cardShadow: "0 24px 60px -15px rgba(5, 8, 17, 0.82)",
  textColor: "#e2e8f0",
  authorColor: "#f8fafc",
  mutedColor: "#94a3b8",
  avatarBg: "rgba(59, 130, 246, 0.2)",
  avatarText: "#dbeafe",
  avatarBorder: "rgba(96, 165, 250, 0.35)",
  quoteBg: "rgba(7, 11, 20, 0.55)",
  quoteBorder: "#3b82f6",
  chipBg: "rgba(7, 11, 20, 0.65)",
  chipBorder: "rgba(147, 197, 253, 0.14)",
  chipText: "#cbd5e1",
};

export function ExportImageModal({
  message,
  roomName,
  onClose,
  onNotify,
}: ExportImageModalProps) {
  const [showMeta, setShowMeta] = useState(true);
  const [showReactions, setShowReactions] = useState(message.reactions.length > 0);
  const [busy, setBusy] = useState<"copy" | "download" | null>(null);
  const [copied, setCopied] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const avatarSrc = getAvatarUrl(message.user_avatar, message.user_name);

  const exportRef = useRef<HTMLDivElement>(null);
  const theme = CARD_THEME;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const formattedDateTime = new Date(message.created_at).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

  const handleDownload = async () => {
    const node = exportRef.current;
    if (!node || busy) return;
    setBusy("download");
    try {
      await document.fonts.ready;
      const dataUrl = await toPng(node, { pixelRatio: 2, cacheBust: true });
      const link = document.createElement("a");
      const slug = roomName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
      link.download = `ruff-${slug || "quote"}-${Date.now()}.png`;
      link.href = dataUrl;
      link.click();
      onNotify("Image downloaded");
    } catch {
      onNotify("Could not export image");
    } finally {
      setBusy(null);
    }
  };

  const handleCopyImage = async () => {
    const node = exportRef.current;
    if (!node || busy) return;
    setBusy("copy");
    try {
      await document.fonts.ready;
      const blob = await toBlob(node, { pixelRatio: 2, cacheBust: true });
      if (!blob) throw new Error("Failed to render image");

      if (typeof ClipboardItem !== "undefined" && navigator.clipboard?.write) {
        await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
        setCopied(true);
        onNotify("Image copied to clipboard");
        window.setTimeout(() => setCopied(false), 2000);
      } else {
        onNotify("Clipboard image not supported — use Download PNG");
      }
    } catch {
      onNotify("Clipboard blocked — use Download PNG");
    } finally {
      setBusy(null);
    }
  };

  const initial = (message.user_name.trim()[0] ?? "?").toUpperCase();

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={fastEase}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-[3px] p-4"
    >
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label="Export message as image"
        initial={{ opacity: 0, scale: 0.94, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 8 }}
        transition={snappySpring}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-xl border border-sapphire-700/70 bg-sapphire-850 shadow-2xl overflow-hidden"
      >
        {/* Modal Header */}
        <div className="px-5 py-4 border-b border-sapphire-700/50 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <Image size={19} className="text-cobalt-300" />
            <h3 className="text-sm font-semibold tracking-[-0.01em] text-sapphire-50">
              Export Message Card
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-1 rounded-lg text-sapphire-300 hover:text-sapphire-50 hover:bg-sapphire-800 cursor-pointer transition-colors"
          >
            <X size={18} weight="bold" />
          </button>
        </div>

        {/* Live Preview Stage */}
        <div className="flex-1 overflow-y-auto p-5 bg-sapphire-950/70 flex items-center justify-center">
          <div
            ref={exportRef}
            style={{
              background: theme.canvasBg,
              fontFamily: "var(--font-sans)",
            }}
            className="w-full max-w-[560px] p-9 transition-all duration-300"
          >
            <div
              style={{
                background: theme.cardBg,
                border: `1px solid ${theme.cardBorder}`,
                boxShadow: theme.cardShadow,
              }}
              className="rounded-2xl px-7 py-6"
            >
              {/* Card Author + Meta Header */}
              <div className="flex items-center justify-between gap-3 mb-4">
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    style={{
                      background: theme.avatarBg,
                      color: theme.avatarText,
                      border: `1px solid ${theme.avatarBorder}`,
                    }}
                    className="h-9 w-9 rounded-full overflow-hidden flex items-center justify-center text-sm font-bold shrink-0"
                  >
                    {!avatarFailed ? (
                      <img
                        src={avatarSrc}
                        alt={message.user_name}
                        crossOrigin="anonymous"
                        referrerPolicy="no-referrer"
                        onError={() => setAvatarFailed(true)}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      initial
                    )}
                  </div>
                  <div className="min-w-0">
                    <p
                      style={{ color: theme.authorColor }}
                      className="text-[14px] font-semibold tracking-[-0.01em] leading-tight truncate"
                    >
                      {message.user_name}
                    </p>
                    {showMeta && (
                      <div
                        style={{ color: theme.mutedColor }}
                        className="mt-0.5 flex items-center gap-1.5 text-[11.5px] tabular-nums"
                      >
                        <span className="inline-flex items-center gap-0.5">
                          <Hash size={13} weight="bold" className="opacity-80" />
                          {roomName}
                        </span>
                        <span>•</span>
                        <span>{formattedDateTime}</span>
                        {message.updated_at && <span className="italic">(edited)</span>}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Optional Quoted Reply */}
              {message.reply_to && (
                <div
                  style={{
                    background: theme.quoteBg,
                    borderLeft: `2px solid ${theme.quoteBorder}`,
                  }}
                  className="rounded-r-lg px-3 py-2 mb-4"
                >
                  <p
                    style={{ color: theme.authorColor }}
                    className="text-[11.5px] font-semibold opacity-90 truncate"
                  >
                    {message.reply_to.user_name}
                  </p>
                  <p
                    style={{ color: theme.mutedColor }}
                    className="text-[12.5px] leading-snug truncate mt-0.5"
                  >
                    {stripFormatting(message.reply_to.content)}
                  </p>
                </div>
              )}

              {/* Featured Editorial Message Body */}
              <div
                style={{ color: theme.textColor }}
                className="text-[16px] leading-[1.64] tracking-[-0.008em] whitespace-pre-wrap [overflow-wrap:anywhere]"
              >
                <FormattedText text={message.content} tone={theme.tone} />
              </div>

              {/* Card Footer: Reactions + Ruff Signature */}
              <div
                style={{ borderColor: theme.cardBorder }}
                className="mt-5 pt-4 border-t flex items-center justify-between gap-3"
              >
                <div className="flex flex-wrap items-center gap-1.5 min-h-[22px]">
                  {showReactions &&
                    message.reactions.map((r) => (
                      <span
                        key={r.emoji}
                        style={{
                          background: theme.chipBg,
                          border: `1px solid ${theme.chipBorder}`,
                          color: theme.chipText,
                        }}
                        className="px-2 py-0.5 rounded-md text-xs inline-flex items-center gap-1 tabular-nums"
                      >
                        <span>{r.emoji}</span>
                        <span className="text-[11px] font-medium">
                          {r.userIds.length}
                        </span>
                      </span>
                    ))}
                </div>
                <span
                  style={{ color: theme.mutedColor }}
                  className="text-[12px] font-bold tracking-[-0.03em] opacity-75 shrink-0"
                >
                  Ruff
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Controls + Export Actions */}
        <div className="px-5 py-3.5 border-t border-sapphire-700/50 bg-sapphire-850 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2">
            {/* Toggles */}
            <button
              type="button"
              onClick={() => setShowMeta((v) => !v)}
              className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                showMeta
                  ? "bg-sapphire-800 text-sapphire-100"
                  : "text-sapphire-400 hover:text-sapphire-200"
              }`}
            >
              Room & Time
            </button>
            {message.reactions.length > 0 && (
              <button
                type="button"
                onClick={() => setShowReactions((v) => !v)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                  showReactions
                    ? "bg-sapphire-800 text-sapphire-100"
                    : "text-sapphire-400 hover:text-sapphire-200"
                }`}
              >
                Reactions
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <motion.button
              type="button"
              whileTap={{ scale: 0.96 }}
              disabled={busy !== null}
              onClick={handleCopyImage}
              className="px-3.5 py-2 rounded-lg bg-sapphire-800 hover:bg-sapphire-750 text-xs font-medium text-sapphire-100 flex items-center gap-1.5 disabled:opacity-50 cursor-pointer transition-colors"
            >
              {copied ? (
                <>
                  <Check size={16} weight="bold" className="text-emerald-400" />
                  Copied
                </>
              ) : (
                <>
                  <Copy size={16} />
                  {busy === "copy" ? "Copying..." : "Copy Image"}
                </>
              )}
            </motion.button>
            <motion.button
              type="button"
              whileTap={{ scale: 0.96 }}
              disabled={busy !== null}
              onClick={handleDownload}
              className="px-3.5 py-2 rounded-lg bg-cobalt-500 hover:bg-cobalt-400 text-xs font-semibold text-white flex items-center gap-1.5 disabled:opacity-50 cursor-pointer transition-colors"
            >
              <DownloadSimple size={17} weight="bold" />
              {busy === "download" ? "Exporting..." : "Download PNG"}
            </motion.button>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}
