import { useEffect, useRef } from "react";
import { motion } from "motion/react";
import { fastEase } from "../../lib/motion";

const EMOJI_SECTIONS = [
  {
    label: "Smileys",
    emojis: [
      "😀", "😄", "😁", "😂", "🤣", "😊", "😇", "🥰",
      "😍", "😘", "😜", "🤔", "🤨", "😐", "🙄", "😮",
      "😢", "😭", "🤯", "🥳", "😎", "🤓", "😴", "🫠",
    ],
  },
  {
    label: "Gestures & Hearts",
    emojis: [
      "👍", "👎", "👏", "🙌", "🤝", "🙏", "💪", "👀",
      "❤️", "🧡", "💛", "💚", "💙", "💜", "🖤", "💯",
    ],
  },
  {
    label: "Celebration & Extras",
    emojis: [
      "🔥", "✨", "🎉", "🚀", "⚡", "✅", "❌", "⚠️",
      "💡", "📌", "🎵", "☕", "🍕", "🏆", "🎯", "💬",
    ],
  },
] as const;

interface EmojiPickerPopoverProps {
  onSelect: (emoji: string) => void;
  onClose: () => void;
  anchorRef: React.RefObject<HTMLElement | null>;
}

export function EmojiPickerPopover({
  onSelect,
  onClose,
  anchorRef,
}: EmojiPickerPopoverProps) {
  const popoverRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        popoverRef.current?.contains(target) ||
        anchorRef.current?.contains(target)
      ) {
        return;
      }
      onClose();
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [onClose, anchorRef]);

  return (
    <motion.div
      ref={popoverRef}
      role="dialog"
      aria-label="Emoji picker"
      initial={{ opacity: 0, y: 6, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 6, scale: 0.96 }}
      transition={fastEase}
      onMouseDown={(e) => e.preventDefault()}
      className="pointer-events-auto absolute bottom-full right-0 mb-2 z-30 w-68 max-w-[calc(100vw-2rem)] max-h-72 overflow-y-auto overscroll-contain scrollbar-none rounded-2xl border border-sapphire-700/80 bg-sapphire-900/95 backdrop-blur-xl shadow-2xl p-2.5 space-y-2.5"
    >
      {EMOJI_SECTIONS.map((section) => (
        <div key={section.label}>
          <p className="px-1 pb-1 text-[10px] font-semibold uppercase tracking-wider text-sapphire-300">
            {section.label}
          </p>
          <div className="grid grid-cols-8 gap-0.5">
            {section.emojis.map((emoji) => (
              <button
                key={emoji}
                type="button"
                onClick={() => onSelect(emoji)}
                className="h-7.5 w-7.5 rounded-lg flex items-center justify-center text-lg leading-none hover:bg-sapphire-800/80 active:scale-90 transition-transform cursor-pointer"
                aria-label={`Insert ${emoji}`}
              >
                {emoji}
              </button>
            ))}
          </div>
        </div>
      ))}
    </motion.div>
  );
}
