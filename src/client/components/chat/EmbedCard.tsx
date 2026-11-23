import { useEffect, useRef, useState } from "react";
import { ArrowSquareOut, Globe, X } from "@phosphor-icons/react";
import type { MessageEmbed } from "../../../shared/types";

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
