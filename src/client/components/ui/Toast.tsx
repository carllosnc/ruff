import { AnimatePresence, motion } from "motion/react";
import { snappySpring } from "../../lib/motion";

interface ToastPillProps {
  message: string | null;
}

export function ToastPill({ message }: ToastPillProps) {
  return (
    <AnimatePresence>
      {message && (
        <motion.div
          key="toast-pill"
          role="status"
          aria-live="polite"
          initial={{ opacity: 0, y: 12, scale: 0.94 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 8, scale: 0.96 }}
          transition={snappySpring}
          className="pointer-events-none fixed bottom-20 left-1/2 -translate-x-1/2 z-40 rounded-full bg-sapphire-800/95 border border-sapphire-700/80 px-4 py-1.5 text-xs font-medium text-sapphire-50 shadow-xl backdrop-blur-md"
        >
          {message}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
