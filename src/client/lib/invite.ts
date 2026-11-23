export function getInviteLink(inviteCode: string): string {
  if (typeof window === "undefined") return `/r/${inviteCode}`;
  return `${window.location.origin}/r/${inviteCode}`;
}

/**
 * Extracts an invite code from either a raw code ("ABC12345") or a full URL
 * ("https://example.com/r/ABC12345" or "?invite=ABC12345").
 */
export function extractInviteCode(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return "";

  try {
    const url = new URL(trimmed);
    const match = url.pathname.match(/\/r\/([A-Za-z0-9_-]+)/);
    if (match?.[1]) return match[1].toUpperCase();
    const q = url.searchParams.get("invite");
    if (q) return q.trim().toUpperCase();
  } catch {
    // Not a full URL, check path-like string
    const match = trimmed.match(/\/r\/([A-Za-z0-9_-]+)/);
    if (match?.[1]) return match[1].toUpperCase();
  }

  return trimmed.toUpperCase();
}

export function getInviteCodeFromLocation(): string | null {
  if (typeof window === "undefined") return null;
  const match = window.location.pathname.match(/^\/r\/([A-Za-z0-9_-]+)\/?$/);
  if (match?.[1]) return match[1].toUpperCase();
  const q = new URLSearchParams(window.location.search).get("invite");
  return q ? q.trim().toUpperCase() : null;
}

export function isNotFoundRoute(): boolean {
  if (typeof window === "undefined") return false;
  if (getInviteCodeFromLocation()) return false;
  return window.location.pathname !== "/";
}
