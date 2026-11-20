import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { motion } from "motion/react";
import { CircleNotch, KeyReturn, MagnifyingGlass, X } from "@phosphor-icons/react";
import type { ChatMessage } from "../../../shared/types";
import type { RoomSearchState } from "../../hooks/useRoomSocket";
import { stripFormatting } from "../../lib/formatText";
import { formatDateSeparator } from "../../lib/dates";
import { ModalShell } from "../ui/ModalShell";
import { Avatar } from "../ui/Avatar";

interface SearchMessagesModalProps {
  roomLabel: string;
  searchState: RoomSearchState;
  onSearch: (query: string) => void;
  onSelectMessage: (message: ChatMessage) => void;
  onClose: () => void;
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function HighlightedSnippet({ text, query }: { text: string; query: string }) {
  const plain = stripFormatting(text);
  const trimmed = query.trim();
  if (!trimmed) return <>{plain}</>;

  // Center snippet around first match if text is long
  const lower = plain.toLowerCase();
  const idx = lower.indexOf(trimmed.toLowerCase());
  let snippet = plain;
  if (plain.length > 160 && idx > 60) {
    const start = Math.max(0, idx - 50);
    snippet = `…${plain.slice(start, start + 170)}${start + 170 < plain.length ? "…" : ""}`;
  } else if (plain.length > 170) {
    snippet = `${plain.slice(0, 170)}…`;
  }

  const re = new RegExp(`(${escapeRegExp(trimmed)})`, "ig");
  const parts = snippet.split(re);

  return (
    <>
      {parts.map((part, i) =>
        part.toLowerCase() === trimmed.toLowerCase() ? (
          <mark
            key={i}
            className="rounded px-0.5 bg-indigo-500/35 text-indigo-100 font-semibold"
          >
            {part}
          </mark>
        ) : (
          <span key={i}>{part}</span>
        )
      )}
    </>
  );
}

export function SearchMessagesModal({
  roomLabel,
  searchState,
  onSearch,
  onSelectMessage,
  onClose,
}: SearchMessagesModalProps) {
  const [input, setInput] = useState(searchState.query);
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  // Debounced search query
  useEffect(() => {
    const timer = window.setTimeout(() => {
      onSearch(input);
    }, 180);
    return () => window.clearTimeout(timer);
  }, [input, onSearch]);

  // Reset highlighted index when results change
  useEffect(() => {
    setActiveIndex(0);
  }, [searchState.results]);

  // Clear search state on unmount
  useEffect(() => {
    return () => onSearch("");
  }, [onSearch]);

  const results = searchState.results;
  const hasQuery = input.trim().length > 0;

  const statusLabel = useMemo(() => {
    if (!hasQuery) return "Type to search messages or author names";
    if (searchState.loading) return "Searching…";
    if (searchState.total === 0) return `No messages matching "${searchState.query}"`;
    if (searchState.total > results.length) {
      return `Showing ${results.length} of ${searchState.total} matches`;
    }
    return `${searchState.total} ${searchState.total === 1 ? "match" : "matches"}`;
  }, [hasQuery, searchState.loading, searchState.total, searchState.query, results.length]);

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (results.length > 0) {
        setActiveIndex((i) => (i + 1) % results.length);
      }
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (results.length > 0) {
        setActiveIndex((i) => (i - 1 + results.length) % results.length);
      }
    } else if (e.key === "Enter" && results[activeIndex]) {
      e.preventDefault();
      onSelectMessage(results[activeIndex]);
      onClose();
    }
  };

  return (
    <ModalShell
      onClose={onClose}
      ariaLabel={`Search in ${roomLabel}`}
      maxWidthClass="max-w-xl"
      className="p-0 overflow-hidden"
    >
      {/* Search Input Header */}
      <div className="flex items-center gap-2.5 px-4 py-3 border-b border-slate-800 bg-slate-950/60">
        {searchState.loading ? (
          <CircleNotch size={18} weight="bold" className="text-indigo-400 animate-spin shrink-0" />
        ) : (
          <MagnifyingGlass size={18} className="text-slate-300 shrink-0" />
        )}
        <input
          ref={inputRef}
          type="text"
          autoFocus
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={`Search in ${roomLabel}…`}
          className="flex-1 bg-transparent text-sm text-white placeholder-slate-500 focus:outline-none"
        />
        {input && (
          <button
            type="button"
            onClick={() => {
              setInput("");
              inputRef.current?.focus();
            }}
            aria-label="Clear search"
            className="p-1 rounded text-slate-500 hover:text-slate-200 hover:bg-slate-800 cursor-pointer"
          >
            <X size={16} weight="bold" />
          </button>
        )}
        <button
          type="button"
          onClick={onClose}
          className="px-1.5 py-0.5 rounded border border-slate-700 bg-slate-900 text-[10px] font-mono text-slate-400 hover:text-slate-200 cursor-pointer"
        >
          ESC
        </button>
      </div>

      {/* Status Bar */}
      <div className="px-4 py-2 border-b border-slate-800/70 flex items-center justify-between text-[11px] text-slate-400 bg-slate-900/50">
        <span>{statusLabel}</span>
        {results.length > 0 && (
          <span className="hidden sm:flex items-center gap-1.5 text-slate-500">
            <kbd className="px-1 py-0.5 rounded bg-slate-800 text-slate-300 font-mono text-[10px]">
              ↑↓
            </kbd>
            navigate
            <kbd className="px-1 py-0.5 rounded bg-slate-800 text-slate-300 font-mono text-[10px]">
              ↵
            </kbd>
            jump
          </span>
        )}
      </div>

      {/* Results List */}
      <div className="max-h-96 overflow-y-auto p-2 space-y-1">
        {!hasQuery ? (
          <div className="py-10 text-center text-xs text-slate-500">
            Search across the entire conversation history in{" "}
            <span className="text-slate-300 font-medium">{roomLabel}</span>.
          </div>
        ) : results.length === 0 && !searchState.loading ? (
          <div className="py-10 text-center text-xs text-slate-500">
            Try a different keyword or author name.
          </div>
        ) : (
          results.map((msg, idx) => {
            const isActive = idx === activeIndex;
            const timeStr = new Date(msg.created_at).toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
            });
            const dateStr = formatDateSeparator(msg.created_at);

            return (
              <motion.button
                key={msg.id}
                type="button"
                whileTap={{ scale: 0.99 }}
                onMouseEnter={() => setActiveIndex(idx)}
                onClick={() => {
                  onSelectMessage(msg);
                  onClose();
                }}
                className={`w-full text-left px-3 py-2.5 rounded-xl transition-colors flex items-start gap-2.5 cursor-pointer ${
                  isActive
                    ? "bg-indigo-600/20 border border-indigo-500/35"
                    : "border border-transparent hover:bg-slate-800/60"
                }`}
              >
                <Avatar
                  name={msg.user_name}
                  src={msg.user_avatar}
                  size="sm"
                  variant="neutral"
                />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2 mb-0.5">
                    <span className="text-xs font-semibold text-indigo-300 truncate">
                      {msg.user_name}
                    </span>
                    <span className="text-[11px] text-slate-500 tabular-nums shrink-0">
                      {dateStr} · {timeStr}
                    </span>
                  </div>
                  <p className="text-[13px] text-slate-200 leading-snug line-clamp-2 break-words">
                    <HighlightedSnippet text={msg.content} query={searchState.query} />
                  </p>
                </div>
                {isActive && (
                  <KeyReturn size={17} className="text-indigo-300 shrink-0 mt-1" />
                )}
              </motion.button>
            );
          })
        )}
      </div>
    </ModalShell>
  );
}
