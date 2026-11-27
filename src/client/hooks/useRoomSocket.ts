import { useCallback, useEffect, useRef, useState } from "react";
import type {
  CallParticipant,
  ChatMessage,
  JoinRequest,
  OnlineMember,
  PdfPointerPosition,
  PdfPresentationState,
  RtcChannel,
  RtcSignalPayload,
  ScreenShareState,
  WsClientEvent,
  WsServerEvent,
} from "../../shared/types";

const MAX_LIVE_MESSAGES = 300;

interface TypingUser {
  userId: string;
  displayName: string;
  expiresAt: number;
}

export interface RoomSearchState {
  query: string;
  results: ChatMessage[];
  total: number;
  loading: boolean;
}

export function useRoomSocket(
  roomId: string | null,
  currentUserId: string,
  onError?: (message: string, code?: "RATE_LIMIT") => void,
  onKicked?: (reason?: string) => void
) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [initialized, setInitialized] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [pendingJumpId, setPendingJumpId] = useState<string | null>(null);
  const [pinnedMessages, setPinnedMessages] = useState<ChatMessage[]>([]);
  const [onlineMembers, setOnlineMembers] = useState<OnlineMember[]>([]);
  const [ownerId, setOwnerId] = useState<string>("");
  const [pendingJoinRequests, setPendingJoinRequests] = useState<JoinRequest[]>([]);
  const [typingUsers, setTypingUsers] = useState<TypingUser[]>([]);
  const [screenShare, setScreenShare] = useState<ScreenShareState | null>(null);
  const [pdfPresentation, setPdfPresentation] = useState<PdfPresentationState | null>(null);
  const [pdfPointer, setPdfPointer] = useState<PdfPointerPosition | null>(null);
  const [callParticipants, setCallParticipants] = useState<CallParticipant[]>([]);
  const [status, setStatus] = useState<"connecting" | "connected" | "disconnected">("disconnected");
  const [searchState, setSearchState] = useState<RoomSearchState>({
    query: "",
    results: [],
    total: 0,
    loading: false,
  });

  const wsRef = useRef<WebSocket | null>(null);
  const lastTypingSentRef = useRef<number>(0);
  const activeSearchReqRef = useRef<string>("");
  const messagesRef = useRef<ChatMessage[]>([]);
  messagesRef.current = messages;
  const onlineMembersRef = useRef<OnlineMember[]>([]);
  onlineMembersRef.current = onlineMembers;
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;
  const onKickedRef = useRef(onKicked);
  onKickedRef.current = onKicked;
  const rtcSignalListenersRef = useRef<
    Set<(fromUserId: string, signal: RtcSignalPayload, channel: RtcChannel) => void>
  >(new Set());

  useEffect(() => {
    if (!roomId) return;

    let cancelled = false;
    let kicked = false;
    let reconnectTimer: number | undefined;
    let pingTimer: number | undefined;
    let retryDelay = 1000;

    setMessages([]);
    setInitialized(false);
    setHasMore(false);
    setLoadingOlder(false);
    setPendingJumpId(null);
    setPinnedMessages([]);
    setOnlineMembers([]);
    setOwnerId("");
    setTypingUsers([]);
    setScreenShare(null);
    setPdfPresentation(null);
    setPdfPointer(null);
    setSearchState({ query: "", results: [], total: 0, loading: false });
    activeSearchReqRef.current = "";

    const connect = () => {
      if (cancelled) return;
      setStatus("connecting");

      const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
      const ws = new WebSocket(`${proto}//${window.location.host}/ws/rooms/${roomId}`);
      wsRef.current = ws;

      ws.onopen = () => {
        if (cancelled) return;
        setStatus("connected");
        retryDelay = 1000;
        // Zero-compute auto-response ping every 25s
        pingTimer = window.setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send("ping");
          }
        }, 25_000);
      };

      ws.onmessage = (ev) => {
        if (ev.data === "pong") return;
        let event: WsServerEvent;
        try {
          event = JSON.parse(ev.data as string) as WsServerEvent;
        } catch {
          return;
        }

        switch (event.type) {
          case "INIT":
            setMessages(event.messages);
            setInitialized(true);
            setHasMore(Boolean(event.hasMore));
            setLoadingOlder(false);
            setPinnedMessages(event.pinnedMessages ?? []);
            setOnlineMembers(event.onlineMembers);
            setOwnerId(event.ownerId ?? "");
            setPendingJoinRequests(event.pendingJoinRequests ?? []);
            setScreenShare(event.screenShare ?? null);
            setPdfPresentation(event.pdfPresentation ?? null);
            setPdfPointer(null);
            setCallParticipants(event.callParticipants ?? []);
            break;
          case "OLDER_MESSAGES":
            setMessages((prev) => {
              if (event.messages.length === 0) return prev;
              const byId = new Map<string, ChatMessage>();
              for (const m of event.messages) byId.set(m.id, m);
              for (const m of prev) byId.set(m.id, m);
              return Array.from(byId.values()).sort((a, b) =>
                a.created_at !== b.created_at
                  ? a.created_at - b.created_at
                  : a.id.localeCompare(b.id)
              );
            });
            setHasMore(Boolean(event.hasMore));
            setLoadingOlder(false);
            if (event.jumpToMessageId) {
              setPendingJumpId(event.jumpToMessageId);
            }
            break;
          case "SEARCH_RESULTS":
            if (event.requestId !== activeSearchReqRef.current) return;
            setSearchState({
              query: event.query,
              results: event.results,
              total: event.total,
              loading: false,
            });
            break;
          case "NEW_MESSAGE":
            setMessages((prev) => {
              const next = [...prev, event.message];
              if (next.length > MAX_LIVE_MESSAGES) {
                setHasMore(true);
                return next.slice(next.length - MAX_LIVE_MESSAGES);
              }
              return next;
            });
            setTypingUsers((prev) =>
              prev.filter((u) => u.userId !== event.message.user_id)
            );
            break;
          case "MESSAGE_EDITED":
            setMessages((prev) =>
              prev.map((m) => {
                let next = m;
                if (m.id === event.messageId) {
                  next = {
                    ...next,
                    content: event.content,
                    updated_at: event.updatedAt,
                    embeds: [],
                  };
                }
                if (m.reply_to && m.reply_to.id === event.messageId) {
                  next = {
                    ...next,
                    reply_to: { ...m.reply_to, content: event.content },
                  };
                }
                return next;
              })
            );
            setPinnedMessages((prev) =>
              prev.map((m) =>
                m.id === event.messageId
                  ? { ...m, content: event.content, updated_at: event.updatedAt }
                  : m
              )
            );
            break;
          case "REACTION_UPDATED":
            setMessages((prev) =>
              prev.map((m) =>
                m.id === event.messageId ? { ...m, reactions: event.reactions } : m
              )
            );
            break;
          case "MESSAGE_EMBEDS_UPDATED":
            setMessages((prev) =>
              prev.map((m) =>
                m.id === event.messageId ? { ...m, embeds: event.embeds } : m
              )
            );
            setPinnedMessages((prev) =>
              prev.map((m) =>
                m.id === event.messageId ? { ...m, embeds: event.embeds } : m
              )
            );
            break;
          case "MESSAGES_DELETED": {
            const deletedSet = new Set(event.messageIds);
            setMessages((prev) =>
              prev
                .filter((m) => !deletedSet.has(m.id))
                .map((m) =>
                  m.parent_id && deletedSet.has(m.parent_id)
                    ? { ...m, reply_to: null }
                    : m
                )
            );
            setPinnedMessages((prev) =>
              prev.filter((m) => !deletedSet.has(m.id))
            );
            break;
          }
          case "MESSAGE_PINNED":
            setMessages((prev) =>
              prev.map((m) =>
                m.id === event.messageId
                  ? { ...m, pinned_at: event.pinnedAt }
                  : m
              )
            );
            setPinnedMessages(event.pinnedMessages ?? []);
            break;
          case "USER_JOINED": {
            setOnlineMembers((prev) =>
              prev.some((m) => m.userId === event.member.userId)
                ? prev
                : [...prev, event.member]
            );
            const joinedName =
              event.member.displayName || event.member.username || "Someone";
            const now = Date.now();
            const prefix = `system-join-${event.member.userId}-`;
            setMessages((prev) => {
              const lastMsg = prev[prev.length - 1];
              const triggeredRecently = prev.some(
                (m) =>
                  m.kind === "system" &&
                  m.id.startsWith(prefix) &&
                  now - m.created_at < 60_000
              );
              if (
                triggeredRecently ||
                (lastMsg?.kind === "system" && lastMsg.id.startsWith(prefix))
              ) {
                return prev;
              }
              return [
                ...prev,
                {
                  id: `${prefix}${now}-${Math.random().toString(36).slice(2, 7)}`,
                  kind: "system",
                  systemVariant: "join",
                  user_id: "system",
                  user_name: joinedName,
                  user_avatar: null,
                  content: `${joinedName} joined the room`,
                  parent_id: null,
                  pinned_at: null,
                  forwarded_from: null,
                  created_at: now,
                  updated_at: null,
                  reactions: [],
                },
              ];
            });
            break;
          }
          case "USER_LEFT": {
            const leaving = onlineMembersRef.current.find(
              (m) => m.userId === event.userId
            );
            setOnlineMembers((prev) =>
              prev.filter((m) => m.userId !== event.userId)
            );
            if (!leaving && !event.removed) break;
            const leftName =
              leaving?.displayName ||
              leaving?.username ||
              event.displayName ||
              "Someone";
            const now = Date.now();
            const prefix = event.removed
              ? `system-removed-${event.userId}-`
              : `system-leave-${event.userId}-`;
            setMessages((prev) => {
              const lastMsg = prev[prev.length - 1];
              const triggeredRecently =
                !event.removed &&
                prev.some(
                  (m) =>
                    m.kind === "system" &&
                    m.id.startsWith(prefix) &&
                    now - m.created_at < 60_000
                );
              if (
                triggeredRecently ||
                (!event.removed &&
                  lastMsg?.kind === "system" &&
                  lastMsg.id.startsWith(prefix))
              ) {
                return prev;
              }
              return [
                ...prev,
                {
                  id: `${prefix}${now}-${Math.random().toString(36).slice(2, 7)}`,
                  kind: "system",
                  systemVariant: event.removed ? "removed" : "leave",
                  user_id: "system",
                  user_name: leftName,
                  user_avatar: null,
                  content: event.removed
                    ? `${leftName} was removed from the room`
                    : `${leftName} left the room`,
                  parent_id: null,
                  pinned_at: null,
                  forwarded_from: null,
                  created_at: now,
                  updated_at: null,
                  reactions: [],
                },
              ];
            });
            break;
          }
          case "JOIN_REQUEST":
            setPendingJoinRequests((prev) =>
              prev.some((r) => r.id === event.request.id)
                ? prev.map((r) => (r.id === event.request.id ? event.request : r))
                : [...prev, event.request]
            );
            break;
          case "JOIN_REQUEST_RESOLVED":
            setPendingJoinRequests((prev) =>
              prev.filter((r) => r.id !== event.requestId)
            );
            break;
          case "USER_RENAMED":
            setOnlineMembers((prev) =>
              prev.map((m) =>
                m.userId === event.userId ? { ...m, displayName: event.displayName } : m
              )
            );
            setMessages((prev) =>
              prev.map((m) =>
                m.user_id === event.userId
                  ? { ...m, user_name: event.displayName }
                  : m
              )
            );
            break;
          case "USER_TYPING":
            if (event.userId === currentUserId) return;
            setTypingUsers((prev) => {
              const filtered = prev.filter((u) => u.userId !== event.userId);
              return [
                ...filtered,
                {
                  userId: event.userId,
                  displayName: event.displayName,
                  expiresAt: Date.now() + 3000,
                },
              ];
            });
            break;
          case "SCREEN_SHARE_STARTED":
            setScreenShare(event.screenShare);
            break;
          case "SCREEN_SHARE_STOPPED":
            setScreenShare(null);
            if (event.stoppedByHost && event.presenterId === currentUserId) {
              onErrorRef.current?.("Screen share was stopped by the host.");
            }
            break;
          case "PDF_PRESENTATION_STARTED":
            setPdfPresentation(event.presentation);
            setPdfPointer(null);
            break;
          case "PDF_PRESENTATION_PAGE_UPDATED":
            setPdfPresentation((prev) =>
              prev ? { ...prev, currentPage: event.page } : prev
            );
            setPdfPointer(null);
            break;
          case "PDF_PRESENTATION_POINTER_UPDATED":
            setPdfPointer(
              event.active ? { x: event.x, y: event.y, active: true } : null
            );
            break;
          case "PDF_PRESENTATION_STOPPED":
            setPdfPresentation(null);
            setPdfPointer(null);
            if (event.stoppedByHost && event.presenterId === currentUserId) {
              onErrorRef.current?.("PDF presentation was stopped by the host.");
            }
            break;
          case "CALL_PARTICIPANTS_UPDATED":
            setCallParticipants(event.participants);
            break;
          case "RTC_SIGNAL": {
            const channel: RtcChannel =
              event.channel === "call"
                ? "call"
                : event.channel === "file"
                ? "file"
                : event.channel === "pdf"
                ? "pdf"
                : "screen";
            for (const listener of rtcSignalListenersRef.current) {
              listener(event.fromUserId, event.signal, channel);
            }
            break;
          }
          case "KICKED":
            kicked = true;
            cancelled = true;
            if (pingTimer) clearInterval(pingTimer);
            if (reconnectTimer) clearTimeout(reconnectTimer);
            setStatus("disconnected");
            onKickedRef.current?.(event.reason);
            break;
          case "ERROR":
            onErrorRef.current?.(event.error, event.code);
            break;
        }
      };

      ws.onclose = (ev) => {
        if (pingTimer) clearInterval(pingTimer);
        if (cancelled || kicked) return;
        if (ev.code === 4003) {
          kicked = true;
          setStatus("disconnected");
          onKickedRef.current?.(ev.reason || "You were removed from this room");
          return;
        }
        setStatus("disconnected");
        reconnectTimer = window.setTimeout(() => {
          retryDelay = Math.min(retryDelay * 2, 15_000);
          connect();
        }, retryDelay);
      };
    };

    connect();

    const typingCleanup = window.setInterval(() => {
      const now = Date.now();
      setTypingUsers((prev) => {
        if (prev.length === 0) return prev;
        const next = prev.filter((u) => u.expiresAt > now);
        return next.length === prev.length ? prev : next;
      });
    }, 1000);

    return () => {
      cancelled = true;
      if (pingTimer) clearInterval(pingTimer);
      if (reconnectTimer) clearTimeout(reconnectTimer);
      clearInterval(typingCleanup);
      wsRef.current?.close();
      wsRef.current = null;
    };
  }, [roomId, currentUserId]);

  const sendEvent = useCallback((event: WsClientEvent) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(event));
    }
  }, []);

  const sendMessage = useCallback(
    (
      content: string,
      parentId?: string | null,
      forwardedFrom?: string | null,
      imageDataUrl?: string | null,
      audioDataUrl?: string | null,
      audioDuration?: number | null,
      files?: import("../../shared/types").P2PFileMeta[] | null
    ) => {
      sendEvent({
        type: "SEND_MESSAGE",
        content,
        parentId,
        forwardedFrom,
        imageDataUrl,
        audioDataUrl,
        audioDuration,
        files,
      });
    },
    [sendEvent]
  );

  const toggleReaction = useCallback(
    (messageId: string, emoji: string, currentlyReacted: boolean) => {
      sendEvent({
        type: currentlyReacted ? "REMOVE_REACTION" : "ADD_REACTION",
        messageId,
        emoji,
      });
    },
    [sendEvent]
  );

  const editMessage = useCallback(
    (messageId: string, content: string) => {
      sendEvent({ type: "EDIT_MESSAGE", messageId, content });
    },
    [sendEvent]
  );

  const deleteMessages = useCallback(
    (messageIds: string[]) => {
      if (messageIds.length === 0) return;
      sendEvent({ type: "DELETE_MESSAGE", messageIds });
    },
    [sendEvent]
  );

  const pinMessage = useCallback(
    (messageId: string, pinned: boolean) => {
      sendEvent({ type: "PIN_MESSAGE", messageId, pinned });
    },
    [sendEvent]
  );

  const sendTyping = useCallback(() => {
    const now = Date.now();
    if (now - lastTypingSentRef.current < 2500) return;
    lastTypingSentRef.current = now;
    sendEvent({ type: "TYPING" });
  }, [sendEvent]);

  const updateDisplayName = useCallback(
    (displayName: string) => {
      sendEvent({ type: "UPDATE_DISPLAY_NAME", displayName });
    },
    [sendEvent]
  );

  const respondJoinRequest = useCallback(
    (requestId: string, approved: boolean) => {
      setPendingJoinRequests((prev) => prev.filter((r) => r.id !== requestId));
      sendEvent({ type: "RESPOND_JOIN_REQUEST", requestId, approved });
    },
    [sendEvent]
  );

  const removeMember = useCallback(
    (userId: string) => {
      sendEvent({ type: "REMOVE_MEMBER", userId });
    },
    [sendEvent]
  );

  const startScreenShare = useCallback(() => {
    sendEvent({ type: "SCREEN_SHARE_START" });
  }, [sendEvent]);

  const stopScreenShare = useCallback(() => {
    sendEvent({ type: "SCREEN_SHARE_STOP" });
  }, [sendEvent]);

  const startPdfPresentation = useCallback(
    (id: string, fileName: string, fileSize: number, totalPages: number) => {
      sendEvent({
        type: "PDF_PRESENTATION_START",
        id,
        fileName,
        fileSize,
        totalPages,
      });
    },
    [sendEvent]
  );

  const setPdfPresentationPage = useCallback(
    (page: number) => {
      sendEvent({ type: "PDF_PRESENTATION_PAGE", page });
    },
    [sendEvent]
  );

  const sendPdfPointer = useCallback(
    (x: number, y: number, active: boolean) => {
      sendEvent({ type: "PDF_PRESENTATION_POINTER", x, y, active });
    },
    [sendEvent]
  );

  const stopPdfPresentation = useCallback(() => {
    sendEvent({ type: "PDF_PRESENTATION_STOP" });
  }, [sendEvent]);

  const joinCall = useCallback(
    (muted = false, cameraOn = false) => {
      sendEvent({ type: "CALL_JOIN", muted, cameraOn });
    },
    [sendEvent]
  );

  const leaveCall = useCallback(() => {
    sendEvent({ type: "CALL_LEAVE" });
  }, [sendEvent]);

  const updateCallState = useCallback(
    (patch: { muted?: boolean; cameraOn?: boolean; speaking?: boolean }) => {
      sendEvent({ type: "CALL_STATE_UPDATE", ...patch });
    },
    [sendEvent]
  );

  const sendRtcSignal = useCallback(
    (targetUserId: string, signal: RtcSignalPayload, channel: RtcChannel = "screen") => {
      sendEvent({ type: "RTC_SIGNAL", targetUserId, signal, channel });
    },
    [sendEvent]
  );

  const subscribeRtcSignal = useCallback(
    (listener: (fromUserId: string, signal: RtcSignalPayload, channel: RtcChannel) => void) => {
      rtcSignalListenersRef.current.add(listener);
      return () => {
        rtcSignalListenersRef.current.delete(listener);
      };
    },
    []
  );

  const loadOlderMessages = useCallback(
    (limit = 40) => {
      const oldest = messagesRef.current[0];
      if (!oldest || wsRef.current?.readyState !== WebSocket.OPEN) return;
      setLoadingOlder(true);
      sendEvent({
        type: "LOAD_OLDER",
        beforeCreatedAt: oldest.created_at,
        beforeId: oldest.id,
        limit,
      });
    },
    [sendEvent]
  );

  const loadUntilMessage = useCallback(
    (messageId: string) => {
      if (!messageId || wsRef.current?.readyState !== WebSocket.OPEN) return;
      const oldest = messagesRef.current[0];
      setLoadingOlder(true);
      sendEvent({
        type: "LOAD_UNTIL_MESSAGE",
        messageId,
        beforeCreatedAt: oldest?.created_at,
      });
    },
    [sendEvent]
  );

  const searchMessages = useCallback(
    (query: string) => {
      const trimmed = query.trim();
      const reqId = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      activeSearchReqRef.current = reqId;
      if (!trimmed) {
        setSearchState({ query: "", results: [], total: 0, loading: false });
        return;
      }
      setSearchState((prev) => ({ ...prev, query: trimmed, loading: true }));
      sendEvent({ type: "SEARCH_MESSAGES", query: trimmed, requestId: reqId });
    },
    [sendEvent]
  );

  const clearPendingJump = useCallback(() => {
    setPendingJumpId(null);
  }, []);

  return {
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
    searchState,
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
    searchMessages,
    clearPendingJump,
  };
}
