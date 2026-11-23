import { motion } from "motion/react";
import { UserMinus, UserPlus } from "@phosphor-icons/react";

interface SystemMessageProps {
  content: string;
  createdAt: number;
  variant?: "join" | "leave" | "removed";
}

export function SystemMessage({
  content,
  createdAt,
  variant = "join",
}: SystemMessageProps) {
  const timeStr = new Date(createdAt).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

  const Icon = variant === "join" ? UserPlus : UserMinus;
  const iconClass =
    variant === "removed"
      ? "text-rose-400 shrink-0"
      : variant === "leave"
        ? "text-sapphire-300 shrink-0"
        : "text-emerald-400 shrink-0";

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
      className="my-2.5 flex justify-center select-none"
    >
      <span className="inline-flex items-center gap-1.5 rounded-full bg-sapphire-800/70 px-3 py-1 text-xs font-medium text-sapphire-200">
        <Icon size={13} weight="bold" className={iconClass} />
        <span>{content}</span>
        <span className="text-[11px] font-mono tabular-nums text-sapphire-300">
          · {timeStr}
        </span>
      </span>
    </motion.div>
  );
}
