import { AnimatePresence, motion } from "motion/react";
import {
  ArrowClockwise,
  Check,
  CircleNotch,
  DownloadSimple,
  File,
  FileAudio,
  FileCode,
  FileImage,
  FileText,
  FileVideo,
  FileZip,
  HardDrive,
  WarningCircle,
  X,
} from "@phosphor-icons/react";
import type { P2PFileMeta } from "../../../shared/types";
import type { FileTransferState } from "../../hooks/useFileTransfer";
import {
  formatFileSize,
  formatTransferSpeed,
  getFileCategory,
  type FileCategory,
} from "../../lib/fileTransfer";
import { fastEase, popSpring, snappySpring } from "../../lib/motion";

interface FileTransferCardProps {
  file: P2PFileMeta;
  available: boolean;
  isOwn: boolean;
  transfer?: FileTransferState;
  onDownload: () => void;
  onCancel: () => void;
}

function CategoryIcon({ category }: { category: FileCategory }) {
  switch (category) {
    case "image":
      return <FileImage size={24} weight="bold" />;
    case "video":
      return <FileVideo size={24} weight="bold" />;
    case "audio":
      return <FileAudio size={24} weight="bold" />;
    case "archive":
      return <FileZip size={24} weight="bold" />;
    case "code":
      return <FileCode size={24} weight="bold" />;
    case "document":
      return <FileText size={24} weight="bold" />;
    default:
      return <File size={24} weight="bold" />;
  }
}

