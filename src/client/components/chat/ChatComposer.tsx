import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ClipboardEvent,
  type FormEvent,
  type KeyboardEvent,
  type RefObject,
} from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowBendUpLeft,
  Check,
  Code,
  CodeBlock,
  Highlighter,
  PaperPlaneRight,
  PencilSimple,
  Smiley,
  TextAa,
  TextB,
  TextItalic,
  TextStrikethrough,
  TextUnderline,
  WarningCircle,
  X,
} from "@phosphor-icons/react";
import type { ChatMessage } from "../../../shared/types";
import {
  getComposerSelection,
  readComposerText,
  setComposerSelection,
  type TextSelection,
} from "../../lib/composerDom";
import {
  applyFormatToSelection,
  FORMAT_ACTIONS,
  type FormatAction,
} from "../../lib/formatSelection";
import { renderComposerPreviewToFragment, stripFormatting } from "../../lib/formatText";
import { compressClipboardImage } from "../../lib/imagePaste";
import { fastEase, snappySpring } from "../../lib/motion";
import { EmojiPickerPopover } from "./EmojiPickerPopover";

interface ChatComposerProps {
  roomId: string;
  roomName: string;
  isDm?: boolean;
  connected: boolean;
  rateLimitAlert?: boolean;
  rateLimitSeq?: number;
  replyingTo: ChatMessage | null;
  editingMessage: ChatMessage | null;
  textareaRef: RefObject<HTMLDivElement | null>;
  onSend: (content: string, imageDataUrl?: string | null) => void;
  onSaveEdit: (messageId: string, content: string) => void;
  onTyping: () => void;
  onCancelReply: () => void;
  onCancelEdit: () => void;
}

interface HistoryEntry {
  text: string;
  start: number;
  end: number;
}

const MAX_HISTORY_ENTRIES = 100;

function FormatIcon({ id }: { id: FormatAction["id"] }) {
  switch (id) {
    case "bold":
      return <TextB size={16} weight="bold" />;
    case "italic":
      return <TextItalic size={16} weight="bold" />;
    case "underline":
      return <TextUnderline size={16} weight="bold" />;
    case "strike":
      return <TextStrikethrough size={16} weight="bold" />;
    case "highlight":
      return <Highlighter size={16} weight="duotone" />;
    case "code":
      return <Code size={16} weight="bold" />;
    case "codeblock":
      return <CodeBlock size={16} weight="duotone" />;
  }
}

