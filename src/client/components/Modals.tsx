import { useState } from "react";
import { motion } from "motion/react";
import { Check, Copy, LinkSimple, X } from "@phosphor-icons/react";
import type { FriendUser, Room } from "../../shared/types";
import { copyToClipboard } from "../lib/clipboard";
import { getInviteLink } from "../lib/invite";
import { ModalShell } from "./ui/ModalShell";

interface InviteMembersModalProps {
  room: Room;
  friends: FriendUser[];
  existingMemberIds: Set<string>;
  isGuest?: boolean;
  onInviteFriend: (friendId: string) => Promise<void>;
  onClose: () => void;
}

export function InviteMembersModal({
  room,
  friends,
  existingMemberIds,
  isGuest = false,
  onInviteFriend,
  onClose,
}: InviteMembersModalProps) {
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [invitedIds, setInvitedIds] = useState<Set<string>>(new Set());

  const inviteLink = getInviteLink(room.invite_code);

  const copyLink = async () => {
    const ok = await copyToClipboard(inviteLink);
    if (!ok) return;
    setCopiedLink(true);
    window.setTimeout(() => setCopiedLink(false), 2000);
  };

  const copyCode = async () => {
    const ok = await copyToClipboard(room.invite_code);
    if (!ok) return;
    setCopiedCode(true);
    window.setTimeout(() => setCopiedCode(false), 2000);
  };

  const handleInvite = async (friendId: string) => {
    await onInviteFriend(friendId);
    setInvitedIds((prev) => new Set(prev).add(friendId));
  };

  return (
    <ModalShell onClose={onClose} ariaLabel={`Invite to ${room.name}`}>
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-bold text-sapphire-50">Invite to #{room.name}</h3>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="p-1 rounded-lg text-sapphire-300 hover:text-sapphire-50 hover:bg-sapphire-800 cursor-pointer"
        >
          <X size={18} weight="bold" />
        </button>
      </div>

      {/* Shareable Invite Link (No login required) */}
      <div className="mb-3 rounded-xl border border-cobalt-500/30 bg-sapphire-900 p-3.5">
        <div className="flex items-center justify-between gap-2 mb-1.5">
          <p className="text-xs font-medium text-sapphire-200 flex items-center gap-1.5">
            <LinkSimple size={14} className="text-cobalt-300" />
            Invite Link
          </p>
          <span className="text-[11px] text-emerald-700 dark:text-emerald-300 font-medium">
            No login required
          </span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-sans text-sapphire-300 truncate select-all">
            {inviteLink}
          </p>
          <motion.button
            type="button"
            whileTap={{ scale: 0.94 }}
            onClick={copyLink}
            className="shrink-0 px-3 py-1.5 rounded-lg bg-cobalt-500 hover:bg-cobalt-400 text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer"
          >
            {copiedLink ? (
              <>
                <Check size={15} weight="bold" />
                Copied!
              </>
            ) : (
              <>
                <Copy size={15} />
                Copy Link
              </>
            )}
          </motion.button>
        </div>
      </div>

      {/* Invite Code */}
      <div className="mb-2 rounded-xl border border-sapphire-700/60 bg-sapphire-900/70 px-3.5 py-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-xs text-sapphire-400">Room code:</span>
            <span className="text-xs font-sans font-bold tracking-wider text-cobalt-200">
              {room.invite_code}
            </span>
          </div>
          <motion.button
            type="button"
            whileTap={{ scale: 0.94 }}
            onClick={copyCode}
            className="px-2.5 py-1 rounded-lg bg-sapphire-800 hover:bg-sapphire-750 text-xs font-medium text-sapphire-200 flex items-center gap-1.5 cursor-pointer"
          >
            {copiedCode ? (
              <>
                <Check size={14} weight="bold" className="text-emerald-400" />
                Copied
              </>
            ) : (
              <>
                <Copy size={14} />
                Copy Code
              </>
            )}
          </motion.button>
        </div>
      </div>

      {!isGuest && friends.length > 0 && (
        <div className="mt-4">
          <p className="text-xs font-mono font-medium uppercase tracking-wider text-sapphire-300 mb-2">
            Invite Friends
          </p>
          <div className="max-h-56 overflow-y-auto space-y-2">
            {friends.map((f) => {
              const alreadyIn = existingMemberIds.has(f.id) || invitedIds.has(f.id);
              return (
                <div
                  key={f.id}
                  className="flex items-center justify-between rounded-lg bg-sapphire-900/80 px-3 py-2"
                >
                  <div>
                    <p className="text-sm font-medium text-sapphire-100">
                      {f.display_name ?? f.username}
                    </p>
                    <p className="text-xs font-mono text-sapphire-300">@{f.username}</p>
                  </div>
                  <motion.button
                    type="button"
                    whileTap={alreadyIn ? undefined : { scale: 0.94 }}
                    disabled={alreadyIn}
                    onClick={() => handleInvite(f.id)}
                    className="px-3 py-1 rounded-lg text-xs font-semibold bg-cobalt-500 hover:bg-cobalt-400 text-white disabled:bg-sapphire-800 disabled:text-sapphire-400 cursor-pointer"
                  >
                    {alreadyIn ? "Joined" : "Invite"}
                  </motion.button>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </ModalShell>
  );
}
