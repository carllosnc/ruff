export interface FormatAction {
  id: "bold" | "italic" | "underline" | "strike" | "highlight" | "code" | "codeblock";
  label: string;
  shortcut: string;
  prefix: string;
  suffix: string;
}

export const FORMAT_ACTIONS: FormatAction[] = [
  { id: "bold", label: "Bold", shortcut: "Ctrl+B", prefix: "**", suffix: "**" },
  { id: "italic", label: "Italic", shortcut: "Ctrl+I", prefix: "*", suffix: "*" },
  {
    id: "underline",
    label: "Underline",
    shortcut: "Ctrl+U",
    prefix: "__",
    suffix: "__",
  },
  {
    id: "strike",
    label: "Strikethrough",
    shortcut: "Ctrl+Shift+X",
    prefix: "~~",
    suffix: "~~",
  },
  {
    id: "highlight",
    label: "Highlight",
    shortcut: "Ctrl+Shift+H",
    prefix: "==",
    suffix: "==",
  },
  { id: "code", label: "Inline code", shortcut: "Ctrl+E", prefix: "`", suffix: "`" },
  {
    id: "codeblock",
    label: "Code block",
    shortcut: "```",
    prefix: "```\n",
    suffix: "\n```",
  },
];

export function applyFormatToSelection(
  value: string,
  start: number,
  end: number,
  prefix: string,
  suffix: string
): { nextValue: string; nextStart: number; nextEnd: number } {
  if (start === end) {
    const nextValue = value.slice(0, start) + prefix + suffix + value.slice(end);
    const cursor = start + prefix.length;
    return { nextValue, nextStart: cursor, nextEnd: cursor };
  }

  const rawSelected = value.slice(start, end);

  // Keep accidental leading/trailing whitespace outside the formatting markers
  // (e.g. double-clicking or dragging over a word with surrounding spaces).
  const leadingSpaces = rawSelected.match(/^\s*/)?.[0].length ?? 0;
  const trailingSpaces = rawSelected.match(/\s*$/)?.[0].length ?? 0;

  if (leadingSpaces + trailingSpaces >= rawSelected.length) {
    // Selection is whitespace-only: insert empty markers at selection start
    const nextValue = value.slice(0, start) + prefix + suffix + value.slice(end);
    const cursor = start + prefix.length;
    return { nextValue, nextStart: cursor, nextEnd: cursor };
  }

  const coreStart = start + leadingSpaces;
  const coreEnd = end - trailingSpaces;
  const core = value.slice(coreStart, coreEnd);

  // Case 1: characters immediately surrounding the trimmed core match prefix/suffix -> toggle off
  const before = value.slice(Math.max(0, coreStart - prefix.length), coreStart);
  const after = value.slice(coreEnd, coreEnd + suffix.length);
  if (before === prefix && after === suffix) {
    const nextValue =
      value.slice(0, coreStart - prefix.length) +
      core +
      value.slice(coreEnd + suffix.length);
    return {
      nextValue,
      nextStart: coreStart - prefix.length,
      nextEnd: coreEnd - prefix.length,
    };
  }

  // Case 2: trimmed core itself starts & ends with prefix/suffix -> toggle off
  if (
    core.length >= prefix.length + suffix.length &&
    core.startsWith(prefix) &&
    core.endsWith(suffix)
  ) {
    const unwrapped = core.slice(prefix.length, core.length - suffix.length);
    const nextValue = value.slice(0, coreStart) + unwrapped + value.slice(coreEnd);
    return {
      nextValue,
      nextStart: coreStart,
      nextEnd: coreStart + unwrapped.length,
    };
  }

  // Case 3: wrap trimmed core and keep inner text highlighted
  const nextValue =
    value.slice(0, coreStart) + prefix + core + suffix + value.slice(coreEnd);
  return {
    nextValue,
    nextStart: coreStart + prefix.length,
    nextEnd: coreEnd + prefix.length,
  };
}
