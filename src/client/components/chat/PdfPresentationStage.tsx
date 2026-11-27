import { useCallback, useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import {
  ArrowsIn,
  ArrowsOut,
  ArrowsOutSimple,
  CaretLeft,
  CaretRight,
  Crosshair,
  FilePdf,
  SpinnerGap,
  X,
} from "@phosphor-icons/react";
import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist";
import type { PdfPointerPosition, PdfPresentationState } from "../../../shared/types";
import { getPdfJs } from "../../lib/pdfLoader";

interface PdfPresentationStageProps {
  presentation: PdfPresentationState;
  pdfBuffer: ArrayBuffer | null;
  downloadProgress: number;
  isPresenting: boolean;
  isHost: boolean;
  hasPinnedBanner?: boolean;
  pointer: PdfPointerPosition | null;
  variant?: "floating" | "inline";
  onPageChange: (page: number) => void;
  onPointerChange: (x: number, y: number, active: boolean) => void;
  onStop: () => void;
}

const MIN_WIDTH = 280;
const DEFAULT_WIDTH = 420;
const EDGE_MARGIN = 12;

function getViewportMaxWidth() {
  if (typeof window === "undefined") return 1280;
  return Math.max(MIN_WIDTH, window.innerWidth - EDGE_MARGIN * 2);
}

function getSizePresets() {
  const maxW = getViewportMaxWidth();
  const base = [360, 560, 840, maxW];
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

export function PdfPresentationStage({
  presentation,
  pdfBuffer,
  downloadProgress,
  isPresenting,
  isHost,
  hasPinnedBanner = false,
  pointer,
  variant = "floating",
  onPageChange,
  onPointerChange,
  onStop,
}: PdfPresentationStageProps) {
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [followPresenter, setFollowPresenter] = useState(true);
  const [localPage, setLocalPage] = useState(presentation.currentPage);
  const [laserEnabled, setLaserEnabled] = useState(false);
  const [localLaser, setLocalLaser] = useState<PdfPointerPosition | null>(null);
  const [pageAspect, setPageAspect] = useState(16 / 9);
  const [inlineFittedSize, setInlineFittedSize] = useState<{
    width: number;
    height: number;
  } | null>(null);
  const [docReady, setDocReady] = useState(false);
  const [rendering, setRendering] = useState(false);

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

  const inlineWrapperRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasWrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pdfDocRef = useRef<PDFDocumentProxy | null>(null);
  const renderTaskRef = useRef<RenderTask | null>(null);

  const canStop = isPresenting || isHost;
  const activePage = isPresenting || followPresenter ? presentation.currentPage : localPage;
  const activePointer = isPresenting ? localLaser : pointer;

  useEffect(() => {
    if (followPresenter || isPresenting) {
      setLocalPage(presentation.currentPage);
    }
  }, [followPresenter, isPresenting, presentation.currentPage]);

  // Load PDFDocumentProxy when buffer arrives
  useEffect(() => {
    let cancelled = false;
    setDocReady(false);
    if (!pdfBuffer) {
      if (pdfDocRef.current) {
        void pdfDocRef.current.cleanup();
        pdfDocRef.current = null;
      }
      return;
    }

    void (async () => {
      try {
        const pdfjs = await getPdfJs();
        const loadingTask = pdfjs.getDocument({ data: pdfBuffer.slice(0) });
        const doc = await loadingTask.promise;
        if (cancelled) {
          await loadingTask.destroy();
          return;
        }
        if (pdfDocRef.current) {
          await pdfDocRef.current.cleanup();
        }
        pdfDocRef.current = doc;
        setDocReady(true);
      } catch {
        if (!cancelled) setDocReady(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [pdfBuffer]);

  useEffect(() => {
    return () => {
      if (renderTaskRef.current) {
        renderTaskRef.current.cancel();
        renderTaskRef.current = null;
      }
      if (pdfDocRef.current) {
        void pdfDocRef.current.cleanup();
        pdfDocRef.current = null;
      }
    };
  }, []);

  // Render active page to canvas
  const renderCurrentPage = useCallback(async () => {
    const doc = pdfDocRef.current;
    const canvas = canvasRef.current;
    const wrap = canvasWrapRef.current;
    if (!doc || !canvas || !wrap || !docReady) return;

    const safePage = Math.max(1, Math.min(doc.numPages, activePage));
    if (renderTaskRef.current) {
      renderTaskRef.current.cancel();
      renderTaskRef.current = null;
    }

    setRendering(true);
    try {
      const page = await doc.getPage(safePage);
      const baseViewport = page.getViewport({ scale: 1 });
      const aspect = baseViewport.width / Math.max(1, baseViewport.height);
      setPageAspect((prev) => (Math.abs(prev - aspect) > 0.002 ? aspect : prev));

      const containerW = Math.max(240, wrap.clientWidth || width);
      const containerH = Math.max(180, wrap.clientHeight || containerW / aspect);
      const fitScale = Math.min(
        containerW / baseViewport.width,
        containerH / baseViewport.height
      );
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      const renderViewport = page.getViewport({ scale: fitScale * dpr });

      canvas.width = Math.max(1, Math.floor(renderViewport.width));
      canvas.height = Math.max(1, Math.floor(renderViewport.height));
      canvas.style.width = `${Math.floor(renderViewport.width / dpr)}px`;
      canvas.style.height = `${Math.floor(renderViewport.height / dpr)}px`;

      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const task = page.render({
        canvas,
        canvasContext: ctx,
        viewport: renderViewport,
      });
      renderTaskRef.current = task;
      await task.promise;
    } catch {
      // Ignore cancelled render tasks
    } finally {
      setRendering(false);
    }
  }, [activePage, docReady, width]);

  useEffect(() => {
    void renderCurrentPage();
  }, [renderCurrentPage, isFullscreen, viewport]);

  // Re-render on container resize
  useEffect(() => {
    const wrap = canvasWrapRef.current;
    if (!wrap || typeof ResizeObserver === "undefined") return;
    let rafId: number | null = null;
    const ro = new ResizeObserver(() => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        void renderCurrentPage();
      });
    });
    ro.observe(wrap);
    return () => {
      ro.disconnect();
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, [renderCurrentPage]);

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
    if (variant !== "inline") return;
    const wrapper = inlineWrapperRef.current;
    if (!wrapper) return;

    const updateSize = () => {
      const rect = wrapper.getBoundingClientRect();
      const factor = rect.width < 640 ? 0.98 : 0.96;
      const availW = Math.floor(rect.width * factor);
      const availH = Math.floor(rect.height * factor);
      if (availW <= 0 || availH <= 0) return;

      const aspect = pageAspect > 0 ? pageAspect : 16 / 9;
      if (availW / availH > aspect) {
        setInlineFittedSize({
          width: Math.max(1, Math.floor(availH * aspect)),
          height: availH,
        });
      } else {
        setInlineFittedSize({
          width: availW,
          height: Math.max(1, Math.floor(availW / aspect)),
        });
      }
    };

    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(wrapper);
    return () => observer.disconnect();
  }, [pageAspect, variant]);

  useEffect(() => {
    if (variant !== "floating") return;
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
  }, [variant]);

  const goToPage = useCallback(
    (nextPage: number) => {
      const clamped = Math.max(1, Math.min(presentation.totalPages, nextPage));
      if (isPresenting) {
        onPageChange(clamped);
      } else {
        setFollowPresenter(false);
        setLocalPage(clamped);
      }
    },
    [isPresenting, onPageChange, presentation.totalPages]
  );

  // Keyboard navigation when presenter or focused in stage
  useEffect(() => {
    if (!isPresenting && !isFullscreen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        goToPage(activePage - 1);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        goToPage(activePage + 1);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activePage, goToPage, isFullscreen, isPresenting]);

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
      // Ignore fullscreen denial
    }
  };

  const cycleSize = () => {
    const presets = getSizePresets();
    const next = presets.find((p) => p > width + 16) ?? presets[0];
    setWidth(next);
    setPosition((prev) => clampPosition(prev.x, prev.y, next));
  };

  const handleStartDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (variant !== "floating" || isFullscreen) return;
    if ((e.target as HTMLElement).closest("button")) return;
    e.preventDefault();

    const startX = e.clientX;
    const startY = e.clientY;
    const origX = position.x;
    const origY = position.y;

    const onMove = (ev: PointerEvent) => {
      setPosition(clampPosition(origX + ev.clientX - startX, origY + ev.clientY - startY, width));
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  type ResizeEdge = "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw";

  const handleStartResize = (
    e: React.PointerEvent<HTMLDivElement>,
    edge: ResizeEdge
  ) => {
    if (variant !== "floating" || isFullscreen) return;
    e.preventDefault();
    e.stopPropagation();

    const startX = e.clientX;
    const startY = e.clientY;
    const startWidth = width;
    const startPosX = position.x;
    const startPosY = position.y;
    const maxAllowed = getViewportMaxWidth();
    const aspect = Math.max(0.6, Math.min(2.2, pageAspect));

    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;

      let deltaW = 0;
      if (edge === "e") deltaW = dx;
      else if (edge === "w") deltaW = -dx;
      else if (edge === "s") deltaW = dy * aspect;
      else if (edge === "n") deltaW = -dy * aspect;
      else if (edge === "se") deltaW = Math.abs(dx) >= Math.abs(dy) ? dx : dy * aspect;
      else if (edge === "sw") deltaW = Math.abs(dx) >= Math.abs(dy) ? -dx : dy * aspect;
      else if (edge === "ne") deltaW = Math.abs(dx) >= Math.abs(dy) ? dx : -dy * aspect;
      else if (edge === "nw") deltaW = Math.abs(dx) >= Math.abs(dy) ? -dx : -dy * aspect;

      const nextWidth = Math.max(MIN_WIDTH, Math.min(maxAllowed, startWidth + deltaW));
      const actualDeltaW = nextWidth - startWidth;
      const actualDeltaH = actualDeltaW / aspect;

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

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isPresenting || !laserEnabled) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const x = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const y = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    setLocalLaser({ x, y, active: true });
    onPointerChange(x, y, true);
  };

  const handleCanvasPointerLeave = () => {
    if (!isPresenting || !laserEnabled) return;
    setLocalLaser(null);
    onPointerChange(0.5, 0.5, false);
  };

  const maxCardHeight = Math.max(220, viewport.h - 96);
  const clampedFloatingHeight = Math.min(
    Math.max(200, Math.round(width / Math.max(0.6, Math.min(2.2, pageAspect))) + 44),
    maxCardHeight
  );

  const toggleLaser = () => {
    const next = !laserEnabled;
    setLaserEnabled(next);
    if (!next) {
      setLocalLaser(null);
      onPointerChange(0.5, 0.5, false);
    }
  };

  const renderCanvasContent = () => (
    <div
      ref={canvasWrapRef}
      onPointerMove={handleCanvasPointerMove}
      onPointerLeave={handleCanvasPointerLeave}
      onDoubleClick={() => void toggleFullscreen()}
      className={`relative w-full h-full flex-1 min-h-0 flex items-center justify-center overflow-hidden ${
        isPresenting && laserEnabled ? "cursor-crosshair" : ""
      }`}
    >
      {!pdfBuffer || !docReady ? (
        <div className="flex flex-col items-center gap-2 text-center px-6 py-8">
          <SpinnerGap size={24} weight="bold" className="animate-spin text-cobalt-400" />
          <p className="text-xs text-zinc-300">
            {isPresenting
              ? "Preparing PDF..."
              : `Receiving PDF from ${presentation.presenterName}…`}
          </p>
          {!isPresenting && downloadProgress > 0 && downloadProgress < 1 && (
            <div className="w-44 h-1.5 rounded-full bg-zinc-800 overflow-hidden">
              <div
                className="h-full bg-cobalt-400 transition-[width] duration-150"
                style={{ width: `${Math.round(downloadProgress * 100)}%` }}
              />
            </div>
          )}
        </div>
      ) : (
        <div className="relative inline-flex items-center justify-center">
          <canvas ref={canvasRef} className="block bg-white" />
          {activePointer && activePointer.active && (
            <span
              aria-hidden="true"
              style={{
                left: `${activePointer.x * 100}%`,
                top: `${activePointer.y * 100}%`,
              }}
              className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 h-3.5 w-3.5 rounded-full bg-rose-500 ring-2 ring-white/80 shadow-[0_0_12px_4px_rgba(244,63,94,0.8)]"
            />
          )}
          {rendering && (
            <div className="pointer-events-none absolute top-2 right-2 h-5 w-5 rounded-full bg-black/50 flex items-center justify-center">
              <SpinnerGap size={12} weight="bold" className="animate-spin text-white" />
            </div>
          )}
        </div>
      )}
    </div>
  );

  const renderFloatingPill = (includeWindowButtons: boolean) => (
    <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1 rounded-full bg-black/70 backdrop-blur-md px-2 py-1.5 border border-white/10 shadow-lg opacity-100 md:opacity-0 md:group-hover:opacity-100 md:focus-within:opacity-100 transition-opacity duration-150">
      <motion.button
        type="button"
        whileTap={{ scale: 0.88 }}
        disabled={activePage <= 1}
        onClick={() => goToPage(activePage - 1)}
        title="Previous page"
        aria-label="Previous page"
        className="h-8 w-8 rounded-full hover:bg-white/15 text-white disabled:opacity-35 disabled:cursor-default flex items-center justify-center transition-colors cursor-pointer"
      >
        <CaretLeft size={16} weight="bold" />
      </motion.button>
      <span className="text-xs font-mono tabular-nums text-white/90 px-1.5 select-none whitespace-nowrap">
        {activePage} / {presentation.totalPages}
      </span>
      <motion.button
        type="button"
        whileTap={{ scale: 0.88 }}
        disabled={activePage >= presentation.totalPages}
        onClick={() => goToPage(activePage + 1)}
        title="Next page"
        aria-label="Next page"
        className="h-8 w-8 rounded-full hover:bg-white/15 text-white disabled:opacity-35 disabled:cursor-default flex items-center justify-center transition-colors cursor-pointer"
      >
        <CaretRight size={16} weight="bold" />
      </motion.button>

      {isPresenting ? (
        <button
          type="button"
          onClick={toggleLaser}
          title={laserEnabled ? "Disable laser pointer" : "Enable laser pointer"}
          aria-label="Toggle laser pointer"
          className={`h-8 w-8 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
            laserEnabled
              ? "bg-rose-600 text-white"
              : "hover:bg-white/15 text-white"
          }`}
        >
          <Crosshair size={16} weight="bold" />
        </button>
      ) : (
        !followPresenter && (
          <button
            type="button"
            onClick={() => setFollowPresenter(true)}
            title={`Sync to page ${presentation.currentPage}`}
            className="h-8 px-2.5 rounded-full bg-cobalt-600 hover:bg-cobalt-500 text-white text-[11px] font-medium whitespace-nowrap cursor-pointer transition-colors"
          >
            Sync p. {presentation.currentPage}
          </button>
        )
      )}

      {includeWindowButtons && (
        <>
          <div className="w-px h-4 bg-white/15 mx-0.5" />
          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            title={isFullscreen ? "Exit fullscreen" : "Fullscreen"}
            aria-label={isFullscreen ? "Exit fullscreen" : "Fullscreen"}
            className="h-8 w-8 rounded-full hover:bg-white/15 text-white flex items-center justify-center transition-colors cursor-pointer"
          >
            {isFullscreen ? (
              <ArrowsIn size={16} weight="bold" />
            ) : (
              <ArrowsOut size={16} weight="bold" />
            )}
          </button>

          {canStop && (
            <button
              type="button"
              onClick={onStop}
              title="Stop presentation"
              aria-label="Stop presentation"
              className="h-8 w-8 rounded-full bg-rose-600 hover:bg-rose-500 text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <X size={15} weight="bold" />
            </button>
          )}
        </>
      )}
    </div>
  );

  if (variant === "inline") {
    return (
      <div
        ref={inlineWrapperRef}
        className="flex-1 min-h-0 min-w-0 flex items-center justify-center"
      >
        <motion.div
          ref={stageRef}
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.96 }}
          transition={{ duration: 0.18, ease: [0.2, 0, 0, 1] }}
          style={
            isFullscreen
              ? undefined
              : inlineFittedSize
              ? { width: inlineFittedSize.width, height: inlineFittedSize.height }
              : { aspectRatio: String(pageAspect), maxWidth: "100%", maxHeight: "100%" }
          }
          className={`group relative overflow-hidden flex items-center justify-center ${
            isFullscreen
              ? "w-full h-full bg-black"
              : `rounded-xl border-4 border-black/10 dark:border-white/12 ${
                  docReady ? "bg-transparent" : "bg-sapphire-900/15"
                }`
          }`}
        >
          {renderCanvasContent()}
          {renderFloatingPill(true)}
        </motion.div>
      </div>
    );
  }

  return (
    <motion.div
      ref={stageRef}
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.96 }}
      transition={{ duration: 0.18, ease: [0.2, 0, 0, 1] }}
      style={
        isFullscreen
          ? undefined
          : {
              left: position.x,
              top: position.y,
              width,
              height: clampedFloatingHeight,
            }
      }
      className={
        isFullscreen
          ? "group fixed inset-0 z-50 flex flex-col bg-black"
          : "group fixed z-40 flex flex-col rounded-xl border-[3px] border-zinc-800 bg-black shadow-2xl overflow-hidden select-none"
      }
    >
      {/* Draggable Stage Header Bar */}
      <div
        onPointerDown={handleStartDrag}
        className={`flex items-center justify-between gap-2 px-2.5 py-2 border-b border-zinc-800 bg-gradient-to-b from-zinc-900 via-zinc-950 to-black shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] text-zinc-100 touch-none shrink-0 ${
          isFullscreen ? "" : "cursor-grab active:cursor-grabbing"
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <FilePdf size={15} weight="bold" className="text-rose-400 shrink-0" />
          <span className="text-xs font-medium text-zinc-100 truncate">
            {presentation.fileName}
          </span>
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          {!isFullscreen && (
            <button
              type="button"
              onClick={cycleSize}
              title="Resize window"
              aria-label="Resize window"
              className="h-7 w-7 rounded-md text-zinc-300 hover:text-white hover:bg-zinc-800 flex items-center justify-center cursor-pointer transition-colors"
            >
              <ArrowsOutSimple size={16} weight="bold" />
            </button>
          )}
          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            title={isFullscreen ? "Exit fullscreen" : "Fullscreen"}
            aria-label={isFullscreen ? "Exit fullscreen" : "Fullscreen"}
            className="h-7 w-7 rounded-md text-zinc-300 hover:text-white hover:bg-zinc-800 flex items-center justify-center cursor-pointer transition-colors"
          >
            {isFullscreen ? (
              <ArrowsIn size={16} weight="bold" />
            ) : (
              <ArrowsOut size={16} weight="bold" />
            )}
          </button>
          {canStop && (
            <button
              type="button"
              onClick={onStop}
              title="Stop presentation"
              aria-label="Stop presentation"
              className="h-7 w-7 rounded-md bg-rose-500 hover:bg-rose-400 text-white flex items-center justify-center cursor-pointer transition-colors ml-0.5"
            >
              <X size={15} weight="bold" />
            </button>
          )}
        </div>
      </div>

      {/* Canvas Surface + Floating Hover Pill */}
      <div className="relative flex-1 min-h-0 flex items-center justify-center bg-black">
        {renderCanvasContent()}
        {renderFloatingPill(false)}
      </div>

      {/* Invisible full-border & corner resize hit areas in floating mode */}
      {!isFullscreen && (
        <>
          <div
            onPointerDown={(e) => handleStartResize(e, "n")}
            className="hidden sm:block absolute top-0 left-3 right-3 h-1.5 cursor-ns-resize touch-none z-20"
          />
          <div
            onPointerDown={(e) => handleStartResize(e, "s")}
            className="hidden sm:block absolute bottom-0 left-3 right-3 h-1.5 cursor-ns-resize touch-none z-20"
          />
          <div
            onPointerDown={(e) => handleStartResize(e, "w")}
            className="hidden sm:block absolute left-0 top-3 bottom-3 w-1.5 cursor-ew-resize touch-none z-20"
          />
          <div
            onPointerDown={(e) => handleStartResize(e, "e")}
            className="hidden sm:block absolute right-0 top-3 bottom-3 w-1.5 cursor-ew-resize touch-none z-20"
          />
          <div
            onPointerDown={(e) => handleStartResize(e, "nw")}
            className="hidden sm:block absolute top-0 left-0 h-3 w-3 cursor-nwse-resize touch-none z-30"
          />
          <div
            onPointerDown={(e) => handleStartResize(e, "ne")}
            className="hidden sm:block absolute top-0 right-0 h-3 w-3 cursor-nesw-resize touch-none z-30"
          />
          <div
            onPointerDown={(e) => handleStartResize(e, "sw")}
            className="hidden sm:block absolute bottom-0 left-0 h-3 w-3 cursor-nesw-resize touch-none z-30"
          />
          <div
            onPointerDown={(e) => handleStartResize(e, "se")}
            className="hidden sm:block absolute bottom-0 right-0 h-3 w-3 cursor-nwse-resize touch-none z-30"
          />
        </>
      )}
    </motion.div>
  );
}