export function FileTransferCard({
  file,
  available,
  isOwn,
  transfer,
  onDownload,
  onCancel,
}: FileTransferCardProps) {
  const category = getFileCategory(file.mimeType, file.name);
  const status = transfer?.status ?? "idle";
  const isConnecting = status === "connecting";
  const isTransferring = status === "transferring";
  const isActive = isConnecting || isTransferring;
  const isCompleted = status === "completed";
  const isError = status === "error";
  const isUnavailable = !available || status === "unavailable";
  const progress = transfer?.progress ?? 0;

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 4, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={fastEase}
      className={`group/file relative w-full max-w-[330px] rounded-xl px-3 py-2.5 shadow-[0_4px_14px_-4px_rgba(9,9,11,0.16),0_1px_4px_-1px_rgba(9,9,11,0.08)] bg-gradient-to-b from-white via-white/95 to-zinc-100/95 dark:bg-none dark:shadow-none overflow-hidden ${
        isOwn ? "dark:bg-[#111b36]" : "dark:bg-[#242429]"
      }`}
    >
      <div className="flex items-center gap-2.5">
        <motion.div
          animate={
            isConnecting
              ? { scale: [1, 1.06, 1] }
              : isCompleted
              ? { scale: [1, 1.12, 1] }
              : { scale: 1 }
          }
          transition={
            isConnecting
              ? { repeat: Infinity, duration: 1.4, ease: "easeInOut" }
              : snappySpring
          }
          className={`flex items-center justify-center shrink-0 ${
            isCompleted
              ? "text-emerald-600 dark:text-emerald-400"
              : isActive
              ? "text-blue-600 dark:text-blue-400"
              : isUnavailable
              ? isOwn
                ? "text-zinc-400 dark:text-[#7b8eb3]"
                : "text-zinc-400 dark:text-zinc-500"
              : isOwn
              ? "text-zinc-700 dark:text-[#93a7cc]"
              : "text-zinc-700 dark:text-zinc-400"
          }`}
        >
          <CategoryIcon category={category} />
        </motion.div>

        <div className="min-w-0 flex-1">
          <p
            className={`text-xs font-semibold truncate ${
              isUnavailable
                ? "text-zinc-900 dark:text-slate-200"
                : "text-zinc-900 dark:text-zinc-100"
            }`}
            title={file.name}
          >
            {file.name}
          </p>
          <div
            className={`flex items-center gap-1.5 mt-0.5 text-[11px] font-mono tabular-nums ${
              isOwn
                ? "text-zinc-500 dark:text-[#8b9fc2]"
                : "text-zinc-500 dark:text-zinc-400"
            }`}
          >
            <span>{formatFileSize(file.size)}</span>
            <span className="text-zinc-300 dark:text-slate-400/40">•</span>
            {isTransferring ? (
              <span className="text-blue-700 dark:text-blue-400 font-medium flex items-center gap-1">
                {progress}%
                {transfer?.speedBps ? ` · ${formatTransferSpeed(transfer.speedBps)}` : ""}
                {transfer?.streamingToDisk && (
                  <span title="Streaming directly to disk" className="inline-flex items-center">
                    <HardDrive size={11} weight="bold" />
                  </span>
                )}
              </span>
            ) : isConnecting ? (
              <span className="text-blue-700 dark:text-blue-400 font-medium animate-pulse">
                Connecting…
              </span>
            ) : isCompleted ? (
              <span className="text-emerald-700 dark:text-emerald-400 font-medium">Saved</span>
            ) : isError ? (
              <span
                className="text-rose-600 dark:text-rose-400 font-medium truncate"
                title={transfer?.error}
              >
                {transfer?.error ?? "Transfer failed"}
              </span>
            ) : isUnavailable ? (
              <span className="text-amber-700 dark:text-amber-400 font-medium">Unavailable</span>
            ) : (
              <span className="flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-medium">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-600 dark:bg-emerald-400" />
                {isOwn ? "Sharing" : "P2P Ready"}
              </span>
            )}
          </div>
        </div>

        <div className="shrink-0">
          <AnimatePresence mode="wait" initial={false}>
            {isActive ? (
              <motion.button
                key="cancel"
                type="button"
                initial={{ opacity: 0, scale: 0.85 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.85 }}
                whileTap={{ scale: 0.9 }}
                transition={fastEase}
                onClick={onCancel}
                title="Cancel download"
                aria-label={`Cancel download of ${file.name}`}
                className="h-8 w-8 text-zinc-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400 flex items-center justify-center transition-colors cursor-pointer"
              >
                {isConnecting ? (
                  <CircleNotch size={18} weight="bold" className="animate-spin" />
                ) : (
                  <X size={18} weight="bold" />
                )}
              </motion.button>
            ) : isCompleted ? (
              <motion.button
                key="completed"
                type="button"
                initial={{ opacity: 0, scale: 0.7 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.85 }}
                whileTap={{ scale: 0.92 }}
                transition={popSpring}
                onClick={onDownload}
                disabled={isUnavailable}
                title="Saved — click to download again"
                aria-label={`Download ${file.name} again`}
                className="h-8 w-8 text-emerald-600 hover:text-emerald-700 dark:text-emerald-400 dark:hover:text-emerald-300 flex items-center justify-center transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-default"
              >
                <Check size={19} weight="bold" />
              </motion.button>
            ) : isError ? (
              <motion.button
                key="retry"
                type="button"
                initial={{ opacity: 0, scale: 0.85 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.85 }}
                whileTap={{ scale: 0.92 }}
                transition={fastEase}
                onClick={onDownload}
                disabled={isUnavailable}
                title="Retry download"
                aria-label={`Retry download of ${file.name}`}
                className="h-8 w-8 text-rose-600 hover:text-rose-700 dark:text-rose-400 dark:hover:text-rose-300 flex items-center justify-center transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-default"
              >
                <ArrowClockwise size={18} weight="bold" />
              </motion.button>
            ) : isUnavailable ? (
              <motion.span
                key="unavailable"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="h-8 w-8 text-amber-600 dark:text-amber-400 flex items-center justify-center"
                title="Sender left the room"
              >
                <WarningCircle size={20} weight="bold" />
              </motion.span>
            ) : (
              <motion.button
                key="download"
                type="button"
                initial={{ opacity: 0, scale: 0.85 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.85 }}
                whileTap={{ scale: 0.92 }}
                transition={snappySpring}
                onClick={onDownload}
                title={`Download ${file.name}`}
                aria-label={`Download ${file.name}`}
                className="h-8 w-8 text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300 flex items-center justify-center transition-colors cursor-pointer"
              >
                <DownloadSimple size={19} weight="bold" />
              </motion.button>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* Animated Progress Track */}
      <AnimatePresence initial={false}>
        {(isActive || isCompleted) && (
          <motion.div
            key="progress-track"
            initial={{ opacity: 0, height: 0, marginTop: 0 }}
            animate={{ opacity: 1, height: 4, marginTop: 8 }}
            exit={{ opacity: 0, height: 0, marginTop: 0 }}
            transition={fastEase}
            className="w-full rounded-full bg-zinc-200 dark:bg-white/10 overflow-hidden"
          >
            <motion.div
              className={`h-full rounded-full ${
                isCompleted
                  ? "bg-emerald-600 dark:bg-emerald-400"
                  : isConnecting
                  ? "bg-blue-600/75 dark:bg-blue-500/75 animate-pulse"
                  : "bg-blue-600 dark:bg-blue-500"
              }`}
              initial={{ width: 0 }}
              animate={{ width: isConnecting ? "35%" : `${progress}%` }}
              transition={{ duration: 0.18, ease: "easeOut" }}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
