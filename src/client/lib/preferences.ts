import { useCallback, useEffect, useState } from "react";
import type { UserPreferences } from "../../shared/types";

const PREFS_STORAGE_KEY = "ruff:preferences";

const DEFAULT_PREFS: UserPreferences = {
  soundEnabled: true,
  compactMode: false,
  preferredAudioDeviceId: null,
  preferredVideoDeviceId: null,
};

function loadPreferences(): UserPreferences {
  if (typeof window === "undefined") return DEFAULT_PREFS;
  try {
    const raw = window.localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<UserPreferences>;
    return {
      soundEnabled:
        typeof parsed.soundEnabled === "boolean"
          ? parsed.soundEnabled
          : DEFAULT_PREFS.soundEnabled,
      compactMode:
        typeof parsed.compactMode === "boolean"
          ? parsed.compactMode
          : DEFAULT_PREFS.compactMode,
      preferredAudioDeviceId:
        typeof parsed.preferredAudioDeviceId === "string"
          ? parsed.preferredAudioDeviceId
          : null,
      preferredVideoDeviceId:
        typeof parsed.preferredVideoDeviceId === "string"
          ? parsed.preferredVideoDeviceId
          : null,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

export function usePreferences() {
  const [preferences, setPreferences] = useState<UserPreferences>(loadPreferences);

  useEffect(() => {
    try {
      window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(preferences));
    } catch {
      // ignore storage errors
    }
  }, [preferences]);

  const updatePreferences = useCallback((patch: Partial<UserPreferences>) => {
    setPreferences((prev) => ({ ...prev, ...patch }));
  }, []);

  return { preferences, updatePreferences };
}

let sharedAudioCtx: AudioContext | null = null;
let audioUnlockRegistered = false;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (sharedAudioCtx && sharedAudioCtx.state !== "closed") {
    return sharedAudioCtx;
  }
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) return null;
  sharedAudioCtx = new AudioCtx();
  return sharedAudioCtx;
}

if (typeof window !== "undefined" && !audioUnlockRegistered) {
  audioUnlockRegistered = true;
  const unlockAudio = () => {
    const ctx = getAudioContext();
    if (ctx && ctx.state !== "running") {
      ctx.resume().catch(() => {});
    }
  };
  window.addEventListener("pointerdown", unlockAudio, { passive: true });
  window.addEventListener("keydown", unlockAudio, { passive: true });
}

function scheduleChime(ctx: AudioContext) {
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(660, now);
  osc.frequency.exponentialRampToValueAtTime(880, now + 0.09);

  gain.gain.setValueAtTime(0.001, now);
  gain.gain.exponentialRampToValueAtTime(0.06, now + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.17);
}

export function playMessageChime() {
  if (typeof window === "undefined") return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    if (ctx.state !== "running") {
      ctx
        .resume()
        .then(() => {
          if (ctx.state === "running") {
            scheduleChime(ctx);
          }
        })
        .catch(() => {});
      return;
    }

    scheduleChime(ctx);
  } catch {
    // ignore audio errors (e.g. autoplay policy)
  }
}