export function ChatComposer({
  roomId,
  roomName,
  isDm = false,
  connected,
  rateLimitAlert = false,
  rateLimitSeq = 0,
  replyingTo,
  editingMessage,
  textareaRef,
  onSend,
  onSaveEdit,
  onTyping,
  onCancelReply,
  onCancelEdit,
}: ChatComposerProps) {
  const [draft, setDraft] = useState("");
  const [pendingImage, setPendingImage] = useState<string | null>(null);
  const [pasteError, setPasteError] = useState<string | null>(null);
  const [showToolbar, setShowToolbar] = useState(false);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [hasSelection, setHasSelection] = useState(false);
  const [isComposing, setIsComposing] = useState(false);
  const emojiButtonRef = useRef<HTMLButtonElement | null>(null);
  const wasEditingRef = useRef(false);
  const isComposingRef = useRef(false);
  const prevRateLimitSeqRef = useRef(rateLimitSeq);
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const pendingImageRef = useRef(pendingImage);
  pendingImageRef.current = pendingImage;
  const lastSentRef = useRef<{ content: string; image: string | null } | null>(null);
  const pendingSelectionRef = useRef<TextSelection | null>(null);
  const historyRef = useRef<HistoryEntry[]>([{ text: "", start: 0, end: 0 }]);
  const historyIndexRef = useRef(0);

  const resetHistory = useCallback((text: string) => {
    const pos = text.length;
    historyRef.current = [{ text, start: pos, end: pos }];
    historyIndexRef.current = 0;
  }, []);

  const recordHistory = useCallback((text: string, start: number, end: number) => {
    const current = historyRef.current[historyIndexRef.current];
    if (current && current.text === text) return;
    const next = historyRef.current.slice(0, historyIndexRef.current + 1);
    next.push({ text, start, end });
    if (next.length > MAX_HISTORY_ENTRIES) {
      next.shift();
    }
    historyRef.current = next;
    historyIndexRef.current = next.length - 1;
  }, []);

  useEffect(() => {
    setDraft("");
    setPendingImage(null);
    setPasteError(null);
    setHasSelection(false);
    pendingSelectionRef.current = null;
    resetHistory("");
  }, [roomId, resetHistory]);

  useEffect(() => {
    if (editingMessage) {
      wasEditingRef.current = true;
      const content = editingMessage.content;
      setDraft(content);
      setHasSelection(false);
      resetHistory(content);
      pendingSelectionRef.current = { start: content.length, end: content.length };
      window.setTimeout(() => {
        const el = textareaRef.current;
        if (el) {
          el.focus();
          setComposerSelection(el, content.length, content.length);
        }
      }, 0);
    } else if (wasEditingRef.current) {
      wasEditingRef.current = false;
      setDraft("");
      setHasSelection(false);
      pendingSelectionRef.current = null;
      resetHistory("");
    }
  }, [editingMessage, textareaRef, resetHistory]);

  useLayoutEffect(() => {
    const el = textareaRef.current;
    if (!el || isComposingRef.current) return;

    el.replaceChildren(renderComposerPreviewToFragment(draft));

    const pending = pendingSelectionRef.current;
    if (pending) {
      pendingSelectionRef.current = null;
      if (document.activeElement === el) {
        setComposerSelection(el, pending.start, pending.end);
      }
    }
  }, [draft, textareaRef]);

  const syncSelectionState = useCallback(() => {
    const el = textareaRef.current;
    if (!el || document.activeElement !== el) {
      setHasSelection(false);
      return;
    }
    const sel = getComposerSelection(el);
    setHasSelection(Boolean(sel && sel.start !== sel.end));
  }, [textareaRef]);

  useEffect(() => {
    document.addEventListener("selectionchange", syncSelectionState);
    return () => document.removeEventListener("selectionchange", syncSelectionState);
  }, [syncSelectionState]);

  const applyTextChange = useCallback(
    (nextText: string, nextStart: number, nextEnd: number) => {
      recordHistory(nextText, nextStart, nextEnd);
      pendingSelectionRef.current = { start: nextStart, end: nextEnd };
      setDraft(nextText);
      setHasSelection(nextStart !== nextEnd);
    },
    [recordHistory]
  );

  const applyFormat = useCallback(
    (action: FormatAction) => {
      const el = textareaRef.current;
      const sel = el ? getComposerSelection(el) : null;
      const start = sel?.start ?? draft.length;
      const end = sel?.end ?? draft.length;

      const { nextValue, nextStart, nextEnd } = applyFormatToSelection(
        draft,
        start,
        end,
        action.prefix,
        action.suffix
      );

      applyTextChange(nextValue, nextStart, nextEnd);

      window.requestAnimationFrame(() => {
        const target = textareaRef.current;
        if (!target) return;
        target.focus();
        setComposerSelection(target, nextStart, nextEnd);
        setHasSelection(nextStart !== nextEnd);
      });
    },
    [draft, textareaRef, applyTextChange]
  );

  const clearComposer = useCallback(() => {
    setDraft("");
    setHasSelection(false);
    setShowEmojiPicker(false);
    pendingSelectionRef.current = null;
    resetHistory("");
  }, [resetHistory]);

  const insertEmoji = useCallback(
    (emoji: string) => {
      const el = textareaRef.current;
      const sel =
        el && document.activeElement === el
          ? getComposerSelection(el)
          : null;
      const start = sel?.start ?? draft.length;
      const end = sel?.end ?? draft.length;
      const nextText = draft.slice(0, start) + emoji + draft.slice(end);
      const nextPos = start + emoji.length;
      applyTextChange(nextText, nextPos, nextPos);
      el?.focus();
      onTyping();
    },
    [draft, textareaRef, applyTextChange, onTyping]
  );

  useEffect(() => {
    if (rateLimitSeq === prevRateLimitSeqRef.current) return;
    prevRateLimitSeqRef.current = rateLimitSeq;
    const last = lastSentRef.current;
    if (!last) return;
    lastSentRef.current = null;
    if (draftRef.current.trim() || pendingImageRef.current) return;
    pendingSelectionRef.current = {
      start: last.content.length,
      end: last.content.length,
    };
    setDraft(last.content);
    setPendingImage(last.image);
    resetHistory(last.content);
  }, [rateLimitSeq, resetHistory]);

  const submitDraft = () => {
    const content = draft.trim();
    if (!connected) return;

    if (editingMessage) {
      if (!content) return;
      if (content !== editingMessage.content.trim()) {
        onSaveEdit(editingMessage.id, content);
      } else {
        onCancelEdit();
      }
      clearComposer();
      return;
    }

    if (!content && !pendingImage) return;
    lastSentRef.current = { content, image: pendingImage };
    onSend(content, pendingImage);
    clearComposer();
    setPendingImage(null);
    setPasteError(null);
  };

  const handlePaste = async (e: ClipboardEvent<HTMLDivElement>) => {
    const items = e.clipboardData?.items;
    if (!editingMessage && items) {
      for (const item of Array.from(items)) {
        if (item.type.startsWith("image/")) {
          const file = item.getAsFile();
          if (!file) continue;
          e.preventDefault();
          setPasteError(null);
          try {
            const dataUrl = await compressClipboardImage(file);
            setPendingImage(dataUrl);
          } catch (err) {
            setPasteError(
              err instanceof Error ? err.message : "Could not paste image"
            );
          }
          return;
        }
      }
    }

    const plainText = e.clipboardData?.getData("text/plain");
    if (plainText !== undefined) {
      e.preventDefault();
      const normalized = plainText.replace(/\r\n?/g, "\n");
      const el = textareaRef.current;
      const sel = el ? getComposerSelection(el) : null;
      const start = sel?.start ?? draft.length;
      const end = sel?.end ?? draft.length;
      const nextText = draft.slice(0, start) + normalized + draft.slice(end);
      const nextCaret = start + normalized.length;
      applyTextChange(nextText, nextCaret, nextCaret);
      if (!isEditing) onTyping();
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    submitDraft();
  };

  const handleInput = () => {
    const el = textareaRef.current;
    if (!el || isComposingRef.current) return;

    const sel = getComposerSelection(el);
    const nextText = readComposerText(el);
    if (sel) {
      pendingSelectionRef.current = sel;
      recordHistory(nextText, sel.start, sel.end);
    } else {
      recordHistory(nextText, nextText.length, nextText.length);
    }
    setDraft(nextText);
    setHasSelection(Boolean(sel && sel.start !== sel.end));
    if (!isEditing) onTyping();
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if ((e.ctrlKey || e.metaKey) && !e.altKey) {
      const key = e.key.toLowerCase();

      if (key === "z" && !e.shiftKey) {
        e.preventDefault();
        if (historyIndexRef.current > 0) {
          historyIndexRef.current -= 1;
          const entry = historyRef.current[historyIndexRef.current];
          pendingSelectionRef.current = { start: entry.start, end: entry.end };
          setDraft(entry.text);
          setHasSelection(entry.start !== entry.end);
        }
        return;
      }

      if ((key === "z" && e.shiftKey) || (key === "y" && !e.shiftKey)) {
        e.preventDefault();
        if (historyIndexRef.current < historyRef.current.length - 1) {
          historyIndexRef.current += 1;
          const entry = historyRef.current[historyIndexRef.current];
          pendingSelectionRef.current = { start: entry.start, end: entry.end };
          setDraft(entry.text);
          setHasSelection(entry.start !== entry.end);
        }
        return;
      }

      let matchedId: FormatAction["id"] | null = null;
      if (!e.shiftKey && key === "b") matchedId = "bold";
      else if (!e.shiftKey && key === "i") matchedId = "italic";
      else if (!e.shiftKey && key === "u") matchedId = "underline";
      else if (!e.shiftKey && key === "e") matchedId = "code";
      else if (e.shiftKey && key === "x") matchedId = "strike";
      else if (e.shiftKey && key === "h") matchedId = "highlight";

      if (matchedId) {
        e.preventDefault();
        const action = FORMAT_ACTIONS.find((a) => a.id === matchedId);
        if (action) applyFormat(action);
        return;
      }
    }

    if (e.key === "Enter" && !e.nativeEvent.isComposing) {
      e.preventDefault();
      if (e.shiftKey) {
        const el = textareaRef.current;
        const sel = el ? getComposerSelection(el) : null;
        const start = sel?.start ?? draft.length;
        const end = sel?.end ?? draft.length;
        const nextText = `${draft.slice(0, start)}\n${draft.slice(end)}`;
        applyTextChange(nextText, start + 1, start + 1);
        if (!isEditing) onTyping();
      } else {
        submitDraft();
      }
    }
  };

  const handleCancelEdit = () => {
    setDraft("");
    setHasSelection(false);
    pendingSelectionRef.current = null;
    resetHistory("");
    onCancelEdit();
  };

  const isEditing = Boolean(editingMessage);
  const canSubmit =
    (isEditing ? Boolean(draft.trim()) : Boolean(draft.trim()) || Boolean(pendingImage)) &&
    connected;
  const showFloatingSelectionBar = hasSelection && !showToolbar;

  return (
    <motion.form
      key="composer-bar"
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 6 }}
      transition={fastEase}
      onSubmit={handleSubmit}
      className="ruff-composer-bar pointer-events-none relative px-3 sm:px-5 pb-3 sm:pb-4 pt-0 w-full max-w-[calc(38rem+1.5rem)] sm:max-w-[calc(38rem+2.5rem)] mx-auto"
    >
      {/* Floating Formatting Pill when text is highlighted */}
      <AnimatePresence>
        {showFloatingSelectionBar && (
          <motion.div
            key="selection-format-pill"
            initial={{ opacity: 0, y: 6, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.95 }}
            transition={snappySpring}
            className="pointer-events-auto absolute -top-9 left-5 z-20 flex items-center gap-0.5 rounded-full border border-sapphire-700/80 bg-sapphire-850/95 backdrop-blur-xl px-1.5 py-1 shadow-xl"
          >
            {FORMAT_ACTIONS.slice(0, 6).map((action) => (
              <motion.button
                key={action.id}
                type="button"
                whileTap={{ scale: 0.88 }}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => applyFormat(action)}
                title={`${action.label} (${action.shortcut})`}
                aria-label={action.label}
                className="p-1.5 rounded-full text-sapphire-200 hover:text-sapphire-50 hover:bg-sapphire-800/80 transition-colors cursor-pointer"
              >
                <FormatIcon id={action.id} />
              </motion.button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>

      <div className="relative">
        <AnimatePresence>
          {showEmojiPicker && (
            <EmojiPickerPopover
              anchorRef={emojiButtonRef}
              onSelect={insertEmoji}
              onClose={() => setShowEmojiPicker(false)}
            />
          )}
        </AnimatePresence>

        <div
          className={`pointer-events-auto rounded-[20px] border bg-sapphire-850 [background-image:var(--composer-surface)] shadow-[var(--shadow-composer)] transition-colors overflow-hidden ${
            isEditing ? "border-sapphire-500/80" : "border-sapphire-700/80"
          }`}
        >
        {/* Reply / Edit Context Banner */}
        <AnimatePresence initial={false}>
          {editingMessage ? (
            <motion.div
              key="edit-banner"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={fastEase}
              className="overflow-hidden border-b border-sapphire-700/50 bg-sapphire-950/90"
            >
              <div className="flex items-center justify-between gap-3 px-3.5 py-2">
                <div className="flex items-center gap-2 min-w-0">
                  <PencilSimple size={16} className="text-amber-400 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold text-amber-300 leading-tight">
                      Editing message
                    </p>
                    <p className="text-xs text-sapphire-300 truncate">
                      {stripFormatting(editingMessage.content)}
                    </p>
                  </div>
                </div>
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.9 }}
                  onClick={handleCancelEdit}
                  className="p-1 rounded-md text-sapphire-400 hover:text-sapphire-100 hover:bg-sapphire-800 transition cursor-pointer shrink-0"
                  title="Cancel edit (Esc)"
                  aria-label="Cancel edit"
                >
                  <X size={16} weight="bold" />
                </motion.button>
              </div>
            </motion.div>
          ) : replyingTo ? (
            <motion.div
              key="reply-banner"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={fastEase}
              className="overflow-hidden border-b border-sapphire-700/50 bg-sapphire-950/90"
            >
              <div className="flex items-center justify-between gap-3 px-3.5 py-2">
                <div className="flex items-center gap-2 min-w-0">
                  <ArrowBendUpLeft size={16} className="text-sapphire-200 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold text-sapphire-100 leading-tight">
                      Replying to {replyingTo.user_name}
                    </p>
                    <p className="text-xs text-sapphire-300 truncate">
                      {stripFormatting(replyingTo.content)}
                    </p>
                  </div>
                </div>
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.9 }}
                  onClick={onCancelReply}
                  className="p-1 rounded-md text-sapphire-400 hover:text-sapphire-100 hover:bg-sapphire-800 transition cursor-pointer shrink-0"
                  title="Cancel reply"
                  aria-label="Cancel reply"
                >
                  <X size={16} weight="bold" />
                </motion.button>
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>

        {/* Clipboard Image Preview Banner */}
        <AnimatePresence initial={false}>
          {(pendingImage || pasteError) && !isEditing && (
            <motion.div
              key="image-preview-banner"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={fastEase}
              className="overflow-hidden border-b border-sapphire-700/50 bg-sapphire-950/80"
            >
              <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                {pendingImage ? (
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={pendingImage}
                      alt="Pasted preview"
                      className="h-14 w-auto max-w-[120px] rounded-lg border border-sapphire-700/70 object-cover"
                    />
                    <span className="text-xs text-sapphire-300 truncate">
                      Image ready to send
                    </span>
                  </div>
                ) : (
                  <span className="text-xs text-rose-400">{pasteError}</span>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setPendingImage(null);
                    setPasteError(null);
                  }}
                  aria-label="Remove image"
                  className="p-1 rounded-md text-sapphire-400 hover:text-sapphire-100 hover:bg-sapphire-800 transition cursor-pointer shrink-0"
                >
                  <X size={16} weight="bold" />
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Expandable Formatting Toolbar */}
        <AnimatePresence initial={false}>
          {showToolbar && (
            <motion.div
              key="format-toolbar"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={fastEase}
              className="overflow-hidden border-b border-sapphire-600/45 dark:border-zinc-200 bg-sapphire-900/50"
            >
              <div className="flex flex-wrap items-center gap-1 px-2.5 py-1.5">
                {FORMAT_ACTIONS.map((action) => (
                  <motion.button
                    key={action.id}
                    type="button"
                    whileTap={{ scale: 0.9 }}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => applyFormat(action)}
                    title={`${action.label} (${action.shortcut})`}
                    aria-label={action.label}
                    className="p-1.5 rounded-md text-sapphire-300 hover:text-sapphire-50 hover:bg-sapphire-700/65 transition-colors cursor-pointer"
                  >
                    <FormatIcon id={action.id} />
                  </motion.button>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Single-Row Composer: [Aa] [Textarea] [Smiley] [Send] */}
        <div className="flex items-end gap-1.5 px-2 py-2">
          <motion.button
            type="button"
            whileTap={{ scale: 0.92 }}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setShowToolbar((v) => !v)}
            title="Toggle text formatting"
            aria-label="Toggle text formatting"
            aria-expanded={showToolbar}
            className={`h-8.5 w-8.5 rounded-xl transition-colors cursor-pointer shrink-0 flex items-center justify-center ${
              showToolbar
                ? "bg-sapphire-700/90 text-sapphire-50 ring-1 ring-inset ring-sapphire-600/40"
                : "text-sapphire-400 hover:text-sapphire-100 hover:bg-sapphire-700/55"
            }`}
          >
            <TextAa size={18} weight={showToolbar ? "bold" : "regular"} />
          </motion.button>

          <div className="relative flex-1 min-w-0 py-1 px-0.5">
            {!draft && !isComposing && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0.5 top-1 truncate text-base leading-[1.55] tracking-[-0.006em] text-sapphire-400 select-none"
              >
                {isEditing ? "Edit your message..." : "Message..."}
              </div>
            )}
            <div
              ref={textareaRef}
              role="textbox"
              aria-multiline="true"
              aria-label={
                isEditing
                  ? "Edit your message"
                  : `Message ${isDm ? roomName : `#${roomName}`}`
              }
              contentEditable
              suppressContentEditableWarning
              spellCheck
              onInput={handleInput}
              onCompositionStart={() => {
                isComposingRef.current = true;
                setIsComposing(true);
              }}
              onCompositionEnd={() => {
                isComposingRef.current = false;
                setIsComposing(false);
                handleInput();
              }}
              onKeyUp={syncSelectionState}
              onMouseUp={syncSelectionState}
              onBlur={() => setHasSelection(false)}
              onPaste={handlePaste}
              onKeyDown={handleKeyDown}
              className="relative z-10 w-full min-h-[1.55em] max-h-36 overflow-y-auto scrollbar-none text-base leading-[1.55] tracking-[-0.006em] text-sapphire-50 caret-sapphire-50 selection:bg-sapphire-500/30 whitespace-pre-wrap [overflow-wrap:anywhere] focus:outline-none"
            />
          </div>

          <div className="shrink-0">
            <motion.button
              ref={emojiButtonRef}
              type="button"
              whileTap={{ scale: 0.92 }}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setShowEmojiPicker((v) => !v)}
              title="Insert emoji"
              aria-label="Insert emoji"
              aria-expanded={showEmojiPicker}
              className={`h-8.5 w-8.5 rounded-xl transition-colors cursor-pointer flex items-center justify-center ${
                showEmojiPicker
                  ? "bg-sapphire-700/90 text-sapphire-50 ring-1 ring-inset ring-sapphire-600/40"
                  : "text-sapphire-400 hover:text-sapphire-100 hover:bg-sapphire-700/55"
              }`}
            >
              <Smiley size={18} weight={showEmojiPicker ? "bold" : "regular"} />
            </motion.button>
          </div>

          <AnimatePresence initial={false}>
            {rateLimitAlert && (
              <motion.span
                key="rate-limit-alert"
                role="alert"
                aria-label="Sending messages too fast. Please wait a moment."
                title="Sending too fast — wait a moment"
                initial={{ opacity: 0, scale: 0.7, width: 0 }}
                animate={{ opacity: 1, scale: 1, width: 20 }}
                exit={{ opacity: 0, scale: 0.7, width: 0 }}
                transition={fastEase}
                className="h-8.5 shrink-0 flex items-center justify-center text-orange-500"
              >
                <WarningCircle size={19} weight="fill" />
              </motion.span>
            )}
          </AnimatePresence>

          <motion.button
            type="submit"
            whileHover={canSubmit ? { scale: 1.04 } : undefined}
            whileTap={canSubmit ? { scale: 0.92 } : undefined}
            disabled={!canSubmit}
            aria-label={isEditing ? "Save edit" : "Send message"}
            className="h-8.5 w-8.5 rounded-xl flex items-center justify-center bg-sapphire-50 hover:bg-sapphire-200 text-sapphire-900 disabled:bg-sapphire-800 disabled:text-sapphire-500 disabled:cursor-default cursor-pointer transition-colors shrink-0"
          >
            {isEditing ? (
              <Check size={17} weight="bold" />
            ) : (
              <PaperPlaneRight size={16} weight="fill" className="translate-x-[0.5px]" />
            )}
          </motion.button>
        </div>
      </div>
      </div>
    </motion.form>
  );
}
