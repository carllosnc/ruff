import {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  CaretDown,
  ChatCircleDots,
  CircleNotch,
  ClockCounterClockwise,
  Hash,
  UploadSimple,
} from "@phosphor-icons/react";
import type { ChatMessage, FriendUser, Room, User, UserPreferences } from "../../shared/types";
import { MAX_FILES_PER_MESSAGE } from "../../shared/p2pFile";
import { useRoomSocket } from "../hooks/useRoomSocket";
import { useMediaCall } from "../hooks/useMediaCall";
import { useScreenShare } from "../hooks/useScreenShare";
import { usePdfPresentation } from "../hooks/usePdfPresentation";
import { useFileTransfer } from "../hooks/useFileTransfer";
import { useToast } from "../hooks/useToast";
import { api } from "../lib/api";
import { copyToClipboard } from "../lib/clipboard";
import { formatDateSeparator, getDateKey } from "../lib/dates";
import { extractRoomFiles, isFileAvailable } from "../lib/fileTransfer";
import { setUnreadFavicon } from "../lib/favicon";
import { compressClipboardImage } from "../lib/imagePaste";
import { fastEase, gentleSpring, popSpring, snappySpring } from "../lib/motion";
import { playMessageChime } from "../lib/preferences";
import type { ThemeMode } from "../lib/theme";
import { MessageContextMenu } from "./MessageContextMenu";
import { ToastPill } from "./ui/Toast";
import { ChatHeader } from "./chat/ChatHeader";
import { JoinRequestToasts } from "./chat/JoinRequestToasts";
import { PinnedMessageBanner } from "./chat/PinnedMessageBanner";
import { DateSeparator } from "./chat/DateSeparator";
import { MessageItem, type AlbumImageItem } from "./chat/MessageItem";
import { SystemMessage } from "./chat/SystemMessage";
import { TypingIndicator } from "./chat/TypingIndicator";
import { SelectionActionBar } from "./chat/SelectionActionBar";
import { ChatComposer } from "./chat/ChatComposer";
import type { RoomMemberItem } from "./chat/MembersPanel";
import { DownloadBar } from "./chat/DownloadBar";
import type { ChatImageItem } from "./chat/ImageCarouselModal";
import type { CallChatPreview } from "./chat/CallStage";

const InviteMembersModal = lazy(() =>
  import("./Modals").then((m) => ({ default: m.InviteMembersModal }))
);
const MembersPanel = lazy(() =>
  import("./chat/MembersPanel").then((m) => ({ default: m.MembersPanel }))
);
const FilesPanel = lazy(() =>
  import("./chat/FilesPanel").then((m) => ({ default: m.FilesPanel }))
);
const ImageCarouselModal = lazy(() =>
  import("./chat/ImageCarouselModal").then((m) => ({ default: m.ImageCarouselModal }))
);
const SendFilesModal = lazy(() =>
  import("./chat/SendFilesModal").then((m) => ({ default: m.SendFilesModal }))
);
const CallStage = lazy(() =>
  import("./chat/CallStage").then((m) => ({ default: m.CallStage }))
);
const ScreenShareStage = lazy(() =>
  import("./chat/ScreenShareStage").then((m) => ({ default: m.ScreenShareStage }))
);
const PdfPresentationStage = lazy(() =>
  import("./chat/PdfPresentationStage").then((m) => ({
    default: m.PdfPresentationStage,
  }))
);

interface Props {
  room: Room;
  rooms: Room[];
  currentUser: User;
  friends: FriendUser[];
  isGuest?: boolean;
  preferences?: UserPreferences;
  theme?: ThemeMode;
  onToggleTheme?: () => void;
  onOpenSettings?: () => void;
  onLeaveGuestRoom?: (reason?: string) => void;
}

const NEAR_BOTTOM_PX = 100;

