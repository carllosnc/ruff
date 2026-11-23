import { Fragment, useState, type ReactNode } from "react";
import { Check, Copy } from "@phosphor-icons/react";
import { copyToClipboard } from "./clipboard";

// Matches inline code, bold, underline, strikethrough, highlight, italic, or http(s) URLs.
// Italic uses negative lookbehind/lookahead so a stray "**" is never half-consumed as "*".
const INLINE_TOKEN_RE =
  /(`[^`\n]+`)|(\*\*(?=\S)(?:.*?\S)?\*\*)|(__(?=\S)(?:.*?\S)?__)|(~~(?=\S)(?:.*?\S)?~~)|(==(?=\S)(?:.*?\S)?==)|((?<!\*)\*(?!\*)(?=\S)(?:[^*\n]*?\S)?(?<!\*)\*(?!\*))|(https?:\/\/[^\s<]+)/g;

function trimTrailingPunctuation(url: string): { cleanUrl: string; trailing: string } {
  let cleanUrl = url;
  let trailing = "";
  while (/[.,!?;:)\]]$/.test(cleanUrl)) {
    // Preserve balanced closing parenthesis in URLs (e.g. Wikipedia links)
    if (cleanUrl.endsWith(")")) {
      const opens = (cleanUrl.match(/\(/g) ?? []).length;
      const closes = (cleanUrl.match(/\)/g) ?? []).length;
      if (closes <= opens) break;
    }
    trailing = cleanUrl.slice(-1) + trailing;
    cleanUrl = cleanUrl.slice(0, -1);
  }
  return { cleanUrl, trailing };
}

type TextTone = "dark" | "light";

function renderInline(
  text: string,
  tone: TextTone = "dark",
  depth = 0,
  keyPrefix = "in"
): ReactNode[] {
  if (!text) return [];
  if (depth > 3) return [text];

  const isLight = tone === "light";
  const nodes: ReactNode[] = [];
  let lastIndex = 0;
  const regex = new RegExp(INLINE_TOKEN_RE.source, "g");
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }

    const key = `${keyPrefix}-${depth}-${idx++}`;
    const [full, code, bold, underline, strike, highlight, italic, url] = match;

    if (code) {
      nodes.push(
        <code
          key={key}
          className={
            isLight
              ? "rounded bg-neutral-100 border border-neutral-200 px-1.5 py-0.5 font-mono text-[0.9em] text-neutral-900"
              : "rounded bg-slate-900/[0.08] border border-slate-900/18 text-slate-900 dark:bg-sapphire-800/85 dark:border-sapphire-700/80 dark:text-cobalt-100 px-1.5 py-0.5 font-mono text-[0.9em]"
          }
        >
          {code.slice(1, -1)}
        </code>
      );
    } else if (bold) {
      nodes.push(
        <strong
          key={key}
          className={isLight ? "font-[750] text-neutral-950" : "font-[750] text-sapphire-50"}
        >
          {renderInline(bold.slice(2, -2), tone, depth + 1, key)}
        </strong>
      );
    } else if (underline) {
      nodes.push(
        <u
          key={key}
          className={
            isLight
              ? "underline underline-offset-3 decoration-neutral-400 text-neutral-900"
              : "underline underline-offset-3 decoration-sapphire-300/80 text-sapphire-50"
          }
        >
          {renderInline(underline.slice(2, -2), tone, depth + 1, key)}
        </u>
      );
    } else if (strike) {
      nodes.push(
        <s key={key} className="line-through opacity-70">
          {renderInline(strike.slice(2, -2), tone, depth + 1, key)}
        </s>
      );
    } else if (highlight) {
      nodes.push(
        <mark
          key={key}
          className={
            isLight
              ? "rounded bg-amber-200/80 text-amber-950 px-1 py-0.2"
              : "rounded bg-amber-400/30 text-sapphire-50 px-1 py-0.2"
          }
        >
          {renderInline(highlight.slice(2, -2), tone, depth + 1, key)}
        </mark>
      );
    } else if (italic) {
      nodes.push(
        <em
          key={key}
          className={
            isLight
              ? "italic text-neutral-700 tracking-[0.005em]"
              : "italic text-slate-700 dark:text-cobalt-200/90 tracking-[0.005em]"
          }
        >
          {renderInline(italic.slice(1, -1), tone, depth + 1, key)}
        </em>
      );
    } else if (url) {
      const { cleanUrl, trailing } = trimTrailingPunctuation(url);
      nodes.push(
        <Fragment key={key}>
          <a
            href={cleanUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            className={
              isLight
                ? "text-neutral-900 hover:text-black underline decoration-neutral-400 underline-offset-2"
                : "text-cobalt-300 hover:text-cobalt-200 underline decoration-cobalt-400/50 hover:decoration-cobalt-300 underline-offset-2"
            }
          >
            {cleanUrl}
          </a>
          {trailing}
        </Fragment>
      );
    } else {
      nodes.push(full);
    }

    lastIndex = regex.lastIndex;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }

  return nodes;
}

function createStyledEl(
  tag: keyof HTMLElementTagNameMap,
  className: string
): HTMLElement {
  const el = document.createElement(tag);
  el.className = className;
  return el;
}

function appendMarker(parent: Node, marker: string, extraClass = ""): void {
  const span = createStyledEl(
    "span",
    extraClass ? `text-sapphire-400/55 ${extraClass}` : "text-sapphire-400/55"
  );
  span.textContent = marker;
  parent.appendChild(span);
}

function appendComposerPreviewNodes(
  parent: Node,
  text: string,
  depth = 0
): void {
  if (!text) return;
  if (depth > 3) {
    parent.appendChild(document.createTextNode(text));
    return;
  }

  let lastIndex = 0;
  const regex = new RegExp(INLINE_TOKEN_RE.source, "g");
  let match: RegExpExecArray | null;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parent.appendChild(document.createTextNode(text.slice(lastIndex, match.index)));
    }

    const [full, code, bold, underline, strike, highlight, italic, url] = match;

    if (code) {
      const el = createStyledEl(
        "span",
        "rounded-xs bg-sapphire-800/80 text-cobalt-200 ring-1 ring-inset ring-sapphire-700/70"
      );
      appendMarker(el, "`");
      el.appendChild(document.createTextNode(code.slice(1, -1)));
      appendMarker(el, "`");
      parent.appendChild(el);
    } else if (bold) {
      const el = createStyledEl("strong", "font-[750] text-sapphire-50");
      appendMarker(el, "**", "font-normal");
      appendComposerPreviewNodes(el, bold.slice(2, -2), depth + 1);
      appendMarker(el, "**", "font-normal");
      parent.appendChild(el);
    } else if (underline) {
      const el = createStyledEl(
        "span",
        "underline underline-offset-3 decoration-sapphire-300/80"
      );
      appendMarker(el, "__", "no-underline");
      appendComposerPreviewNodes(el, underline.slice(2, -2), depth + 1);
      appendMarker(el, "__", "no-underline");
      parent.appendChild(el);
    } else if (strike) {
      const el = createStyledEl("span", "line-through opacity-65");
      appendMarker(el, "~~");
      appendComposerPreviewNodes(el, strike.slice(2, -2), depth + 1);
      appendMarker(el, "~~");
      parent.appendChild(el);
    } else if (highlight) {
      const el = createStyledEl(
        "mark",
        "rounded-xs bg-amber-400/35 text-sapphire-50"
      );
      appendMarker(el, "==");
      appendComposerPreviewNodes(el, highlight.slice(2, -2), depth + 1);
      appendMarker(el, "==");
      parent.appendChild(el);
    } else if (italic) {
      const el = createStyledEl("em", "italic");
      appendMarker(el, "*", "not-italic");
      appendComposerPreviewNodes(el, italic.slice(1, -1), depth + 1);
      appendMarker(el, "*", "not-italic");
      parent.appendChild(el);
    } else if (url) {
      const el = createStyledEl(
        "span",
        "text-cobalt-300 underline underline-offset-2"
      );
      el.textContent = full;
      parent.appendChild(el);
    } else {
      parent.appendChild(document.createTextNode(full));
    }

    lastIndex = match.index + full.length;
  }

  if (lastIndex < text.length) {
    parent.appendChild(document.createTextNode(text.slice(lastIndex)));
  }
}

