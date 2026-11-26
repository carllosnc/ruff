import { AnimatePresence, motion } from "motion/react";
import { UserMinus, X } from "@phosphor-icons/react";
import { snappySpring } from "../../lib/motion";
import { Avatar } from "../ui/Avatar";

export interface RoomMemberItem {
  id: string;
  username: string | null;
  display_name: string | null;
  avatar_url?: string | null;
  role: string;
}

interface MembersPanelProps {
  open: boolean;
  members: RoomMemberItem[];
  onlineUserIds: Set<string>;
  currentUserId: string;
  isHost: boolean;
  onRemoveMember?: (member: RoomMemberItem) => void;
  onClose: () => void;
}

export function MembersPanel({
  open,
  members,
  onlineUserIds,
  currentUserId,
  isHost,
  onRemoveMember,
  onClose,
}: MembersPanelProps) {
  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            key="members-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="sm:hidden fixed inset-0 z-20 bg-slate-950/35 backdrop-blur-[1px]"
          />
          <motion.aside
            key="members-panel"
            initial={{ opacity: 0, x: 18, scale: 0.97 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: 14, scale: 0.97 }}
            transition={snappySpring}
            className="absolute top-[4.25rem] inset-x-3 sm:inset-x-auto sm:right-4 z-30 sm:w-64 max-h-[calc(100%-5.25rem)] rounded-xl border border-sapphire-700/70 bg-sapphire-850/95 backdrop-blur-md shadow-2xl p-3 overflow-y-auto overscroll-contain"
          >
          <div className="flex items-center justify-between mb-2.5 px-1">
            <h3 className="text-xs font-mono font-medium uppercase tracking-wider text-sapphire-200">
              Members ({members.length})
            </h3>
            <motion.button
              type="button"
              whileTap={{ scale: 0.9 }}
              onClick={onClose}
              className="p-1 rounded-md text-sapphire-400 hover:text-sapphire-100 hover:bg-sapphire-800 transition cursor-pointer"
              title="Close"
              aria-label="Close member list"
            >
              <X size={16} weight="bold" />
            </motion.button>
          </div>
          <div className="space-y-1.5">
            {members.map((m) => {
              const label = m.display_name ?? m.username ?? "?";
              const canRemove = isHost && Boolean(onRemoveMember) && m.id !== currentUserId;
              return (
                <div
                  key={m.id}
                  className="group flex items-center gap-2.5 px-2 py-1.5 rounded-lg hover:bg-sapphire-800/70 transition-colors"
                >
                  <Avatar
                    name={label}
                    src={m.avatar_url}
                    size="sm"
                    variant="neutral"
                    online={onlineUserIds.has(m.id)}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium text-sapphire-100 truncate">
                      {label}
                    </p>
                    <p className="text-[11px] font-mono text-sapphire-300 truncate">
                      {m.role}
                    </p>
                  </div>
                  {canRemove && (
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.9 }}
                      onClick={() => onRemoveMember?.(m)}
                      className="shrink-0 p-1.5 rounded-md text-sapphire-400 hover:text-rose-400 hover:bg-rose-500/15 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100 transition cursor-pointer"
                      title={`Remove ${label}`}
                      aria-label={`Remove ${label} from chat`}
                    >
                      <UserMinus size={15} weight="bold" />
                    </motion.button>
                  )}
                </div>
              );
            })}
          </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
