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
            className="fixed inset-0 z-20 bg-slate-950/35 backdrop-blur-[1px] sm:bg-transparent sm:backdrop-blur-none"
          />
          <motion.aside
            key="members-panel"
            initial={{ opacity: 0, y: -8, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.97 }}
            transition={snappySpring}
            className="absolute top-[4.25rem] inset-x-3 sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 z-30 sm:w-72 max-h-[calc(100%-5.25rem)] flex flex-col overflow-hidden rounded-xl border border-sapphire-700/70 bg-sapphire-850/95 backdrop-blur-md shadow-2xl"
          >
          <div className="shrink-0 flex items-center justify-between gap-2 px-3.5 pt-3.5 pb-2.5">
            <h3 className="text-xs font-mono font-medium uppercase tracking-wider text-sapphire-200">
              Members ({members.length})
            </h3>
            <motion.button
              type="button"
              onClick={onClose}
              className="h-7 w-7 rounded-full text-sapphire-400 hover:text-sapphire-100 hover:bg-sapphire-800 flex items-center justify-center transition cursor-pointer"
              title="Close"
              aria-label="Close member list"
            >
              <X size={16} weight="bold" />
            </motion.button>
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-3.5 pb-3.5 space-y-1.5">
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
                      onClick={() => onRemoveMember?.(m)}
                      className="shrink-0 h-7 w-7 rounded-full text-sapphire-400 hover:text-rose-400 hover:bg-rose-500/15 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100 flex items-center justify-center transition cursor-pointer"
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
