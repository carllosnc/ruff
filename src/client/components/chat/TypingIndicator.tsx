import { AnimatePresence, motion } from "motion/react";
import { fastEase } from "../../lib/motion";

interface TypingUser {
  userId: string;
  displayName: string;
}

interface TypingIndicatorProps {
  typingUsers: TypingUser[];
}

export function TypingIndicator({ typingUsers }: TypingIndicatorProps) {
  return (
    <div className="h-5 px-5 text-xs text-slate-400 flex items-center">
      <AnimatePresence>
        {typingUsers.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 4 }}
            transition={fastEase}
            className="flex items-center gap-1.5"
          >
            <span className="inline-flex items-center gap-0.5">
              {[0, 1, 2].map((dot) => (
                <motion.span
                  key={dot}
                  animate={{ y: [0, -2.5, 0] }}
                  transition={{
                    duration: 0.6,
                    repeat: Infinity,
                    delay: dot * 0.14,
                    ease: "easeInOut",
                  }}
                  className="h-1 w-1 rounded-full bg-indigo-400"
                />
              ))}
            </span>
            <span>
              {typingUsers.map((u) => u.displayName).join(", ")}{" "}
              {typingUsers.length === 1 ? "is" : "are"} typing...
            </span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
