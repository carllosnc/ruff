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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-[2px] p-4"
    >
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label={ariaLabel}
        initial={{ opacity: 0, scale: 0.94, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 8 }}
        transition={snappySpring}
        onClick={(e) => e.stopPropagation()}
        className={`w-full ${maxWidthClass} rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl ${className}`}
      >
        {children}
      </motion.div>
    </motion.div>
  );
}
