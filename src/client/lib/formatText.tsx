import { Fragment, type ReactNode } from "react";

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
              ? "rounded bg-slate-100 border border-slate-200 px-1.5 py-0.5 font-mono text-[0.86em] text-indigo-700"
              : "rounded bg-black/30 border border-white/10 px-1.5 py-0.5 font-mono text-[0.86em] text-indigo-200"
          }
        >
          {code.slice(1, -1)}
        </code>
      );
    } else if (bold) {
      nodes.push(
        <strong
          key={key}
          className={isLight ? "font-[750] text-slate-950" : "font-[750] text-white"}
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
              ? "underline underline-offset-3 decoration-slate-400 text-slate-900"
              : "underline underline-offset-3 decoration-slate-300/90 text-slate-100"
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
              : "rounded bg-amber-400/25 text-amber-100 px-1 py-0.2"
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
              ? "italic text-indigo-700 tracking-[0.005em]"
              : "italic text-indigo-200 tracking-[0.005em]"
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
                ? "text-indigo-600 hover:text-indigo-500 underline underline-offset-2"
                : "text-sky-300 hover:text-sky-200 underline underline-offset-2"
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
          const inner = part
            .slice(3, -3)
            .replace(/^[a-zA-Z0-9_-]+\n/, "")
            .replace(/^\n/, "")
            .replace(/\n$/, "");
          return (
            <pre
              key={`cb-${idx}`}
              className={
                isLight
                  ? "my-1.5 rounded-md bg-slate-100 border border-slate-200 px-3 py-2 text-[12.5px] leading-[1.55] font-mono text-slate-800 overflow-x-auto whitespace-pre"
                  : "my-1.5 rounded-md bg-black/35 border border-white/10 px-3 py-2 text-[12.5px] leading-[1.55] font-mono text-slate-200 overflow-x-auto whitespace-pre"
              }
            >
              <code>{inner}</code>
            </pre>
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
