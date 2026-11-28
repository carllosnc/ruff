import { useCallback, useEffect, useState, type FormEvent } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  Check,
  CircleNotch,
  Microphone,
  Rows,
  SlidersHorizontal,
  SpeakerHigh,
  UserCircle,
  VideoCamera,
  X,
} from "@phosphor-icons/react";
import type { UserPreferences } from "../../shared/types";
import { fastEase, snappySpring } from "../lib/motion";

interface FloatingSettingsProps {
  open: boolean;
  onClose: () => void;
  displayName: string;
  preferences: UserPreferences;
  onUpdatePreferences: (patch: Partial<UserPreferences>) => void;
  onSaveName: (displayName: string) => Promise<void>;
}

export function FloatingSettings({
  open,
  onClose,
  displayName,
  preferences,
  onUpdatePreferences,
  onSaveName,
}: FloatingSettingsProps) {
  const [nameInput, setNameInput] = useState(displayName);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [audioInputs, setAudioInputs] = useState<MediaDeviceInfo[]>([]);
  const [videoInputs, setVideoInputs] = useState<MediaDeviceInfo[]>([]);
  const [devicesSupported, setDevicesSupported] = useState(true);
  const [requestingKind, setRequestingKind] = useState<"audio" | "video" | null>(null);

  const refreshDevices = useCallback(async () => {
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.enumerateDevices
    ) {
      setDevicesSupported(false);
      return;
    }
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      setDevicesSupported(true);
      setAudioInputs(devices.filter((d) => d.kind === "audioinput"));
      setVideoInputs(devices.filter((d) => d.kind === "videoinput"));
    } catch {
      setDevicesSupported(false);
    }
  }, []);

  const revealDeviceLabels = useCallback(
    async (kind: "audio" | "video") => {
      if (!navigator.mediaDevices?.getUserMedia) return;
      setRequestingKind(kind);
      try {
        const stream = await navigator.mediaDevices.getUserMedia(
          kind === "audio" ? { audio: true } : { video: true }
        );
        for (const track of stream.getTracks()) {
          track.stop();
        }
        await refreshDevices();
      } catch {
        // Permission denied or device unavailable; keep count-only display
      } finally {
        setRequestingKind(null);
      }
    },
    [refreshDevices]
  );

  useEffect(() => {
    if (!open) return;
    void refreshDevices();
    const md = typeof navigator !== "undefined" ? navigator.mediaDevices : undefined;
    if (!md?.addEventListener) return;
    const onDeviceChange = () => {
      void refreshDevices();
    };
    md.addEventListener("devicechange", onDeviceChange);
    return () => md.removeEventListener("devicechange", onDeviceChange);
  }, [open, refreshDevices]);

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
          className="fixed inset-0 z-40 bg-black/45 dark:bg-black/65 backdrop-blur-sm"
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
          className="fixed top-16 right-4 z-50 w-[calc(100vw-2rem)] max-w-xs max-h-[calc(100dvh-5rem)] overflow-y-auto overscroll-contain rounded-2xl border border-zinc-200 dark:border-sapphire-700/80 bg-sapphire-900/95 backdrop-blur-xl shadow-2xl p-4 text-sapphire-100"
        >
            <div className="flex items-center justify-between mb-3.5">
              <div className="flex items-center gap-2">
                <SlidersHorizontal size={16} className="text-cobalt-600 dark:text-cobalt-400" />
                <h2 className="text-sm font-bold tracking-tight text-sapphire-50">
                  Settings
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close settings"
                className="h-7 w-7 rounded-full text-sapphire-300 hover:text-sapphire-50 hover:bg-sapphire-800 flex items-center justify-center cursor-pointer transition-colors"
              >
                <X size={15} weight="bold" />
              </button>
            </div>

            {/* Display Name */}
            <form onSubmit={handleSubmit} className="space-y-1.5">
              <p className="text-[11px] font-mono uppercase tracking-wider text-sapphire-400">
                Your Name
              </p>

              <div className="flex items-center gap-2">
                <div className="relative flex-1 min-w-0">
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
                    className="w-full h-9 rounded-xl border border-zinc-200 dark:border-sapphire-700/80 bg-zinc-100 dark:bg-sapphire-950 pl-9 pr-3 text-base sm:text-xs text-sapphire-50 placeholder-sapphire-400 focus:border-zinc-400 dark:focus:border-sapphire-500 focus:outline-none transition-colors"
                  />
                </div>

                <button
                  type="submit"
                  disabled={saving || !nameInput.trim()}
                  title={saved ? "Saved!" : "Save name"}
                  aria-label={saved ? "Saved!" : "Save name"}
                  className={`h-9 w-9 shrink-0 rounded-full text-white disabled:opacity-40 flex items-center justify-center transition-colors cursor-pointer ${
                    saved
                      ? "bg-emerald-700"
                      : "bg-cobalt-600 hover:bg-cobalt-500"
                  }`}
                >
                  {saving ? (
                    <CircleNotch size={15} weight="bold" className="animate-spin" />
                  ) : (
                    <Check size={15} weight="bold" />
                  )}
                </button>
              </div>

              {error && (
                <p className="text-xs font-medium text-red-600 dark:text-red-400">
                  {error}
                </p>
              )}
            </form>

            {/* Chat Preferences */}
            <div className="space-y-1 pt-3.5 mt-3.5 border-t border-zinc-200 dark:border-sapphire-800">
              <p className="text-[11px] font-mono uppercase tracking-wider text-sapphire-400 mb-1.5">
                Chat Preferences
              </p>

              <label className="flex items-center justify-between gap-3 rounded-lg -mx-2 px-2 py-1.5 hover:bg-sapphire-800/50 cursor-pointer">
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
                  className="h-4 w-4 accent-cobalt-600 dark:accent-cobalt-500 rounded cursor-pointer"
                />
              </label>

              <label className="flex items-center justify-between gap-3 rounded-lg -mx-2 px-2 py-1.5 hover:bg-sapphire-800/50 cursor-pointer">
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
                  className="h-4 w-4 accent-cobalt-600 dark:accent-cobalt-500 rounded cursor-pointer"
                />
              </label>
            </div>

            {/* Connected Media Devices */}
            <div className="space-y-2 pt-3.5 mt-3.5 border-t border-zinc-200 dark:border-sapphire-800">
              <p className="text-[11px] font-mono uppercase tracking-wider text-sapphire-400 mb-1.5">
                Devices
              </p>

              {!devicesSupported ? (
                <p className="px-2 text-xs text-sapphire-400">
                  Device detection unavailable in this browser.
                </p>
              ) : (
                <>
                  <DeviceStatusRow
                    icon={<Microphone size={15} className="text-sapphire-300 shrink-0" />}
                    label="Microphone"
                    devices={audioInputs}
                    selectedDeviceId={preferences.preferredAudioDeviceId ?? null}
                    onSelectDevice={(id) =>
                      onUpdatePreferences({ preferredAudioDeviceId: id })
                    }
                    emptyText="No microphone detected"
                    requesting={requestingKind === "audio"}
                    onReveal={() => void revealDeviceLabels("audio")}
                  />
                  <DeviceStatusRow
                    icon={<VideoCamera size={15} className="text-sapphire-300 shrink-0" />}
                    label="Camera"
                    devices={videoInputs}
                    selectedDeviceId={preferences.preferredVideoDeviceId ?? null}
                    onSelectDevice={(id) =>
                      onUpdatePreferences({ preferredVideoDeviceId: id })
                    }
                    emptyText="No camera detected"
                    requesting={requestingKind === "video"}
                    onReveal={() => void revealDeviceLabels("video")}
                  />
                </>
              )}
            </div>
          </motion.aside>
      )}
    </AnimatePresence>
  );
}

