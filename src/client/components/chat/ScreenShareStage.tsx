import { useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import {
  ArrowsIn,
  ArrowsOut,
  ArrowsOutSimple,
  SpeakerHigh,
  SpeakerSlash,
  X,
} from "@phosphor-icons/react";
import type { ScreenShareState } from "../../../shared/types";

interface ScreenShareStageProps {
  screenShare: ScreenShareState;
  stream: MediaStream | null;
  isPresenting: boolean;
  isHost: boolean;
  hasPinnedBanner: boolean;
  onStop: () => void;
}

const MIN_WIDTH = 240;
const DEFAULT_WIDTH = 320;
const EDGE_MARGIN = 12;

function getViewportMaxWidth() {
  if (typeof window === "undefined") return 1280;
  return Math.max(MIN_WIDTH, window.innerWidth - EDGE_MARGIN * 2);
}

function getSizePresets() {
  const maxW = getViewportMaxWidth();
  const base = [320, 520, 820, maxW];
  return Array.from(new Set(base.map((w) => Math.min(w, maxW)))).sort((a, b) => a - b);
}

function clampPosition(x: number, y: number, cardWidth: number) {
  const maxX = Math.max(EDGE_MARGIN, window.innerWidth - cardWidth - EDGE_MARGIN);
  const maxY = Math.max(EDGE_MARGIN, window.innerHeight - 56);
  return {
    x: Math.max(EDGE_MARGIN, Math.min(maxX, x)),
    y: Math.max(EDGE_MARGIN, Math.min(maxY, y)),
  };
}

export function ScreenShareStage({
  screenShare,
  stream,
  isPresenting,
  isHost,
  hasPinnedBanner,
  onStop,
}: ScreenShareStageProps) {
  const [isMuted, setIsMuted] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [videoAspect, setVideoAspect] = useState(16 / 9);
  const [viewport, setViewport] = useState(() =>
    typeof window !== "undefined"
      ? { w: window.innerWidth, h: window.innerHeight }
      : { w: 1280, h: 800 }
  );
  const [width, setWidth] = useState(() =>
    typeof window !== "undefined"
      ? Math.min(DEFAULT_WIDTH, Math.max(MIN_WIDTH, window.innerWidth - 24))
      : DEFAULT_WIDTH
  );
  const [position, setPosition] = useState(() => {
    if (typeof window === "undefined") return { x: 20, y: 72 };
    const initialW = Math.min(DEFAULT_WIDTH, Math.max(MIN_WIDTH, window.innerWidth - 24));
    return clampPosition(
      window.innerWidth - initialW - 20,
      hasPinnedBanner ? 128 : 72,
      initialW
    );
  });

  const stageRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const hasAudioTrack = Boolean(stream && stream.getAudioTracks().length > 0);
  const canStop = isPresenting || isHost;

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.srcObject = stream ?? null;
    if (stream) {
      video.play().catch(() => {});
    }
    return () => {
      video.srcObject = null;
    };
  }, [stream]);

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(document.fullscreenElement === stageRef.current);
    };
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    return () => {
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
    };
  }, []);

  useEffect(() => {
    const handleViewportResize = () => {
      setViewport({ w: window.innerWidth, h: window.innerHeight });
      setWidth((prevW) => {
        const clampedW = Math.min(prevW, Math.max(MIN_WIDTH, window.innerWidth - 24));
        setPosition((prevPos) => clampPosition(prevPos.x, prevPos.y, clampedW));
        return clampedW;
      });
    };
    window.addEventListener("resize", handleViewportResize);
    return () => window.removeEventListener("resize", handleViewportResize);
  }, []);

  const toggleFullscreen = async () => {
    const el = stageRef.current;
    if (!el) return;
    try {
      if (document.fullscreenElement === el) {
        await document.exitFullscreen();
      } else {
        await el.requestFullscreen();
      }
    } catch {
      // Ignore fullscreen errors
    }
  };

  const cycleSize = () => {
    const presets = getSizePresets();
    const next = presets.find((preset) => preset > width + 16) ?? presets[0];
    setWidth(next);
    const estHeight = Math.min(window.innerHeight - 24, Math.round(next * (9 / 16)) + 44);
    setPosition((prev) => {
      const clamped = clampPosition(prev.x, prev.y, next);
      const maxTop = Math.max(EDGE_MARGIN, window.innerHeight - estHeight - EDGE_MARGIN);
      return { x: clamped.x, y: Math.min(clamped.y, maxTop) };
    });
  };

  const startDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isFullscreen) return;
    if ((e.target as HTMLElement).closest("button")) return;
    e.preventDefault();

    const startX = e.clientX;
    const startY = e.clientY;
    const originX = position.x;
    const originY = position.y;

    const onMove = (ev: PointerEvent) => {
      const next = clampPosition(
        originX + (ev.clientX - startX),
        originY + (ev.clientY - startY),
        width
      );
      setPosition(next);
    };

    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  type ResizeEdge = "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw";

  const startResize = (
    e: React.PointerEvent<HTMLDivElement>,
    edge: ResizeEdge
  ) => {
    if (isFullscreen) return;
    e.preventDefault();
    e.stopPropagation();

    const startX = e.clientX;
    const startY = e.clientY;
    const startWidth = width;
    const startPosX = position.x;
    const startPosY = position.y;
    const maxAllowed = getViewportMaxWidth();

    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;

      let deltaW = 0;
      if (edge === "e") deltaW = dx;
      else if (edge === "w") deltaW = -dx;
      else if (edge === "s") deltaW = dy * (16 / 9);
      else if (edge === "n") deltaW = -dy * (16 / 9);
      else if (edge === "se") deltaW = Math.abs(dx) >= Math.abs(dy) ? dx : dy * (16 / 9);
      else if (edge === "sw") deltaW = Math.abs(dx) >= Math.abs(dy) ? -dx : dy * (16 / 9);
      else if (edge === "ne") deltaW = Math.abs(dx) >= Math.abs(dy) ? dx : -dy * (16 / 9);
      else if (edge === "nw") deltaW = Math.abs(dx) >= Math.abs(dy) ? -dx : -dy * (16 / 9);

      const nextWidth = Math.max(MIN_WIDTH, Math.min(maxAllowed, startWidth + deltaW));
      const actualDeltaW = nextWidth - startWidth;
      const actualDeltaH = actualDeltaW * (9 / 16);

      const nextX = edge.includes("w") ? startPosX - actualDeltaW : startPosX;
      const nextY = edge.includes("n") ? startPosY - actualDeltaH : startPosY;

      const clamped = clampPosition(nextX, nextY, nextWidth);
      setWidth(nextWidth);
      setPosition(clamped);
    };

    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const maxVideoHeight = Math.max(160, viewport.h - 76);
  const maxWidthByHeight = Math.floor(maxVideoHeight * videoAspect);
  const maxWidthByViewport = Math.max(MIN_WIDTH, viewport.w - EDGE_MARGIN * 2);
  const fittedWidth = isFullscreen
    ? undefined
    : Math.max(MIN_WIDTH, Math.min(width, maxWidthByViewport, maxWidthByHeight));
  const fittedHeight =
    !isFullscreen && fittedWidth
      ? Math.round(fittedWidth / videoAspect)
      : undefined;

  const syncVideoAspect = (video: HTMLVideoElement) => {
    if (video.videoWidth > 0 && video.videoHeight > 0) {
      setVideoAspect(video.videoWidth / video.videoHeight);
    }
  };

  return (
    <motion.div
      ref={stageRef}
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.96 }}
      transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
      style={
        isFullscreen
          ? undefined
          : {
              width: fittedWidth,
              left: Math.min(
                position.x,
                Math.max(EDGE_MARGIN, viewport.w - (fittedWidth ?? width) - EDGE_MARGIN)
              ),
              top: position.y,
            }
      }
      className={
        isFullscreen
          ? "fixed inset-0 z-50 bg-black flex flex-col"
          : "fixed z-40 rounded-xl border-[3px] border-zinc-800 bg-black shadow-2xl overflow-hidden select-none"
      }
    >
      {/* Draggable Stage Header Bar */}
      <div
        onPointerDown={startDrag}
        className={`flex items-center justify-between gap-2 px-2.5 py-2 border-b border-zinc-800 bg-gradient-to-b from-zinc-900 via-zinc-950 to-black shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] text-zinc-100 touch-none ${
          isFullscreen ? "" : "cursor-grab active:cursor-grabbing"
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span
            title="Live"
            aria-label="Live"
            className="h-2 w-2 rounded-full bg-rose-500 ring-2 ring-rose-500/25 animate-pulse shrink-0"
          />
          <span className="text-xs font-medium text-zinc-100 truncate">
            {isPresenting ? "You" : screenShare.presenterName}
          </span>
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          {!isPresenting && hasAudioTrack && (
            <button
              type="button"
              onClick={() => setIsMuted((m) => !m)}
              title={isMuted ? "Unmute shared audio" : "Mute shared audio"}
              aria-label={isMuted ? "Unmute shared audio" : "Mute shared audio"}
              className="h-7 w-7 rounded-md text-zinc-300 hover:text-white hover:bg-zinc-800 flex items-center justify-center transition-colors cursor-pointer"
            >
              {isMuted ? (
                <SpeakerSlash size={16} weight="bold" />
              ) : (
                <SpeakerHigh size={16} weight="bold" />
              )}
            </button>
          )}

          {!isFullscreen && (
            <button
              type="button"
              onClick={cycleSize}
              title="Resize window"
              aria-label="Resize window"
              className="h-7 w-7 rounded-md text-zinc-300 hover:text-white hover:bg-zinc-800 flex items-center justify-center transition-colors cursor-pointer"
            >
              <ArrowsOutSimple size={16} weight="bold" />
            </button>
          )}

          {stream && (
            <button
              type="button"
              onClick={toggleFullscreen}
              title={isFullscreen ? "Exit fullscreen" : "Fullscreen"}
              aria-label={isFullscreen ? "Exit fullscreen" : "Fullscreen"}
              className="h-7 w-7 rounded-md text-zinc-300 hover:text-white hover:bg-zinc-800 flex items-center justify-center transition-colors cursor-pointer"
            >
              {isFullscreen ? (
                <ArrowsIn size={16} weight="bold" />
              ) : (
                <ArrowsOut size={16} weight="bold" />
              )}
            </button>
          )}

          {canStop && (
            <button
              type="button"
              onClick={onStop}
              title={isPresenting ? "Stop sharing" : "Stop presenter's screen share"}
              aria-label={isPresenting ? "Stop sharing" : "Stop presenter's screen share"}
              className="h-7 w-7 rounded-md bg-rose-500 hover:bg-rose-400 text-white flex items-center justify-center transition-colors cursor-pointer ml-0.5"
            >
              <X size={15} weight="bold" />
            </button>
          )}
        </div>
      </div>

      {/* Video Surface */}
      <div
        style={fittedHeight ? { height: fittedHeight } : undefined}
        className={`relative bg-black flex items-center justify-center overflow-hidden w-full ${
          isFullscreen ? "flex-1" : ""
        }`}
      >
        {stream ? (
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted={isPresenting || isMuted}
            onLoadedMetadata={(e) => syncVideoAspect(e.currentTarget)}
            onResize={(e) => syncVideoAspect(e.currentTarget)}
            className="w-full h-full object-contain"
          />
        ) : (
          <div className="px-4 text-center">
            <p className="text-xs text-zinc-400">
              Connecting to {screenShare.presenterName}&apos;s screen...
            </p>
          </div>
        )}
      </div>

      {/* Invisible full-border & corner resize hit areas */}
      {!isFullscreen && (
        <>
          <div
            onPointerDown={(e) => startResize(e, "n")}
            className="hidden sm:block absolute top-0 left-3 right-3 h-1.5 cursor-ns-resize touch-none z-10"
          />
          <div
            onPointerDown={(e) => startResize(e, "s")}
            className="hidden sm:block absolute bottom-0 left-3 right-3 h-1.5 cursor-ns-resize touch-none z-10"
          />
          <div
            onPointerDown={(e) => startResize(e, "w")}
            className="hidden sm:block absolute left-0 top-3 bottom-3 w-1.5 cursor-ew-resize touch-none z-10"
          />
          <div
            onPointerDown={(e) => startResize(e, "e")}
            className="hidden sm:block absolute right-0 top-3 bottom-3 w-1.5 cursor-ew-resize touch-none z-10"
          />
          <div
            onPointerDown={(e) => startResize(e, "nw")}
            className="hidden sm:block absolute top-0 left-0 h-3 w-3 cursor-nwse-resize touch-none z-20"
          />
          <div
            onPointerDown={(e) => startResize(e, "ne")}
            className="hidden sm:block absolute top-0 right-0 h-3 w-3 cursor-nesw-resize touch-none z-20"
          />
          <div
            onPointerDown={(e) => startResize(e, "sw")}
            className="hidden sm:block absolute bottom-0 left-0 h-3 w-3 cursor-nesw-resize touch-none z-20"
          />
          <div
            onPointerDown={(e) => startResize(e, "se")}
            className="hidden sm:block absolute bottom-0 right-0 h-3 w-3 cursor-nwse-resize touch-none z-20"
          />
        </>
      )}
    </motion.div>
  );
}
