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
      className="p-4 pt-1"
    >
      <div className="flex items-center justify-between gap-3 rounded-xl border border-indigo-500/40 bg-slate-900 px-4 py-2.5 shadow-lg">
        <div className="flex items-center gap-2.5">
          <motion.button
            type="button"
            whileTap={{ scale: 0.9 }}
            onClick={onCancel}
            className="p-1 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
            title="Cancel selection"
            aria-label="Cancel selection"
          >
            <X size={18} weight="bold" />
          </motion.button>
          <span className="text-sm font-medium text-white">
            {selectedCount} selected
          </span>
        </div>

        <div className="flex items-center gap-2">
          <motion.button
            type="button"
            whileTap={{ scale: 0.95 }}
            disabled={selectedCount === 0}
            onClick={onForward}
            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
          >
            <ShareFat size={16} />
            Forward
          </motion.button>
          <motion.button
            type="button"
            whileTap={{ scale: 0.95 }}
            disabled={selectedCount === 0}
            onClick={onCopy}
            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
          >
            <Copy size={16} />
            Copy
          </motion.button>
          {deletableCount > 0 && (
            <motion.button
              type="button"
              whileTap={{ scale: 0.95 }}
              onClick={onDelete}
              className="px-3 py-1.5 rounded-lg bg-rose-500/20 border border-rose-500/30 hover:bg-rose-500/30 text-xs font-medium text-rose-300 flex items-center gap-1.5 cursor-pointer"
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
