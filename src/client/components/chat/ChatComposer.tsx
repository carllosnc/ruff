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
  Microphone,
  Paperclip,
  PaperPlaneRight,
  Pause,
  PencilSimple,
  Play,
  Plus,
  Smiley,
  Stop,
  TextAa,
  TextB,
  TextItalic,
  TextStrikethrough,
  TextUnderline,
  Trash,
  WarningCircle,
  X,
} from "@phosphor-icons/react";
import type { ChatMessage } from "../../../shared/types";
import {
  blobToDataUrl,
  formatAudioDuration,
  MAX_AUDIO_DATA_URL_CHARS,
  MAX_AUDIO_RECORDING_SECONDS,
  pickAudioMimeType,
} from "../../lib/audioRecord";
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
import { formatFileSize } from "../../lib/fileTransfer";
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
  pendingFiles: File[];
  textareaRef: RefObject<HTMLDivElement | null>;
  onAddFiles: (files: File[]) => void;
  onRemovePendingFile: (index: number) => void;
  onClearPendingFiles: () => void;
  onSend: (
    content: string,
    imageDataUrl?: string | null,
    audioDataUrl?: string | null,
    audioDuration?: number | null,
    files?: File[]
  ) => void;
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
  pendingFiles,
  textareaRef,
  onAddFiles,
  onRemovePendingFile,
  onClearPendingFiles,
  onSend,
  onSaveEdit,
  onTyping,
  onCancelReply,
  onCancelEdit,
}: ChatComposerProps) {
  const [draft, setDraft] = useState("");
  const [pendingImage, setPendingImage] = useState<string | null>(null);
  const [pendingAudio, setPendingAudio] = useState<{
    dataUrl: string;
    durationSec: number;
  } | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSec, setRecordingSec] = useState(0);
  const [isPreviewPlaying, setIsPreviewPlaying] = useState(false);
  const [pasteError, setPasteError] = useState<string | null>(null);
  const [showToolbar, setShowToolbar] = useState(false);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [hasSelection, setHasSelection] = useState(false);
  const [isComposing, setIsComposing] = useState(false);
  const emojiButtonRef = useRef<HTMLButtonElement | null>(null);
  const moreMenuRef = useRef<HTMLDivElement | null>(null);
  const morePopoverRef = useRef<HTMLDivElement | null>(null);
  const wasEditingRef = useRef(false);
  const isComposingRef = useRef(false);
  const prevRateLimitSeqRef = useRef(rateLimitSeq);
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const pendingImageRef = useRef(pendingImage);
  pendingImageRef.current = pendingImage;
  const pendingAudioRef = useRef(pendingAudio);
  pendingAudioRef.current = pendingAudio;
  const lastSentRef = useRef<{
    content: string;
    image: string | null;
    audio: { dataUrl: string; durationSec: number } | null;
  } | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordingTimerRef = useRef<number | null>(null);
  const recordingStartRef = useRef<number>(0);
  const discardRecordingRef = useRef(false);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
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
    if (!showMoreMenu) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      const inButton = moreMenuRef.current?.contains(target);
      const inPopover = morePopoverRef.current?.contains(target);
      if (!inButton && !inPopover) {
        setShowMoreMenu(false);
      }
    };
    window.addEventListener("pointerdown", onPointerDown);
    return () => window.removeEventListener("pointerdown", onPointerDown);
  }, [showMoreMenu]);

  useEffect(() => {
    setDraft("");
    setPendingImage(null);
    setPasteError(null);
    setShowMoreMenu(false);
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
    if (draftRef.current.trim() || pendingImageRef.current || pendingAudioRef.current) return;
    pendingSelectionRef.current = {
      start: last.content.length,
      end: last.content.length,
    };
    setDraft(last.content);
    setPendingImage(last.image);
    setPendingAudio(last.audio);
    resetHistory(last.content);
  }, [rateLimitSeq, resetHistory]);

  const cleanupRecordingResources = useCallback(() => {
    if (recordingTimerRef.current !== null) {
      window.clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
  }, []);

  const stopRecording = useCallback((discard = false) => {
    discardRecordingRef.current = discard;
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== "inactive") {
      try {
        recorder.stop();
      } catch {
        cleanupRecordingResources();
        setIsRecording(false);
      }
    } else {
      cleanupRecordingResources();
      setIsRecording(false);
    }
  }, [cleanupRecordingResources]);

  const discardPendingAudio = useCallback(() => {
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      previewAudioRef.current.currentTime = 0;
    }
    setIsPreviewPlaying(false);
    setPendingAudio(null);
  }, []);

  useEffect(() => {
    return () => {
      discardRecordingRef.current = true;
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // Ignore stop errors on unmount
        }
      }
      cleanupRecordingResources();
      if (previewAudioRef.current) {
        previewAudioRef.current.pause();
      }
    };
  }, [cleanupRecordingResources]);

  useEffect(() => {
    stopRecording(true);
    discardPendingAudio();
  }, [roomId, stopRecording, discardPendingAudio]);

  const startRecording = useCallback(async () => {
    if (isRecording || editingMessage) return;
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      setPasteError("Voice recording is not supported in this browser.");
      return;
    }

    setPasteError(null);
    discardPendingAudio();

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      const mimeType = pickAudioMimeType();
      const options: MediaRecorderOptions = mimeType
        ? { mimeType, audioBitsPerSecond: 24_000 }
        : { audioBitsPerSecond: 24_000 };

      let recorder: MediaRecorder;
      try {
        recorder = new MediaRecorder(stream, options);
      } catch {
        recorder = new MediaRecorder(stream);
      }

      mediaRecorderRef.current = recorder;
      audioChunksRef.current = [];
      discardRecordingRef.current = false;
      recordingStartRef.current = Date.now();
      setRecordingSec(0);
      setIsRecording(true);

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          audioChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = async () => {
        const elapsedSec = Math.max(
          1,
          Math.round((Date.now() - recordingStartRef.current) / 1000)
        );
        const chunks = audioChunksRef.current;
        audioChunksRef.current = [];
        const recorderMime = recorder.mimeType || mimeType || "audio/webm";
        cleanupRecordingResources();
        mediaRecorderRef.current = null;
        setIsRecording(false);
        setRecordingSec(0);

        if (discardRecordingRef.current || chunks.length === 0) {
          return;
        }

        try {
          const blob = new Blob(chunks, { type: recorderMime });
          const dataUrl = await blobToDataUrl(blob);
          if (dataUrl.length > MAX_AUDIO_DATA_URL_CHARS) {
            setPasteError("Voice note is too large to send. Try a shorter recording.");
            return;
          }
          setPendingAudio({ dataUrl, durationSec: elapsedSec });
        } catch (err) {
          setPasteError(
            err instanceof Error ? err.message : "Could not process voice note"
          );
        }
      };

      recorder.start(250);
      recordingTimerRef.current = window.setInterval(() => {
        const secs = Math.floor((Date.now() - recordingStartRef.current) / 1000);
        setRecordingSec(secs);
        if (secs >= MAX_AUDIO_RECORDING_SECONDS) {
          stopRecording(false);
        }
      }, 250);
    } catch {
      cleanupRecordingResources();
      setIsRecording(false);
      setPasteError("Microphone permission denied or unavailable.");
    }
  }, [
    isRecording,
    editingMessage,
    discardPendingAudio,
    cleanupRecordingResources,
    stopRecording,
  ]);

  const togglePreviewPlay = useCallback(() => {
    const audio = previewAudioRef.current;
    if (!audio) return;
    if (audio.paused) {
      audio.play().catch(() => {});
    } else {
      audio.pause();
    }
  }, []);

  const submitDraft = () => {
    const content = draft.trim();
    if (!connected || isRecording) return;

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

    if (!content && !pendingImage && !pendingAudio && pendingFiles.length === 0) return;
    lastSentRef.current = { content, image: pendingImage, audio: pendingAudio };
    onSend(
      content,
      pendingImage,
      pendingAudio?.dataUrl ?? null,
      pendingAudio?.durationSec ?? null,
      pendingFiles.length > 0 ? pendingFiles : undefined
    );
    clearComposer();
    setPendingImage(null);
    discardPendingAudio();
    onClearPendingFiles();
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

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const isEditing = Boolean(editingMessage);
  const canSubmit =
    !isRecording &&
    (isEditing
      ? Boolean(draft.trim())
      : Boolean(draft.trim()) ||
        Boolean(pendingImage) ||
        Boolean(pendingAudio) ||
        pendingFiles.length > 0) &&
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
      className="ruff-composer-bar pointer-events-none relative px-2 sm:px-3 pb-2 sm:pb-2.5 pt-0 w-full max-w-[calc(38rem+1rem)] sm:max-w-[calc(38rem+1.5rem)] mx-auto"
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

        <AnimatePresence>
          {showMoreMenu && (
            <motion.div
              ref={morePopoverRef}
              key="more-options-menu"
              initial={{ opacity: 0, y: 6, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 4, scale: 0.95 }}
              transition={snappySpring}
              className="pointer-events-auto absolute bottom-full left-0 mb-2.5 z-30 w-44 rounded-xl border border-sapphire-700/80 bg-sapphire-900 p-1.5 shadow-2xl flex flex-col gap-0.5"
            >
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  setShowToolbar((v) => !v);
                  setShowMoreMenu(false);
                }}
                className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  showToolbar
                    ? "bg-sapphire-800 text-sapphire-50"
                    : "text-sapphire-200 hover:bg-sapphire-800/80 hover:text-sapphire-50"
                }`}
              >
                <TextAa size={16} weight="bold" />
                <span>Formatting</span>
              </button>

              {!isEditing && (
                <button
                  type="button"
                  disabled={!connected}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    setShowMoreMenu(false);
                    fileInputRef.current?.click();
                  }}
                  className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium text-sapphire-200 hover:bg-sapphire-800/80 hover:text-sapphire-50 transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-default"
                >
                  <Paperclip size={16} weight="bold" />
                  <span>Attach files</span>
                </button>
              )}

              {!isEditing && (
                <button
                  type="button"
                  disabled={!connected}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    setShowMoreMenu(false);
                    if (isRecording) {
                      stopRecording(false);
                    } else {
                      startRecording();
                    }
                  }}
                  className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-default ${
                    isRecording
                      ? "bg-rose-600/20 text-rose-400"
                      : "text-sapphire-200 hover:bg-sapphire-800/80 hover:text-sapphire-50"
                  }`}
                >
                  <Microphone size={16} weight={isRecording ? "fill" : "bold"} />
                  <span>{isRecording ? "Stop recording" : "Voice note"}</span>
                </button>
              )}

              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  setShowMoreMenu(false);
                  setShowEmojiPicker((v) => !v);
                }}
                className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  showEmojiPicker
                    ? "bg-sapphire-800 text-sapphire-50"
                    : "text-sapphire-200 hover:bg-sapphire-800/80 hover:text-sapphire-50"
                }`}
              >
                <Smiley size={16} weight={showEmojiPicker ? "fill" : "bold"} />
                <span>Emoji</span>
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        <div
          className={`@container pointer-events-auto rounded-[20px] border bg-sapphire-850 [background-image:var(--composer-surface)] shadow-[var(--shadow-composer)] transition-colors overflow-hidden ${
            isEditing
              ? "border-amber-500/70 dark:border-amber-600/60"
              : "border-zinc-700/90 dark:border-zinc-300"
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
              className="overflow-hidden border-b border-zinc-700 dark:border-zinc-300 bg-sapphire-950/90"
            >
              <div className="flex items-center justify-between gap-2.5 px-3 py-2">
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <PencilSimple size={16} className="text-amber-400 dark:text-amber-600 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-semibold text-amber-300 dark:text-amber-700 leading-tight truncate">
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
                  className="p-1 rounded-md text-sapphire-300 hover:text-sapphire-50 hover:bg-sapphire-700/70 transition cursor-pointer shrink-0"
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
              className="overflow-hidden border-b border-zinc-700 dark:border-zinc-300 bg-sapphire-950/90"
            >
              <div className="flex items-center justify-between gap-2.5 px-3 py-2">
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <ArrowBendUpLeft size={16} className="text-sapphire-200 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-semibold text-sapphire-100 leading-tight truncate">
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
                  className="p-1 rounded-md text-sapphire-300 hover:text-sapphire-50 hover:bg-sapphire-700/70 transition cursor-pointer shrink-0"
                  title="Cancel reply"
                  aria-label="Cancel reply"
                >
                  <X size={16} weight="bold" />
                </motion.button>
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>

        {/* Recording / Clipboard Image / Voice Note Preview Banner */}
        <AnimatePresence initial={false}>
          {isRecording && !isEditing && (
            <motion.div
              key="recording-banner"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={fastEase}
              className="overflow-hidden border-b border-zinc-700 dark:border-zinc-300 bg-sapphire-950/85"
            >
              <div className="flex items-center justify-between gap-2 px-3 py-2">
                <div className="flex items-center gap-2 min-w-0 whitespace-nowrap">
                  <span className="h-2.5 w-2.5 rounded-full bg-rose-600 dark:bg-rose-500 animate-pulse shrink-0" />
                  <span className="hidden @[340px]:inline text-xs font-medium text-sapphire-100">
                    Recording
                  </span>
                  <span className="text-xs font-mono tabular-nums text-sapphire-200">
                    {formatAudioDuration(recordingSec)}
                    <span className="hidden @[380px]:inline text-sapphire-400">
                      {" "}
                      / {formatAudioDuration(MAX_AUDIO_RECORDING_SECONDS)}
                    </span>
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.92 }}
                    onClick={() => stopRecording(true)}
                    title="Discard recording"
                    aria-label="Discard recording"
                    className="h-7 w-7 rounded-lg text-sapphire-300 hover:text-rose-400 dark:hover:text-rose-600 hover:bg-rose-500/15 flex items-center justify-center transition cursor-pointer"
                  >
                    <Trash size={15} weight="bold" />
                  </motion.button>
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.92 }}
                    onClick={() => stopRecording(false)}
                    title="Stop recording"
                    aria-label="Stop recording"
                    className="h-7 px-2.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-xs font-semibold text-white flex items-center gap-1.5 shadow-xs transition cursor-pointer"
                  >
                    <Stop size={13} weight="fill" />
                    Stop
                  </motion.button>
                </div>
              </div>
            </motion.div>
          )}
          {!isRecording &&
            (pendingImage || pendingAudio || pendingFiles.length > 0 || pasteError) &&
            !isEditing && (
            <motion.div
              key="image-preview-banner"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={fastEase}
              className="overflow-hidden border-b border-zinc-700 dark:border-zinc-300 bg-sapphire-950/80"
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
                ) : pendingAudio ? (
                  <div className="flex items-center gap-2.5 min-w-0">
                    <audio
                      ref={previewAudioRef}
                      src={pendingAudio.dataUrl}
                      preload="metadata"
                      onPlay={() => setIsPreviewPlaying(true)}
                      onPause={() => setIsPreviewPlaying(false)}
                      onEnded={() => setIsPreviewPlaying(false)}
                      className="hidden"
                    />
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.9 }}
                      onClick={togglePreviewPlay}
                      aria-label={isPreviewPlaying ? "Pause voice note" : "Play voice note"}
                      className="h-8 w-8 rounded-full bg-cobalt-500 hover:bg-cobalt-400 text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                    >
                      {isPreviewPlaying ? (
                        <Pause size={14} weight="fill" />
                      ) : (
                        <Play size={14} weight="fill" className="translate-x-[0.5px]" />
                      )}
                    </motion.button>
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-sapphire-100 truncate">
                        Voice note ready
                      </p>
                      <p className="text-[11px] font-mono tabular-nums text-sapphire-300">
                        {formatAudioDuration(pendingAudio.durationSec)}
                      </p>
                    </div>
                  </div>
                ) : pendingFiles.length > 0 ? (
                  <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none min-w-0 flex-1">
                    {pendingFiles.map((file, idx) => (
                      <motion.div
                        key={`${file.name}-${file.size}-${idx}`}
                        initial={{ opacity: 0, scale: 0.9 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.9 }}
                        transition={fastEase}
                        className="shrink-0 flex items-center gap-1.5 max-w-[200px] rounded-lg border border-sapphire-600/75 bg-sapphire-800 px-2.5 py-1 text-xs shadow-xs"
                      >
                        <Paperclip size={13} weight="bold" className="text-sky-500 dark:text-sky-400 shrink-0" />
                        <span className="truncate text-sapphire-50 font-medium">{file.name}</span>
                        <span className="text-[10px] font-mono text-sapphire-200 shrink-0">
                          {formatFileSize(file.size)}
                        </span>
                        <button
                          type="button"
                          onClick={() => onRemovePendingFile(idx)}
                          aria-label={`Remove ${file.name}`}
                          className="p-0.5 rounded text-sapphire-300 hover:text-sapphire-50 hover:bg-sapphire-700 transition cursor-pointer shrink-0"
                        >
                          <X size={12} weight="bold" />
                        </button>
                      </motion.div>
                    ))}
                  </div>
                ) : (
                  <span className="text-xs font-medium text-rose-400 dark:text-rose-600">{pasteError}</span>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setPendingImage(null);
                    discardPendingAudio();
                    onClearPendingFiles();
                    setPasteError(null);
                  }}
                  aria-label="Remove attachment"
                  className="p-1 rounded-md text-sapphire-300 hover:text-sapphire-50 hover:bg-sapphire-700/70 transition cursor-pointer shrink-0"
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
              className="overflow-hidden border-b border-zinc-700 dark:border-zinc-300 bg-sapphire-900/50"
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
                    className="p-1.5 rounded-md text-sapphire-200 hover:text-sapphire-50 hover:bg-sapphire-700/70 transition-colors cursor-pointer"
                  >
                    <FormatIcon id={action.id} />
                  </motion.button>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Responsive Single-Row Composer: [+] [Textarea] [Send] when narrow, full actions when wide */}
        <div className="@container relative">
        <input
          ref={fileInputRef}
          type="file"
          multiple
          className="hidden"
          onChange={(e) => {
            const files = e.target.files ? Array.from(e.target.files) : [];
            if (files.length > 0) onAddFiles(files);
            e.target.value = "";
          }}
        />
        <div className="flex items-end gap-1.5 px-2 py-2">
          {/* Compact "+" menu trigger for narrow containers */}
          <div ref={moreMenuRef} className="relative @[430px]:hidden shrink-0">
            <motion.button
              type="button"
              whileTap={{ scale: 0.92 }}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setShowMoreMenu((v) => !v)}
              title="More options"
              aria-label="More options"
              aria-expanded={showMoreMenu}
              className={`h-8.5 w-8.5 rounded-xl transition-colors cursor-pointer flex items-center justify-center ${
                showMoreMenu || showToolbar || pendingFiles.length > 0 || isRecording || showEmojiPicker
                  ? "bg-zinc-700/90 dark:bg-zinc-200 text-sapphire-50 ring-1 ring-inset ring-zinc-500/60 dark:ring-zinc-400/70"
                  : "text-sapphire-300 hover:text-sapphire-50 hover:bg-sapphire-700/65"
              }`}
            >
              <motion.span
                animate={{ rotate: showMoreMenu ? 45 : 0 }}
                transition={snappySpring}
                className="flex items-center justify-center"
              >
                <Plus size={19} weight="bold" />
              </motion.span>
            </motion.button>
          </div>

          <motion.button
            type="button"
            whileTap={{ scale: 0.92 }}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setShowToolbar((v) => !v)}
            title="Toggle text formatting"
            aria-label="Toggle text formatting"
            aria-expanded={showToolbar}
            className={`hidden @[430px]:flex h-8.5 w-8.5 rounded-xl transition-colors cursor-pointer shrink-0 items-center justify-center ${
              showToolbar
                ? "bg-zinc-700/90 dark:bg-zinc-200 text-sapphire-50 ring-1 ring-inset ring-zinc-500/60 dark:ring-zinc-400/70"
                : "text-sapphire-300 hover:text-sapphire-50 hover:bg-sapphire-700/65"
            }`}
          >
            <TextAa size={19} weight="bold" />
          </motion.button>

          <div className="relative flex-1 min-w-0 min-h-8.5 flex items-center py-1 px-0.5">
            {!draft && !isComposing && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0.5 top-1/2 -translate-y-1/2 truncate text-sm leading-[1.55] tracking-[-0.006em] text-sapphire-400 select-none"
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
              className="relative z-10 w-full min-h-[1.55em] max-h-36 overflow-y-auto scrollbar-none text-sm leading-[1.55] tracking-[-0.006em] text-sapphire-50 caret-sapphire-50 selection:bg-sapphire-500/30 whitespace-pre-wrap [overflow-wrap:anywhere] focus:outline-none"
            />
          </div>

          <div className="shrink-0 flex items-center gap-1">
            {!isEditing && (
              <motion.button
                type="button"
                whileTap={{ scale: 0.92 }}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => fileInputRef.current?.click()}
                disabled={!connected}
                title="Attach P2P files"
                aria-label="Attach P2P files"
                className={`hidden @[430px]:flex h-8.5 w-8.5 rounded-xl transition-colors cursor-pointer items-center justify-center disabled:opacity-45 disabled:cursor-default ${
                  pendingFiles.length > 0
                    ? "bg-sky-500/18 text-sky-600 dark:text-sky-400 ring-1 ring-inset ring-sky-500/35"
                    : "text-sapphire-300 hover:text-sapphire-50 hover:bg-sapphire-700/65"
                }`}
              >
                <Paperclip size={19} weight="bold" />
              </motion.button>
            )}
            {!isEditing && (
              <motion.button
                type="button"
                whileTap={{ scale: 0.92 }}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => (isRecording ? stopRecording(false) : startRecording())}
                disabled={!connected}
                title={isRecording ? "Stop recording" : "Record voice note"}
                aria-label={isRecording ? "Stop recording" : "Record voice note"}
                className={`hidden @[430px]:flex h-8.5 w-8.5 rounded-xl transition-colors cursor-pointer items-center justify-center disabled:opacity-45 disabled:cursor-default ${
                  isRecording
                    ? "bg-rose-600 hover:bg-rose-500 text-white shadow-xs ring-1 ring-inset ring-rose-400/35"
                    : "text-sapphire-300 hover:text-sapphire-50 hover:bg-sapphire-700/65"
                }`}
              >
                <Microphone size={19} weight={isRecording ? "fill" : "bold"} />
              </motion.button>
            )}
            <motion.button
              ref={emojiButtonRef}
              type="button"
              whileTap={{ scale: 0.92 }}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setShowEmojiPicker((v) => !v)}
              title="Insert emoji"
              aria-label="Insert emoji"
              aria-expanded={showEmojiPicker}
              className={`hidden @[430px]:flex h-8.5 w-8.5 rounded-xl transition-colors cursor-pointer items-center justify-center ${
                showEmojiPicker
                  ? "bg-zinc-700/90 dark:bg-zinc-200 text-sapphire-50 ring-1 ring-inset ring-zinc-500/60 dark:ring-zinc-400/70"
                  : "text-sapphire-300 hover:text-sapphire-50 hover:bg-sapphire-700/65"
              }`}
            >
              <Smiley size={19} weight={showEmojiPicker ? "fill" : "bold"} />
            </motion.button>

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
            className="h-8.5 w-8.5 rounded-xl flex items-center justify-center bg-sapphire-50 hover:bg-sapphire-200 text-sapphire-900 disabled:bg-zinc-800 disabled:text-zinc-500 dark:disabled:bg-zinc-200 dark:disabled:text-zinc-500 disabled:cursor-default cursor-pointer transition-colors shrink-0 ml-0.5"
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
      </div>
      </div>
    </motion.form>
  );
}