/**
 * Renders live inline formatting for the contentEditable composer into a DocumentFragment.
 * Preserves the exact markdown characters so plain-text extraction stays 1:1.
 */
export function renderComposerPreviewToFragment(text: string): DocumentFragment {
  const fragment = document.createDocumentFragment();
  if (!text) return fragment;
  appendComposerPreviewNodes(fragment, text, 0);
  if (text.endsWith("\n")) {
    const sentinel = document.createElement("br");
    sentinel.setAttribute("data-composer-sentinel", "true");
    fragment.appendChild(sentinel);
  }
  return fragment;
}

function CodeBlock({
  code,
  lang,
  isLight,
}: {
  code: string;
  lang: string;
  isLight: boolean;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const ok = await copyToClipboard(code);
    if (!ok) return;
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div
      className={
        isLight
          ? "my-2 rounded-lg border border-neutral-200 bg-neutral-100 overflow-hidden"
          : "my-2 rounded-lg border border-slate-900/12 bg-slate-900/[0.05] dark:border-sapphire-700/80 dark:bg-sapphire-950 overflow-hidden"
      }
    >
      <div
        className={
          isLight
            ? "flex items-center justify-between px-3 py-1.5 border-b border-neutral-200 bg-neutral-200/50 text-[11px] font-mono text-neutral-600"
            : "flex items-center justify-between px-3 py-1.5 border-b border-slate-900/10 bg-slate-900/[0.05] text-slate-600 dark:border-sapphire-700/70 dark:bg-sapphire-800/60 text-[11px] font-mono dark:text-sapphire-200"
        }
      >
        <span className="uppercase tracking-wider">{lang || "code"}</span>
        <button
          type="button"
          onClick={handleCopy}
          className={
            isLight
              ? "inline-flex items-center gap-1 text-neutral-600 hover:text-neutral-900 cursor-pointer transition-colors"
              : "inline-flex items-center gap-1 text-sapphire-300 hover:text-sapphire-50 cursor-pointer transition-colors"
          }
          title="Copy code"
        >
          {copied ? (
            <>
              <Check size={13} weight="bold" className="text-emerald-500" />
              <span>Copied</span>
            </>
          ) : (
            <>
              <Copy size={13} />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
      <pre
        className={
          isLight
            ? "px-3.5 py-2.5 text-[13.5px] leading-[1.55] font-mono text-neutral-800 overflow-x-auto whitespace-pre"
            : "px-3.5 py-2.5 text-[13.5px] leading-[1.55] font-mono text-sapphire-100 overflow-x-auto whitespace-pre"
        }
      >
        <code>{code}</code>
      </pre>
    </div>
  );
}

export function FormattedText({
  text,
  tone = "dark",
}: {
  text: string;
  tone?: TextTone;
}) {
  const isLight = tone === "light";
  // Split fenced code blocks ```...``` first so markdown inside them is untouched
  const parts = text.split(/(```(?:\w+)?\n?[\s\S]*?```)/g);

  return (
    <>
      {parts.map((part, idx) => {
        if (!part) return null;
        if (part.startsWith("```") && part.endsWith("```") && part.length >= 6) {
          const raw = part.slice(3, -3);
          const langMatch = raw.match(/^([a-zA-Z0-9_-]+)\n/);
          const lang = langMatch ? langMatch[1] : "";
          const inner = raw
            .replace(/^[a-zA-Z0-9_-]+\n/, "")
            .replace(/^\n/, "")
            .replace(/\n$/, "");
          return (
            <CodeBlock
              key={`cb-${idx}`}
              code={inner}
              lang={lang}
              isLight={isLight}
            />
          );
        }
        return (
          <Fragment key={`tx-${idx}`}>
            {renderInline(part, tone, 0, `p${idx}`)}
          </Fragment>
        );
      })}
    </>
  );
}

export function stripFormatting(text: string): string {
  return text
    .replace(/```(?:\w+)?\n?([\s\S]*?)```/g, "$1")
    .replace(/`([^`\n]+)`/g, "$1")
    .replace(/\*\*([\s\S]*?)\*\*/g, "$1")
    .replace(/__([\s\S]*?)__/g, "$1")
    .replace(/~~([\s\S]*?)~~/g, "$1")
    .replace(/==([\s\S]*?)==/g, "$1")
    .replace(/(?<!\*)\*([^*\n]+)\*(?!\*)/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}
