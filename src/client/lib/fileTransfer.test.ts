import { describe, expect, test } from "bun:test";
import type { ChatMessage } from "../../shared/types";
import {
  extractRoomFiles,
  formatFileSize,
  formatTransferSpeed,
  getFileCategory,
  isFileAvailable,
} from "./fileTransfer";

describe("fileTransfer helpers", () => {
  test("formatFileSize formats bytes cleanly", () => {
    expect(formatFileSize(0)).toBe("0 B");
    expect(formatFileSize(512)).toBe("512 B");
    expect(formatFileSize(1536)).toBe("1.50 KB");
    expect(formatFileSize(12 * 1024 * 1024)).toBe("12.0 MB");
    expect(formatFileSize(2.5 * 1024 * 1024 * 1024)).toBe("2.50 GB");
  });

  test("formatTransferSpeed appends /s", () => {
    expect(formatTransferSpeed(0)).toBe("0 B/s");
    expect(formatTransferSpeed(2 * 1024 * 1024)).toBe("2.00 MB/s");
  });

  test("getFileCategory classifies by mime and extension", () => {
    expect(getFileCategory("image/png", "photo.png")).toBe("image");
    expect(getFileCategory("video/mp4", "clip.mp4")).toBe("video");
    expect(getFileCategory("audio/mpeg", "song.mp3")).toBe("audio");
    expect(getFileCategory("application/octet-stream", "bundle.zip")).toBe("archive");
    expect(getFileCategory("application/octet-stream", "app.tsx")).toBe("code");
    expect(getFileCategory("application/pdf", "spec.pdf")).toBe("document");
    expect(getFileCategory("application/octet-stream", "weights.bin")).toBe("generic");
  });

  test("extractRoomFiles returns file embeds newest first", () => {
    const msgs: ChatMessage[] = [
      {
        id: "m1",
        user_id: "u1",
        user_name: "Alice",
        user_avatar: null,
        content: "",
        parent_id: null,
        pinned_at: null,
        forwarded_from: null,
        created_at: 100,
        updated_at: null,
        reactions: [],
        embeds: [
          {
            type: "file",
            url: "p2p://f1",
            file: { id: "f1", name: "a.txt", size: 10, mimeType: "text/plain" },
          },
        ],
      },
      {
        id: "m2",
        user_id: "u2",
        user_name: "Bob",
        user_avatar: null,
        content: "",
        parent_id: null,
        pinned_at: null,
        forwarded_from: null,
        created_at: 200,
        updated_at: null,
        reactions: [],
        embeds: [
          {
            type: "file",
            url: "p2p://f2",
            file: { id: "f2", name: "b.zip", size: 200, mimeType: "application/zip" },
          },
        ],
      },
    ];
    const extracted = extractRoomFiles(msgs);
    expect(extracted.map((x) => x.file.id)).toEqual(["f2", "f1"]);
  });

  test("isFileAvailable respects local file ownership and online presence", () => {
    const online = new Set(["u2"]);
    expect(isFileAvailable("u1", "u1", online, true, false)).toBe(true);
    expect(isFileAvailable("u1", "u1", online, false, false)).toBe(false);
    expect(isFileAvailable("u2", "u1", online, false, false)).toBe(true);
    expect(isFileAvailable("u2", "u1", online, false, true)).toBe(false);
    expect(isFileAvailable("u3", "u1", online, false, false)).toBe(false);
  });
});
