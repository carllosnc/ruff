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
  TextB,
  TextItalic,
  TextStrikethrough,
  TextUnderline,
  X,
} from "@phosphor-icons/react";
import type { ChatMessage } from "../../../shared/types";
import {
  applyFormatToSelection,
  FORMAT_ACTIONS,
  type FormatAction,
} from "../../lib/formatSelection";
import { renderComposerPreview, stripFormatting } from "../../lib/formatText";
import { compressClipboardImage } from "../../lib/imagePaste";
import { fastEase, snappySpring } from "../../lib/motion";

interface ChatComposerProps {
  roomId: string;
  roomName: string;
  isDm?: boolean;
  connected: boolean;
  replyingTo: ChatMessage | null;
  editingMessage: ChatMessage | null;
  textareaRef: RefObject<HTMLTextAreaElement | null>;
  onSend: (content: string, imageDataUrl?: string | null) => void;
  onSaveEdit: (messageId: string, content: string) => void;
  onTyping: () => void;
  onCancelReply: () => void;
  onCancelEdit: () => void;
}

const MAX_TEXTAREA_HEIGHT = 144;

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
  const [hasSelection, setHasSelection] = useState(false);
  const wasEditingRef = useRef(false);
  const backdropRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setDraft("");
    setPendingImage(null);
    setPasteError(null);
    setHasSelection(false);
  }, [roomId]);

  useEffect(() => {
    if (editingMessage) {
      wasEditingRef.current = true;
      setDraft(editingMessage.content);
      setHasSelection(false);
      window.setTimeout(() => {
        const el = textareaRef.current;
        if (el) {
          el.focus();
          el.setSelectionRange(el.value.length, el.value.length);
        }
      }, 0);
    } else if (wasEditingRef.current) {
      wasEditingRef.current = false;
      setDraft("");
      setHasSelection(false);
    }
  }, [editingMessage, textareaRef]);

  useLayoutEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, MAX_TEXTAREA_HEIGHT)}px`;
    if (backdropRef.current) {
      backdropRef.current.scrollTop = el.scrollTop;
    }
  }, [draft, textareaRef]);

  const syncSelectionState = useCallback(() => {
    const el = textareaRef.current;
    if (!el) {
      setHasSelection(false);
      return;
    }
    setHasSelection(el.selectionStart !== el.selectionEnd);
  }, [textareaRef]);

  const applyFormat = useCallback(
    (action: FormatAction) => {
      const el = textareaRef.current;
      const start = el?.selectionStart ?? draft.length;
      const end = el?.selectionEnd ?? draft.length;

      const { nextValue, nextStart, nextEnd } = applyFormatToSelection(
        draft,
        start,
        end,
        action.prefix,
        action.suffix
      );

      setDraft(nextValue);

      window.requestAnimationFrame(() => {
        const target = textareaRef.current;
        if (!target) return;
        target.focus();
        target.setSelectionRange(nextStart, nextEnd);
        setHasSelection(nextStart !== nextEnd);
      });
    },
    [draft, textareaRef]
  );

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
      setDraft("");
      setHasSelection(false);
      return;
    }

    if (!content && !pendingImage) return;
    onSend(content, pendingImage);
    setDraft("");
    setPendingImage(null);
    setPasteError(null);
    setHasSelection(false);
  };

  const handlePaste = async (e: ClipboardEvent<HTMLTextAreaElement>) => {
    if (editingMessage) return;
    const items = e.clipboardData?.items;
    if (!items) return;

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
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    submitDraft();
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.ctrlKey || e.metaKey) && !e.altKey) {
      const key = e.key.toLowerCase();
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

    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      submitDraft();
    }
  };

  const handleCancelEdit = () => {
    setDraft("");
    setHasSelection(false);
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

      <div
        className={`pointer-events-auto rounded-2xl border bg-sapphire-850 shadow-[var(--shadow-composer)] transition-colors overflow-hidden ${
          isEditing
            ? "border-amber-500/60 focus-within:border-amber-400"
            : "border-sapphire-700/85 focus-within:border-cobalt-400"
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
                  <ArrowBendUpLeft size={16} className="text-cobalt-300 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold text-cobalt-200 leading-tight">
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
              className="overflow-hidden border-b border-sapphire-700/50 bg-sapphire-900/50"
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
                    className="p-1.5 rounded-md text-sapphire-300 hover:text-sapphire-50 hover:bg-sapphire-800 transition-colors cursor-pointer"
                  >
                    <FormatIcon id={action.id} />
                  </motion.button>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Single-Row Composer: [Aa] [Textarea] [Send] */}
        <div className="flex items-end gap-2 px-2.5 py-2">
          <motion.button
            type="button"
            whileTap={{ scale: 0.92 }}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setShowToolbar((v) => !v)}
            title="Toggle text formatting"
            aria-label="Toggle text formatting"
            aria-expanded={showToolbar}
            className={`h-8.5 px-2.5 rounded-xl text-xs font-semibold tracking-tight transition-colors cursor-pointer shrink-0 flex items-center justify-center ${
              showToolbar
                ? "bg-cobalt-500/20 text-cobalt-200 border border-cobalt-400/40"
                : "text-sapphire-300 hover:text-sapphire-100 hover:bg-sapphire-800 border border-transparent"
            }`}
          >
            Aa
          </motion.button>

          <div className="relative flex-1 min-w-0 py-1">
            <div
              ref={backdropRef}
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-1 bottom-1 overflow-hidden text-base leading-[1.55] tracking-[-0.006em] text-sapphire-50 whitespace-pre-wrap [overflow-wrap:anywhere]"
            >
              {draft ? (
                <>
                  {renderComposerPreview(draft)}
                  {draft.endsWith("\n") ? "\u200B" : null}
                </>
              ) : null}
            </div>
            <textarea
              ref={textareaRef}
              rows={1}
              value={draft}
              onChange={(e) => {
                setDraft(e.target.value);
                if (!isEditing) onTyping();
              }}
              onScroll={(e) => {
                if (backdropRef.current) {
                  backdropRef.current.scrollTop = e.currentTarget.scrollTop;
                }
              }}
              onSelect={syncSelectionState}
              onKeyUp={syncSelectionState}
              onMouseUp={syncSelectionState}
              onBlur={() => setHasSelection(false)}
              onPaste={handlePaste}
              onKeyDown={handleKeyDown}
              placeholder={
                isEditing
                  ? "Edit your message..."
                  : `Message ${isDm ? roomName : `#${roomName}`}...`
              }
              className="relative z-10 w-full block resize-none bg-transparent text-base leading-[1.55] tracking-[-0.006em] text-transparent caret-sapphire-50 selection:bg-cobalt-500/30 placeholder-sapphire-400 focus:outline-none max-h-36 scrollbar-none"
            />
          </div>

          <motion.button
            type="submit"
            whileHover={canSubmit ? { scale: 1.05 } : undefined}
            whileTap={canSubmit ? { scale: 0.92 } : undefined}
            disabled={!canSubmit}
            aria-label={isEditing ? "Save edit" : "Send message"}
            className={`h-8.5 w-8.5 rounded-xl flex items-center justify-center disabled:opacity-40 cursor-pointer transition-colors shrink-0 ${
              isEditing
                ? "bg-amber-500 hover:bg-amber-400 text-sapphire-950"
                : "bg-cobalt-500 hover:bg-cobalt-400 text-white"
            }`}
          >
            {isEditing ? (
              <Check size={17} weight="bold" />
            ) : (
              <PaperPlaneRight size={17} weight="fill" />
            )}
          </motion.button>
        </div>
      </div>
    </motion.form>
  );
}
