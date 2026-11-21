import {
  Fragment,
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
} from "@phosphor-icons/react";
import type { ChatMessage, FriendUser, Room, User } from "../../shared/types";
import { useRoomSocket } from "../hooks/useRoomSocket";
import { useToast } from "../hooks/useToast";
import { api } from "../lib/api";
import { copyToClipboard } from "../lib/clipboard";
import { formatDateSeparator, getDateKey } from "../lib/dates";
import { gentleSpring, popSpring, snappySpring } from "../lib/motion";
import { ForwardMessagesModal, InviteMembersModal } from "./Modals";
import { MessageContextMenu } from "./MessageContextMenu";
import { ToastPill } from "./ui/Toast";
import { ChatHeader } from "./chat/ChatHeader";
import { PinnedMessageBanner } from "./chat/PinnedMessageBanner";
import { DateSeparator } from "./chat/DateSeparator";
import { MessageItem } from "./chat/MessageItem";
import { TypingIndicator } from "./chat/TypingIndicator";
import { SelectionActionBar } from "./chat/SelectionActionBar";
import { ChatComposer } from "./chat/ChatComposer";
import { MembersPanel, type RoomMemberItem } from "./chat/MembersPanel";
import { ExportImageModal } from "./chat/ExportImageModal";
import { SearchMessagesModal } from "./chat/SearchMessagesModal";

interface Props {
  room: Room;
  rooms: Room[];
  currentUser: User;
  friends: FriendUser[];
  sidebarCollapsed?: boolean;
  onToggleSidebar?: () => void;
}

const NEAR_BOTTOM_PX = 100;

