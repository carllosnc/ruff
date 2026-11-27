export interface User {
  id: string;
  email: string;
  username: string | null;
  display_name: string | null;
  avatar_url: string | null;
  bio: string | null;
  is_onboarded: number;
  created_at: number;
}

export interface GuestSession {
  id: string;
  displayName: string;
  roomIds: string[];
  isGuest: true;
}

export interface UserPreferences {
  soundEnabled: boolean;
  compactMode: boolean;
  preferredAudioDeviceId?: string | null;
  preferredVideoDeviceId?: string | null;
}

export interface PublicRoomInfo {
  id: string;
  name: string;
  type: "private_room" | "dm" | "group" | "company_channel";
  invite_code: string;
  created_at: number;
  requireApproval?: boolean;
}

export interface JoinRequest {
  id: string;
  displayName: string;
  createdAt: number;
}

export interface FriendUser {
  id: string;
  username: string | null;
  display_name: string | null;
  avatar_url: string | null;
  bio: string | null;
  status: "pending" | "accepted" | "blocked";
  action_user_id: string;
  created_at: number;
}

export interface FriendsResponse {
  accepted: FriendUser[];
  incoming: FriendUser[];
  outgoing: FriendUser[];
}

export interface DmPeer {
  id: string;
  username: string | null;
  display_name: string | null;
  avatar_url: string | null;
}

export interface Room {
  id: string;
  name: string;
  type: "private_room" | "dm" | "group" | "company_channel";
  workspace_id: string | null;
  owner_id: string;
  invite_code: string;
  created_at: number;
  role?: "owner" | "admin" | "member";
  dm_peer?: DmPeer | null;
}

export interface ReactionGroup {
  emoji: string;
  userIds: string[];
}

export type EmbedProvider =
  | "youtube"
  | "twitter"
  | "spotify"
  | "deezer"
  | "vimeo"
  | "twitch"
  | "loom"
  | "soundcloud"
  | "apple_music"
  | "tiktok"
  | "instagram"
  | "figma"
  | "codepen";

export interface P2PFileMeta {
  id: string;
  name: string;
  size: number;
  mimeType: string;
}

export interface MessageEmbed {
  type: "link" | "image" | "video" | "audio" | "iframe" | "file";
  url: string;
  embedUrl?: string | null;
  provider?: EmbedProvider | null;
  aspectRatio?: "16/9" | "compact" | "tall" | null;
  title?: string | null;
  description?: string | null;
  siteName?: string | null;
  image?: string | null;
  favicon?: string | null;
  themeColor?: string | null;
  duration?: number | null;
  file?: P2PFileMeta | null;
}

export interface ReplyPreview {
  id: string;
  user_name: string;
  content: string;
}

export interface ChatMessage {
  id: string;
  kind?: "user" | "system";
  systemVariant?: "join" | "leave" | "removed";
  user_id: string;
  user_name: string;
  user_avatar: string | null;
  content: string;
  parent_id: string | null;
  reply_to?: ReplyPreview | null;
  pinned_at: number | null;
  forwarded_from: string | null;
  created_at: number;
  updated_at: number | null;
  reactions: ReactionGroup[];
  embeds?: MessageEmbed[];
}

export interface OnlineMember {
  userId: string;
  username: string;
  displayName: string;
}

export interface ScreenShareState {
  presenterId: string;
  presenterName: string;
  startedAt: number;
}

export interface PdfPresentationState {
  id: string;
  presenterId: string;
  presenterName: string;
  fileName: string;
  fileSize: number;
  totalPages: number;
  currentPage: number;
  startedAt: number;
}

export interface PdfPointerPosition {
  x: number;
  y: number;
  active: boolean;
}

export interface CallParticipant {
  userId: string;
  displayName: string;
  muted: boolean;
  cameraOn: boolean;
  speaking?: boolean;
  joinedAt: number;
}

export interface RtcIceCandidate {
  candidate: string;
  sdpMid?: string | null;
  sdpMLineIndex?: number | null;
  usernameFragment?: string | null;
}

export type RtcChannel = "screen" | "call" | "file" | "pdf";

export type RtcSignalPayload =
  | { kind: "offer"; sdp: string; fileId?: string; transferId?: string; presentationId?: string }
  | { kind: "answer"; sdp: string; fileId?: string; transferId?: string; presentationId?: string }
  | { kind: "ice"; candidate: RtcIceCandidate; fileId?: string; transferId?: string; presentationId?: string };

