import { motion } from "motion/react";
import { Copy, Trash, X } from "@phosphor-icons/react";
import { fastEase } from "../../lib/motion";

interface SelectionActionBarProps {
  selectedCount: number;
  deletableCount: number;
  onCancel: () => void;
  onCopy: () => void;
  onDelete: () => void;
}

export function SelectionActionBar({
  selectedCount,
  deletableCount,
  onCancel,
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
      className="ruff-composer-bar pointer-events-none px-3 sm:px-5 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:pb-2.5 pt-0 w-full max-w-[calc(38rem+1.5rem)] sm:max-w-[calc(38rem+2.5rem)] mx-auto"
    >
      <div className="pointer-events-auto flex items-center justify-between gap-2 sm:gap-3 rounded-2xl border border-cobalt-500/40 bg-sapphire-850 px-3 sm:px-4 py-2.5 shadow-[var(--shadow-composer)]">
        <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
          <motion.button
            type="button"
            onClick={onCancel}
            className="h-7 w-7 rounded-full text-sapphire-300 hover:text-sapphire-50 hover:bg-sapphire-800 flex items-center justify-center transition cursor-pointer shrink-0"
            title="Cancel selection"
            aria-label="Cancel selection"
          >
            <X size={18} weight="bold" />
          </motion.button>
          <span className="text-xs sm:text-sm font-medium text-sapphire-50 truncate">
            {selectedCount} selected
          </span>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <motion.button
            type="button"
            disabled={selectedCount === 0}
            onClick={onCopy}
            title="Copy selected"
            aria-label="Copy selected"
            className="px-2.5 sm:px-3 py-1.5 rounded-full bg-sapphire-800 hover:bg-sapphire-750 text-xs font-medium text-sapphire-100 flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
          >
            <Copy size={16} />
            <span className="hidden sm:inline">Copy</span>
          </motion.button>
          {deletableCount > 0 && (
            <motion.button
              type="button"
              onClick={onDelete}
              title={`Delete (${deletableCount})`}
              aria-label={`Delete ${deletableCount} selected`}
              className="px-2.5 sm:px-3 py-1.5 rounded-full bg-red-700 hover:bg-red-800 text-xs font-semibold text-white flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Trash size={16} />
              <span className="hidden sm:inline">Delete</span> ({deletableCount})
            </motion.button>
          )}
        </div>
      </div>
    </motion.div>
  );
}
