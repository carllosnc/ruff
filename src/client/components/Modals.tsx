import { useState, type FormEvent } from "react";
import { motion } from "motion/react";
import { ChatCircleDots, Check, Copy, Hash, ShareFat, X } from "@phosphor-icons/react";
import type { ChatMessage, FriendUser, Room } from "../../shared/types";
import { copyToClipboard } from "../lib/clipboard";
import { ModalShell } from "./ui/ModalShell";

interface CreateRoomModalProps {
  onClose: () => void;
  onCreate: (name: string) => Promise<void>;
}

export function CreateRoomModal({ onClose, onCreate }: CreateRoomModalProps) {
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setError(null);
    setLoading(true);
    try {
      await onCreate(name.trim());
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create room");
    } finally {
      setLoading(false);
    }
  };

  return (
    <ModalShell onClose={onClose} ariaLabel="Create Chat Room">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-bold text-white">Create Chat Room</h3>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
        >
          <X size={18} weight="bold" />
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-slate-300 mb-1.5">
            Room Name
          </label>
          <input
            type="text"
            required
            autoFocus
            maxLength={60}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Weekend Hangout"
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
          />
        </div>
        {error && <p className="text-xs text-rose-400">{error}</p>}
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg text-sm text-slate-300 hover:bg-slate-800 cursor-pointer"
          >
            Cancel
          </button>
          <motion.button
            type="submit"
            whileTap={{ scale: 0.96 }}
            disabled={loading || !name.trim()}
            className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-sm font-semibold text-white disabled:opacity-50 cursor-pointer"
          >
            {loading ? "Creating..." : "Create Room"}
          </motion.button>
        </div>
      </form>
    </ModalShell>
  );
}

interface InviteMembersModalProps {
  room: Room;
  friends: FriendUser[];
  existingMemberIds: Set<string>;
  onInviteFriend: (friendId: string) => Promise<void>;
  onClose: () => void;
}

export function InviteMembersModal({
  room,
  friends,
  existingMemberIds,
  onInviteFriend,
  onClose,
}: InviteMembersModalProps) {
  const [copied, setCopied] = useState(false);
  const [invitedIds, setInvitedIds] = useState<Set<string>>(new Set());

  const copyCode = async () => {
    const ok = await copyToClipboard(room.invite_code);
    if (!ok) return;
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  const handleInvite = async (friendId: string) => {
    await onInviteFriend(friendId);
    setInvitedIds((prev) => new Set(prev).add(friendId));
  };

  return (
    <ModalShell onClose={onClose} ariaLabel={`Invite to ${room.name}`}>
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-bold text-white">Invite to #{room.name}</h3>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
        >
          <X size={18} weight="bold" />
        </button>
      </div>

      {/* Invite Code */}
      <div className="mb-5 rounded-xl border border-slate-800 bg-slate-950 p-3.5">
        <p className="text-xs font-medium text-slate-400 mb-1.5">
          Share Invite Code
        </p>
        <div className="flex items-center justify-between gap-2">
          <code className="text-sm font-mono font-bold tracking-widest text-indigo-300">
            {room.invite_code}
          </code>
          <motion.button
            type="button"
            whileTap={{ scale: 0.94 }}
            onClick={copyCode}
            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-white flex items-center gap-1.5 cursor-pointer"
          >
            {copied ? (
              <>
                <Check size={16} weight="bold" className="text-emerald-400" />
                Copied
              </>
            ) : (
              <>
                <Copy size={16} />
                Copy
              </>
            )}
          </motion.button>
        </div>
      </div>

      {/* Friends List */}
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
          Invite Friends
        </p>
        {friends.length === 0 ? (
          <p className="text-sm text-slate-500 py-4 text-center">
            Add friends first to invite them directly.
          </p>
        ) : (
          <div className="max-h-56 overflow-y-auto space-y-2">
            {friends.map((f) => {
              const alreadyIn = existingMemberIds.has(f.id) || invitedIds.has(f.id);
              return (
                <div
                  key={f.id}
                  className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2"
                >
                  <div>
                    <p className="text-sm font-medium text-white">
                      {f.display_name ?? f.username}
                    </p>
                    <p className="text-xs text-slate-400">@{f.username}</p>
                  </div>
                  <motion.button
                    type="button"
                    whileTap={alreadyIn ? undefined : { scale: 0.94 }}
                    disabled={alreadyIn}
                    onClick={() => handleInvite(f.id)}
                    className="px-3 py-1 rounded-lg text-xs font-medium bg-indigo-600 hover:bg-indigo-500 text-white disabled:bg-slate-800 disabled:text-slate-500 cursor-pointer"
                  >
                    {alreadyIn ? "Joined" : "Invite"}
                  </motion.button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </ModalShell>
  );
}

interface ForwardMessagesModalProps {
  messages: ChatMessage[];
  rooms: Room[];
  currentRoomId: string;
  onForward: (targetRoom: Room) => Promise<void>;
  onClose: () => void;
}

export function ForwardMessagesModal({
  messages,
  rooms,
  currentRoomId,
  onForward,
  onClose,
}: ForwardMessagesModalProps) {
  const [sendingRoomId, setSendingRoomId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSelectRoom = async (room: Room) => {
    setError(null);
    setSendingRoomId(room.id);
    try {
      await onForward(room);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to forward");
      setSendingRoomId(null);
    }
  };

  return (
    <ModalShell onClose={onClose} ariaLabel="Forward Messages">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <ShareFat size={19} className="text-indigo-400" />
          <h3 className="text-base font-bold text-white">
            Forward {messages.length === 1 ? "Message" : `${messages.length} Messages`}
          </h3>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
        >
          <X size={18} weight="bold" />
        </button>
      </div>

      {/* Preview */}
      <div className="mb-4 rounded-xl border border-slate-800 bg-slate-950/70 px-3.5 py-2.5 text-xs text-slate-300 max-h-24 overflow-y-auto space-y-1">
        {messages.slice(0, 3).map((m) => (
          <div key={m.id} className="truncate">
            <span className="font-semibold text-indigo-300">{m.user_name}: </span>
            <span>{m.content}</span>
          </div>
        ))}
        {messages.length > 3 && (
          <p className="text-slate-500">+{messages.length - 3} more…</p>
        )}
      </div>

      <p className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
        Select destination room
      </p>

      <div className="max-h-60 overflow-y-auto space-y-1.5">
        {rooms.map((r) => (
          <motion.button
            key={r.id}
            type="button"
            whileTap={{ scale: 0.985 }}
            disabled={sendingRoomId !== null}
            onClick={() => handleSelectRoom(r)}
            className="w-full flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/50 hover:bg-slate-800/80 px-3.5 py-2.5 text-left transition cursor-pointer disabled:opacity-50"
          >
            <div className="flex items-center gap-2 min-w-0">
              {r.type === "dm" ? (
                <ChatCircleDots size={18} className="text-indigo-400 shrink-0" />
              ) : (
                <Hash size={18} className="text-slate-400 shrink-0" />
              )}
              <span className="text-sm font-medium text-white truncate">
                {r.name}
              </span>
              {r.id === currentRoomId && (
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-400">
                  current
                </span>
              )}
            </div>
            <span className="text-xs text-indigo-400 font-medium shrink-0">
              {sendingRoomId === r.id ? "Sending..." : "Send"}
            </span>
          </motion.button>
        ))}
      </div>

      {error && <p className="mt-3 text-xs text-rose-400">{error}</p>}
    </ModalShell>
  );
}
