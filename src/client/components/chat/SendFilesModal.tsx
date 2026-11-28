import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  File,
  FileArchive,
  FileAudio,
  FileCode,
  FileImage,
  FilePdf,
  FileVideo,
  Plus,
  Smiley,
  SpinnerGap,
  X,
} from "@phosphor-icons/react";
import { MAX_FILES_PER_MESSAGE } from "../../../shared/p2pFile";
import { formatFileSize } from "../../lib/fileTransfer";
import { fastEase, snappySpring } from "../../lib/motion";
import { EmojiPickerPopover } from "./EmojiPickerPopover";

interface SendFilesModalProps {
  files: File[];
  initialCaption?: string;
  onAddFiles: (files: File[]) => void;
  onRemoveFile: (index: number) => void;
  onClose: () => void;
  onSend: (caption: string, sendAsDocuments: boolean) => Promise<void> | void;
}

interface PreviewEntry {
  key: string;
  file: File;
  isImage: boolean;
  objectUrl: string | null;
}

function getFileIcon(mimeType: string, name: string) {
  const lower = name.toLowerCase();
  if (mimeType.startsWith("image/")) {
    return <FileImage size={28} weight="bold" className="text-blue-500 dark:text-blue-400 shrink-0" />;
  }
  if (mimeType.startsWith("video/")) {
    return <FileVideo size={28} weight="bold" className="text-violet-500 dark:text-violet-400 shrink-0" />;
  }
  if (mimeType.startsWith("audio/")) {
    return <FileAudio size={28} weight="bold" className="text-emerald-600 dark:text-emerald-400 shrink-0" />;
  }
  if (mimeType === "application/pdf" || lower.endsWith(".pdf")) {
    return <FilePdf size={28} weight="bold" className="text-red-600 dark:text-red-400 shrink-0" />;
  }
  if (
    mimeType.includes("zip") ||
    mimeType.includes("tar") ||
    mimeType.includes("compressed") ||
    /\.(zip|rar|7z|tar|gz|bz2)$/i.test(lower)
  ) {
    return <FileArchive size={28} weight="bold" className="text-amber-600 dark:text-amber-400 shrink-0" />;
  }
  if (
    mimeType.startsWith("text/") ||
    mimeType.includes("json") ||
    mimeType.includes("javascript") ||
    mimeType.includes("typescript") ||
    /\.(ts|tsx|js|jsx|py|rs|go|md|json|css|html|yml|yaml|sql|sh)$/i.test(lower)
  ) {
    return <FileCode size={28} weight="bold" className="text-cyan-600 dark:text-cyan-400 shrink-0" />;
  }
  return <File size={28} weight="bold" className="text-sapphire-300 shrink-0" />;
}

