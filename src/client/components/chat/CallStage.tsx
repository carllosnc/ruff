import { Suspense, lazy, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowsIn,
  ArrowsInSimple,
  ArrowsOut,
  ArrowsOutSimple,
  ChatCircleDots,
  FilePdf,
  Microphone,
  MicrophoneSlash,
  Monitor,
  PhoneCall,
  PhoneDisconnect,
  SpeakerHigh,
  SpeakerSlash,
  VideoCamera,
  VideoCameraSlash,
  X,
} from "@phosphor-icons/react";
import type {
  CallParticipant,
  PdfPointerPosition,
  PdfPresentationState,
  ScreenShareState,
} from "../../../shared/types";
import { fastEase, gentleSpring, popSpring, snappySpring } from "../../lib/motion";
import { Avatar } from "../ui/Avatar";

const PdfPresentationStage = lazy(() =>
  import("./PdfPresentationStage").then((m) => ({ default: m.PdfPresentationStage }))
);

export interface CallChatPreview {
  id: string;
  userName: string;
  content: string;
}

interface CallStageProps {
  participants: CallParticipant[];
  currentUserId: string;
  inCall: boolean;
  isMuted: boolean;
  isCameraOn: boolean;
  localStream: MediaStream | null;
  remoteStreams: Record<string, MediaStream>;
  speakingMap: Record<string, boolean>;
  screenShare?: ScreenShareState | null;
  screenShareStream?: MediaStream | null;
  isPresentingScreen?: boolean;
  canShareScreen?: boolean;
  pdfPresentation?: PdfPresentationState | null;
  pdfBuffer?: ArrayBuffer | null;
  pdfDownloadProgress?: number;
  pdfPointer?: PdfPointerPosition | null;
  isPresentingPdf?: boolean;
  otherPresenterName?: string | null;
  isHost?: boolean;
  chatOpen?: boolean;
  chatUnreadCount?: number;
  chatPreview?: CallChatPreview | null;
  onJoinCall: () => void;
  onLeaveCall: () => void;
  onToggleMute: () => void;
  onToggleCamera: () => void;
  onToggleScreenShare?: () => void;
  onStopScreenShare?: () => void;
  onTogglePdfPresentation?: () => void;
  onStopPdfPresentation?: () => void;
  onPdfPageChange?: (page: number) => void;
  onPdfPointerChange?: (x: number, y: number, active: boolean) => void;
  onToggleChat?: () => void;
}