// Client -> RoomDO WebSocket messages
export type WsClientEvent =
  | {
      type: "SEND_MESSAGE";
      content: string;
      parentId?: string | null;
      forwardedFrom?: string | null;
      imageDataUrl?: string | null;
      audioDataUrl?: string | null;
      audioDuration?: number | null;
      files?: P2PFileMeta[] | null;
    }
  | { type: "ADD_REACTION"; messageId: string; emoji: string }
  | { type: "REMOVE_REACTION"; messageId: string; emoji: string }
  | { type: "EDIT_MESSAGE"; messageId: string; content: string }
  | { type: "DELETE_MESSAGE"; messageIds: string[] }
  | { type: "PIN_MESSAGE"; messageId: string; pinned: boolean }
  | { type: "LOAD_OLDER"; beforeCreatedAt: number; beforeId: string; limit?: number }
  | { type: "LOAD_UNTIL_MESSAGE"; messageId: string; beforeCreatedAt?: number }
  | { type: "SEARCH_MESSAGES"; query: string; requestId: string }
  | { type: "UPDATE_DISPLAY_NAME"; displayName: string }
  | { type: "RESPOND_JOIN_REQUEST"; requestId: string; approved: boolean }
  | { type: "REMOVE_MEMBER"; userId: string }
  | { type: "SCREEN_SHARE_START" }
  | { type: "SCREEN_SHARE_STOP" }
  | {
      type: "PDF_PRESENTATION_START";
      id: string;
      fileName: string;
      fileSize: number;
      totalPages: number;
    }
  | { type: "PDF_PRESENTATION_PAGE"; page: number }
  | { type: "PDF_PRESENTATION_POINTER"; x: number; y: number; active: boolean }
  | { type: "PDF_PRESENTATION_STOP" }
  | { type: "CALL_JOIN"; muted?: boolean; cameraOn?: boolean }
  | { type: "CALL_LEAVE" }
  | { type: "CALL_STATE_UPDATE"; muted?: boolean; cameraOn?: boolean; speaking?: boolean }
  | { type: "RTC_SIGNAL"; targetUserId: string; signal: RtcSignalPayload; channel?: RtcChannel }
  | { type: "TYPING" };

// RoomDO -> Client WebSocket messages
export type WsServerEvent =
  | {
      type: "INIT";
      messages: ChatMessage[];
      hasMore: boolean;
      pinnedMessages: ChatMessage[];
      onlineMembers: OnlineMember[];
      ownerId?: string;
      pendingJoinRequests?: JoinRequest[];
      screenShare?: ScreenShareState | null;
      pdfPresentation?: PdfPresentationState | null;
      callParticipants?: CallParticipant[];
    }
  | {
      type: "OLDER_MESSAGES";
      messages: ChatMessage[];
      hasMore: boolean;
      jumpToMessageId?: string;
    }
  | {
      type: "SEARCH_RESULTS";
      requestId: string;
      query: string;
      results: ChatMessage[];
      total: number;
    }
  | { type: "NEW_MESSAGE"; message: ChatMessage }
  | { type: "MESSAGE_EDITED"; messageId: string; content: string; updatedAt: number }
  | { type: "REACTION_UPDATED"; messageId: string; reactions: ReactionGroup[] }
  | { type: "MESSAGE_EMBEDS_UPDATED"; messageId: string; embeds: MessageEmbed[] }
  | { type: "MESSAGES_DELETED"; messageIds: string[] }
  | {
      type: "MESSAGE_PINNED";
      messageId: string;
      pinnedAt: number | null;
      pinnedMessages: ChatMessage[];
    }
  | { type: "USER_JOINED"; member: OnlineMember }
  | { type: "USER_LEFT"; userId: string; removed?: boolean; displayName?: string }
  | { type: "KICKED"; reason?: string }
  | { type: "USER_RENAMED"; userId: string; displayName: string }
  | { type: "USER_TYPING"; userId: string; displayName: string }
  | { type: "JOIN_REQUEST"; request: JoinRequest }
  | { type: "JOIN_REQUEST_RESOLVED"; requestId: string; approved: boolean }
  | { type: "SCREEN_SHARE_STARTED"; screenShare: ScreenShareState }
  | { type: "SCREEN_SHARE_STOPPED"; presenterId: string; stoppedByHost?: boolean }
  | { type: "PDF_PRESENTATION_STARTED"; presentation: PdfPresentationState }
  | { type: "PDF_PRESENTATION_PAGE_UPDATED"; page: number }
  | {
      type: "PDF_PRESENTATION_POINTER_UPDATED";
      presenterId: string;
      x: number;
      y: number;
      active: boolean;
    }
  | { type: "PDF_PRESENTATION_STOPPED"; presenterId: string; stoppedByHost?: boolean }
  | { type: "CALL_PARTICIPANTS_UPDATED"; participants: CallParticipant[] }
  | { type: "RTC_SIGNAL"; fromUserId: string; signal: RtcSignalPayload; channel?: RtcChannel }
  | { type: "ERROR"; error: string; code?: "RATE_LIMIT" };
