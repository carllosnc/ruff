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
    <AnimatePresence initial={false}>
      {typingUsers.length > 0 && (
        <motion.div
          key="typing-indicator"
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: "auto" }}
          exit={{ opacity: 0, height: 0 }}
          transition={fastEase}
          className="overflow-hidden px-3 sm:px-5 w-full max-w-[38rem] mx-auto text-xs text-sapphire-300"
        >
          <div className="flex items-center gap-1.5 py-1">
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
                  className="h-1 w-1 rounded-full bg-sapphire-300"
                />
              ))}
            </span>
            <span>
              {typingUsers.map((u) => u.displayName).join(", ")}{" "}
              {typingUsers.length === 1 ? "is" : "are"} typing...
            </span>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
