import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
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
import { stripFormatting } from "../../lib/formatText";
import { fastEase, snappySpring } from "../../lib/motion";

interface ChatComposerProps {
  roomId: string;
  roomName: string;
  isDm?: boolean;
  connected: boolean;
  replyingTo: ChatMessage | null;
  editingMessage: ChatMessage | null;
  textareaRef: RefObject<HTMLTextAreaElement | null>;
  onSend: (content: string) => void;
  onSaveEdit: (messageId: string, content: string) => void;
  onTyping: () => void;
  onCancelReply: () => void;
  onCancelEdit: () => void;
}

const MAX_TEXTAREA_HEIGHT = 128;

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
  const [showToolbar, setShowToolbar] = useState(false);
  const [hasSelection, setHasSelection] = useState(false);
  const wasEditingRef = useRef(false);

  useEffect(() => {
    setDraft("");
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
    if (!content || !connected) return;

    if (editingMessage) {
      if (content !== editingMessage.content.trim()) {
        onSaveEdit(editingMessage.id, content);
      } else {
        onCancelEdit();
      }
      setDraft("");
      setHasSelection(false);
      return;
    }

    onSend(content);
    setDraft("");
    setHasSelection(false);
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
  const canSubmit = Boolean(draft.trim()) && connected;
  const showFloatingSelectionBar = hasSelection && !showToolbar;

  return (
    <motion.form
      key="composer-bar"
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 6 }}
      transition={fastEase}
      onSubmit={handleSubmit}
      className="relative p-4 pt-1"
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
            className="absolute -top-9 left-5 z-20 flex items-center gap-0.5 rounded-full border border-slate-700/80 bg-[#151e2c]/95 backdrop-blur-md px-1.5 py-1 shadow-xl"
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
                className="p-1.5 rounded-full text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              >
                <FormatIcon id={action.id} />
              </motion.button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>

      <div
        className={`rounded-xl border bg-slate-900 transition-colors overflow-hidden ${
          isEditing
            ? "border-amber-500/50 focus-within:border-amber-400"
            : "border-slate-800 focus-within:border-indigo-500"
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
              className="overflow-hidden border-b border-slate-800/80 bg-slate-950/50"
            >
              <div className="flex items-center justify-between gap-3 px-3.5 py-2">
                <div className="flex items-center gap-2 min-w-0">
                  <PencilSimple size={16} className="text-amber-400 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold text-amber-300 leading-tight">
                      Editing message
                    </p>
                    <p className="text-xs text-slate-400 truncate">
                      {stripFormatting(editingMessage.content)}
                    </p>
                  </div>
                </div>
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.9 }}
                  onClick={handleCancelEdit}
                  className="p-1 rounded-md text-slate-500 hover:text-slate-200 hover:bg-slate-800 transition cursor-pointer shrink-0"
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
              className="overflow-hidden border-b border-slate-800/80 bg-slate-950/50"
            >
              <div className="flex items-center justify-between gap-3 px-3.5 py-2">
                <div className="flex items-center gap-2 min-w-0">
                  <ArrowBendUpLeft size={16} className="text-indigo-400 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold text-indigo-300 leading-tight">
                      Replying to {replyingTo.user_name}
                    </p>
                    <p className="text-xs text-slate-400 truncate">
                      {stripFormatting(replyingTo.content)}
                    </p>
                  </div>
                </div>
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.9 }}
                  onClick={onCancelReply}
                  className="p-1 rounded-md text-slate-500 hover:text-slate-200 hover:bg-slate-800 transition cursor-pointer shrink-0"
                  title="Cancel reply"
                  aria-label="Cancel reply"
                >
                  <X size={16} weight="bold" />
                </motion.button>
              </div>
            </motion.div>
          ) : null}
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
              className="overflow-hidden border-b border-slate-800/80 bg-slate-950/40"
            >
              <div className="flex items-center gap-1 px-2.5 py-1.5">
                {FORMAT_ACTIONS.map((action) => (
                  <motion.button
                    key={action.id}
                    type="button"
                    whileTap={{ scale: 0.9 }}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => applyFormat(action)}
                    title={`${action.label} (${action.shortcut})`}
                    aria-label={action.label}
                    className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
                  >
                    <FormatIcon id={action.id} />
                  </motion.button>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="flex items-end gap-2 px-3 py-2">
          <motion.button
            type="button"
            whileTap={{ scale: 0.92 }}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setShowToolbar((v) => !v)}
            title="Toggle text formatting"
            aria-label="Toggle text formatting"
            aria-expanded={showToolbar}
            className={`px-2 py-1.5 rounded-lg text-xs font-semibold tracking-tight transition-colors cursor-pointer shrink-0 ${
              showToolbar
                ? "bg-indigo-500/20 text-indigo-300 border border-indigo-500/30"
                : "text-slate-400 hover:text-slate-200 hover:bg-slate-800 border border-transparent"
            }`}
          >
            Aa
          </motion.button>

          <textarea
            ref={textareaRef}
            rows={1}
            value={draft}
            onChange={(e) => {
              setDraft(e.target.value);
              if (!isEditing) onTyping();
            }}
            onSelect={syncSelectionState}
            onKeyUp={syncSelectionState}
            onMouseUp={syncSelectionState}
            onBlur={() => setHasSelection(false)}
            onKeyDown={handleKeyDown}
            placeholder={
              isEditing
                ? "Edit your message..."
                : `Message ${isDm ? roomName : `#${roomName}`} (Shift+Enter for new line)`
            }
            className="flex-1 resize-none bg-transparent text-[14.5px] leading-[1.48] tracking-[-0.006em] text-white placeholder-slate-500 focus:outline-none max-h-32 py-1"
          />

          <motion.button
            type="submit"
            whileHover={canSubmit ? { scale: 1.05 } : undefined}
            whileTap={canSubmit ? { scale: 0.92 } : undefined}
            disabled={!canSubmit}
            aria-label={isEditing ? "Save edit" : "Send message"}
            className={`p-2 rounded-lg text-white disabled:opacity-40 cursor-pointer transition-colors shrink-0 ${
              isEditing
                ? "bg-amber-600 hover:bg-amber-500"
                : "bg-indigo-600 hover:bg-indigo-500"
            }`}
          >
            {isEditing ? (
              <Check size={19} weight="bold" />
            ) : (
              <PaperPlaneRight size={19} weight="fill" />
            )}
          </motion.button>
        </div>
      </div>
    </motion.form>
  );
}