export function RoomChatView({
  room,
  rooms,
  currentUser,
  friends,
  sidebarCollapsed,
  onToggleSidebar,
}: Props) {
  const { toast, showToast } = useToast();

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
    typingUsers,
    status,
    searchState,
    sendMessage,
    editMessage,
    toggleReaction,
    deleteMessages,
    pinMessage,
    sendTyping,
    loadOlderMessages,
    loadUntilMessage,
    searchMessages,
    clearPendingJump,
  } = useRoomSocket(room.id, currentUser.id, showToast);

  const [showMembers, setShowMembers] = useState(false);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [showSearchModal, setShowSearchModal] = useState(false);
  const [roomMembers, setRoomMembers] = useState<RoomMemberItem[]>([]);

  const [contextMenu, setContextMenu] = useState<{
    messageId: string;
    x: number;
    y: number;
  } | null>(null);
  const [replyingTo, setReplyingTo] = useState<ChatMessage | null>(null);
  const [editingMessage, setEditingMessage] = useState<ChatMessage | null>(null);
  const [exportingMessage, setExportingMessage] = useState<ChatMessage | null>(null);
  const [forwardingMessages, setForwardingMessages] = useState<ChatMessage[] | null>(
    null
  );
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [pinnedIndex, setPinnedIndex] = useState(0);
  const [highlightedMsgId, setHighlightedMsgId] = useState<string | null>(null);

  // Smart scroll state
  const [showScrollDown, setShowScrollDown] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const messageRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const prevMsgCountRef = useRef(0);
  const prevFirstMsgIdRef = useRef<string | null>(null);
  const prevLastMsgIdRef = useRef<string | null>(null);
  const prependAnchorRef = useRef<{ scrollHeight: number; scrollTop: number } | null>(null);
  const isNearBottomRef = useRef(true);
  const initialEntranceDoneRef = useRef(false);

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
    setExportingMessage(null);
    setShowSearchModal(false);
    setContextMenu(null);
    setSelectMode(false);
    setSelectedIds(new Set());
    setPinnedIndex(0);
    setForwardingMessages(null);
    setShowScrollDown(false);
    setUnreadCount(0);
    isNearBottomRef.current = true;
    prevMsgCountRef.current = 0;
    prevFirstMsgIdRef.current = null;
    prevLastMsgIdRef.current = null;
    prependAnchorRef.current = null;
    initialEntranceDoneRef.current = false;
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
      } else {
        setUnreadCount((c) => c + addedCount);
        setShowScrollDown(true);
      }
    }

    prevMsgCountRef.current = nextCount;
    prevFirstMsgIdRef.current = firstId;
    prevLastMsgIdRef.current = lastId;
  }, [messages, currentUser.id, scrollToBottom]);

  // Keep pinnedIndex in bounds
  useEffect(() => {
    if (pinnedIndex >= pinnedMessages.length) {
      setPinnedIndex(0);
    }
  }, [pinnedMessages.length, pinnedIndex]);

  // Global shortcuts: Ctrl/Cmd+K opens search; Escape exits select/edit/reply mode
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setShowSearchModal((v) => !v);
        return;
      }
      if (e.key !== "Escape" || contextMenu || showSearchModal) return;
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
  }, [contextMenu, showSearchModal, selectMode, editingMessage, replyingTo]);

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
    (content: string) => {
      sendMessage(content, replyingTo?.id ?? null);
      setReplyingTo(null);
    },
    [sendMessage, replyingTo]
  );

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
  const memberIdsSet = useMemo(
    () => new Set(roomMembers.map((m) => m.id)),
    [roomMembers]
  );

  const currentUserRole =
    roomMembers.find((m) => m.id === currentUser.id)?.role ?? room.role ?? "member";
  const isPrivileged = currentUserRole === "owner" || currentUserRole === "admin";

  const canDeleteMessage = useCallback(
    (msg: ChatMessage) => msg.user_id === currentUser.id || isPrivileged,
    [currentUser.id, isPrivileged]
  );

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
    <div className="relative flex-1 flex flex-col h-full min-w-0">
      <div className="absolute inset-x-0 top-0 z-20">
        <ChatHeader
          roomName={room.name}
          isDm={isDm}
          dmUsername={room.dm_peer?.username}
          dmAvatarUrl={room.dm_peer?.avatar_url}
          status={status}
          onlineCount={onlineMembers.length}
          showMembers={showMembers}
          sidebarCollapsed={sidebarCollapsed}
          onToggleSidebar={onToggleSidebar}
          onOpenSearch={() => setShowSearchModal(true)}
          onOpenInvite={() => setShowInviteModal(true)}
          onToggleMembers={() => setShowMembers((v) => !v)}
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
      </div>

      <div className="relative flex-1 flex min-h-0">
        <div className="relative flex-1 flex flex-col min-w-0">
          {/* Scrollable Message Feed */}
          <div className="relative flex-1 min-h-0 flex flex-col">
            <div
              ref={scrollContainerRef}
              onScroll={handleFeedScroll}
              className={`flex-1 overflow-y-auto overflow-x-hidden px-3 sm:px-5 pb-44 sm:[scrollbar-gutter:stable_both-edges] ${
                pinnedMessages.length > 0 ? "pt-32" : "pt-18"
              }`}
            >
              {!initialized ? (
                <div className="flex flex-col w-full max-w-[38rem] mx-auto gap-3 py-2">
                  {[0, 1, 2, 3].map((i) => (
                    <motion.div
                      key={i}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ ...gentleSpring, delay: i * 0.04 }}
                      className="flex items-start gap-3 px-4 py-3.5 rounded-2xl border border-sapphire-800/60 bg-sapphire-900/50 animate-pulse"
                    >
                      <div className="w-8 h-8 rounded-full bg-sapphire-800/80 shrink-0" />
                      <div className="flex-1 space-y-2 pt-0.5">
                        <div className="flex items-center gap-2">
                          <div className="h-3 w-24 rounded bg-sapphire-800/80" />
                          <div className="h-2.5 w-10 rounded bg-sapphire-800/50" />
                        </div>
                        <div className="h-3.5 w-3/4 rounded bg-sapphire-800/60" />
                      </div>
                    </motion.div>
                  ))}
                </div>
              ) : messages.length === 0 ? (
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={gentleSpring}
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
                  transition={gentleSpring}
                  className="flex flex-col w-full max-w-[38rem] mx-auto"
                >
                  {/* History Pagination Header */}
                  <div className="flex justify-center mb-2">
                    {loadingOlder ? (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-sapphire-850 text-xs font-mono text-sapphire-200">
                        <CircleNotch size={15} weight="bold" className="animate-spin text-cobalt-300" />
                        Loading older messages…
                      </span>
                    ) : hasMore ? (
                      <button
                        type="button"
                        onClick={triggerLoadOlder}
                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-sapphire-850 hover:bg-sapphire-800 text-xs font-medium text-sapphire-100 transition-colors cursor-pointer"
                      >
                        <ClockCounterClockwise size={15} className="text-cobalt-300" />
                        Load older messages
                      </button>
                    ) : (
                      <span className="text-xs font-mono text-sapphire-400 py-1">
                        Beginning of {isDm ? `your conversation with ${room.name}` : `#${room.name}`}
                      </span>
                    )}
                  </div>
                  <AnimatePresence>
                    {messages.map((msg, idx) => {
                      const prev = messages[idx - 1];

                      const currDateKey = getDateKey(msg.created_at);
                      const prevDateKey = prev ? getDateKey(prev.created_at) : null;
                      const showDateSeparator = !prev || currDateKey !== prevDateKey;

                      const isFirstInGroup = true;
                      const isLastInGroup = true;

                      const tailStart = Math.max(0, messages.length - 8);
                      const enterDelay =
                        !initialEntranceDoneRef.current && idx >= tailStart
                          ? (idx - tailStart) * 0.022
                          : 0;

                      return (
                        <Fragment key={msg.id}>
                          {showDateSeparator && (
                            <DateSeparator
                              label={formatDateSeparator(msg.created_at)}
                            />
                          )}
                          <MessageItem
                            message={msg}
                            currentUserId={currentUser.id}
                            isFirstMessage={idx === 0 || showDateSeparator}
                            isFirstInGroup={isFirstInGroup}
                            isLastInGroup={isLastInGroup}
                            enterDelay={enterDelay}
                            selectMode={selectMode}
                            isSelected={selectedIds.has(msg.id)}
                            isHighlighted={highlightedMsgId === msg.id}
                            registerRef={registerMessageRef}
                            onToggleSelect={toggleSelectMessage}
                            onOpenContextMenu={handleOpenContextMenu}
                            onJumpToMessage={jumpToMessage}
                            onToggleReaction={toggleReaction}
                          />
                        </Fragment>
                      );
                    })}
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
                  whileHover={{ scale: 1.06 }}
                  whileTap={{ scale: 0.92 }}
                  onClick={() => scrollToBottom("smooth")}
                  title="Jump to latest messages"
                  aria-label="Jump to latest messages"
                  className="pointer-events-auto self-end mr-5 mb-3 h-9 min-w-9 px-2.5 rounded-full border border-sapphire-700/80 bg-sapphire-850/95 backdrop-blur-md text-sapphire-100 hover:bg-sapphire-800 shadow-xl flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <CaretDown size={18} weight="bold" />
                  {unreadCount > 0 && (
                    <motion.span
                      key={unreadCount}
                      initial={{ scale: 0.6 }}
                      animate={{ scale: 1 }}
                      transition={popSpring}
                      className="px-1.5 py-0.5 rounded-full bg-cobalt-500 text-[11px] font-semibold tabular-nums text-white leading-none"
                    >
                      {unreadCount}
                    </motion.span>
                  )}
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
                onForward={() => setForwardingMessages(selectedMessages)}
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
                replyingTo={replyingTo}
                editingMessage={editingMessage}
                textareaRef={textareaRef}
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

        <MembersPanel
          open={showMembers}
          members={roomMembers}
          onlineUserIds={onlineSet}
          onClose={() => setShowMembers(false)}
        />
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
            onExportImage={() => setExportingMessage(activeMenuMessage)}
            onForward={() => setForwardingMessages([activeMenuMessage])}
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
        {forwardingMessages && (
          <ForwardMessagesModal
            key="forward-modal"
            messages={forwardingMessages}
            rooms={rooms}
            currentRoomId={room.id}
            onForward={async (targetRoom) => {
              await api.forwardMessages(
                targetRoom.id,
                forwardingMessages.map((m) => ({
                  content: m.content,
                  forwardedFrom: m.forwarded_from ?? m.user_name,
                }))
              );
              showToast(
                `Forwarded to ${targetRoom.type === "dm" ? targetRoom.name : `#${targetRoom.name}`}`
              );
              if (selectMode) exitSelectMode();
            }}
            onClose={() => setForwardingMessages(null)}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showSearchModal && (
          <SearchMessagesModal
            key="search-modal"
            roomLabel={roomLabel}
            searchState={searchState}
            onSearch={searchMessages}
            onSelectMessage={(msg) => jumpToMessage(msg.id)}
            onClose={() => setShowSearchModal(false)}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {exportingMessage && (
          <ExportImageModal
            key={exportingMessage.id}
            message={exportingMessage}
            roomName={room.name}
            onClose={() => setExportingMessage(null)}
            onNotify={showToast}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showInviteModal && (
          <InviteMembersModal
            key="invite-modal"
            room={room}
            friends={friends}
            existingMemberIds={memberIdsSet}
            onInviteFriend={async (friendId) => {
              await api.inviteFriendToRoom(room.id, friendId);
              await loadMembers();
            }}
            onClose={() => setShowInviteModal(false)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
