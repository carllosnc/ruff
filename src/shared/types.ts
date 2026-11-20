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

export interface MessageEmbed {
  type: "link" | "image" | "video" | "audio" | "iframe";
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
}

export interface ReplyPreview {
  id: string;
  user_name: string;
  content: string;
}

export interface ChatMessage {
  id: string;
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

// Client -> RoomDO WebSocket messages
export type WsClientEvent =
  | {
      type: "SEND_MESSAGE";
      content: string;
      parentId?: string | null;
      forwardedFrom?: string | null;
    }
  | { type: "ADD_REACTION"; messageId: string; emoji: string }
  | { type: "REMOVE_REACTION"; messageId: string; emoji: string }
  | { type: "EDIT_MESSAGE"; messageId: string; content: string }
  | { type: "DELETE_MESSAGE"; messageIds: string[] }
  | { type: "PIN_MESSAGE"; messageId: string; pinned: boolean }
  | { type: "LOAD_OLDER"; beforeCreatedAt: number; beforeId: string; limit?: number }
  | { type: "LOAD_UNTIL_MESSAGE"; messageId: string; beforeCreatedAt?: number }
  | { type: "SEARCH_MESSAGES"; query: string; requestId: string }
  | { type: "TYPING" };

// RoomDO -> Client WebSocket messages
export type WsServerEvent =
  | {
      type: "INIT";
      messages: ChatMessage[];
      hasMore: boolean;
      pinnedMessages: ChatMessage[];
      onlineMembers: OnlineMember[];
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
  | { type: "USER_LEFT"; userId: string }
  | { type: "USER_TYPING"; userId: string; displayName: string }
  | { type: "ERROR"; error: string };
