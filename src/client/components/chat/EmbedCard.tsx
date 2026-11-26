import { useEffect, useRef, useState } from "react";
import { ArrowSquareOut, Globe, Pause, Play, X } from "@phosphor-icons/react";
import type { MessageEmbed } from "../../../shared/types";
import { formatAudioDuration } from "../../lib/audioRecord";

interface EmbedCardProps {
  embed: MessageEmbed;
  onOpenImage?: (src: string) => void;
}

function TwitterEmbed({ embedUrl }: { embedUrl: string }) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState<number>(280);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== "https://platform.twitter.com") return;
      if (iframeRef.current && event.source !== iframeRef.current.contentWindow) return;

      let payload = event.data;
      if (typeof payload === "string") {
        try {
          payload = JSON.parse(payload);
        } catch {
          return;
        }
      }

      const twttr = payload?.["twttr.embed"];
      if (twttr?.method === "twttr.private.resize" && Array.isArray(twttr.params)) {
        const nextHeight = Number(twttr.params[0]?.height);
        if (Number.isFinite(nextHeight) && nextHeight > 60) {
          setHeight(Math.ceil(nextHeight));
        }
      }
    };

    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      style={{ height: `${height}px` }}
      className="max-w-md w-full rounded-xl overflow-hidden border border-sapphire-700/55 bg-sapphire-950 transition-[height] duration-150 ease-out"
    >
      <iframe
        ref={iframeRef}
        src={embedUrl}
        title="X / Twitter post"
        loading="lazy"
        scrolling="no"
        style={{ colorScheme: "dark" }}
        className="w-[calc(100%+2px)] h-[calc(100%+2px)] -m-px border-0 block overflow-hidden"
      />
    </div>
  );
}

const WAVEFORM_BAR_COUNT = 32;
const FALLBACK_WAVEFORM = Array.from({ length: WAVEFORM_BAR_COUNT }, (_, i) => {
  const wave = Math.sin(i * 0.55) * 0.3 + Math.cos(i * 1.15) * 0.2 + 0.5;
  return Math.max(0.22, Math.min(0.95, wave));
});
const waveformCache = new Map<string, number[]>();

async function extractWaveformPeaks(src: string): Promise<number[]> {
  const cached = waveformCache.get(src);
  if (cached) return cached;

  const res = await fetch(src);
  const buffer = await res.arrayBuffer();
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) return FALLBACK_WAVEFORM;

  const ctx = new AudioCtx();
  try {
    const audioBuffer = await ctx.decodeAudioData(buffer);
    const channel = audioBuffer.getChannelData(0);
    const blockSize = Math.max(1, Math.floor(channel.length / WAVEFORM_BAR_COUNT));
    const rawPeaks: number[] = [];

    for (let i = 0; i < WAVEFORM_BAR_COUNT; i++) {
      const start = i * blockSize;
      const end = Math.min(channel.length, start + blockSize);
      let peak = 0;
      for (let j = start; j < end; j++) {
        const abs = Math.abs(channel[j]);
        if (abs > peak) peak = abs;
      }
      rawPeaks.push(peak);
    }

    const maxPeak = Math.max(...rawPeaks, 0.01);
    const normalized = rawPeaks.map((p) =>
      Math.max(0.18, Math.min(1, p / maxPeak))
    );
    waveformCache.set(src, normalized);
    return normalized;
  } finally {
    ctx.close().catch(() => {});
  }
}

