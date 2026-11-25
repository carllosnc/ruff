import type { ChatMessage, P2PFileMeta } from "../../shared/types";

export const FILE_CHUNK_SIZE = 64 * 1024; // 64 KB
export const MAX_BLOB_FALLBACK_BYTES = 500 * 1024 * 1024; // 500 MB
export const FILE_OFFER_TIMEOUT_MS = 8000;

export type FileCategory =
  | "image"
  | "video"
  | "audio"
  | "archive"
  | "code"
  | "document"
  | "generic";

export interface RoomFileItem {
  file: P2PFileMeta;
  messageId: string;
  senderId: string;
  senderName: string;
  createdAt: number;
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const idx = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / 1024 ** idx;
  if (idx === 0) return `${Math.round(value)} B`;
  return `${value >= 100 ? value.toFixed(0) : value >= 10 ? value.toFixed(1) : value.toFixed(2)} ${units[idx]}`;
}

export function formatTransferSpeed(bytesPerSec: number): string {
  if (!Number.isFinite(bytesPerSec) || bytesPerSec <= 0) return "0 B/s";
  return `${formatFileSize(bytesPerSec)}/s`;
}

const ARCHIVE_EXTS = new Set(["zip", "rar", "7z", "tar", "gz", "bz2", "xz"]);
const CODE_EXTS = new Set([
  "ts",
  "tsx",
  "js",
  "jsx",
  "py",
  "rs",
  "go",
  "java",
  "c",
  "cpp",
  "h",
  "css",
  "html",
  "json",
  "yaml",
  "yml",
  "toml",
  "md",
  "sh",
  "sql",
]);
const DOC_EXTS = new Set(["pdf", "doc", "docx", "xls", "xlsx", "ppt", "pptx", "txt", "csv"]);

export function getFileCategory(mimeType: string, fileName: string): FileCategory {
  const mime = (mimeType || "").toLowerCase();
  if (mime.startsWith("image/")) return "image";
  if (mime.startsWith("video/")) return "video";
  if (mime.startsWith("audio/")) return "audio";

  const ext = fileName.includes(".") ? fileName.split(".").pop()?.toLowerCase() ?? "" : "";
  if (ARCHIVE_EXTS.has(ext) || mime.includes("zip") || mime.includes("compressed")) {
    return "archive";
  }
  if (CODE_EXTS.has(ext) || mime.includes("javascript") || mime.includes("json")) {
    return "code";
  }
  if (DOC_EXTS.has(ext) || mime.includes("pdf") || mime.startsWith("text/")) {
    return "document";
  }
  return "generic";
}

export function extractRoomFiles(messages: ChatMessage[]): RoomFileItem[] {
  const items: RoomFileItem[] = [];
  for (let i = messages.length - 1; i >= 0; i--) {
    const msg = messages[i];
    if (!msg.embeds || msg.embeds.length === 0) continue;
    for (const embed of msg.embeds) {
      if (embed.type === "file" && embed.file) {
        items.push({
          file: embed.file,
          messageId: msg.id,
          senderId: msg.user_id,
          senderName: msg.user_name,
          createdAt: msg.created_at,
        });
      }
    }
  }
  return items;
}

export function isFileAvailable(
  senderId: string,
  currentUserId: string,
  onlineUserIds: Set<string>,
  hasLocalFile: boolean,
  markedUnavailable: boolean
): boolean {
  if (markedUnavailable) return false;
  if (senderId === currentUserId) return hasLocalFile;
  return onlineUserIds.has(senderId);
}