export function SendFilesModal({
  files,
  initialCaption = "",
  onAddFiles,
  onRemoveFile,
  onClose,
  onSend,
}: SendFilesModalProps) {
  const isOpen = files.length > 0;
  const [caption, setCaption] = useState(initialCaption);
  const [sendAsDocuments, setSendAsDocuments] = useState(false);
  const [sending, setSending] = useState(false);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const captionInputRef = useRef<HTMLTextAreaElement | null>(null);
  const emojiButtonRef = useRef<HTMLButtonElement | null>(null);
  const wasOpenRef = useRef(false);
  const previewCacheRef = useRef<
    Map<File, { key: string; isImage: boolean; objectUrl: string | null }>
  >(new Map());
  const nextKeyIdRef = useRef(0);

  // Sync initial caption & reset options only when modal transitions from closed -> open
  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      setCaption(initialCaption);
      setSendAsDocuments(false);
      setSending(false);
      setShowEmojiPicker(false);
      window.setTimeout(() => {
        captionInputRef.current?.focus();
      }, 40);
    }
    wasOpenRef.current = isOpen;
  }, [isOpen, initialCaption]);

  // Reuse stable keys & object URLs per File instance to avoid flicker on removal
  const previews = useMemo<PreviewEntry[]>(() => {
    const cache = previewCacheRef.current;
    const activeFiles = new Set(files);

    for (const [cachedFile, cachedEntry] of cache.entries()) {
      if (!activeFiles.has(cachedFile)) {
        if (cachedEntry.objectUrl) {
          URL.revokeObjectURL(cachedEntry.objectUrl);
        }
        cache.delete(cachedFile);
      }
    }

    return files.map((file) => {
      let cached = cache.get(file);
      if (!cached) {
        const isImage = file.type.startsWith("image/");
        nextKeyIdRef.current += 1;
        cached = {
          key: `preview-${nextKeyIdRef.current}`,
          isImage,
          objectUrl: isImage ? URL.createObjectURL(file) : null,
        };
        cache.set(file, cached);
      }
      return {
        key: cached.key,
        file,
        isImage: cached.isImage,
        objectUrl: cached.objectUrl,
      };
    });
  }, [files]);

  useEffect(() => {
    const cache = previewCacheRef.current;
    return () => {
      for (const entry of cache.values()) {
        if (entry.objectUrl) {
          URL.revokeObjectURL(entry.objectUrl);
        }
      }
      cache.clear();
    };
  }, []);

  const imageCount = useMemo(
    () => previews.filter((p) => p.isImage).length,
    [previews]
  );
  const hasImages = imageCount > 0;
  const allImages = hasImages && imageCount === previews.length;

  const titleText = useMemo(() => {
    const count = files.length;
    if (allImages) {
      return `${count} ${count === 1 ? "image" : "images"} selected`;
    }
    if (!hasImages) {
      return `${count} ${count === 1 ? "file" : "files"} selected`;
    }
    return `${count} items selected`;
  }, [files.length, allImages, hasImages]);

  const handleConfirmSend = useCallback(async () => {
    if (sending || files.length === 0) return;
    setSending(true);
    setShowEmojiPicker(false);
    try {
      await onSend(caption.trim(), sendAsDocuments);
    } finally {
      setSending(false);
    }
  }, [sending, files.length, onSend, caption, sendAsDocuments]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape" && !sending) {
        if (showEmojiPicker) {
          setShowEmojiPicker(false);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, sending, showEmojiPicker, onClose]);

  const handleCaptionKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void handleConfirmSend();
    }
  };

  const insertEmoji = (emoji: string) => {
    const el = captionInputRef.current;
    const start = el?.selectionStart ?? caption.length;
    const end = el?.selectionEnd ?? caption.length;
    const next = caption.slice(0, start) + emoji + caption.slice(end);
    setCaption(next);
    window.setTimeout(() => {
      if (el) {
        el.focus();
        const caret = start + emoji.length;
        el.setSelectionRange(caret, caret);
      }
    }, 0);
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="send-files-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={fastEase}
          onClick={() => {
            if (!sending) onClose();
          }}
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/45 dark:bg-black/65 backdrop-blur-sm"
        >
          <motion.div
            key="send-files-dialog"
            role="dialog"
            aria-modal="true"
            aria-label={titleText}
            layout
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{
              ...snappySpring,
              layout: { duration: 0.22, ease: [0.2, 0, 0, 1] },
            }}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-[420px] max-h-[86dvh] rounded-2xl border border-zinc-200 dark:border-sapphire-700/80 bg-sapphire-900 shadow-2xl flex flex-col overflow-hidden"
          >
            <input
              ref={fileInputRef}
              type="file"
              multiple
              className="hidden"
              onChange={(e) => {
                const picked = e.target.files ? Array.from(e.target.files) : [];
                if (picked.length > 0) onAddFiles(picked);
                e.target.value = "";
              }}
            />

            {/* Header */}
            <motion.div
              layout="position"
              className="flex items-center justify-between gap-3 px-4 pt-3.5 pb-2.5 shrink-0"
            >
              <h2 className="text-[15px] font-semibold text-sapphire-50 tracking-tight truncate">
                {titleText}
              </h2>
              <button
                type="button"
                disabled={sending}
                onClick={onClose}
                aria-label="Close"
                className="h-7 w-7 rounded-full flex items-center justify-center text-sapphire-300 hover:text-sapphire-50 hover:bg-sapphire-800/80 transition-colors cursor-pointer disabled:opacity-45"
              >
                <X size={16} weight="bold" />
              </button>
            </motion.div>

            {/* Scrollable Preview Area */}
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain border-y border-zinc-200 dark:border-sapphire-800 px-4 py-3 space-y-2.5">
              <AnimatePresence initial={false} mode="popLayout">
                {previews.map((entry, idx) => {
                  const showAsImage = entry.isImage && !sendAsDocuments && entry.objectUrl;
                  if (showAsImage && entry.objectUrl) {
                    return (
                      <motion.div
                        key={entry.key}
                        layout="position"
                        initial={{ opacity: 0, scale: 0.96 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{
                          opacity: 0,
                          scale: 0.92,
                          transition: { duration: 0.15, ease: "easeOut" },
                        }}
                        transition={{
                          layout: { duration: 0.2, ease: [0.2, 0, 0, 1] },
                          opacity: { duration: 0.16 },
                          scale: { duration: 0.18 },
                        }}
                        className="group relative rounded-xl overflow-hidden border border-black/15 dark:border-sapphire-700/65 bg-black"
                      >
                        <img
                          src={entry.objectUrl}
                          alt={entry.file.name}
                          className={`w-full object-contain bg-black ${
                            previews.length === 1 ? "max-h-56" : "max-h-36"
                          }`}
                        />
                        <motion.button
                          type="button"
                          disabled={sending}
                          onClick={() => onRemoveFile(idx)}
                          aria-label={`Remove ${entry.file.name}`}
                          title={`Remove ${entry.file.name}`}
                          className="absolute top-2 right-2 h-7 w-7 rounded-full bg-zinc-800/85 hover:bg-zinc-700/95 ring-1 ring-white/15 text-white backdrop-blur-xs flex items-center justify-center transition-colors cursor-pointer disabled:opacity-45"
                        >
                          <X size={14} weight="bold" />
                        </motion.button>
                        <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/35 to-transparent px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px] text-white/90">
                          <span className="truncate font-medium">{entry.file.name}</span>
                          <span className="font-mono tabular-nums text-white/75 shrink-0">
                            {formatFileSize(entry.file.size)}
                          </span>
                        </div>
                      </motion.div>
                    );
                  }

                  return (
                    <motion.div
                      key={entry.key}
                      layout="position"
                      initial={{ opacity: 0, scale: 0.96 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{
                        opacity: 0,
                        scale: 0.92,
                        transition: { duration: 0.15, ease: "easeOut" },
                      }}
                      transition={{
                        layout: { duration: 0.2, ease: [0.2, 0, 0, 1] },
                        opacity: { duration: 0.16 },
                        scale: { duration: 0.18 },
                      }}
                      className="flex items-center gap-3 rounded-xl border border-zinc-200 dark:border-sapphire-800 bg-zinc-100 dark:bg-sapphire-950/70 px-3 py-2.5"
                    >
                      {getFileIcon(entry.file.type, entry.file.name)}
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-medium text-sapphire-50 truncate">
                          {entry.file.name}
                        </p>
                        <p className="text-[11px] font-mono tabular-nums text-sapphire-300">
                          {formatFileSize(entry.file.size)}
                        </p>
                      </div>
                      <motion.button
                        type="button"
                        disabled={sending}
                        onClick={() => onRemoveFile(idx)}
                        aria-label={`Remove ${entry.file.name}`}
                        title={`Remove ${entry.file.name}`}
                        className="h-7 w-7 rounded-full bg-zinc-200 hover:bg-zinc-300 dark:bg-zinc-800/80 dark:hover:bg-zinc-700/90 text-zinc-700 dark:text-zinc-100 flex items-center justify-center transition-colors cursor-pointer shrink-0 disabled:opacity-45"
                      >
                        <X size={14} weight="bold" />
                      </motion.button>
                    </motion.div>
                  );
                })}
              </AnimatePresence>
            </div>

            {/* Telegram-style Actions */}
            {hasImages && (
              <motion.div layout="position" className="px-4 pt-2.5 pb-1 shrink-0">
                <label className="inline-flex items-center gap-2.5 cursor-pointer select-none group">
                  <input
                    type="checkbox"
                    checked={sendAsDocuments}
                    disabled={sending}
                    onChange={(e) => setSendAsDocuments(e.target.checked)}
                    className="h-4 w-4 rounded border-sapphire-600 bg-sapphire-950 accent-cobalt-600 dark:accent-cobalt-500 cursor-pointer"
                  />
                  <span className="text-xs font-medium text-sapphire-100 group-hover:text-sapphire-50 transition-colors">
                    Send as documents
                  </span>
                  <span className="text-[11px] text-sapphire-400">
                    (original quality via P2P)
                  </span>
                </label>
              </motion.div>
            )}

            {/* Caption Input */}
            <motion.div layout="position" className="relative px-4 pt-2.5 pb-1 shrink-0">
              <AnimatePresence>
                {showEmojiPicker && (
                  <EmojiPickerPopover
                    anchorRef={emojiButtonRef}
                    onSelect={insertEmoji}
                    onClose={() => setShowEmojiPicker(false)}
                  />
                )}
              </AnimatePresence>

              <div className="flex items-end gap-2 border-b border-zinc-200 dark:border-sapphire-800 focus-within:border-zinc-500 dark:focus-within:border-sapphire-500 transition-colors pb-1.5">
                <textarea
                  ref={captionInputRef}
                  value={caption}
                  disabled={sending}
                  rows={1}
                  onChange={(e) => setCaption(e.target.value)}
                  onKeyDown={handleCaptionKeyDown}
                  placeholder="Caption"
                  aria-label="Caption"
                  className="flex-1 min-w-0 max-h-24 resize-none bg-transparent text-base sm:text-sm text-sapphire-50 placeholder:text-sapphire-400 focus:outline-none leading-[1.45]"
                />
                <button
                  ref={emojiButtonRef}
                  type="button"
                  disabled={sending}
                  onClick={() => setShowEmojiPicker((v) => !v)}
                  aria-label="Insert emoji"
                  title="Insert emoji"
                  className={`h-7 w-7 rounded-full flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                    showEmojiPicker
                      ? "bg-sapphire-800 text-sapphire-50"
                      : "text-sapphire-300 hover:text-sapphire-50 hover:bg-sapphire-800/70"
                  }`}
                >
                  <Smiley size={18} weight="bold" />
                </button>
              </div>
            </motion.div>

            {/* Footer */}
            <motion.div
              layout="position"
              className="flex items-center justify-between gap-2 px-4 py-3 shrink-0"
            >
              <button
                type="button"
                disabled={sending || files.length >= MAX_FILES_PER_MESSAGE}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold text-cobalt-600 dark:text-cobalt-400 hover:bg-cobalt-500/10 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-default"
              >
                <Plus size={14} weight="bold" />
                <span>Add</span>
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={sending}
                  onClick={onClose}
                  className="px-3 py-1.5 rounded-full text-xs font-semibold text-sapphire-200 hover:text-sapphire-50 hover:bg-sapphire-800/80 transition-colors cursor-pointer disabled:opacity-45"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={sending || files.length === 0}
                  onClick={() => void handleConfirmSend()}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-semibold bg-cobalt-600 hover:bg-cobalt-500 text-white transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-default"
                >
                  {sending && <SpinnerGap size={14} weight="bold" className="animate-spin" />}
                  <span>Send</span>
                </button>
              </div>
            </motion.div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
