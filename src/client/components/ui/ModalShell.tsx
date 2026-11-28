import { useEffect, type ReactNode } from "react";
import { motion } from "motion/react";
import { fastEase, snappySpring } from "../../lib/motion";

interface ModalShellProps {
  onClose: () => void;
  ariaLabel?: string;
  maxWidthClass?: string;
  className?: string;
  children: ReactNode;
}

export function ModalShell({
  onClose,
  ariaLabel,
  maxWidthClass = "max-w-md",
  className = "p-6",
  children,
}: ModalShellProps) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={fastEase}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 dark:bg-black/65 backdrop-blur-sm p-4"
    >
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label={ariaLabel}
        initial={{ opacity: 0, scale: 0.94, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.94, y: 10, transition: fastEase }}
        transition={snappySpring}
        onClick={(e) => e.stopPropagation()}
        className={`w-full ${maxWidthClass} max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain rounded-2xl border border-zinc-200 dark:border-sapphire-700/80 bg-sapphire-900 shadow-2xl ${className}`}
      >
        {children}
      </motion.div>
    </motion.div>
  );
}