export function RoomChatView({
  room,
  rooms,
  currentUser,
  friends,
  isGuest = false,
  preferences,
  theme,
  onToggleTheme,
  onOpenSettings,
  onLeaveGuestRoom,
}: Props) {
  const { toast, showToast } = useToast();
  const [rateLimitAlert, setRateLimitAlert] = useState(false);
  const [rateLimitSeq, setRateLimitSeq] = useState(0);
  const rateLimitTimerRef = useRef<number | undefined>(undefined);
  const kickedLeaveTimerRef = useRef<number | undefined>(undefined);

  useEffect(() => {
    setRateLimitAlert(false);
    setRateLimitSeq(0);
    return () => {
      if (rateLimitTimerRef.current !== undefined) {
        window.clearTimeout(rateLimitTimerRef.current);
      }
      if (kickedLeaveTimerRef.current !== undefined) {
        window.clearTimeout(kickedLeaveTimerRef.current);
      }
    };
  }, [room.id]);

  const handleSocketError = useCallback(
    (message: string, code?: "RATE_LIMIT") => {
      if (code === "RATE_LIMIT") {
        setRateLimitAlert(true);
        setRateLimitSeq((n) => n + 1);
        if (rateLimitTimerRef.current !== undefined) {
          window.clearTimeout(rateLimitTimerRef.current);
        }
        rateLimitTimerRef.current = window.setTimeout(() => {
          setRateLimitAlert(false);
          rateLimitTimerRef.current = undefined;
        }, 2000);
        return;
      }
      showToast(message);
    },
    [showToast]
  );

  const handleSocketKicked = useCallback(
    (reason?: string) => {
      const msg = reason || "You were removed from this room by the host";
      showToast(msg);
      if (onLeaveGuestRoom && kickedLeaveTimerRef.current === undefined) {
        kickedLeaveTimerRef.current = window.setTimeout(() => {
          kickedLeaveTimerRef.current = undefined;
          onLeaveGuestRoom(msg);
        }, 1800);
      }
    },
    [showToast, onLeaveGuestRoom]
  );

  const isDm = room.type === "dm";
  const roomLabel = isDm ? room.name : `#${room.name}`;

  const {
    messages,
    initialized,
    hasMore,
    loadingOlder,
    pendingJumpId,
    pinnedMessages,
    onlineMembers,
    ownerId,
    pendingJoinRequests,
    typingUsers,
    screenShare,
    pdfPresentation,
    pdfPointer,
    callParticipants,
    status,
    sendMessage,
    editMessage,
    toggleReaction,
    deleteMessages,
    pinMessage,
    sendTyping,
    updateDisplayName,
    respondJoinRequest,
    removeMember,
    startScreenShare,
    stopScreenShare,
    startPdfPresentation,
    setPdfPresentationPage,
    sendPdfPointer,
    stopPdfPresentation,
    joinCall,
    leaveCall,
    updateCallState,
    sendRtcSignal,
    subscribeRtcSignal,
    loadOlderMessages,
    loadUntilMessage,
    clearPendingJump,
  } = useRoomSocket(room.id, currentUser.id, handleSocketError, handleSocketKicked);

  const {
    inCall,
    isMuted,
    isCameraOn,
    localStream: callLocalStream,
    remoteStreams: callRemoteStreams,
    speakingMap,
    startCall,
    endCall,
    toggleMute,
    toggleCamera,
  } = useMediaCall({
    currentUserId: currentUser.id,
    callParticipants,
    connected: status === "connected",
    preferredAudioDeviceId: preferences?.preferredAudioDeviceId,
    preferredVideoDeviceId: preferences?.preferredVideoDeviceId,
    joinCall,
    leaveCall,
    updateCallState,
    sendRtcSignal,
    subscribeRtcSignal,
    onError: showToast,
  });

  const {
    transfers: fileTransfers,
    unavailableFileIds,
    queueState: downloadQueueState,
    registerFiles,
    hasLocalFile,
    removeFilesByIds,
    downloadFile,
    downloadAll,
    cancelTransfer,
    cancelAll: cancelAllDownloads,
  } = useFileTransfer({
    roomId: room.id,
    currentUserId: currentUser.id,
    sendRtcSignal,
    subscribeRtcSignal,
  });

  const isCallVisible = inCall || callParticipants.length > 0;
  const [callChatOpen, setCallChatOpen] = useState(true);
  const [mobileCallTab, setMobileCallTab] = useState<"call" | "chat">("call");
  const [callChatUnread, setCallChatUnread] = useState(0);
  const [callChatPreview, setCallChatPreview] = useState<CallChatPreview | null>(null);
  const callChatPreviewTimerRef = useRef<number | undefined>(undefined);
  const prevScreenShareActiveRef = useRef(false);

  // Auto-collapse chat on desktop when screen sharing or PDF presentation starts during a call
  useEffect(() => {
    const active = Boolean(screenShare || pdfPresentation);
    if (isCallVisible && active && !prevScreenShareActiveRef.current) {
      setCallChatOpen(false);
    }
    prevScreenShareActiveRef.current = active;
  }, [isCallVisible, pdfPresentation, screenShare]);

  // Reset call chat UI state when call ends
  useEffect(() => {
    if (!isCallVisible) {
      setCallChatOpen(true);
      setMobileCallTab("call");
      setCallChatUnread(0);
      setCallChatPreview(null);
    }
  }, [isCallVisible]);

  // Keep chat pinned to bottom across call/drawer/tab layout transitions when already at bottom
  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => {
      if (isNearBottomRef.current) {
        el.scrollTop = el.scrollHeight;
        setShowScrollDown(false);
      }
    });
    ro.observe(el);
    if (el.firstElementChild) {
      ro.observe(el.firstElementChild);
    }
    return () => ro.disconnect();
  }, [initialized]);

  useEffect(() => {
    if (!isNearBottomRef.current) return;
    const pin = () => {
      const el = scrollContainerRef.current;
      if (el && isNearBottomRef.current) {
        el.scrollTop = el.scrollHeight;
        setShowScrollDown(false);
      }
    };
    const rafId = requestAnimationFrame(pin);
    const timerId = window.setTimeout(pin, 340);
    return () => {
      cancelAnimationFrame(rafId);
      window.clearTimeout(timerId);
    };
  }, [isCallVisible, callChatOpen, mobileCallTab]);

  // Clear unread badge when chat becomes visible
  useEffect(() => {
    if (callChatOpen) {
      setCallChatUnread(0);
      setCallChatPreview(null);
    }
  }, [callChatOpen]);

  useEffect(() => {
    if (mobileCallTab === "chat") {
      setCallChatUnread(0);
    }
  }, [mobileCallTab]);

  useEffect(() => {
    return () => {
      if (callChatPreviewTimerRef.current !== undefined) {
        window.clearTimeout(callChatPreviewTimerRef.current);
      }
    };
  }, []);

  const {
    canShareScreen,
    isPresenting,
    activeStream: screenShareStream,
    startSharing,
    stopSharing,
    forceStopSharing,
  } = useScreenShare({
    currentUserId: currentUser.id,
    onlineMembers,
    screenShare,
    connected: status === "connected",
    startScreenShare,
    stopScreenShare,
    sendRtcSignal,
    subscribeRtcSignal,
    onError: showToast,
  });

  const {
    pdfBuffer,
    downloadProgress: pdfDownloadProgress,
    isPresenting: isPresentingPdf,
    startPresentation: startPdfFromFile,
    stopPresentation: stopPdf,
    changePage: changePdfPage,
    updatePointer: updatePdfPointer,
  } = usePdfPresentation({
    currentUserId: currentUser.id,
    onlineMembers,
    pdfPresentation,
    connected: status === "connected",
    startPdfPresentation,
    setPdfPresentationPage,
    sendPdfPointer,
    stopPdfPresentation,
    sendRtcSignal,
    subscribeRtcSignal,
    onError: showToast,
  });

  const pdfFileInputRef = useRef<HTMLInputElement | null>(null);
  const handleTogglePdfPresentation = useCallback(() => {
    if (isPresentingPdf) {
      stopPdf();
      return;
    }
    if (screenShare) {
      showToast(`${screenShare.presenterName} is currently sharing their screen.`);
      return;
    }
    if (pdfPresentation && pdfPresentation.presenterId !== currentUser.id) {
      showToast(`${pdfPresentation.presenterName} is already presenting a PDF.`);
      return;
    }
    pdfFileInputRef.current?.click();
  }, [currentUser.id, isPresentingPdf, pdfPresentation, screenShare, showToast, stopPdf]);

  const [showMembers, setShowMembers] = useState(false);
  const [showFiles, setShowFiles] = useState(false);
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);
  const dragDepthRef = useRef(0);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [roomMembers, setRoomMembers] = useState<RoomMemberItem[]>([]);
  const [activeImageIndex, setActiveImageIndex] = useState<number | null>(null);

  const chatImages = useMemo<ChatImageItem[]>(() => {
    const items: ChatImageItem[] = [];
    for (const msg of messages) {
      if (!msg.embeds || msg.embeds.length === 0) continue;
      for (let i = 0; i < msg.embeds.length; i++) {
        const embed = msg.embeds[i];
        if (embed.type === "image" && embed.image) {
          items.push({
            id: `${msg.id}-${i}`,
            messageId: msg.id,
            src: embed.image,
            userName: msg.user_name,
            createdAt: msg.created_at,
          });
        }
      }
    }
    return items;
  }, [messages]);

  const handleOpenImage = useCallback(
    (messageId: string, src: string) => {
      const idx = chatImages.findIndex(
        (item) => item.messageId === messageId && item.src === src
      );
      if (idx !== -1) {
        setActiveImageIndex(idx);
      }
    },
    [chatImages]
  );

  const [contextMenu, setContextMenu] = useState<{
    messageId: string;
    x: number;
    y: number;
  } | null>(null);
  const [replyingTo, setReplyingTo] = useState<ChatMessage | null>(null);
  const [editingMessage, setEditingMessage] = useState<ChatMessage | null>(null);
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [pinnedIndex, setPinnedIndex] = useState(0);
  const [highlightedMsgId, setHighlightedMsgId] = useState<string | null>(null);

  // Smart scroll state
  const [showScrollDown, setShowScrollDown] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [tabUnreadCount, setTabUnreadCount] = useState(0);

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLDivElement>(null);
  const messageRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const prevMsgCountRef = useRef(0);
  const prevFirstMsgIdRef = useRef<string | null>(null);
  const prevLastMsgIdRef = useRef<string | null>(null);
  const prependAnchorRef = useRef<{ scrollHeight: number; scrollTop: number } | null>(null);
  const isNearBottomRef = useRef(true);
  const initialEntranceDoneRef = useRef(false);
  const hasChimeBaselineRef = useRef(false);

  const prevDisplayNameRef = useRef(currentUser.display_name);
  useEffect(() => {
    const nextName = currentUser.display_name?.trim();
    if (nextName && nextName !== prevDisplayNameRef.current) {
      prevDisplayNameRef.current = nextName;
      updateDisplayName(nextName);
    }
  }, [currentUser.display_name, updateDisplayName]);

  const scrollToBottom = useCallback((behavior: ScrollBehavior = "smooth") => {
    bottomRef.current?.scrollIntoView({ behavior });
    isNearBottomRef.current = true;
    setShowScrollDown(false);
    setUnreadCount(0);
  }, []);

  const triggerLoadOlder = useCallback(() => {
    if (!hasMore || loadingOlder) return;
    const el = scrollContainerRef.current;
    if (el) {
      prependAnchorRef.current = {
        scrollHeight: el.scrollHeight,
        scrollTop: el.scrollTop,
      };
    }
    loadOlderMessages(40);
  }, [hasMore, loadingOlder, loadOlderMessages]);

  const handleFeedScroll = useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const nearBottom = distanceFromBottom <= NEAR_BOTTOM_PX;
    isNearBottomRef.current = nearBottom;
    setShowScrollDown(!nearBottom);
    if (nearBottom) {
      setUnreadCount(0);
    }
    if (el.scrollTop < 120 && hasMore && !loadingOlder) {
      triggerLoadOlder();
    }
  }, [hasMore, loadingOlder, triggerLoadOlder]);

  // Reset room-local UI states when switching rooms
  useEffect(() => {
    setReplyingTo(null);
    setEditingMessage(null);
    setContextMenu(null);
    setSelectMode(false);
    setSelectedIds(new Set());
    setPinnedIndex(0);
    setShowScrollDown(false);
    setUnreadCount(0);
    setTabUnreadCount(0);
    isNearBottomRef.current = true;
    prevMsgCountRef.current = 0;
    prevFirstMsgIdRef.current = null;
    prevLastMsgIdRef.current = null;
    prependAnchorRef.current = null;
    initialEntranceDoneRef.current = false;
    hasChimeBaselineRef.current = false;
  }, [room.id]);

  useEffect(() => {
    if (!initialized || initialEntranceDoneRef.current) return;
    const timer = window.setTimeout(() => {
      initialEntranceDoneRef.current = true;
    }, 350);
    return () => window.clearTimeout(timer);
  }, [initialized, room.id]);

  // Preserve scroll position when older messages are prepended
  useLayoutEffect(() => {
    const el = scrollContainerRef.current;
    const anchor = prependAnchorRef.current;
    const firstId = messages[0]?.id ?? null;

    if (
      el &&
      anchor &&
      prevFirstMsgIdRef.current &&
      firstId &&
      firstId !== prevFirstMsgIdRef.current
    ) {
      const delta = el.scrollHeight - anchor.scrollHeight;
      el.scrollTop = anchor.scrollTop + delta;
      prependAnchorRef.current = null;
    }
  }, [messages]);

  // Smart auto-scroll when new messages arrive
  useEffect(() => {
    const prevCount = prevMsgCountRef.current;
    const nextCount = messages.length;
    const firstId = messages[0]?.id ?? null;
    const lastId = messages[nextCount - 1]?.id ?? null;

    const wasPrepended =
      prevCount > 0 &&
      prevFirstMsgIdRef.current !== null &&
      firstId !== prevFirstMsgIdRef.current &&
      lastId === prevLastMsgIdRef.current;

    if (nextCount > prevCount && !wasPrepended) {
      const addedCount = nextCount - prevCount;
      const latest = messages[nextCount - 1];

      if (prevCount === 0) {
        // Initial room history load: snap to bottom immediately
        bottomRef.current?.scrollIntoView({ behavior: "auto" });
        isNearBottomRef.current = true;
        setShowScrollDown(false);
        setUnreadCount(0);
      } else if (latest?.user_id === currentUser.id || isNearBottomRef.current) {
        scrollToBottom("smooth");
      } else if (latest?.kind !== "system") {
        setUnreadCount((c) => c + addedCount);
        setShowScrollDown(true);
      }

      const shouldChime = hasChimeBaselineRef.current;

      if (
        shouldChime &&
        latest &&
        latest.kind !== "system" &&
        latest.user_id !== currentUser.id
      ) {
        if (isNearBottomRef.current && (document.hidden || !document.hasFocus())) {
          setTabUnreadCount((c) => c + addedCount);
        }
        if (isCallVisible && (!callChatOpen || mobileCallTab !== "chat")) {
          setCallChatUnread((c) => c + addedCount);
          if (!callChatOpen) {
            setCallChatPreview({
              id: latest.id,
              userName: latest.user_name,
              content: latest.content || "Sent an attachment",
            });
            if (callChatPreviewTimerRef.current !== undefined) {
              window.clearTimeout(callChatPreviewTimerRef.current);
            }
            callChatPreviewTimerRef.current = window.setTimeout(() => {
              setCallChatPreview(null);
              callChatPreviewTimerRef.current = undefined;
            }, 4200);
          }
        }
        if (preferences?.soundEnabled !== false) {
          playMessageChime();
        }
      }
    }

    if (initialized && !hasChimeBaselineRef.current) {
      hasChimeBaselineRef.current = true;
    }

    prevMsgCountRef.current = nextCount;
    prevFirstMsgIdRef.current = firstId;
    prevLastMsgIdRef.current = lastId;
  }, [messages, initialized, currentUser.id, scrollToBottom, preferences?.soundEnabled]);

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        setTabUnreadCount(0);
      }
    };
    const onFocus = () => setTabUnreadCount(0);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("focus", onFocus);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("focus", onFocus);
    };
  }, []);

  const totalUnreadCount = unreadCount + tabUnreadCount;

  useEffect(() => {
    setUnreadFavicon(totalUnreadCount);
    document.title =
      totalUnreadCount > 0
        ? `(${totalUnreadCount}) ${room.name} · Ruff`
        : `${room.name} · Ruff`;
  }, [totalUnreadCount, room.name]);

  useEffect(() => {
    return () => {
      setUnreadFavicon(0);
    };
  }, []);

  // Keep pinnedIndex in bounds
  useEffect(() => {
    if (pinnedIndex >= pinnedMessages.length) {
      setPinnedIndex(0);
    }
  }, [pinnedMessages.length, pinnedIndex]);

  // Global shortcuts: Escape exits select/edit/reply mode
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || contextMenu) return;
      if (selectMode) {
        setSelectMode(false);
        setSelectedIds(new Set());
      } else if (editingMessage) {
        setEditingMessage(null);
      } else if (replyingTo) {
        setReplyingTo(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [contextMenu, selectMode, editingMessage, replyingTo]);

  const loadMembers = useCallback(async () => {
    try {
      const { members } = await api.getRoomMembers(room.id);
      setRoomMembers(members);
    } catch {
      // Ignore
    }
  }, [room.id]);

  useEffect(() => {
    loadMembers();
  }, [loadMembers]);

  const registerMessageRef = useCallback(
    (id: string, el: HTMLDivElement | null) => {
      if (el) messageRefs.current.set(id, el);
      else messageRefs.current.delete(id);
    },
    []
  );

  const jumpToMessage = useCallback(
    (messageId: string) => {
      const el = messageRefs.current.get(messageId);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
        setHighlightedMsgId(messageId);
        window.setTimeout(() => {
          setHighlightedMsgId((curr) => (curr === messageId ? null : curr));
        }, 1600);
        return;
      }
      // Message is older than the currently loaded slice — fetch up to it
      loadUntilMessage(messageId);
    },
    [loadUntilMessage]
  );

  // Execute pending jump once older messages containing the target have rendered
  useEffect(() => {
    if (!pendingJumpId) return;
    const el = messageRefs.current.get(pendingJumpId);
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    setHighlightedMsgId(pendingJumpId);
    const targetId = pendingJumpId;
    clearPendingJump();
    window.setTimeout(() => {
      setHighlightedMsgId((curr) => (curr === targetId ? null : curr));
    }, 1800);
  }, [pendingJumpId, messages, clearPendingJump]);

  const handleOpenContextMenu = useCallback(
    (messageId: string, x: number, y: number) => {
      setContextMenu({ messageId, x, y });
    },
    []
  );

  const getCardMessageIds = useCallback((id: string): string[] => [id], []);

  const toggleSelectMessage = useCallback(
    (id: string) => {
      const cardIds = getCardMessageIds(id);
      setSelectedIds((prev) => {
        const next = new Set(prev);
        const allSelected = cardIds.every((cid) => next.has(cid));
        if (allSelected) {
          for (const cid of cardIds) next.delete(cid);
        } else {
          for (const cid of cardIds) next.add(cid);
        }
        if (next.size === 0) {
          setSelectMode(false);
        }
        return next;
      });
    },
    [getCardMessageIds]
  );

  const exitSelectMode = useCallback(() => {
    setSelectMode(false);
    setSelectedIds(new Set());
  }, []);

  const handleSend = useCallback(
    (
      content: string,
      imageDataUrl?: string | null,
      audioDataUrl?: string | null,
      audioDuration?: number | null,
      files?: File[]
    ) => {
      if (preferences?.soundEnabled !== false) {
        playMessageChime();
      }
      const fileMetas = files && files.length > 0 ? registerFiles(files) : null;
      sendMessage(
        content,
        replyingTo?.id ?? null,
        null,
        imageDataUrl,
        audioDataUrl,
        audioDuration,
        fileMetas
      );
      setReplyingTo(null);
    },
    [sendMessage, replyingTo, preferences?.soundEnabled, registerFiles]
  );

  const handleAddPendingFiles = useCallback(
    (incoming: File[]) => {
      if (incoming.length === 0) return;
      setPendingFiles((prev) => {
        const remaining = MAX_FILES_PER_MESSAGE - prev.length;
        if (remaining <= 0) {
          showToast(`You can attach at most ${MAX_FILES_PER_MESSAGE} files per message`);
          return prev;
        }
        if (incoming.length > remaining) {
          showToast(`Only the first ${remaining} files were added (max ${MAX_FILES_PER_MESSAGE})`);
        }
        return [...prev, ...incoming.slice(0, remaining)];
      });
    },
    [showToast]
  );

  const handleRemovePendingFile = useCallback((index: number) => {
    setPendingFiles((prev) => prev.filter((_, i) => i !== index));
  }, []);

  const handleClearPendingFiles = useCallback(() => {
    setPendingFiles([]);
  }, []);

  const handleSendPendingFiles = useCallback(
    async (caption: string, sendAsDocuments: boolean) => {
      if (status !== "connected") {
        showToast("Not connected to room");
        return;
      }
      if (pendingFiles.length === 0) return;

      const imageFiles = sendAsDocuments
        ? []
        : pendingFiles.filter((f) => f.type.startsWith("image/"));
      const p2pFiles = sendAsDocuments
        ? pendingFiles
        : pendingFiles.filter((f) => !f.type.startsWith("image/"));

      if (imageFiles.length === 0) {
        handleSend(caption, null, null, null, p2pFiles);
        setPendingFiles([]);
        return;
      }

      try {
        const compressedImages = await Promise.all(
          imageFiles.map((file) => compressClipboardImage(file))
        );
        handleSend(
          caption,
          compressedImages[0],
          null,
          null,
          p2pFiles.length > 0 ? p2pFiles : undefined
        );
        for (let i = 1; i < compressedImages.length; i++) {
          await new Promise((resolve) => window.setTimeout(resolve, 60));
          handleSend("", compressedImages[i], null, null, undefined);
        }
        setPendingFiles([]);
      } catch (err) {
        showToast(err instanceof Error ? err.message : "Could not process image");
      }
    },
    [status, pendingFiles, handleSend, showToast]
  );

  useEffect(() => {
    setPendingFiles([]);
    setShowFiles(false);
    setIsDraggingFiles(false);
    dragDepthRef.current = 0;
  }, [room.id]);

  const handleSaveEdit = useCallback(
    (messageId: string, content: string) => {
      editMessage(messageId, content);
      setEditingMessage(null);
      showToast("Message updated");
    },
    [editMessage, showToast]
  );

  const onlineSet = useMemo(
    () => new Set(onlineMembers.map((m) => m.userId)),
    [onlineMembers]
  );

  const onlineHeaderMembers = useMemo(() => {
    const avatarById = new Map(roomMembers.map((m) => [m.id, m.avatar_url ?? null]));
    return onlineMembers.map((m) => ({
      id: m.userId,
      name: m.displayName ?? m.username ?? "?",
      avatarUrl: avatarById.get(m.userId) ?? null,
    }));
  }, [onlineMembers, roomMembers]);

  const roomFiles = useMemo(() => extractRoomFiles(messages), [messages]);

  const prevFileIdsRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    const currentIds = new Set(roomFiles.map((item) => item.file.id));
    const removedIds: string[] = [];
    for (const id of prevFileIdsRef.current) {
      if (!currentIds.has(id)) removedIds.push(id);
    }
    if (removedIds.length > 0) {
      removeFilesByIds(removedIds);
    }
    prevFileIdsRef.current = currentIds;
  }, [roomFiles, removeFilesByIds]);

  const checkFileAvailable = useCallback(
    (fileId: string, senderId: string) =>
      isFileAvailable(
        senderId,
        currentUser.id,
        onlineSet,
        hasLocalFile(fileId),
        unavailableFileIds.has(fileId)
      ),
    [currentUser.id, onlineSet, hasLocalFile, unavailableFileIds]
  );

  const availableFileCount = useMemo(
    () =>
      roomFiles.filter((item) => checkFileAvailable(item.file.id, item.senderId)).length,
    [roomFiles, checkFileAvailable]
  );

  const activeSingleTransfer = useMemo(() => {
    if (downloadQueueState.currentFileId) {
      return fileTransfers[downloadQueueState.currentFileId];
    }
    return Object.values(fileTransfers).find(
      (t) => t.status === "connecting" || t.status === "transferring"
    );
  }, [fileTransfers, downloadQueueState.currentFileId]);

  const hasActiveDownload =
    downloadQueueState.active || Boolean(activeSingleTransfer);
  const memberIdsSet = useMemo(
    () => new Set(roomMembers.map((m) => m.id)),
    [roomMembers]
  );

  const effectiveOwnerId = ownerId || room.owner_id;
  const isHost = Boolean(effectiveOwnerId && currentUser.id === effectiveOwnerId);

  const mergedMembers = useMemo<RoomMemberItem[]>(() => {
    const extraGuests: RoomMemberItem[] = [];
    for (const om of onlineMembers) {
      if (!memberIdsSet.has(om.userId)) {
        extraGuests.push({
          id: om.userId,
          username: om.username,
          display_name: om.displayName,
          avatar_url: null,
          role: om.userId === effectiveOwnerId ? "host" : "guest",
        });
      }
    }
    return [...roomMembers, ...extraGuests];
  }, [roomMembers, onlineMembers, memberIdsSet, effectiveOwnerId]);

  const currentUserRole =
    roomMembers.find((m) => m.id === currentUser.id)?.role ?? room.role ?? "member";
  const isPrivileged =
    isHost || currentUserRole === "owner" || currentUserRole === "admin";

  const canDeleteMessage = useCallback(
    (msg: ChatMessage) => msg.user_id === currentUser.id || isPrivileged,
    [currentUser.id, isPrivileged]
  );

  const prevJoinRequestCountRef = useRef(0);
  useEffect(() => {
    if (
      pendingJoinRequests.length > prevJoinRequestCountRef.current &&
      preferences?.soundEnabled !== false
    ) {
      playMessageChime();
    }
    prevJoinRequestCountRef.current = pendingJoinRequests.length;
  }, [pendingJoinRequests.length, preferences?.soundEnabled]);

  const activeMenuMessage = contextMenu
    ? messages.find((m) => m.id === contextMenu.messageId) ?? null
    : null;

  const selectedMessages = useMemo(
    () => messages.filter((m) => selectedIds.has(m.id)),
    [messages, selectedIds]
  );
  const deletableSelectedIds = useMemo(
    () => selectedMessages.filter(canDeleteMessage).map((m) => m.id),
    [selectedMessages, canDeleteMessage]
  );

  return (
    <div
      className="relative flex-1 flex flex-col h-full min-w-0"
      onDragEnter={(e) => {
        if (!e.dataTransfer?.types.includes("Files")) return;
        e.preventDefault();
        dragDepthRef.current += 1;
        setIsDraggingFiles(true);
      }}
      onDragOver={(e) => {
        if (!e.dataTransfer?.types.includes("Files")) return;
        e.preventDefault();
      }}
      onDragLeave={(e) => {
        if (!e.dataTransfer?.types.includes("Files")) return;
        e.preventDefault();
        dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
        if (dragDepthRef.current === 0) setIsDraggingFiles(false);
      }}
      onDrop={(e) => {
        if (!e.dataTransfer?.files?.length) return;
        e.preventDefault();
        dragDepthRef.current = 0;
        setIsDraggingFiles(false);
        handleAddPendingFiles(Array.from(e.dataTransfer.files));
      }}
    >
      <input
        ref={pdfFileInputRef}
        type="file"
        accept="application/pdf,.pdf"
        className="hidden"
        onChange={(e) => {
          const picked = e.target.files?.[0];
          if (picked) {
            void startPdfFromFile(picked);
          }
          e.target.value = "";
        }}
      />
      <div className="absolute inset-x-0 top-0 z-20">
        <ChatHeader
          roomName={room.name}
          isDm={isDm}
          dmUsername={room.dm_peer?.username}
          dmAvatarUrl={room.dm_peer?.avatar_url}
          status={status}
          onlineCount={onlineMembers.length}
          onlineMembers={onlineHeaderMembers}
          showMembers={showMembers}
          showFiles={showFiles}
          availableFileCount={availableFileCount}
          hasActiveDownload={hasActiveDownload}
          canShareScreen={canShareScreen}
          isPresentingScreen={isPresenting}
          isPresentingPdf={isPresentingPdf}
          otherPresenterName={
            screenShare && screenShare.presenterId !== currentUser.id
              ? screenShare.presenterName
              : pdfPresentation && pdfPresentation.presenterId !== currentUser.id
              ? pdfPresentation.presenterName
              : null
          }
          inCall={inCall}
          callCount={callParticipants.length}
          onToggleCall={() => {
            if (inCall) {
              endCall();
            } else {
              void startCall();
            }
          }}
          onToggleScreenShare={() => {
            if (isPresenting) {
              stopSharing();
            } else {
              void startSharing();
            }
          }}
          onTogglePdfPresentation={handleTogglePdfPresentation}
          onOpenInvite={() => setShowInviteModal(true)}
          onToggleMembers={() => {
            setShowFiles(false);
            setShowMembers((v) => !v);
          }}
          onToggleFiles={() => {
            setShowMembers(false);
            setShowFiles((v) => !v);
          }}
          theme={theme}
          onToggleTheme={onToggleTheme}
          onOpenSettings={onOpenSettings}
          onLeaveGuestRoom={onLeaveGuestRoom ? () => onLeaveGuestRoom() : undefined}
        />

        <PinnedMessageBanner
          pinnedMessages={pinnedMessages}
          pinnedIndex={pinnedIndex}
          onSelectPinned={(messageId) => {
            jumpToMessage(messageId);
            if (pinnedMessages.length > 1) {
              setPinnedIndex((i) => (i + 1) % pinnedMessages.length);
            }
          }}
          onUnpin={(messageId) => {
            pinMessage(messageId, false);
            showToast("Message unpinned");
          }}
        />

        <JoinRequestToasts
          requests={pendingJoinRequests}
          onRespond={respondJoinRequest}
        />
      </div>

      <div className="relative flex-1 flex flex-col md:flex-row min-h-0">
        {isCallVisible && (
          <div className="md:hidden shrink-0 pt-14 px-3 pb-2 bg-sapphire-925/85 border-b border-sapphire-800/80 flex items-center gap-2 z-10">
            <button
              type="button"
              onClick={() => setMobileCallTab("call")}
              className={`flex-1 h-9 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                mobileCallTab === "call"
                  ? "bg-sapphire-50 text-sapphire-950 shadow-sm"
                  : "bg-sapphire-850 text-sapphire-300 hover:text-sapphire-100"
              }`}
            >
              Call ({callParticipants.length})
            </button>
            <button
              type="button"
              onClick={() => setMobileCallTab("chat")}
              className={`flex-1 h-9 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                mobileCallTab === "chat"
                  ? "bg-sapphire-50 text-sapphire-950 shadow-sm"
                  : "bg-sapphire-850 text-sapphire-300 hover:text-sapphire-100"
              }`}
            >
              <span>Chat</span>
              {callChatUnread > 0 && mobileCallTab !== "chat" && (
                <span className="min-w-4.5 h-4.5 px-1 rounded-full bg-rose-600 text-[10px] font-bold tabular-nums text-white flex items-center justify-center">
                  {callChatUnread > 99 ? "99+" : callChatUnread}
                </span>
              )}
            </button>
          </div>
        )}

        <div
          aria-hidden={isCallVisible && !callChatOpen && mobileCallTab !== "chat"}
          className={`relative flex-col min-h-0 overflow-hidden transition-[width,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            isCallVisible
              ? `${mobileCallTab === "chat" ? "flex flex-1 w-full min-w-0" : "hidden"} ${
                  callChatOpen
                    ? "md:flex md:w-[320px] lg:w-[420px] xl:w-[500px] 2xl:w-[580px] md:opacity-100 md:flex-none md:order-2"
                    : "md:flex md:w-0 md:opacity-0 md:pointer-events-none md:flex-none md:order-2"
                }`
              : "flex flex-1 w-full min-w-0"
          }`}
        >
          <div
            className={`relative flex-1 min-h-0 flex flex-col transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              isCallVisible
                ? `w-full md:w-[320px] lg:w-[420px] xl:w-[500px] 2xl:w-[580px] md:shrink-0 ${
                    callChatOpen ? "md:translate-x-0" : "md:translate-x-4"
                  }`
                : "w-full min-w-0"
            }`}
          >
          <AnimatePresence>
            {!isCallVisible && screenShare && (
              <Suspense fallback={null}>
                <ScreenShareStage
                  key={screenShare.presenterId}
                  screenShare={screenShare}
                  stream={screenShareStream}
                  isPresenting={isPresenting}
                  isHost={currentUser.id === effectiveOwnerId}
                  hasPinnedBanner={pinnedMessages.length > 0}
                  onStop={() => {
                    if (isPresenting) {
                      stopSharing();
                    } else {
                      forceStopSharing();
                    }
                  }}
                />
              </Suspense>
            )}
            {!isCallVisible && !screenShare && pdfPresentation && (
              <Suspense fallback={null}>
                <PdfPresentationStage
                  key={pdfPresentation.id}
                  presentation={pdfPresentation}
                  pdfBuffer={pdfBuffer}
                  downloadProgress={pdfDownloadProgress}
                  isPresenting={isPresentingPdf}
                  isHost={currentUser.id === effectiveOwnerId}
                  hasPinnedBanner={pinnedMessages.length > 0}
                  pointer={pdfPointer}
                  variant="floating"
                  onPageChange={changePdfPage}
                  onPointerChange={updatePdfPointer}
                  onStop={stopPdf}
                />
              </Suspense>
            )}
          </AnimatePresence>

          {/* Scrollable Message Feed */}
          <div className="relative flex-1 min-h-0 flex flex-col">
            <AnimatePresence>
              {!initialized && (
                <motion.div
                  key={`skeleton-${room.id}`}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6, transition: fastEase }}
                  transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                  className={`pointer-events-none absolute inset-0 z-10 overflow-hidden px-3 sm:px-5 pb-40 sm:[scrollbar-gutter:stable_both-edges] ${
                    pinnedMessages.length > 0 ? "pt-32" : "pt-18"
                  }`}
                >
                  <div className="flex flex-col w-full max-w-[38rem] mx-auto py-2">
                    {[
                      { own: false, first: true, last: false, width: "w-56", hasSecondLine: false },
                      { own: false, first: false, last: true, width: "w-44", hasSecondLine: false },
                      { own: true, first: true, last: false, width: "w-64", hasSecondLine: true },
                      { own: true, first: false, last: true, width: "w-40", hasSecondLine: false },
                      { own: false, first: true, last: true, width: "w-60", hasSecondLine: true },
                    ].map((item, i) => {
                      const corners =
                        item.first && item.last
                          ? "rounded-2xl"
                          : item.own
                          ? item.first
                            ? "rounded-2xl rounded-br-md"
                            : "rounded-2xl rounded-tr-md"
                          : item.first
                          ? "rounded-2xl rounded-bl-md"
                          : "rounded-2xl rounded-tl-md";

                      return (
                        <motion.div
                          key={i}
                          initial={{ opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ ...gentleSpring, delay: i * 0.04 }}
                          className={`flex w-full ${
                            i === 0 ? "" : item.first ? "mt-3" : "mt-0.5"
                          }`}
                        >
                          <div
                            className={`flex w-full items-start gap-2 animate-pulse ${
                              item.own ? "flex-row-reverse justify-start" : "flex-row justify-start"
                            }`}
                          >
                            <div className="w-8 shrink-0 flex items-start justify-center pt-0.5">
                              {item.first && (
                                <div className="w-8 h-8 rounded-full bg-zinc-200 dark:bg-sapphire-800/85" />
                              )}
                            </div>
                            <div
                              className={`${corners} px-3.5 py-2.5 max-w-[75%] bg-sapphire-800/85`}
                            >
                              {item.first && (
                                <div
                                  className={`h-2.5 w-20 rounded-full bg-zinc-900/15 dark:bg-white/15 mb-1.5 ${
                                    item.own ? "ml-auto" : ""
                                  }`}
                                />
                              )}
                              <div className={`space-y-1.5 ${item.width} max-w-full`}>
                                <div className="h-2.5 w-full rounded-full bg-zinc-900/12 dark:bg-white/12" />
                                {item.hasSecondLine && (
                                  <div className="h-2.5 w-2/3 rounded-full bg-zinc-900/10 dark:bg-white/10" />
                                )}
                              </div>
                            </div>
                          </div>
                        </motion.div>
                      );
                    })}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            <div
              ref={scrollContainerRef}
              onScroll={handleFeedScroll}
              className={`flex-1 overflow-y-auto overflow-x-hidden px-3 sm:px-5 pb-40 ${
                isCallVisible ? "" : "sm:[scrollbar-gutter:stable_both-edges]"
              } ${pinnedMessages.length > 0 ? "pt-32" : "pt-18"}`}
            >
              {!initialized ? null : messages.length === 0 ? (
                <motion.div
                  key={`empty-${room.id}`}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ ...gentleSpring, delay: 0.04 }}
                  className="h-full flex flex-col items-center justify-center text-center text-sapphire-400"
                >
                  {isDm ? (
                    <ChatCircleDots size={40} className="mb-2 text-sapphire-500" />
                  ) : (
                    <Hash size={40} className="mb-2 text-sapphire-500" />
                  )}
                  <p className="text-sm font-medium text-sapphire-200">
                    {isDm ? `Direct message with ${room.name}` : `Welcome to #${room.name}`}
                  </p>
                  <p className="text-xs text-sapphire-400">Send a message to start the conversation.</p>
                </motion.div>
              ) : (
                <motion.div
                  key={room.id}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ ...gentleSpring, delay: 0.04 }}
                  className="flex flex-col w-full max-w-[38rem] mx-auto"
                >
                  {/* History Pagination Header */}
                  <div className="flex justify-center mb-2">
                    {loadingOlder ? (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-sapphire-850 text-xs font-mono text-sapphire-200">
                        <CircleNotch size={15} weight="bold" className="animate-spin text-sapphire-200" />
                        Loading older messages…
                      </span>
                    ) : hasMore ? (
                      <button
                        type="button"
                        onClick={triggerLoadOlder}
                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-sapphire-850 hover:bg-sapphire-800 text-xs font-medium text-sapphire-100 transition-colors cursor-pointer"
                      >
                        <ClockCounterClockwise size={15} className="text-sapphire-200" />
                        Load older messages
                      </button>
                    ) : (
                      <span className="text-xs font-mono text-sapphire-400 py-1">
                        Beginning of {isDm ? `your conversation with ${room.name}` : `#${room.name}`}
                      </span>
                    )}
                  </div>
                  <AnimatePresence initial={false}>
                    {(() => {
                      const items: React.ReactNode[] = [];
                      const GROUP_WINDOW_MS = 5 * 60 * 1000;
                      const ALBUM_WINDOW_MS = 60 * 1000;
                      const MAX_ALBUM_IMAGES = 10;

                      const getPrimaryImageSrc = (m: ChatMessage): string | null => {
                        if (m.kind === "system" || !m.embeds || m.embeds.length === 0) {
                          return null;
                        }
                        const hasOtherMedia = m.embeds.some(
                          (e) =>
                            e.type === "video" ||
                            e.type === "audio" ||
                            e.type === "iframe" ||
                            e.type === "link"
                        );
                        if (hasOtherMedia) return null;
                        const img = m.embeds.find((e) => e.type === "image" && e.image);
                        return img?.image ?? null;
                      };

                      const getFollowUpImageSrc = (m: ChatMessage): string | null => {
                        if (
                          m.kind === "system" ||
                          m.content.trim() !== "" ||
                          m.parent_id ||
                          m.forwarded_from ||
                          m.reactions.length > 0 ||
                          m.embeds?.length !== 1 ||
                          m.embeds[0].type !== "image" ||
                          !m.embeds[0].image
                        ) {
                          return null;
                        }
                        return m.embeds[0].image;
                      };

                      for (let idx = 0; idx < messages.length; idx++) {
                        const msg = messages[idx];
                        const prev = messages[idx - 1];
                        const currDateKey = getDateKey(msg.created_at);
                        const prevDateKey = prev ? getDateKey(prev.created_at) : null;
                        const showDateSeparator = !prev || currDateKey !== prevDateKey;

                        if (showDateSeparator) {
                          items.push(
                            <DateSeparator
                              key={`date-${currDateKey}`}
                              label={formatDateSeparator(msg.created_at)}
                            />
                          );
                        }

                        if (msg.kind === "system") {
                          items.push(
                            <SystemMessage
                              key={msg.id}
                              content={msg.content}
                              createdAt={msg.created_at}
                              variant={msg.systemVariant}
                            />
                          );
                          continue;
                        }

                        const albumImages: AlbumImageItem[] = [];
                        let albumEndIdx = idx;
                        const firstImageSrc = getPrimaryImageSrc(msg);
                        if (firstImageSrc) {
                          albumImages.push({ messageId: msg.id, src: firstImageSrc });
                          for (
                            let j = idx + 1;
                            j < messages.length && albumImages.length < MAX_ALBUM_IMAGES;
                            j++
                          ) {
                            const candidate = messages[j];
                            const prevInAlbum = messages[j - 1];
                            if (
                              candidate.user_id !== msg.user_id ||
                              getDateKey(candidate.created_at) !== currDateKey ||
                              new Date(candidate.created_at).getTime() -
                                new Date(prevInAlbum.created_at).getTime() >
                                ALBUM_WINDOW_MS
                            ) {
                              break;
                            }
                            const followUpSrc = getFollowUpImageSrc(candidate);
                            if (!followUpSrc) break;
                            albumImages.push({ messageId: candidate.id, src: followUpSrc });
                            albumEndIdx = j;
                          }
                        }

                        const next = messages[albumEndIdx + 1];
                        const nextDateKey = next ? getDateKey(next.created_at) : null;
                        const nextHasDateSeparator = Boolean(next && currDateKey !== nextDateKey);

                        const currMs = new Date(msg.created_at).getTime();
                        const groupedWithPrev =
                          Boolean(prev) &&
                          prev.kind !== "system" &&
                          !showDateSeparator &&
                          prev.user_id === msg.user_id &&
                          currMs - new Date(prev.created_at).getTime() <= GROUP_WINDOW_MS;
                        const groupedWithNext =
                          Boolean(next) &&
                          next.kind !== "system" &&
                          !nextHasDateSeparator &&
                          next.user_id === msg.user_id &&
                          new Date(next.created_at).getTime() -
                            new Date(messages[albumEndIdx].created_at).getTime() <=
                            GROUP_WINDOW_MS;

                        const isFirstInGroup = !groupedWithPrev;
                        const isLastInGroup = !groupedWithNext;

                        const tailStart = Math.max(0, messages.length - 8);
                        const enterDelay =
                          !initialEntranceDoneRef.current && idx >= tailStart
                            ? (idx - tailStart) * 0.022
                            : 0;

                        const hasFileEmbed = Boolean(
                          msg.embeds?.some((e) => e.type === "file")
                        );
                        items.push(
                          <MessageItem
                            key={msg.id}
                            message={msg}
                            albumImages={albumImages.length > 1 ? albumImages : undefined}
                            currentUserId={currentUser.id}
                            isFirstMessage={idx === 0 || showDateSeparator}
                            isFirstInGroup={isFirstInGroup}
                            isLastInGroup={isLastInGroup}
                            enterDelay={enterDelay}
                            selectMode={selectMode}
                            isSelected={selectedIds.has(msg.id)}
                            isHighlighted={highlightedMsgId === msg.id}
                            compact={Boolean(preferences?.compactMode)}
                            splitView={isCallVisible}
                            registerRef={registerMessageRef}
                            onToggleSelect={toggleSelectMessage}
                            onOpenContextMenu={handleOpenContextMenu}
                            onJumpToMessage={jumpToMessage}
                            onToggleReaction={toggleReaction}
                            onOpenImage={handleOpenImage}
                            fileTransfers={hasFileEmbed ? fileTransfers : undefined}
                            checkFileAvailable={hasFileEmbed ? checkFileAvailable : undefined}
                            onDownloadFile={hasFileEmbed ? downloadFile : undefined}
                            onCancelFileTransfer={hasFileEmbed ? cancelTransfer : undefined}
                          />
                        );

                        idx = albumEndIdx;
                      }
                      return items;
                    })()}
                  </AnimatePresence>
                </motion.div>
              )}
              <div ref={bottomRef} />
            </div>
          </div>

          {/* Transparent Bottom Overlay (messages scroll cleanly behind the floating bar) */}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex flex-col">
            {/* Floating Scroll-to-Bottom Button */}
            <AnimatePresence>
              {showScrollDown && (
                <motion.button
                  key="scroll-to-bottom"
                  type="button"
                  initial={{ opacity: 0, y: 12, scale: 0.85 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 10, scale: 0.85 }}
                  transition={snappySpring}
                  onClick={() => scrollToBottom("smooth")}
                  title="Jump to latest messages"
                  aria-label="Jump to latest messages"
                  className="pointer-events-auto relative self-end mr-5 mb-3 h-10 w-10 rounded-full border border-sapphire-700/80 bg-sapphire-850/95 backdrop-blur-md text-sapphire-100 hover:bg-sapphire-800 shadow-xl flex items-center justify-center cursor-pointer"
                >
                  {unreadCount > 0 && (
                    <motion.span
                      key={unreadCount}
                      initial={{ scale: 0.6 }}
                      animate={{ scale: 1 }}
                      transition={popSpring}
                      className="absolute -top-2.5 left-1/2 -translate-x-1/2 min-w-5.5 h-5.5 px-1.5 rounded-full bg-sapphire-50 border-2 border-sapphire-925 text-xs font-bold tabular-nums text-sapphire-950 leading-none flex items-center justify-center shadow-md"
                    >
                      {unreadCount}
                    </motion.span>
                  )}
                  <CaretDown size={19} weight="bold" />
                </motion.button>
              )}
            </AnimatePresence>

            <ToastPill message={toast} />
            <TypingIndicator typingUsers={typingUsers} />

          <AnimatePresence mode="wait" initial={false}>
            {selectMode ? (
              <SelectionActionBar
                key="select-bar"
                selectedCount={selectedIds.size}
                deletableCount={deletableSelectedIds.length}
                onCancel={exitSelectMode}
                onCopy={async () => {
                  const text = selectedMessages
                    .map((m) => `${m.user_name}: ${m.content}`)
                    .join("\n");
                  await copyToClipboard(text);
                  showToast("Copied selected messages");
                  exitSelectMode();
                }}
                onDelete={() => {
                  deleteMessages(deletableSelectedIds);
                  showToast(
                    `Deleted ${deletableSelectedIds.length} ${
                      deletableSelectedIds.length === 1 ? "message" : "messages"
                    }`
                  );
                  exitSelectMode();
                }}
              />
            ) : (
              <ChatComposer
                key="composer-bar"
                roomId={room.id}
                roomName={room.name}
                isDm={isDm}
                connected={status === "connected"}
                rateLimitAlert={rateLimitAlert}
                rateLimitSeq={rateLimitSeq}
                replyingTo={replyingTo}
                editingMessage={editingMessage}
                pendingFiles={pendingFiles}
                textareaRef={textareaRef}
                onAddFiles={handleAddPendingFiles}
                onRemovePendingFile={handleRemovePendingFile}
                onClearPendingFiles={handleClearPendingFiles}
                onSend={handleSend}
                onSaveEdit={handleSaveEdit}
                onTyping={sendTyping}
                onCancelReply={() => setReplyingTo(null)}
                onCancelEdit={() => setEditingMessage(null)}
              />
            )}
          </AnimatePresence>
          </div>
          </div>
        </div>

        <AnimatePresence initial={false}>
          {isCallVisible && (
            <motion.div
              key="call-stage-wrapper"
              initial={{ opacity: 0, scale: 0.985 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{
                opacity: 0,
                flexGrow: 0.001,
                transition: { duration: 0.26, ease: [0.22, 1, 0.36, 1] },
              }}
              transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
              className={`w-full md:w-auto min-w-0 flex-1 md:pt-14 md:flex md:order-1 overflow-hidden ${
                mobileCallTab === "call" ? "flex" : "hidden"
              }`}
            >
              <Suspense fallback={null}>
                <CallStage
                  participants={callParticipants}
                  currentUserId={currentUser.id}
                  inCall={inCall}
                  isMuted={isMuted}
                  isCameraOn={isCameraOn}
                  localStream={callLocalStream}
                  remoteStreams={callRemoteStreams}
                  speakingMap={speakingMap}
                  screenShare={screenShare}
                  screenShareStream={screenShareStream}
                  isPresentingScreen={isPresenting}
                  canShareScreen={canShareScreen}
                  pdfPresentation={pdfPresentation}
                  pdfBuffer={pdfBuffer}
                  pdfDownloadProgress={pdfDownloadProgress}
                  pdfPointer={pdfPointer}
                  isPresentingPdf={isPresentingPdf}
                  otherPresenterName={
                    screenShare && screenShare.presenterId !== currentUser.id
                      ? screenShare.presenterName
                      : pdfPresentation && pdfPresentation.presenterId !== currentUser.id
                      ? pdfPresentation.presenterName
                      : null
                  }
                  isHost={currentUser.id === effectiveOwnerId}
                  chatOpen={callChatOpen}
                  chatUnreadCount={callChatUnread}
                  chatPreview={callChatPreview}
                  onJoinCall={() => void startCall()}
                  onLeaveCall={endCall}
                  onToggleMute={() => void toggleMute()}
                  onToggleCamera={() => void toggleCamera()}
                  onToggleScreenShare={() => {
                    if (isPresenting) {
                      stopSharing();
                    } else {
                      void startSharing();
                    }
                  }}
                  onStopScreenShare={() => {
                    if (isPresenting) {
                      stopSharing();
                    } else {
                      forceStopSharing();
                    }
                  }}
                  onTogglePdfPresentation={handleTogglePdfPresentation}
                  onStopPdfPresentation={stopPdf}
                  onPdfPageChange={changePdfPage}
                  onPdfPointerChange={updatePdfPointer}
                  onToggleChat={() => setCallChatOpen((v) => !v)}
                />
              </Suspense>
            </motion.div>
          )}
        </AnimatePresence>

        <Suspense fallback={null}>
          <MembersPanel
            open={showMembers}
            members={mergedMembers}
            onlineUserIds={onlineSet}
            currentUserId={currentUser.id}
            isHost={isHost}
            onRemoveMember={(member) => {
              const name = member.display_name ?? member.username ?? "Member";
              removeMember(member.id);
              showToast(`Removed ${name} from the room`);
            }}
            onClose={() => setShowMembers(false)}
          />

          <FilesPanel
            open={showFiles}
            files={roomFiles}
            transfers={fileTransfers}
            queueState={downloadQueueState}
            checkFileAvailable={checkFileAvailable}
            onDownloadFile={downloadFile}
            onDownloadAll={downloadAll}
            onCancelTransfer={cancelTransfer}
            onCancelAll={cancelAllDownloads}
            onClose={() => setShowFiles(false)}
          />
        </Suspense>

        {!showFiles && (
          <DownloadBar
            variant="floating"
            queueState={downloadQueueState}
            activeTransfer={activeSingleTransfer}
            onOpenFiles={() => {
              setShowMembers(false);
              setShowFiles(true);
            }}
            onCancel={() => {
              if (downloadQueueState.active) {
                cancelAllDownloads();
              } else if (activeSingleTransfer) {
                cancelTransfer(activeSingleTransfer.fileId);
              }
            }}
          />
        )}

        <AnimatePresence>
          {isDraggingFiles && (
            <motion.div
              key="file-drop-overlay"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={fastEase}
              className="pointer-events-none absolute inset-0 z-40 flex items-center justify-center bg-sapphire-950/75 backdrop-blur-xs p-6"
            >
              <motion.div
                initial={{ scale: 0.94 }}
                animate={{ scale: 1 }}
                exit={{ scale: 0.96 }}
                transition={snappySpring}
                className="flex flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-sapphire-500 bg-sapphire-900/90 px-8 py-6 text-center shadow-2xl"
              >
                <div className="h-11 w-11 rounded-xl bg-sapphire-800 text-sapphire-100 flex items-center justify-center">
                  <UploadSimple size={24} weight="bold" />
                </div>
                <p className="text-sm font-semibold text-sapphire-50">
                  Drop files to share P2P
                </p>
                <p className="text-xs text-sapphire-300">
                  Up to {MAX_FILES_PER_MESSAGE} files per message
                </p>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Overlays */}
      <AnimatePresence>
        {contextMenu && activeMenuMessage && (
          <MessageContextMenu
            key={activeMenuMessage.id}
            message={activeMenuMessage}
            currentUserId={currentUser.id}
            canEdit={activeMenuMessage.user_id === currentUser.id}
            canDelete={canDeleteMessage(activeMenuMessage)}
            position={{ x: contextMenu.x, y: contextMenu.y }}
            onClose={() => setContextMenu(null)}
            onToggleReaction={(emoji, already) =>
              toggleReaction(activeMenuMessage.id, emoji, already)
            }
            onReply={() => {
              setEditingMessage(null);
              setReplyingTo(activeMenuMessage);
              window.setTimeout(() => textareaRef.current?.focus(), 0);
            }}
            onEdit={() => {
              setReplyingTo(null);
              setEditingMessage(activeMenuMessage);
            }}
            onPin={() => {
              const nextPinned = !activeMenuMessage.pinned_at;
              pinMessage(activeMenuMessage.id, nextPinned);
              showToast(nextPinned ? "Message pinned" : "Message unpinned");
            }}
            onCopy={async () => {
              await copyToClipboard(activeMenuMessage.content);
              showToast("Copied to clipboard");
            }}
            onDelete={() => {
              deleteMessages([activeMenuMessage.id]);
              showToast("Message deleted");
            }}
            onSelect={() => {
              setSelectMode(true);
              setSelectedIds(new Set(getCardMessageIds(activeMenuMessage.id)));
            }}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showInviteModal && (
          <Suspense fallback={null}>
            <InviteMembersModal
              key="invite-modal"
              room={room}
              friends={friends}
              existingMemberIds={memberIdsSet}
              isGuest={isGuest}
              onInviteFriend={async () => {}}
              onClose={() => setShowInviteModal(false)}
            />
          </Suspense>
        )}
      </AnimatePresence>

      <Suspense fallback={null}>
        <ImageCarouselModal
          images={chatImages}
          activeIndex={activeImageIndex}
          onChangeIndex={setActiveImageIndex}
          onClose={() => setActiveImageIndex(null)}
        />

        <SendFilesModal
          files={pendingFiles}
          onAddFiles={handleAddPendingFiles}
          onRemoveFile={handleRemovePendingFile}
          onClose={handleClearPendingFiles}
          onSend={handleSendPendingFiles}
        />
      </Suspense>
    </div>
  );
}
