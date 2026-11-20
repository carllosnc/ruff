import { useEffect, useState } from "react";
import { getAvatarUrl } from "../../lib/avatar";

interface AvatarProps {
  name: string;
  src?: string | null;
  seed?: string;
  size?: "sm" | "md" | "lg";
  variant?: "own" | "guest" | "accent" | "neutral";
  rounded?: "lg" | "full";
  online?: boolean;
  title?: string;
}

const SIZE_CLASSES = {
  sm: "h-7 w-7 text-xs font-semibold",
  md: "h-8 w-8 text-xs font-bold",
  lg: "h-9 w-9 text-sm font-bold",
} as const;

const VARIANT_CLASSES = {
  own: "bg-indigo-500/20 border border-indigo-400/35 text-indigo-200",
  guest: "bg-slate-800/90 border border-slate-700/80 text-slate-200",
  accent: "bg-indigo-600/25 border border-indigo-400/40 text-indigo-100",
  neutral: "bg-slate-800 border border-slate-700/70 text-slate-200",
} as const;

export function Avatar({
  name,
  src,
  seed,
  size = "md",
  variant = "neutral",
  rounded = "full",
  online,
  title,
}: AvatarProps) {
  const resolvedUrl = getAvatarUrl(src, seed ?? name);
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [resolvedUrl]);

  const initial = (name.trim()[0] ?? "?").toUpperCase();
  const radiusClass = rounded === "full" ? "rounded-full" : "rounded-lg";

  const avatarEl = (
    <div
      title={title ?? name}
      className={`${SIZE_CLASSES[size]} ${VARIANT_CLASSES[variant]} ${radiusClass} relative overflow-hidden flex items-center justify-center shrink-0 select-none`}
    >
      {!imgError ? (
        <img
          src={resolvedUrl}
          alt={name}
          loading="lazy"
          decoding="async"
          crossOrigin="anonymous"
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="h-full w-full object-cover"
        />
      ) : (
        <span>{initial}</span>
      )}
    </div>
  );

  if (online === undefined) return avatarEl;

  return (
    <div className="relative shrink-0">
      {avatarEl}
      <span
        className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-slate-900 transition-colors ${
          online ? "bg-emerald-400" : "bg-slate-600"
        }`}
      />
    </div>
  );
}
