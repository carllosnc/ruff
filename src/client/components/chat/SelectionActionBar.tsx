import { motion } from "motion/react";
import { Copy, ShareFat, Trash, X } from "@phosphor-icons/react";
import { fastEase } from "../../lib/motion";

interface SelectionActionBarProps {
  selectedCount: number;
  deletableCount: number;
  onCancel: () => void;
  onForward: () => void;
  onCopy: () => void;
  onDelete: () => void;
}

export function SelectionActionBar({
  selectedCount,
  deletableCount,
  onCancel,
  onForward,
  onCopy,
  onDelete,
}: SelectionActionBarProps) {
  return (
    <motion.div
      key="select-bar"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 10 }}
      transition={fastEase}
      className="ruff-composer-bar pointer-events-none px-5 pb-4 pt-0 w-full max-w-[calc(48rem+2.5rem)] mx-auto"
    >
      <div className="pointer-events-auto flex items-center justify-between gap-3 rounded-2xl border border-cobalt-500/40 bg-sapphire-850 px-4 py-2.5 shadow-[var(--shadow-composer)]">
        <div className="flex items-center gap-2.5">
          <motion.button
            type="button"
            whileTap={{ scale: 0.9 }}
            onClick={onCancel}
            className="p-1 rounded-md text-sapphire-300 hover:text-sapphire-50 hover:bg-sapphire-800 transition cursor-pointer"
            title="Cancel selection"
            aria-label="Cancel selection"
          >
            <X size={18} weight="bold" />
          </motion.button>
          <span className="text-sm font-medium text-sapphire-50">
            {selectedCount} selected
          </span>
        </div>

        <div className="flex items-center gap-2">
          <motion.button
            type="button"
            whileTap={{ scale: 0.95 }}
            disabled={selectedCount === 0}
            onClick={onForward}
            className="px-3 py-1.5 rounded-lg bg-sapphire-800 hover:bg-sapphire-750 text-xs font-medium text-sapphire-100 flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
          >
            <ShareFat size={16} />
            Forward
          </motion.button>
          <motion.button
            type="button"
            whileTap={{ scale: 0.95 }}
            disabled={selectedCount === 0}
            onClick={onCopy}
            className="px-3 py-1.5 rounded-lg bg-sapphire-800 hover:bg-sapphire-750 text-xs font-medium text-sapphire-100 flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
          >
            <Copy size={16} />
            Copy
          </motion.button>
          {deletableCount > 0 && (
            <motion.button
              type="button"
              whileTap={{ scale: 0.95 }}
              onClick={onDelete}
              className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-xs font-semibold text-white flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Trash size={16} />
              Delete ({deletableCount})
            </motion.button>
          )}
        </div>
      </div>
    </motion.div>
  );
}