function VoiceNotePlayer({
  src,
  initialDuration,
  onError,
}: {
  src: string;
  initialDuration?: number | null;
  onError: () => void;
}) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState<number>(
    initialDuration && initialDuration > 0 ? initialDuration : 0
  );
  const [playbackRate, setPlaybackRate] = useState<1 | 1.5 | 2>(1);
  const [peaks, setPeaks] = useState<number[]>(
    () => waveformCache.get(src) ?? FALLBACK_WAVEFORM
  );

  useEffect(() => {
    let cancelled = false;
    extractWaveformPeaks(src)
      .then((result) => {
        if (!cancelled) setPeaks(result);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [src]);

  useEffect(() => {
    if (!playing) return;
    let rafId = 0;
    const tick = () => {
      const audio = audioRef.current;
      if (audio) {
        setCurrentTime(audio.currentTime);
        if (Number.isFinite(audio.duration) && audio.duration > 0) {
          setDuration(audio.duration);
        }
      }
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [playing]);

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) {
      audio.playbackRate = playbackRate;
      audio.play().catch(() => {});
    } else {
      audio.pause();
    }
  };

  const cycleRate = () => {
    const next: 1 | 1.5 | 2 = playbackRate === 1 ? 1.5 : playbackRate === 1.5 ? 2 : 1;
    setPlaybackRate(next);
    if (audioRef.current) {
      audioRef.current.playbackRate = next;
    }
  };

  const seekToRatio = (ratio: number) => {
    const audio = audioRef.current;
    if (!audio || duration <= 0) return;
    const clamped = Math.max(0, Math.min(1, ratio));
    audio.currentTime = clamped * duration;
    setCurrentTime(audio.currentTime);
  };

  const progress = duration > 0 ? Math.min(1, currentTime / duration) : 0;
  const activeBarIndex = playing ? Math.floor(progress * peaks.length) : -1;

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="flex flex-col gap-1 w-64 sm:w-72 max-w-full py-0.5 select-none"
    >
      <audio
        ref={audioRef}
        src={src}
        preload="metadata"
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) {
            setDuration(d);
          }
        }}
        onTimeUpdate={(e) => {
          const t = e.currentTarget.currentTime;
          setCurrentTime(t);
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) {
            setDuration(d);
          }
        }}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => {
          setPlaying(false);
          setCurrentTime(0);
        }}
        onError={onError}
        className="hidden"
      />

      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={togglePlay}
          aria-label={playing ? "Pause voice note" : "Play voice note"}
          className="h-9 w-9 rounded-full bg-gradient-to-b from-slate-700 via-slate-900 to-slate-950 hover:from-slate-600 hover:via-slate-800 hover:to-slate-900 text-white dark:from-white dark:via-zinc-100 dark:to-zinc-300 dark:hover:from-white dark:hover:via-zinc-50 dark:hover:to-zinc-200 dark:text-zinc-900 ring-1 ring-inset ring-white/25 dark:ring-black/10 shadow-[inset_0_1px_1px_rgba(255,255,255,0.35),inset_0_-2px_2px_rgba(0,0,0,0.45),0_4px_8px_-2px_rgba(15,23,42,0.45),0_1px_2px_rgba(15,23,42,0.3)] dark:shadow-[inset_0_1px_1px_rgba(255,255,255,0.9),inset_0_-2px_2px_rgba(0,0,0,0.18),0_4px_8px_-2px_rgba(0,0,0,0.55),0_1px_2px_rgba(0,0,0,0.35)] active:translate-y-[1px] active:scale-[0.96] active:shadow-[inset_0_2px_4px_rgba(0,0,0,0.55),0_1px_2px_rgba(15,23,42,0.25)] dark:active:shadow-[inset_0_2px_4px_rgba(0,0,0,0.25),0_1px_2px_rgba(0,0,0,0.35)] flex items-center justify-center shrink-0 transition-all duration-150 cursor-pointer"
        >
          {playing ? (
            <Pause size={15} weight="bold" className="drop-shadow-xs" />
          ) : (
            <Play size={15} weight="bold" className="translate-x-[0.5px] drop-shadow-xs" />
          )}
        </button>

        <div
          onClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            seekToRatio((e.clientX - rect.left) / rect.width);
          }}
          role="slider"
          aria-label="Audio progress"
          aria-valuemin={0}
          aria-valuemax={Math.round(duration)}
          aria-valuenow={Math.round(currentTime)}
          tabIndex={0}
          onKeyDown={(e) => {
            const audio = audioRef.current;
            if (!audio || duration <= 0) return;
            if (e.key === "ArrowRight") {
              e.preventDefault();
              audio.currentTime = Math.min(duration, audio.currentTime + 5);
            } else if (e.key === "ArrowLeft") {
              e.preventDefault();
              audio.currentTime = Math.max(0, audio.currentTime - 5);
            }
          }}
          className="relative flex-1 min-w-0 h-7 cursor-pointer"
        >
          {/* Base muted bars */}
          <div className="flex items-center gap-[2.5px] h-full w-full">
            {peaks.map((peak, idx) => {
              const isHead = idx === activeBarIndex;
              return (
                <span
                  key={idx}
                  style={{ height: `${Math.round(peak * 100)}%` }}
                  className={`flex-1 rounded-full bg-slate-900/20 dark:bg-white/25 transition-transform duration-150 ${
                    isHead ? "scale-y-[1.16]" : ""
                  }`}
                />
              );
            })}
          </div>
          {/* Smooth 60fps clipped active fill */}
          <div
            aria-hidden="true"
            style={{
              clipPath: `inset(0 ${Math.max(0, (1 - progress) * 100)}% 0 0)`,
            }}
            className="pointer-events-none absolute inset-0 flex items-center gap-[2.5px] h-full w-full"
          >
            {peaks.map((peak, idx) => {
              const isHead = idx === activeBarIndex;
              return (
                <span
                  key={idx}
                  style={{ height: `${Math.round(peak * 100)}%` }}
                  className={`flex-1 rounded-full bg-slate-900 dark:bg-white transition-transform duration-150 ${
                    isHead ? "scale-y-[1.16]" : ""
                  }`}
                />
              );
            })}
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 pl-12">
        <span className="text-[11px] font-mono tabular-nums text-slate-700/85 dark:text-slate-200/80 leading-none">
          {playing || currentTime > 0
            ? `${formatAudioDuration(currentTime)} / ${formatAudioDuration(duration)}`
            : formatAudioDuration(duration)}
        </span>
        <button
          type="button"
          onClick={cycleRate}
          title="Playback speed"
          aria-label={`Playback speed ${playbackRate}x`}
          className="px-1.5 py-0.5 rounded-full bg-slate-900/10 hover:bg-slate-900/18 dark:bg-white/12 dark:hover:bg-white/20 text-[10px] font-mono font-semibold text-slate-800 dark:text-slate-100 leading-none transition-colors cursor-pointer"
        >
          {playbackRate}x
        </button>
      </div>
    </div>
  );
}

