import { AnimatePresence, motion } from "motion/react";
import { CheckCircle, DownloadSimple, X } from "@phosphor-icons/react";
import type { DownloadQueueState, FileTransferState } from "../../hooks/useFileTransfer";
import { formatTransferSpeed } from "../../lib/fileTransfer";
import { fastEase, popSpring, snappySpring } from "../../lib/motion";

interface DownloadBarProps {
  variant: "docked" | "floating";
  queueState: DownloadQueueState;
  activeTransfer?: FileTransferState;
  onCancel: () => void;
  onOpenFiles?: () => void;
}

export function DownloadBar({
  variant,
  queueState,
  activeTransfer,
  onCancel,
  onOpenFiles,
}: DownloadBarProps) {
  const isQueueActive = queueState.active;
  const isSingleActive =
    !isQueueActive &&
    Boolean(
      activeTransfer &&
        (activeTransfer.status === "connecting" || activeTransfer.status === "transferring")
    );
  const isCompleted = !isQueueActive && !isSingleActive && queueState.justCompleted;
  const visible = isQueueActive || isSingleActive || isCompleted;

  const title = isCompleted
    ? `Downloaded ${queueState.completedCount} ${
        queueState.completedCount === 1 ? "file" : "files"
      }`
    : isQueueActive
    ? queueState.currentFileName ?? "Downloading files..."
    : activeTransfer?.fileName ?? "Downloading...";

  const progress = isCompleted
    ? 100
    : isQueueActive
    ? activeTransfer?.status === "transferring"
      ? Math.round(
          ((queueState.completedCount + activeTransfer.progress / 100) /
            Math.max(1, queueState.totalCount)) *
            100
        )
      : queueState.overallProgress
    : activeTransfer?.progress ?? 0;

  const speedBps = activeTransfer?.speedBps ?? queueState.speedBps ?? 0;
  const isConnecting = activeTransfer?.status === "connecting";

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key={`download-bar-${variant}`}
          initial={{ opacity: 0, y: 10, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 8, scale: 0.96 }}
          transition={snappySpring}
          className={
            variant === "floating"
              ? "fixed top-16 right-3 sm:top-auto sm:bottom-24 sm:right-4 z-40 w-72 max-w-[calc(100vw-1.5rem)] rounded-xl border border-sapphire-700/75 bg-sapphire-850/95 backdrop-blur-xl p-3 shadow-2xl"
              : "shrink-0 px-3.5 pb-3.5 pt-3 border-t border-sapphire-700/60"
          }
        >
          <div className="flex items-center gap-2.5">
            <motion.div
              animate={
                isCompleted
                  ? { scale: [0.8, 1.15, 1] }
                  : isConnecting
                  ? { scale: [1, 1.08, 1] }
                  : { scale: 1 }
              }
              transition={
                isCompleted
                  ? popSpring
                  : { repeat: isConnecting ? Infinity : 0, duration: 1.2 }
              }
              className={`h-7 w-7 rounded-lg flex items-center justify-center shrink-0 ${
                isCompleted
                  ? "bg-emerald-600 text-white dark:bg-emerald-500 dark:text-zinc-950"
                  : "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
              }`}
            >
              {isCompleted ? (
                <CheckCircle size={16} weight="bold" />
              ) : (
                <DownloadSimple size={15} weight="bold" />
              )}
            </motion.div>

            <button
              type="button"
              onClick={onOpenFiles}
              disabled={!onOpenFiles}
              className={`min-w-0 flex-1 text-left ${
                onOpenFiles ? "cursor-pointer" : "cursor-default"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-sapphire-100 truncate">{title}</p>
                {isQueueActive && (
                  <span className="text-[11px] font-mono tabular-nums text-blue-600 dark:text-blue-400 shrink-0">
                    {Math.min(queueState.completedCount + 1, queueState.totalCount)}/
                    {queueState.totalCount}
                  </span>
                )}
              </div>
              <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-sapphire-300 mt-0.5">
                <span>
                  {isCompleted
                    ? "All downloads complete"
                    : isConnecting
                    ? "Connecting P2P..."
                    : `${progress}%`}
                </span>
                {!isCompleted && speedBps > 0 && (
                  <span>{formatTransferSpeed(speedBps)}</span>
                )}
              </div>
            </button>

            {!isCompleted && (
              <motion.button
                type="button"
                whileTap={{ scale: 0.88 }}
                onClick={onCancel}
                title="Cancel download"
                aria-label="Cancel download"
                className="p-1.5 rounded-lg text-sapphire-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/15 transition-colors cursor-pointer shrink-0"
              >
                <X size={14} weight="bold" />
              </motion.button>
            )}
          </div>

          <div className="mt-2 h-1.5 w-full rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
            <motion.div
              className={`h-full rounded-full ${
                isCompleted
                  ? "bg-emerald-600 dark:bg-emerald-400"
                  : isConnecting
                  ? "bg-blue-600/75 dark:bg-blue-400/75 animate-pulse"
                  : "bg-zinc-900 dark:bg-zinc-100"
              }`}
              initial={{ width: 0 }}
              animate={{ width: isConnecting ? "30%" : `${progress}%` }}
              transition={fastEase}
            />
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
