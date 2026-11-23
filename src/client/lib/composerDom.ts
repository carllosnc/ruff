/**
 * Helpers for reading plain text and saving/restoring character-offset
 * selections inside a contentEditable composer element.
 */

export interface TextSelection {
  start: number;
  end: number;
}

const BLOCK_TAGS = new Set(["DIV", "P", "LI"]);

function isEmptyPlaceholderBr(el: HTMLElement): boolean {
  return el.childNodes.length === 1 && el.firstChild instanceof HTMLBRElement;
}

function collectText(node: Node, out: string[]): void {
  if (node.nodeType === Node.TEXT_NODE) {
    out.push((node.nodeValue ?? "").replace(/\r/g, ""));
    return;
  }

  if (node.nodeType !== Node.ELEMENT_NODE) return;
  const el = node as HTMLElement;

  if (el.tagName === "BR") {
    if (!el.hasAttribute("data-composer-sentinel")) {
      out.push("\n");
    }
    return;
  }

  const isBlock = BLOCK_TAGS.has(el.tagName);
  if (isBlock && out.length > 0 && !out[out.length - 1].endsWith("\n")) {
    out.push("\n");
  }

  // An empty block like <div><br></div> represents a single newline, not two.
  if (isBlock && isEmptyPlaceholderBr(el)) {
    return;
  }

  for (let i = 0; i < el.childNodes.length; i++) {
    collectText(el.childNodes[i], out);
  }
}

export function readComposerText(root: HTMLElement): string {
  // Browsers insert a bare <br> when a contentEditable becomes empty after deletion.
  if (isEmptyPlaceholderBr(root)) {
    return "";
  }
  const out: string[] = [];
  for (let i = 0; i < root.childNodes.length; i++) {
    collectText(root.childNodes[i], out);
  }
  return out.join("");
}

function getOffsetBeforePoint(
  root: HTMLElement,
  targetNode: Node,
  targetOffset: number
): number {
  const out: string[] = [];
  let found = false;

  function walk(node: Node): void {
    if (found) return;

    if (node === targetNode) {
      if (node.nodeType === Node.TEXT_NODE) {
        out.push((node.nodeValue ?? "").slice(0, targetOffset).replace(/\r/g, ""));
      } else {
        for (let i = 0; i < targetOffset && i < node.childNodes.length; i++) {
          collectText(node.childNodes[i], out);
        }
      }
      found = true;
      return;
    }

    if (node.nodeType === Node.TEXT_NODE) {
      out.push((node.nodeValue ?? "").replace(/\r/g, ""));
      return;
    }

    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const el = node as HTMLElement;

    if (el.tagName === "BR") {
      if (!el.hasAttribute("data-composer-sentinel")) {
        out.push("\n");
      }
      return;
    }

    const isBlock = BLOCK_TAGS.has(el.tagName);
    if (isBlock && out.length > 0 && !out[out.length - 1].endsWith("\n")) {
      out.push("\n");
    }

    if (isBlock && isEmptyPlaceholderBr(el)) {
      return;
    }

    for (let i = 0; i < el.childNodes.length; i++) {
      walk(el.childNodes[i]);
      if (found) return;
    }
  }

  walk(root);
  return out.join("").length;
}

export function getComposerSelection(root: HTMLElement): TextSelection | null {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0) return null;

  const range = sel.getRangeAt(0);
  if (!root.contains(range.startContainer) || !root.contains(range.endContainer)) {
    return null;
  }

  if (isEmptyPlaceholderBr(root)) {
    return { start: 0, end: 0 };
  }

  return {
    start: getOffsetBeforePoint(root, range.startContainer, range.startOffset),
    end: getOffsetBeforePoint(root, range.endContainer, range.endOffset),
  };
}

function resolveOffsetPoint(
  root: HTMLElement,
  targetOffset: number
): { node: Node; offset: number } {
  let remaining = Math.max(0, targetOffset);
  let lastTextNode: Text | null = null;
  let result: { node: Node; offset: number } | null = null;

  function walk(node: Node): void {
    if (result) return;

    if (node.nodeType === Node.TEXT_NODE) {
      const textNode = node as Text;
      const len = (textNode.nodeValue ?? "").length;
      if (remaining <= len) {
        result = { node: textNode, offset: remaining };
        return;
      }
      remaining -= len;
      lastTextNode = textNode;
      return;
    }

    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const el = node as HTMLElement;

    if (el.tagName === "BR") {
      if (!el.hasAttribute("data-composer-sentinel")) {
        if (remaining === 0) {
          const parent = el.parentNode ?? root;
          const idx = Array.prototype.indexOf.call(parent.childNodes, el);
          result = { node: parent, offset: idx };
          return;
        }
        remaining -= 1;
        if (remaining === 0) {
          const parent = el.parentNode ?? root;
          const idx = Array.prototype.indexOf.call(parent.childNodes, el);
          result = { node: parent, offset: idx + 1 };
          return;
        }
      }
      return;
    }

    for (let i = 0; i < el.childNodes.length; i++) {
      walk(el.childNodes[i]);
      if (result) return;
    }
  }

  walk(root);

  if (result) return result;
  if (lastTextNode) {
    return { node: lastTextNode, offset: (lastTextNode as Text).length };
  }
  return { node: root, offset: root.childNodes.length };
}

export function setComposerSelection(
  root: HTMLElement,
  start: number,
  end: number
): void {
  const sel = window.getSelection();
  if (!sel) return;

  const clampedStart = Math.max(0, start);
  const clampedEnd = Math.max(clampedStart, end);

  const startPoint = resolveOffsetPoint(root, clampedStart);
  const endPoint = resolveOffsetPoint(root, clampedEnd);

  const range = document.createRange();
  range.setStart(startPoint.node, startPoint.offset);
  range.setEnd(endPoint.node, endPoint.offset);

  sel.removeAllRanges();
  sel.addRange(range);
}