export function EmbedCard({ embed, onOpenImage }: EmbedCardProps) {
  const [mediaError, setMediaError] = useState(false);
  const [faviconError, setFaviconError] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  useEffect(() => {
    if (!lightboxOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLightboxOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [lightboxOpen]);

  if (embed.type === "iframe" && embed.embedUrl) {
    if (embed.provider === "twitter") {
      return <TwitterEmbed embedUrl={embed.embedUrl} />;
    }

    const isVideo = embed.aspectRatio === "16/9";
    const isSpotify = embed.provider === "spotify";
    const isDeezer = embed.provider === "deezer";
    const isSoundCloud = embed.provider === "soundcloud";
    const isAppleMusic = embed.provider === "apple_music";
    const isTikTok = embed.provider === "tiktok";
    const isInstagram = embed.provider === "instagram";

    const src =
      embed.provider === "twitch" && typeof window !== "undefined"
        ? `${embed.embedUrl}&parent=${encodeURIComponent(window.location.hostname)}`
        : embed.embedUrl;

    const spotifyHeight =
      embed.url.includes("/track/") || embed.url.includes("/episode/")
        ? "h-[152px]"
        : "h-[360px]";

    const containerClass = isVideo
      ? "max-w-lg w-full aspect-video rounded-xl border border-sapphire-700/60 bg-black"
      : isSpotify
      ? `max-w-md w-full ${spotifyHeight} rounded-xl bg-transparent`
      : isDeezer
      ? `max-w-md w-full ${embed.aspectRatio === "compact" ? "h-[152px]" : "h-[352px]"} rounded-xl border border-sapphire-700/55 bg-[#121216]`
      : isSoundCloud
      ? "max-w-md w-full h-[166px] rounded-xl border border-sapphire-700/55 bg-sapphire-900/70"
      : isAppleMusic
      ? `max-w-md w-full ${embed.aspectRatio === "compact" ? "h-[175px]" : "h-[450px]"} rounded-xl border border-sapphire-700/55 bg-transparent`
      : isTikTok
      ? "max-w-[340px] w-full h-[580px] rounded-xl border border-sapphire-700/55 bg-black"
      : isInstagram
      ? "max-w-md w-full h-[480px] rounded-xl border border-sapphire-700/55 bg-white"
      : embed.aspectRatio === "compact"
      ? "max-w-md w-full h-[152px] rounded-xl border border-sapphire-700/60 bg-sapphire-900/70"
      : "max-w-md w-full h-[352px] rounded-xl border border-sapphire-700/60 bg-sapphire-900/70";

    const iframeClass =
      isSpotify || isDeezer
        ? "w-[calc(100%+2px)] h-[calc(100%+2px)] -m-px border-0 block"
        : "w-full h-full border-0 block";

    return (
      <div
        onClick={(e) => e.stopPropagation()}
        className={`${containerClass} overflow-hidden`}
      >
        <iframe
          src={src}
          title={embed.provider ? `${embed.provider} embed` : "Embedded content"}
          loading="lazy"
          style={{ colorScheme: "dark" }}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          allowFullScreen
          className={iframeClass}
        />
      </div>
    );
  }

  if (embed.type === "video") {
    if (mediaError) return null;
    return (
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-fit max-w-lg rounded-xl overflow-hidden border border-sapphire-700/60 bg-black"
      >
        <video
          src={embed.url}
          controls
          playsInline
          preload="metadata"
          onError={() => setMediaError(true)}
          className="max-h-80 max-w-full block"
        />
      </div>
    );
  }

  if (embed.type === "audio") {
    if (mediaError) return null;
    if (embed.url.startsWith("data:audio/")) {
      return (
        <VoiceNotePlayer
          src={embed.url}
          initialDuration={embed.duration}
          onError={() => setMediaError(true)}
        />
      );
    }
    return (
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-w-md w-full rounded-xl border border-sapphire-700/60 bg-sapphire-850/80 px-3 py-2"
      >
        <audio
          src={embed.url}
          controls
          preload="metadata"
          onError={() => setMediaError(true)}
          className="w-full h-9 block"
        />
      </div>
    );
  }

  if (embed.type === "image" && embed.image) {
    if (mediaError) return null;
    const isDataUrl = embed.image.startsWith("data:");
    if (onOpenImage || isDataUrl) {
      return (
        <>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (onOpenImage) {
                onOpenImage(embed.image!);
              } else {
                setLightboxOpen(true);
              }
            }}
            title="Click to enlarge"
            className="block w-fit max-w-full rounded-lg overflow-hidden outline-1 -outline-offset-1 outline-black/10 dark:outline-white/10 hover:outline-cobalt-400/80 transition-[outline-color] cursor-zoom-in"
          >
            <img
              src={embed.image}
              alt={isDataUrl ? "Pasted image" : "Embedded image"}
              loading="lazy"
              onError={() => setMediaError(true)}
              className="max-h-72 max-w-full object-contain block"
            />
          </button>
          {!onOpenImage && lightboxOpen && (
            <div
              onClick={(e) => {
                e.stopPropagation();
                setLightboxOpen(false);
              }}
              className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 dark:bg-white/18 backdrop-blur-xl p-4 cursor-zoom-out"
            >
              <button
                type="button"
                onClick={() => setLightboxOpen(false)}
                aria-label="Close image preview"
                className="absolute top-4 right-4 p-2 rounded-full bg-white/10 hover:bg-white/20 text-white cursor-pointer transition-colors"
              >
                <X size={20} weight="bold" />
              </button>
              <img
                src={embed.image}
                alt="Pasted image full size"
                onClick={(e) => e.stopPropagation()}
                className="max-h-[90vh] max-w-[92vw] rounded-xl object-contain shadow-2xl cursor-default"
              />
            </div>
          )}
        </>
      );
    }
    return (
      <a
        href={embed.url}
        target="_blank"
        rel="noopener noreferrer"
        onClick={(e) => e.stopPropagation()}
        className="block w-fit max-w-full rounded-lg overflow-hidden outline-1 -outline-offset-1 outline-black/10 dark:outline-white/10 hover:outline-cobalt-400/70 transition-[outline-color]"
      >
        <img
          src={embed.image}
          alt="Embedded image"
          loading="lazy"
          onError={() => setMediaError(true)}
          className="max-h-72 max-w-full object-contain block"
        />
      </a>
    );
  }

  return (
    <a
      href={embed.url}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(e) => e.stopPropagation()}
      className="group/embed flex items-center justify-between gap-3.5 max-w-md rounded-xl bg-white/75 hover:bg-white/95 dark:bg-black/30 dark:hover:bg-black/45 px-3.5 py-3 transition-colors"
    >
      <div className="min-w-0 flex-1">
        {/* Site name + favicon */}
        <div className="flex items-center gap-1.5 text-xs text-zinc-600 dark:text-zinc-400 mb-1">
          {embed.favicon && !faviconError ? (
            <img
              src={embed.favicon}
              alt=""
              loading="lazy"
              onError={() => setFaviconError(true)}
              className="w-3.5 h-3.5 rounded-xs shrink-0 object-contain"
            />
          ) : (
            <Globe size={13} className="shrink-0 text-zinc-500 dark:text-zinc-400" />
          )}
          <span className="font-medium truncate">
            {embed.siteName || new URL(embed.url).hostname}
          </span>
          <ArrowSquareOut
            size={12}
            className="shrink-0 opacity-0 group-hover/embed:opacity-80 transition-opacity"
          />
        </div>

        {/* Title */}
        {embed.title && (
          <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-50 group-hover/embed:underline leading-snug line-clamp-2">
            {embed.title}
          </div>
        )}

        {/* Description */}
        {embed.description && (
          <p className="text-xs text-zinc-600 dark:text-zinc-300/90 leading-relaxed line-clamp-2 mt-1">
            {embed.description}
          </p>
        )}
      </div>

      {/* Thumbnail */}
      {embed.image && !mediaError && (
        <img
          src={embed.image}
          alt=""
          loading="lazy"
          onError={() => setMediaError(true)}
          className="w-16 h-16 sm:w-20 sm:h-20 rounded-lg object-cover shrink-0 self-center bg-zinc-200 dark:bg-zinc-900 outline-1 -outline-offset-1 outline-black/10 dark:outline-white/10"
        />
      )}
    </a>
  );
}
