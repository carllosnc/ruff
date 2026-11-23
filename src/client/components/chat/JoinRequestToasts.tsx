import { AnimatePresence, motion } from "motion/react";
import { Check, X } from "@phosphor-icons/react";
import type { JoinRequest } from "../../../shared/types";
import { snappySpring } from "../../lib/motion";
import { Avatar } from "../ui/Avatar";

interface JoinRequestToastsProps {
  requests: JoinRequest[];
  onRespond: (requestId: string, approved: boolean) => void;
}

export function JoinRequestToasts({ requests, onRespond }: JoinRequestToastsProps) {
  return (
    <div className="pointer-events-none px-3 sm:px-5 pt-2.5 flex flex-col items-end gap-2">
      <AnimatePresence initial={false} mode="popLayout">
        {requests.map((req) => (
          <motion.div
            key={req.id}
            layout
            initial={{ opacity: 0, x: 24, y: -6, scale: 0.94 }}
            animate={{ opacity: 1, x: 0, y: 0, scale: 1 }}
            exit={{
              opacity: 0,
              x: 28,
              scale: 0.92,
              transition: { duration: 0.18, ease: [0.4, 0, 1, 1] },
            }}
            transition={snappySpring}
            whileHover={{ y: -1 }}
            className="pointer-events-auto w-full max-w-sm rounded-2xl border border-sapphire-700/90 hover:border-cobalt-400/50 bg-sapphire-900/95 backdrop-blur-xl shadow-2xl px-3.5 py-2.5 flex items-center justify-between gap-3 transition-colors"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="relative shrink-0">
                <Avatar name={req.displayName} size="sm" variant="guest" />
                <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-amber-400 ring-2 ring-sapphire-900 animate-pulse" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-sapphire-50 truncate">
                  {req.displayName}
                </p>
                <p className="text-[11px] text-sapphire-300 truncate">
                  Wants to join this room
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <motion.button
                type="button"
                whileHover={{ scale: 1.04 }}
                whileTap={{ scale: 0.92 }}
                onClick={() => onRespond(req.id, false)}
                className="h-7 pl-2 pr-2.5 rounded-lg border border-sapphire-700/80 text-xs font-medium text-sapphire-200 hover:bg-rose-500/15 hover:border-rose-500/45 hover:text-rose-700 dark:hover:text-rose-200 flex items-center gap-1 transition-colors cursor-pointer"
              >
                <X size={13} weight="bold" />
                <span>Deny</span>
              </motion.button>
              <motion.button
                type="button"
                whileHover={{ scale: 1.04 }}
                whileTap={{ scale: 0.92 }}
                onClick={() => onRespond(req.id, true)}
                className="h-7 pl-2 pr-2.5 rounded-lg bg-cobalt-500 hover:bg-cobalt-400 text-xs font-semibold text-white shadow-sm shadow-cobalt-500/25 flex items-center gap-1 transition-colors cursor-pointer"
              >
                <Check size={13} weight="bold" />
                <span>Allow</span>
              </motion.button>
            </div>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
