import { describe, expect, test } from "bun:test";
import { MAX_FILES_PER_MESSAGE, validateP2PFiles } from "./p2pFile";

describe("validateP2PFiles", () => {
  test("accepts undefined or empty array", () => {
    expect(validateP2PFiles(undefined)).toEqual({ ok: true, files: [] });
    expect(validateP2PFiles([])).toEqual({ ok: true, files: [] });
  });

  test("normalizes valid file metadata", () => {
    const res = validateP2PFiles([
      { id: " f1 ", name: " report.pdf ", size: 1024.9, mimeType: "" },
    ]);
    expect(res).toEqual({
      ok: true,
      files: [
        {
          id: "f1",
          name: "report.pdf",
          size: 1024,
          mimeType: "application/octet-stream",
        },
      ],
    });
  });

  test("rejects more than MAX_FILES_PER_MESSAGE files", () => {
    const tooMany = Array.from({ length: MAX_FILES_PER_MESSAGE + 1 }, (_, i) => ({
      id: `f-${i}`,
      name: `file-${i}.bin`,
      size: 10,
      mimeType: "application/octet-stream",
    }));
    const res = validateP2PFiles(tooMany);
    expect(res.ok).toBe(false);
  });

  test("rejects duplicate ids, negative sizes, and empty names", () => {
    expect(
      validateP2PFiles([
        { id: "dup", name: "a.txt", size: 10, mimeType: "text/plain" },
        { id: "dup", name: "b.txt", size: 10, mimeType: "text/plain" },
      ]).ok
    ).toBe(false);

    expect(
      validateP2PFiles([{ id: "f1", name: "a.txt", size: -1, mimeType: "text/plain" }]).ok
    ).toBe(false);

    expect(
      validateP2PFiles([{ id: "f1", name: "   ", size: 10, mimeType: "text/plain" }]).ok
    ).toBe(false);
  });
});