export function CallStage({
  participants,
  currentUserId,
  inCall,
  isMuted,
  isCameraOn,
  localStream,
  remoteStreams,
  speakingMap,
  screenShare = null,
  screenShareStream = null,
  isPresentingScreen = false,
  canShareScreen = false,
  pdfPresentation = null,
  pdfBuffer = null,
  pdfDownloadProgress = 0,
  pdfPointer = null,
  isPresentingPdf = false,
  otherPresenterName = null,
  isHost = false,
  chatOpen = true,
  chatUnreadCount = 0,
  chatPreview = null,
  onJoinCall,
  onLeaveCall,
  onToggleMute,
  onToggleCamera,
  onToggleScreenShare,
  onStopScreenShare,
  onTogglePdfPresentation,
  onStopPdfPresentation,
  onPdfPageChange,
  onPdfPointerChange,
  onToggleChat,
}: CallStageProps) {
  const [expandedUserId, setExpandedUserId] = useState<string | null>(null);

  const enriched = participants.map((participant) => {
    const isLocal = participant.userId === currentUserId;
    const stream = isLocal
      ? localStream
      : remoteStreams[participant.userId] ?? null;
    const hasVideoTrack = Boolean(
      stream && stream.getVideoTracks().some((t) => t.readyState === "live")
    );
    const showVideo = participant.cameraOn && hasVideoTrack;
    const isSpeaking =
      (Boolean(speakingMap[participant.userId]) ||
        Boolean(participant.speaking)) &&
      !participant.muted;
    return { participant, isLocal, stream, showVideo, isSpeaking };
  });

  const hasScreenShare = Boolean(screenShare);
  const hasPdfPresentation = Boolean(pdfPresentation);
  const hasStageMedia = hasScreenShare || hasPdfPresentation;

  useEffect(() => {
    if (
      expandedUserId &&
      !enriched.some((p) => p.participant.userId === expandedUserId && p.showVideo)
    ) {
      setExpandedUserId(null);
    }
  }, [expandedUserId, enriched]);

  const gridColsClass =
    enriched.length <= 1
      ? "grid-cols-1 max-w-xl"
      : enriched.length === 2
      ? "grid-cols-1 sm:grid-cols-2 max-w-4xl"
      : enriched.length <= 4
      ? "grid-cols-2 max-w-4xl"
      : enriched.length <= 6
      ? "grid-cols-2 lg:grid-cols-3 max-w-5xl"
      : "grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 max-w-6xl";

  return (
    <motion.section
      initial={{ opacity: 0, scale: 0.985 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
      aria-label="Live audio and video call"
      className="relative flex-1 min-w-0 flex flex-col bg-slate-100/90 dark:bg-sapphire-950/60 border-b md:border-b-0 md:border-r border-sapphire-800/80 overflow-hidden"
    >
      {/* Center Stage: Screen Share / PDF Presentation + Side Rail OR Uniform Card Grid */}
      <div
        className={`flex-1 min-h-0 flex flex-col overflow-hidden ${
          hasStageMedia ? "p-2 sm:p-2.5 gap-2" : "p-3 sm:p-4 gap-3"
        }`}
      >
        {hasStageMedia && (screenShare || pdfPresentation) ? (
          <div className="flex-1 min-h-0 flex flex-col md:flex-row gap-2 sm:gap-2.5 overflow-hidden">
            {/* Screen Share or PDF Main Stage */}
            {hasScreenShare && screenShare ? (
              <ScreenShareInlineStage
                screenShare={screenShare}
                stream={screenShareStream}
                isPresenting={isPresentingScreen}
                isHost={isHost}
                onStop={onStopScreenShare}
              />
            ) : pdfPresentation ? (
              <Suspense fallback={null}>
                <PdfPresentationStage
                  presentation={pdfPresentation}
                  pdfBuffer={pdfBuffer}
                  downloadProgress={pdfDownloadProgress}
                  isPresenting={isPresentingPdf}
                  isHost={isHost}
                  pointer={pdfPointer}
                  variant="inline"
                  onPageChange={(p) => onPdfPageChange?.(p)}
                  onPointerChange={(x, y, active) => onPdfPointerChange?.(x, y, active)}
                  onStop={() => onStopPdfPresentation?.()}
                />
              </Suspense>
            ) : null}

            {/* Participants Side Rail (right on desktop, horizontal strip on mobile) */}
            {enriched.length > 0 && (
              <div className="shrink-0 md:w-48 lg:w-56 flex md:flex-col gap-2 overflow-x-auto md:overflow-x-hidden md:overflow-y-auto">
                <AnimatePresence mode="popLayout">
                  {enriched.map((item) => (
                    <ParticipantCard
                      key={item.participant.userId}
                      participant={item.participant}
                      isLocal={item.isLocal}
                      stream={item.stream}
                      showVideo={item.showVideo}
                      isSpeaking={item.isSpeaking}
                      isExpanded={false}
                      layoutMode="sidebar"
                      onToggleExpand={() => {}}
                    />
                  ))}
                </AnimatePresence>
              </div>
            )}
          </div>
        ) : (
          <div className="flex-1 min-h-0 flex items-center justify-center overflow-y-auto">
            {expandedUserId ? (
              <div className="w-full h-full max-w-5xl flex flex-col items-center justify-center gap-3">
                {(() => {
                  const spotlight = enriched.find(
                    (p) => p.participant.userId === expandedUserId
                  );
                  const others = enriched.filter(
                    (p) => p.participant.userId !== expandedUserId
                  );
                  if (!spotlight) return null;
                  return (
                    <>
                      <div className="w-full flex-1 min-h-0 flex items-center justify-center">
                        <ParticipantCard
                          participant={spotlight.participant}
                          isLocal={spotlight.isLocal}
                          stream={spotlight.stream}
                          showVideo={spotlight.showVideo}
                          isSpeaking={spotlight.isSpeaking}
                          isExpanded
                          layoutMode="spotlight"
                          onToggleExpand={() => setExpandedUserId(null)}
                        />
                      </div>
                      {others.length > 0 && (
                        <div className="shrink-0 w-full overflow-x-auto py-1">
                          <div className="flex items-center justify-center gap-2.5 w-max mx-auto px-1">
                            {others.map((item) => (
                              <ParticipantCard
                                key={item.participant.userId}
                                participant={item.participant}
                                isLocal={item.isLocal}
                                stream={item.stream}
                                showVideo={item.showVideo}
                                isSpeaking={item.isSpeaking}
                                isExpanded={false}
                                layoutMode="strip"
                                onToggleExpand={() =>
                                  item.showVideo &&
                                  setExpandedUserId(item.participant.userId)
                                }
                              />
                            ))}
                          </div>
                        </div>
                      )}
                    </>
                  );
                })()}
              </div>
            ) : (
              <div
                className={`grid ${gridColsClass} gap-3 sm:gap-4 w-full mx-auto place-items-center`}
              >
                <AnimatePresence mode="popLayout">
                  {enriched.map((item) => (
                    <ParticipantCard
                      key={item.participant.userId}
                      participant={item.participant}
                      isLocal={item.isLocal}
                      stream={item.stream}
                      showVideo={item.showVideo}
                      isSpeaking={item.isSpeaking}
                      isExpanded={false}
                      onToggleExpand={() =>
                        setExpandedUserId(item.participant.userId)
                      }
                    />
                  ))}
                </AnimatePresence>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Floating Message Preview Toast when Chat is Collapsed */}
      <AnimatePresence>
        {!chatOpen && chatPreview && onToggleChat && (
          <motion.button
            key={chatPreview.id}
            type="button"
            initial={{ opacity: 0, y: 10, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.96, transition: fastEase }}
            transition={snappySpring}
            onClick={onToggleChat}
            className="hidden md:flex items-start gap-2.5 max-w-xs text-left rounded-2xl border border-sapphire-700/80 bg-sapphire-900/95 backdrop-blur-xl px-3.5 py-2.5 shadow-xl absolute right-4 bottom-20 z-20 cursor-pointer hover:bg-sapphire-850 transition-colors"
          >
            <ChatCircleDots
              size={18}
              weight="bold"
              className="text-cobalt-400 shrink-0 mt-0.5"
            />
            <div className="min-w-0">
              <div className="text-[11px] font-semibold text-sapphire-100 truncate">
                {chatPreview.userName}
              </div>
              <div className="text-xs text-sapphire-300 line-clamp-2 break-words">
                {chatPreview.content}
              </div>
            </div>
          </motion.button>
        )}
      </AnimatePresence>

      {/* Bottom Floating Controls */}
      <div className="shrink-0 pb-2.5 pt-1 px-4 flex justify-center">
        {inCall ? (
          <div className="inline-flex items-center gap-1.5 sm:gap-2 rounded-2xl bg-sapphire-900/95 backdrop-blur-xl px-2.5 sm:px-3 py-2 shadow-xl">
            <motion.button
              type="button"
              whileTap={{ scale: 0.92 }}
              onClick={onToggleMute}
              title={isMuted ? "Unmute microphone" : "Mute microphone"}
              aria-label={isMuted ? "Unmute microphone" : "Mute microphone"}
              className={`h-10 w-10 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
                isMuted
                  ? "bg-rose-500/18 text-rose-600 dark:text-rose-400 hover:bg-rose-500/28 ring-1 ring-inset ring-rose-500/35"
                  : "bg-sapphire-800 hover:bg-sapphire-700 text-sapphire-100"
              }`}
            >
              {isMuted ? (
                <MicrophoneSlash size={19} weight="bold" />
              ) : (
                <Microphone size={19} weight="bold" />
              )}
            </motion.button>

            <motion.button
              type="button"
              whileTap={{ scale: 0.92 }}
              onClick={onToggleCamera}
              title={isCameraOn ? "Turn off camera" : "Turn on camera"}
              aria-label={isCameraOn ? "Turn off camera" : "Turn on camera"}
              className={`h-10 w-10 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
                isCameraOn
                  ? "bg-cobalt-500/20 text-cobalt-600 dark:text-cobalt-400 hover:bg-cobalt-500/30 ring-1 ring-inset ring-cobalt-500/40"
                  : "bg-sapphire-800 hover:bg-sapphire-700 text-sapphire-100"
              }`}
            >
              {isCameraOn ? (
                <VideoCamera size={19} weight="bold" />
              ) : (
                <VideoCameraSlash size={19} weight="bold" />
              )}
            </motion.button>

            {canShareScreen && onToggleScreenShare && (
              <motion.button
                type="button"
                whileTap={{ scale: 0.92 }}
                onClick={onToggleScreenShare}
                disabled={Boolean(otherPresenterName) && !isPresentingScreen}
                title={
                  isPresentingScreen
                    ? "Stop sharing screen"
                    : otherPresenterName
                    ? `${otherPresenterName} is sharing`
                    : "Share screen"
                }
                aria-label={
                  isPresentingScreen
                    ? "Stop sharing screen"
                    : otherPresenterName
                    ? `${otherPresenterName} is sharing`
                    : "Share screen"
                }
                className={`h-10 w-10 rounded-xl flex items-center justify-center transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-default ${
                  isPresentingScreen
                    ? "bg-emerald-500/18 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/28 ring-1 ring-inset ring-emerald-500/35"
                    : "bg-sapphire-800 hover:bg-sapphire-700 text-sapphire-100"
                }`}
              >
                <Monitor size={19} weight="bold" />
              </motion.button>
            )}

            {onTogglePdfPresentation && (
              <motion.button
                type="button"
                whileTap={{ scale: 0.92 }}
                onClick={onTogglePdfPresentation}
                disabled={
                  (Boolean(otherPresenterName) && !isPresentingPdf) || isPresentingScreen
                }
                title={
                  isPresentingPdf
                    ? "Stop PDF presentation"
                    : isPresentingScreen
                    ? "Stop screen share first"
                    : otherPresenterName
                    ? `${otherPresenterName} is presenting`
                    : "Present PDF"
                }
                aria-label={isPresentingPdf ? "Stop PDF presentation" : "Present PDF"}
                className={`h-10 w-10 rounded-xl flex items-center justify-center transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-default ${
                  isPresentingPdf
                    ? "bg-emerald-500/18 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/28 ring-1 ring-inset ring-emerald-500/35"
                    : "bg-sapphire-800 hover:bg-sapphire-700 text-sapphire-100"
                }`}
              >
                <FilePdf size={19} weight="bold" />
              </motion.button>
            )}

            {onToggleChat && (
              <motion.button
                type="button"
                whileHover={{ scale: 1.06 }}
                whileTap={{ scale: 0.9 }}
                onClick={onToggleChat}
                title={chatOpen ? "Hide chat" : "Show chat"}
                aria-label={chatOpen ? "Hide chat" : "Show chat"}
                className={`hidden md:flex relative h-10 w-10 rounded-xl items-center justify-center transition-colors cursor-pointer ${
                  chatOpen
                    ? "bg-cobalt-500/20 text-cobalt-600 dark:text-cobalt-400 hover:bg-cobalt-500/30 ring-1 ring-inset ring-cobalt-500/40"
                    : "bg-sapphire-800 hover:bg-sapphire-700 text-sapphire-100"
                }`}
              >
                <motion.span
                  animate={{
                    scale: chatOpen ? 1 : 0.92,
                    rotate: chatOpen ? 0 : -10,
                  }}
                  transition={snappySpring}
                  className="flex items-center justify-center"
                >
                  <ChatCircleDots size={19} weight="bold" />
                </motion.span>
                {!chatOpen && chatUnreadCount > 0 && (
                  <motion.span
                    key={chatUnreadCount}
                    initial={{ scale: 0.6 }}
                    animate={{ scale: 1 }}
                    transition={popSpring}
                    className="absolute -top-1.5 -right-1.5 min-w-5 h-5 px-1 rounded-full bg-cobalt-500 border-2 border-sapphire-900 text-[10px] font-bold tabular-nums text-white leading-none flex items-center justify-center shadow-sm"
                  >
                    {chatUnreadCount > 99 ? "99+" : chatUnreadCount}
                  </motion.span>
                )}
              </motion.button>
            )}

            <div className="h-5 w-px bg-sapphire-700/80 mx-0.5" />

            <motion.button
              type="button"
              whileTap={{ scale: 0.92 }}
              onClick={onLeaveCall}
              title="Leave call"
              aria-label="Leave call"
              className="h-10 px-3.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <PhoneDisconnect size={18} weight="bold" />
              <span className="hidden sm:inline">Leave</span>
            </motion.button>
          </div>
        ) : (
          <div className="inline-flex items-center gap-2">
            <motion.button
              type="button"
              whileTap={{ scale: 0.95 }}
              onClick={onJoinCall}
              className="h-10 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-2 shadow-lg transition-colors cursor-pointer"
            >
              <PhoneCall size={17} weight="bold" />
              Join call
            </motion.button>

            {onToggleChat && (
              <motion.button
                type="button"
                whileTap={{ scale: 0.92 }}
                onClick={onToggleChat}
                title={chatOpen ? "Hide chat" : "Show chat"}
                aria-label={chatOpen ? "Hide chat" : "Show chat"}
                className={`hidden md:flex relative h-10 w-10 rounded-xl items-center justify-center shadow-lg transition-colors cursor-pointer ${
                  chatOpen
                    ? "bg-cobalt-500/20 text-cobalt-600 dark:text-cobalt-400 hover:bg-cobalt-500/30 ring-1 ring-inset ring-cobalt-500/40 backdrop-blur-xl"
                    : "bg-sapphire-900/95 border border-sapphire-700/80 text-sapphire-100 hover:bg-sapphire-800"
                }`}
              >
                <ChatCircleDots size={19} weight="bold" />
                {!chatOpen && chatUnreadCount > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 min-w-5 h-5 px-1 rounded-full bg-cobalt-500 border-2 border-sapphire-900 text-[10px] font-bold tabular-nums text-white leading-none flex items-center justify-center shadow-sm">
                    {chatUnreadCount > 99 ? "99+" : chatUnreadCount}
                  </span>
                )}
              </motion.button>
            )}
          </div>
        )}
      </div>
    </motion.section>
  );
}

interface ScreenShareInlineStageProps {
  screenShare: ScreenShareState;
  stream: MediaStream | null;
  isPresenting: boolean;
  isHost: boolean;
  onStop?: () => void;
}

function ScreenShareInlineStage({
  screenShare,
  stream,
  isPresenting,
  isHost,
  onStop,
}: ScreenShareInlineStageProps) {
  const [isMuted, setIsMuted] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [videoAspect, setVideoAspect] = useState(16 / 9);
  const [fittedSize, setFittedSize] = useState<{ width: number; height: number } | null>(null);
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const hasAudioTrack = Boolean(stream && stream.getAudioTracks().length > 0);
  const canStop = (isPresenting || isHost) && Boolean(onStop);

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
    const onFsChange = () => {
      setIsFullscreen(document.fullscreenElement === containerRef.current);
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  useEffect(() => {
    const wrapper = wrapperRef.current;
    if (!wrapper) return;

    const updateSize = () => {
      const rect = wrapper.getBoundingClientRect();
      const factor = rect.width < 640 ? 0.96 : 0.78;
      const availW = Math.floor(rect.width * factor);
      const availH = Math.floor(rect.height * factor);
      if (availW <= 0 || availH <= 0) return;

      const aspect = videoAspect > 0 ? videoAspect : 16 / 9;
      if (availW / availH > aspect) {
        setFittedSize({
          width: Math.max(1, Math.floor(availH * aspect)),
          height: availH,
        });
      } else {
        setFittedSize({
          width: availW,
          height: Math.max(1, Math.floor(availW / aspect)),
        });
      }
    };

    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(wrapper);
    return () => observer.disconnect();
  }, [videoAspect]);

  const syncVideoAspect = () => {
    const video = videoRef.current;
    if (!video || video.videoWidth <= 0 || video.videoHeight <= 0) return;
    setVideoAspect(video.videoWidth / video.videoHeight);
  };

  const toggleFullscreen = async () => {
    const el = containerRef.current;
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

  return (
    <div
      ref={wrapperRef}
      className="flex-1 min-h-0 min-w-0 flex items-center justify-center"
    >
      <div
        ref={containerRef}
        style={
          isFullscreen
            ? undefined
            : fittedSize
            ? { width: fittedSize.width, height: fittedSize.height }
            : { aspectRatio: String(videoAspect), maxWidth: "100%", maxHeight: "100%" }
        }
        className={`group relative overflow-hidden flex items-center justify-center ${
          isFullscreen
            ? "w-full h-full bg-black"
            : `rounded-xl border-4 border-black/10 dark:border-white/12 ${
                stream ? "bg-transparent" : "bg-sapphire-900/15"
              }`
        }`}
      >
        {stream ? (
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted={isPresenting || isMuted}
            onLoadedMetadata={syncVideoAspect}
            onResize={syncVideoAspect}
            onDoubleClick={() => void toggleFullscreen()}
            className={`w-full h-full object-cover ${isFullscreen ? "" : "scale-[1.01]"}`}
          />
        ) : (
          <div className="flex flex-col items-center gap-2 px-6 py-8 text-xs text-sapphire-300">
            <Monitor size={28} className="text-cobalt-400 animate-pulse" />
            <span>Connecting to {screenShare.presenterName}'s screen…</span>
          </div>
        )}

        {/* Centered Google Meet-style hover controls (always visible on touch/mobile) */}
        <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-1 rounded-full bg-black/70 backdrop-blur-md px-2 py-1.5 border border-white/10 shadow-lg opacity-100 md:opacity-0 md:group-hover:opacity-100 md:focus-within:opacity-100 transition-opacity duration-150">
          {!isPresenting && hasAudioTrack && (
            <button
              type="button"
              onClick={() => setIsMuted((v) => !v)}
              title={isMuted ? "Unmute shared audio" : "Mute shared audio"}
              aria-label={isMuted ? "Unmute shared audio" : "Mute shared audio"}
              className="h-8 w-8 rounded-full hover:bg-white/15 text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              {isMuted ? (
                <SpeakerSlash size={16} weight="bold" />
              ) : (
                <SpeakerHigh size={16} weight="bold" />
              )}
            </button>
          )}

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
              title="Stop sharing screen"
              aria-label="Stop sharing screen"
              className="h-8 w-8 rounded-full bg-rose-600 hover:bg-rose-500 text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <X size={15} weight="bold" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

const REMOTE_CARD_SURFACE =
  "bg-white border-zinc-200 dark:bg-sapphire-900 dark:border-sapphire-800";

const LOCAL_CARD_SURFACE =
  "bg-zinc-50 border-zinc-300 dark:bg-sapphire-850 dark:border-sapphire-700";

function getCardPalette(_seed: string, isLocal: boolean) {
  return isLocal ? LOCAL_CARD_SURFACE : REMOTE_CARD_SURFACE;
}

type CardLayoutMode = "grid" | "spotlight" | "strip" | "sidebar";

interface ParticipantCardProps {
  participant: CallParticipant;
  isLocal: boolean;
  stream: MediaStream | null;
  showVideo: boolean;
  isSpeaking: boolean;
  isExpanded: boolean;
  layoutMode?: CardLayoutMode;
  onToggleExpand: () => void;
}

function ParticipantCard({
  participant,
  isLocal,
  stream,
  showVideo,
  isSpeaking,
  isExpanded,
  layoutMode = "grid",
  onToggleExpand,
}: ParticipantCardProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.srcObject = showVideo ? stream : null;
    if (showVideo && stream) {
      video.play().catch(() => {});
    }
    return () => {
      video.srcObject = null;
    };
  }, [showVideo, stream]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || isLocal) return;
    audio.srcObject = stream ?? null;
    if (stream) {
      audio.play().catch(() => {});
    }
    return () => {
      audio.srcObject = null;
    };
  }, [isLocal, stream]);

  const compact = layoutMode === "strip" || layoutMode === "sidebar";

  const sizeClass =
    layoutMode === "sidebar"
      ? "w-40 md:w-full aspect-video rounded-xl shrink-0"
      : layoutMode === "strip"
      ? "w-40 sm:w-44 aspect-video rounded-xl shrink-0"
      : layoutMode === "spotlight"
      ? "h-full max-h-full max-w-full aspect-video rounded-2xl"
      : "w-full aspect-video rounded-2xl";

  const paletteClass = getCardPalette(participant.displayName || participant.userId, isLocal);

  return (
    <motion.div
      layout
      initial={{ opacity: 0, scale: 0.94 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.94, transition: fastEase }}
      transition={gentleSpring}
      className={`relative flex items-center justify-center overflow-hidden border transition-all duration-200 ${sizeClass} ${
        showVideo ? "bg-sapphire-900 border-zinc-300 dark:border-sapphire-700/85" : paletteClass
      } shadow-sm`}
    >
      {!isLocal && (
        <audio ref={audioRef} autoPlay playsInline className="hidden" />
      )}

      {showVideo ? (
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className={`w-full h-full object-cover ${isLocal ? "scale-x-[-1]" : ""}`}
        />
      ) : (
        <div className="relative flex items-center justify-center">
          {isSpeaking && (
            <>
              <motion.span
                aria-hidden="true"
                initial={{ scale: 0.96, opacity: 0.65 }}
                animate={{ scale: 1.4, opacity: 0 }}
                transition={{ duration: 1.3, repeat: Infinity, ease: "easeOut" }}
                className="pointer-events-none absolute inset-0 rounded-full border-2 border-emerald-600/80 dark:border-emerald-400/75"
              />
              <motion.span
                aria-hidden="true"
                initial={{ scale: 0.96, opacity: 0.5 }}
                animate={{ scale: 1.25, opacity: 0 }}
                transition={{
                  duration: 1.3,
                  delay: 0.45,
                  repeat: Infinity,
                  ease: "easeOut",
                }}
                className="pointer-events-none absolute inset-0 rounded-full bg-emerald-500/20 dark:bg-emerald-500/15"
              />
            </>
          )}
          <div
            className={`relative rounded-full overflow-hidden border-2 shadow-sm transition-colors ${
              compact ? "w-11 h-11" : "w-12 h-12 sm:w-20 sm:h-20"
            } ${
              isSpeaking
                ? "border-emerald-600 dark:border-emerald-400"
                : "border-zinc-200 dark:border-sapphire-700"
            }`}
          >
            <Avatar
              name={participant.displayName}
              className={`h-full w-full font-bold ${
                compact ? "text-base" : "text-lg sm:text-2xl"
              }`}
              variant={isLocal ? "own" : "guest"}
            />
          </div>
        </div>
      )}

      {/* Bottom bar inside card */}
      <div
        className={`absolute inset-x-0 bottom-0 flex items-center justify-between gap-2 ${
          compact ? "px-2 py-1.5" : "px-2.5 py-2"
        }`}
      >
        <div
          className={`inline-flex items-center gap-1.5 min-w-0 max-w-full rounded-full backdrop-blur-md ${
            compact ? "px-2 py-0.5" : "px-2.5 py-1"
          } ${
            showVideo
              ? "bg-black/55 text-white"
              : "bg-zinc-100 dark:bg-sapphire-800/90 border border-zinc-200/80 dark:border-white/10 shadow-xs"
          }`}
        >
          {participant.muted ? (
            <span className="h-4.5 w-4.5 rounded-full bg-rose-600 text-white flex items-center justify-center shrink-0">
              <MicrophoneSlash size={10} weight="bold" />
            </span>
          ) : isSpeaking ? (
            <SpeakingBars light={showVideo} />
          ) : null}
          <span
            className={`font-semibold truncate ${
              compact ? "text-[11px]" : "text-xs"
            } ${
              showVideo
                ? "text-white"
                : isSpeaking
                ? "text-emerald-700 dark:text-emerald-300"
                : "text-slate-800 dark:text-sapphire-100"
            }`}
          >
            {participant.displayName}
            {isLocal ? " (You)" : ""}
          </span>
        </div>

        {showVideo && !compact && (
          <button
            type="button"
            onClick={onToggleExpand}
            title={isExpanded ? "Shrink video" : "Expand video"}
            aria-label={isExpanded ? "Shrink video" : "Expand video"}
            className="h-6 w-6 rounded-md bg-black/55 hover:bg-black/75 text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            {isExpanded ? (
              <ArrowsInSimple size={13} weight="bold" />
            ) : (
              <ArrowsOutSimple size={13} weight="bold" />
            )}
          </button>
        )}
      </div>
    </motion.div>
  );
}

function SpeakingBars({ light = false }: { light?: boolean }) {
  const barColor = light ? "bg-white" : "bg-emerald-600 dark:bg-emerald-400";
  return (
    <span aria-hidden="true" className="inline-flex items-end gap-[2px] h-3 shrink-0">
      <motion.span
        animate={{ height: ["35%", "100%", "45%"] }}
        transition={{ duration: 0.45, repeat: Infinity, ease: "easeInOut" }}
        className={`w-[2px] rounded-full ${barColor}`}
      />
      <motion.span
        animate={{ height: ["100%", "40%", "90%"] }}
        transition={{ duration: 0.4, repeat: Infinity, ease: "easeInOut", delay: 0.1 }}
        className={`w-[2px] rounded-full ${barColor}`}
      />
      <motion.span
        animate={{ height: ["50%", "95%", "35%"] }}
        transition={{ duration: 0.5, repeat: Infinity, ease: "easeInOut", delay: 0.2 }}
        className={`w-[2px] rounded-full ${barColor}`}
      />
    </span>
  );
}
