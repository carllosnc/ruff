/**
 * Resolves a user's avatar URL, falling back to a deterministic DiceBear
 * "bottts-neutral" SVG avatar when no custom avatar URL is set.
 */
const DICEBEAR_BASE = "https://api.dicebear.com/10.x/bottts-neutral/svg";

export function getAvatarUrl(
  avatarUrl: string | null | undefined,
  seed: string
): string {
  const custom = avatarUrl?.trim();
  if (custom) return custom;

  const normalizedSeed = seed.trim().toLowerCase() || "ruff-user";
  return `${DICEBEAR_BASE}?seed=${encodeURIComponent(normalizedSeed)}`;
}
