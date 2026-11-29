import { useState } from "react";
import { motion } from "motion/react";
import { Check, Copy, X } from "@phosphor-icons/react";
import type { FriendUser, Room } from "../../shared/types";
import { copyToClipboard } from "../lib/clipboard";
import { getInviteLink } from "../lib/invite";
import { ModalShell } from "./ui/ModalShell";

interface InviteMembersModalProps {
  room: Room;
  friends?: FriendUser[];
  existingMemberIds?: Set<string>;
  isGuest?: boolean;
  onInviteFriend?: (friendId: string) => Promise<void>;
  onClose: () => void;
}

export function InviteMembersModal({
  room,
  onClose,
}: InviteMembersModalProps) {
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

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

  return (
    <ModalShell
      onClose={onClose}
      ariaLabel={`Invite to ${room.name}`}
      maxWidthClass="max-w-sm"
    >
      <div className="flex items-center justify-between gap-3 mb-4">
        <h3 className="text-base font-bold text-sapphire-50 truncate">
          Invite to {room.name}
        </h3>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="h-7 w-7 rounded-full text-sapphire-300 hover:text-sapphire-50 hover:bg-sapphire-800 flex items-center justify-center cursor-pointer transition-colors shrink-0"
        >
          <X size={16} weight="bold" />
        </button>
      </div>

      {/* Single clean invite link row */}
      <div className="flex items-center justify-between gap-2 rounded-full bg-zinc-100 dark:bg-sapphire-950 border border-zinc-200 dark:border-sapphire-800 p-1.5 pl-4">
        <p className="text-xs font-sans text-sapphire-200 truncate select-all">
          {inviteLink}
        </p>
        <motion.button
          type="button"
          onClick={copyLink}
          className="shrink-0 pl-2.5 pr-3 py-1.5 rounded-full bg-sapphire-50 hover:bg-sapphire-200 text-xs font-semibold text-sapphire-950 flex items-center gap-1.5 cursor-pointer transition-colors"
        >
          {copiedLink ? (
            <>
              <Check size={14} weight="bold" />
              Copied
            </>
          ) : (
            <>
              <Copy size={14} />
              Copy link
            </>
          )}
        </motion.button>
      </div>

      {/* Minimal inline room code */}
      <div className="mt-3.5 flex items-center justify-between text-xs text-sapphire-300">
        <span>Room code</span>
        <button
          type="button"
          onClick={copyCode}
          className="px-2.5 py-1 rounded-full hover:bg-sapphire-800/70 font-sans font-semibold tracking-wider text-sapphire-100 flex items-center gap-1.5 cursor-pointer transition-colors"
        >
          <span>{room.invite_code}</span>
          {copiedCode ? (
            <Check size={13} weight="bold" className="text-emerald-500" />
          ) : (
            <Copy size={13} />
          )}
        </button>
      </div>
    </ModalShell>
  );
}