interface DeviceStatusRowProps {
  icon: React.ReactNode;
  label: string;
  devices: MediaDeviceInfo[];
  selectedDeviceId: string | null;
  onSelectDevice: (deviceId: string | null) => void;
  emptyText: string;
  requesting: boolean;
  onReveal: () => void;
}

function DeviceStatusRow({
  icon,
  label,
  devices,
  selectedDeviceId,
  onSelectDevice,
  emptyText,
  requesting,
  onReveal,
}: DeviceStatusRowProps) {
  const namedDevices = devices.filter((d) => d.label.trim().length > 0);
  const connected = devices.length > 0;
  const activeDevice =
    namedDevices.find((d) => d.deviceId === selectedDeviceId) ?? namedDevices[0];
  const primaryName =
    activeDevice?.label ||
    (connected ? `${devices.length} connected` : emptyText);
  const needsPermission = connected && namedDevices.length === 0;
  const titleText =
    namedDevices.length > 0
      ? namedDevices.map((d) => d.label).join(", ")
      : primaryName;

  return (
    <div className="flex items-center justify-between gap-2.5 rounded-xl px-3 py-2 bg-zinc-100 dark:bg-sapphire-950/70 border border-zinc-200 dark:border-sapphire-800">
      <div className="flex items-center gap-2 min-w-0 flex-1">
        {icon}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span
              className={`h-1.5 w-1.5 rounded-full shrink-0 ${
                connected ? "bg-emerald-500" : "bg-sapphire-500"
              }`}
            />
            <span className="text-[11px] font-medium text-sapphire-300">
              {label}
            </span>
          </div>
          {namedDevices.length > 1 ? (
            <select
              value={activeDevice?.deviceId ?? ""}
              onChange={(e) => onSelectDevice(e.target.value || null)}
              aria-label={`Select ${label}`}
              className="mt-0.5 w-full truncate rounded bg-transparent text-xs text-sapphire-100 focus:outline-none cursor-pointer"
            >
              {namedDevices.map((d) => (
                <option
                  key={d.deviceId}
                  value={d.deviceId}
                  className="bg-sapphire-900 text-sapphire-100"
                >
                  {d.label}
                </option>
              ))}
            </select>
          ) : (
            <p
              title={titleText}
              className={`text-xs truncate ${
                connected ? "text-sapphire-100" : "text-sapphire-400"
              }`}
            >
              {primaryName}
            </p>
          )}
        </div>
      </div>

      {needsPermission && (
        <button
          type="button"
          onClick={onReveal}
          disabled={requesting}
          className="shrink-0 rounded-full px-2.5 py-1 text-[11px] font-medium bg-sapphire-800 hover:bg-sapphire-700 text-sapphire-100 disabled:opacity-50 transition-colors cursor-pointer"
        >
          {requesting ? "Checking..." : "Show name"}
        </button>
      )}
    </div>
  );
}
