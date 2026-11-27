import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  Check,
  DownloadSimple,
  File,
  FileAudio,
  FileCode,
  FileImage,
  FileText,
  FileVideo,
  FileZip,
  MagnifyingGlass,
  WarningCircle,
  X,
} from "@phosphor-icons/react";
import type { DownloadQueueState, FileTransferState } from "../../hooks/useFileTransfer";
import {
  formatFileSize,
  getFileCategory,
  type FileCategory,
  type RoomFileItem,
} from "../../lib/fileTransfer";
import { fastEase, snappySpring } from "../../lib/motion";
import { DownloadBar } from "./DownloadBar";

interface FilesPanelProps {
  open: boolean;
  files: RoomFileItem[];
  transfers: Record<string, FileTransferState>;
  queueState: DownloadQueueState;
  checkFileAvailable: (fileId: string, senderId: string) => boolean;
  onDownloadFile: (item: RoomFileItem) => void;
  onDownloadAll: (items: RoomFileItem[]) => void;
  onCancelTransfer: (fileId: string) => void;
  onCancelAll: () => void;
  onClose: () => void;
}

function SmallCategoryIcon({ category }: { category: FileCategory }) {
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

export function FilesPanel({
  open,
  files,
  transfers,
  queueState,
  checkFileAvailable,
  onDownloadFile,
  onDownloadAll,
  onCancelTransfer,
  onCancelAll,
  onClose,
}: FilesPanelProps) {
  const [query, setQuery] = useState("");

  const availableFiles = useMemo(
    () => files.filter((item) => checkFileAvailable(item.file.id, item.senderId)),
    [files, checkFileAvailable]
  );

  const filteredFiles = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return files;
    return files.filter(
      (item) =>
        item.file.name.toLowerCase().includes(q) ||
        item.senderName.toLowerCase().includes(q)
    );
  }, [files, query]);

  const activeTransfer = useMemo(() => {
    if (queueState.currentFileId) return transfers[queueState.currentFileId];
    return Object.values(transfers).find(
      (t) => t.status === "connecting" || t.status === "transferring"
    );
  }, [transfers, queueState.currentFileId]);

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            key="files-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="sm:hidden fixed inset-0 z-20 bg-slate-950/35 backdrop-blur-[1px]"
          />
          <motion.aside
            key="files-panel"
            initial={{ opacity: 0, x: 18, scale: 0.97 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: 14, scale: 0.97 }}
            transition={snappySpring}
            className="absolute top-[4.25rem] inset-x-3 sm:inset-x-auto sm:right-4 z-30 sm:w-80 max-h-[calc(100%-5.25rem)] flex flex-col overflow-hidden rounded-xl border border-sapphire-700/70 bg-sapphire-850/95 backdrop-blur-md shadow-2xl"
          >
          <div className="shrink-0 flex items-center justify-between gap-2 px-3.5 pt-3.5 pb-2.5">
            <div className="flex items-center gap-2 min-w-0">
              <h3 className="text-xs font-mono font-medium uppercase tracking-wider text-sapphire-200">
                Files ({files.length})
              </h3>
              {availableFiles.length > 0 && (
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                  {availableFiles.length} live
                </span>
              )}
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <motion.button
                type="button"
                whileTap={{ scale: 0.92 }}
                disabled={availableFiles.length === 0 || queueState.active}
                onClick={() => onDownloadAll(availableFiles)}
                title={
                  availableFiles.length === 0
                    ? "No available files to download"
                    : `Download all (${availableFiles.length})`
                }
                aria-label={
                  availableFiles.length === 0
                    ? "No available files to download"
                    : `Download all ${availableFiles.length} available files`
                }
                className="h-6 px-2 rounded-full bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-medium flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-default shadow-xs whitespace-nowrap"
              >
                <DownloadSimple size={12} weight="bold" />
                <span>Download all</span>
              </motion.button>
              <motion.button
                type="button"
                whileTap={{ scale: 0.9 }}
                onClick={onClose}
                className="p-1 rounded-md text-sapphire-400 hover:text-sapphire-100 hover:bg-sapphire-800 transition cursor-pointer"
                title="Close"
                aria-label="Close files panel"
              >
                <X size={16} weight="bold" />
              </motion.button>
            </div>
          </div>

          {files.length > 3 && (
            <div className="shrink-0 px-3.5 pb-2.5">
              <div className="relative">
                <MagnifyingGlass
                  size={14}
                  className="absolute left-2.5 top-1/2 -translate-y-1/2 text-sapphire-400 pointer-events-none"
                />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Filter files..."
                  className="w-full h-8 pl-8 pr-2.5 rounded-lg bg-sapphire-950/60 border border-sapphire-700/70 text-base sm:text-xs text-sapphire-100 placeholder:text-sapphire-400 focus:outline-none focus:border-blue-500/70"
                />
              </div>
            </div>
          )}

          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-3.5 pb-4 space-y-2.5">
            {filteredFiles.length === 0 ? (
              <div className="py-8 text-center px-3">
                <p className="text-xs text-sapphire-300">
                  {files.length === 0
                    ? "No files shared in this room yet."
                    : "No files match your filter."}
                </p>
                {files.length === 0 && (
                  <p className="text-[11px] text-sapphire-400 mt-1">
                    Drop files into chat or use the paperclip button to share P2P.
                  </p>
                )}
              </div>
            ) : (
              filteredFiles.map((item) => {
                const available = checkFileAvailable(item.file.id, item.senderId);
                const t = transfers[item.file.id];
                const status = t?.status ?? "idle";
                const isActive = status === "connecting" || status === "transferring";
                const isCompleted = status === "completed";
                const category = getFileCategory(item.file.mimeType, item.file.name);

                return (
                  <motion.div
                    key={item.file.id}
                    layout
                    transition={fastEase}
                    className="rounded-lg px-3 py-2.5 border border-sapphire-700/50 bg-sapphire-950/45"
                  >
                    <div className="flex items-center gap-3">
                      <div
                        className={`flex items-center justify-center shrink-0 ${
                          !available
                            ? "text-sapphire-400"
                            : isCompleted
                            ? "text-emerald-600 dark:text-emerald-400"
                            : isActive
                            ? "text-blue-600 dark:text-blue-400"
                            : "text-sapphire-200"
                        }`}
                      >
                        <SmallCategoryIcon category={category} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p
                          className="text-xs font-medium text-sapphire-100 truncate"
                          title={item.file.name}
                        >
                          {item.file.name}
                        </p>
                        <p className="text-[10px] font-mono text-sapphire-300 truncate">
                          {formatFileSize(item.file.size)} · {item.senderName}
                        </p>
                      </div>
                      {isActive ? (
                        <motion.button
                          type="button"
                          whileTap={{ scale: 0.9 }}
                          onClick={() => onCancelTransfer(item.file.id)}
                          title="Cancel"
                          aria-label={`Cancel ${item.file.name}`}
                          className="h-7 w-7 rounded-full bg-sapphire-800/80 hover:bg-rose-500/15 text-sapphire-300 hover:text-rose-600 dark:hover:text-rose-400 flex items-center justify-center cursor-pointer shrink-0"
                        >
                          <X size={14} weight="bold" />
                        </motion.button>
                      ) : !available ? (
                        <span
                          className="h-7 w-7 rounded-full bg-amber-400 text-amber-950 shadow-xs flex items-center justify-center shrink-0"
                          title="Unavailable (sender left)"
                        >
                          <WarningCircle size={15} weight="bold" />
                        </span>
                      ) : (
                        <motion.button
                          type="button"
                          whileTap={{ scale: 0.9 }}
                          onClick={() => onDownloadFile(item)}
                          title={isCompleted ? "Download again" : "Download"}
                          aria-label={`Download ${item.file.name}`}
                          className={`h-7 w-7 rounded-full flex items-center justify-center cursor-pointer shrink-0 transition-colors shadow-xs ${
                            isCompleted
                              ? "bg-emerald-600 hover:bg-emerald-700 text-white dark:bg-emerald-500 dark:hover:bg-emerald-400 dark:text-zinc-950"
                              : "bg-blue-600 hover:bg-blue-700 text-white"
                          }`}
                        >
                          {isCompleted ? (
                            <Check size={15} weight="bold" />
                          ) : (
                            <DownloadSimple size={15} weight="bold" />
                          )}
                        </motion.button>
                      )}
                    </div>
                    {isActive && (
                      <div className="mt-1.5 h-1 w-full rounded-full bg-sapphire-800/80 overflow-hidden">
                        <motion.div
                          className="h-full rounded-full bg-blue-500 dark:bg-blue-400"
                          initial={{ width: 0 }}
                          animate={{
                            width: status === "connecting" ? "30%" : `${t?.progress ?? 0}%`,
                          }}
                          transition={{ duration: 0.16 }}
                        />
                      </div>
                    )}
                  </motion.div>
                );
              })
            )}
          </div>

          <DownloadBar
            variant="docked"
            queueState={queueState}
            activeTransfer={activeTransfer}
            onCancel={() => {
              if (queueState.active) {
                onCancelAll();
              } else if (activeTransfer) {
                onCancelTransfer(activeTransfer.fileId);
              }
            }}
          />
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
