import { useEffect, useState, type FormEvent } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  Check,
  Moon,
  Rows,
  SlidersHorizontal,
  SpeakerHigh,
  Sun,
  UserCircle,
  X,
} from "@phosphor-icons/react";
import type { UserPreferences } from "../../shared/types";
import type { ThemeMode } from "../lib/theme";
import { fastEase, snappySpring } from "../lib/motion";

interface FloatingSettingsProps {
  open: boolean;
  onClose: () => void;
  theme: ThemeMode;
  onSetTheme: (theme: ThemeMode) => void;
  displayName: string;
  preferences: UserPreferences;
  onUpdatePreferences: (patch: Partial<UserPreferences>) => void;
  onSaveName: (displayName: string) => Promise<void>;
}

export function FloatingSettings({
  open,
  onClose,
  theme,
  onSetTheme,
  displayName,
  preferences,
  onUpdatePreferences,
  onSaveName,
}: FloatingSettingsProps) {
  const [nameInput, setNameInput] = useState(displayName);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setNameInput(displayName);
      setError(null);
      setSaved(false);
    }
  }, [open, displayName]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmedName = nameInput.trim();
    if (!trimmedName) {
      setError("Name cannot be empty");
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await onSaveName(trimmedName);
      setSaved(true);
      window.setTimeout(() => setSaved(false), 1800);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save name");
    } finally {
      setSaving(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="settings-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={fastEase}
          onClick={onClose}
          className="fixed inset-0 z-40 bg-slate-950/45 dark:bg-white/12 backdrop-blur-sm"
        />
      )}
      {open && (
        <motion.aside
          key="floating-settings-panel"
          initial={{ opacity: 0, y: -10, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -8, scale: 0.96, transition: fastEase }}
          transition={snappySpring}
          aria-label="Settings"
          className="fixed top-16 right-4 z-50 w-[calc(100vw-2rem)] max-w-sm max-h-[calc(100dvh-5rem)] overflow-y-auto overscroll-contain rounded-2xl border border-sapphire-700/80 bg-sapphire-900/95 backdrop-blur-xl shadow-2xl p-5 text-sapphire-100"
        >
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <SlidersHorizontal size={18} className="text-cobalt-300" />
                <h2 className="text-sm font-bold tracking-tight text-sapphire-50">
                  Settings
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close settings"
                className="p-1 rounded-lg text-sapphire-300 hover:text-sapphire-50 hover:bg-sapphire-800 cursor-pointer transition-colors"
              >
                <X size={16} weight="bold" />
              </button>
            </div>

            {/* Theme Switcher */}
            <div className="mb-5">
              <p className="text-[11px] font-mono uppercase tracking-wider text-sapphire-400 mb-2">
                Appearance
              </p>
              <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-sapphire-950 p-1 border border-sapphire-700/80">
                <button
                  type="button"
                  onClick={() => onSetTheme("dark")}
                  className={`flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
                    theme === "dark"
                      ? "bg-cobalt-500 text-white shadow-sm"
                      : "text-sapphire-300 hover:text-sapphire-100 hover:bg-sapphire-800/70"
                  }`}
                >
                  <Moon size={15} weight={theme === "dark" ? "fill" : "regular"} />
                  Dark
                </button>
                <button
                  type="button"
                  onClick={() => onSetTheme("light")}
                  className={`flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
                    theme === "light"
                      ? "bg-cobalt-500 text-white shadow-sm"
                      : "text-sapphire-300 hover:text-sapphire-100 hover:bg-sapphire-800/70"
                  }`}
                >
                  <Sun size={15} weight={theme === "light" ? "fill" : "regular"} />
                  Light
                </button>
              </div>
            </div>

            {/* Display Name */}
            <form onSubmit={handleSubmit} className="mb-5 space-y-2.5">
              <p className="text-[11px] font-mono uppercase tracking-wider text-sapphire-400">
                Your Name
              </p>

              <div className="relative">
                <UserCircle
                  size={16}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-sapphire-400"
                />
                <input
                  type="text"
                  maxLength={40}
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  placeholder="Your name"
                  className="w-full rounded-lg border border-transparent bg-zinc-200/75 dark:bg-sapphire-950 pl-9 pr-3 py-2 text-xs text-sapphire-50 placeholder-sapphire-400 focus:border-cobalt-400 focus:ring-2 focus:ring-cobalt-500/20 focus:outline-none transition-colors"
                />
              </div>

              {error && (
                <p className="text-xs font-medium text-rose-600 dark:text-rose-400">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={saving || !nameInput.trim()}
                className="w-full rounded-lg bg-cobalt-500 hover:bg-cobalt-400 px-3 py-2 text-xs font-semibold text-white disabled:opacity-40 flex items-center justify-center gap-1.5 transition cursor-pointer"
              >
                {saved ? (
                  <>
                    <Check size={14} weight="bold" />
                    Saved!
                  </>
                ) : saving ? (
                  "Saving..."
                ) : (
                  "Save Name"
                )}
              </button>
            </form>

            {/* Chat Preferences */}
            <div className="space-y-2 pt-3 border-t border-sapphire-800">
              <p className="text-[11px] font-mono uppercase tracking-wider text-sapphire-400 mb-1.5">
                Chat Preferences
              </p>

              <label className="flex items-center justify-between gap-3 rounded-lg px-2 py-1.5 hover:bg-sapphire-800/50 cursor-pointer">
                <span className="flex items-center gap-2 text-xs text-sapphire-200">
                  <SpeakerHigh size={15} className="text-sapphire-400" />
                  Notification sounds
                </span>
                <input
                  type="checkbox"
                  checked={preferences.soundEnabled}
                  onChange={(e) =>
                    onUpdatePreferences({ soundEnabled: e.target.checked })
                  }
                  className="h-4 w-4 accent-cobalt-500 rounded cursor-pointer"
                />
              </label>

              <label className="flex items-center justify-between gap-3 rounded-lg px-2 py-1.5 hover:bg-sapphire-800/50 cursor-pointer">
                <span className="flex items-center gap-2 text-xs text-sapphire-200">
                  <Rows size={15} className="text-sapphire-400" />
                  Compact message spacing
                </span>
                <input
                  type="checkbox"
                  checked={preferences.compactMode}
                  onChange={(e) =>
                    onUpdatePreferences({ compactMode: e.target.checked })
                  }
                  className="h-4 w-4 accent-cobalt-500 rounded cursor-pointer"
                />
              </label>
            </div>
          </motion.aside>
      )}
    </AnimatePresence>
  );
}
