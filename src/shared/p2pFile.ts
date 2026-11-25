import type { P2PFileMeta } from "./types";

export const MAX_FILES_PER_MESSAGE = 10;
export const MAX_FILE_NAME_CHARS = 255;
export const MAX_MIME_TYPE_CHARS = 128;

/**
 * Validates and normalizes incoming P2P file metadata on the server.
 * Rejects non-arrays, >10 files, or entries missing a valid id, name, or finite non-negative size.
 */
export function validateP2PFiles(
  rawFiles: unknown
): { ok: true; files: P2PFileMeta[] } | { ok: false; error: string } {
  if (rawFiles === undefined || rawFiles === null) {
    return { ok: true, files: [] };
  }
  if (!Array.isArray(rawFiles)) {
    return { ok: false, error: "Invalid files payload" };
  }
  if (rawFiles.length > MAX_FILES_PER_MESSAGE) {
    return {
      ok: false,
      error: `You can attach at most ${MAX_FILES_PER_MESSAGE} files per message`,
    };
  }

  const normalized: P2PFileMeta[] = [];
  const seenIds = new Set<string>();

  for (const item of rawFiles) {
    if (!item || typeof item !== "object") {
      return { ok: false, error: "Invalid file attachment metadata" };
    }
    const candidate = item as Partial<P2PFileMeta>;
    const id = typeof candidate.id === "string" ? candidate.id.trim() : "";
    const name = typeof candidate.name === "string" ? candidate.name.trim() : "";
    const size = candidate.size;
    const mimeType =
      typeof candidate.mimeType === "string"
        ? candidate.mimeType.trim().slice(0, MAX_MIME_TYPE_CHARS)
        : "application/octet-stream";

    if (!id || id.length > 128 || seenIds.has(id)) {
      return { ok: false, error: "Invalid file identifier" };
    }
    if (!name || name.length > MAX_FILE_NAME_CHARS) {
      return { ok: false, error: "Invalid file name" };
    }
    if (typeof size !== "number" || !Number.isFinite(size) || size < 0) {
      return { ok: false, error: "Invalid file size" };
    }

    seenIds.add(id);
    normalized.push({
      id,
      name,
      size: Math.floor(size),
      mimeType: mimeType || "application/octet-stream",
    });
  }

  return { ok: true, files: normalized };
}
