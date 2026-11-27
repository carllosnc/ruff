import type { MessageEmbed } from "../../shared/types";

const URL_RE = /https?:\/\/[^\s<]+/g;
const MAX_EMBEDS_PER_MESSAGE = 2;
const FETCH_TIMEOUT_MS = 5000;
const MAX_HTML_BYTES = 256 * 1024;
const CACHE_TTL_SECONDS = 3600;

function trimTrailingPunctuation(url: string): string {
  let cleanUrl = url;
  while (/[.,!?;:)\]]$/.test(cleanUrl)) {
    if (cleanUrl.endsWith(")")) {
      const opens = (cleanUrl.match(/\(/g) ?? []).length;
      const closes = (cleanUrl.match(/\)/g) ?? []).length;
      if (closes <= opens) break;
    }
    cleanUrl = cleanUrl.slice(0, -1);
  }
  return cleanUrl;
}

/**
 * Extracts up to `limit` unique http(s) URLs from message text,
 * ignoring URLs inside fenced or inline code blocks.
 */
export function extractUrls(text: string, limit = MAX_EMBEDS_PER_MESSAGE): string[] {
  const stripped = text
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`[^`\n]+`/g, " ");

  const seen = new Set<string>();
  const urls: string[] = [];
  let match: RegExpExecArray | null;
  const regex = new RegExp(URL_RE.source, "g");

  while ((match = regex.exec(stripped)) !== null) {
    const clean = trimTrailingPunctuation(match[0]);
    if (!seen.has(clean)) {
      seen.add(clean);
      urls.push(clean);
      if (urls.length >= limit) break;
    }
  }

  return urls;
}

/**
 * Blocks localhost, private networks, embedded credentials, non-canonical IPs,
 * and non-http(s) URLs to prevent SSRF.
 */
export function isSafePublicUrl(rawUrl: string): URL | null {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return null;
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return null;
  }
  if (parsed.username || parsed.password) {
    return null;
  }

  const host = parsed.hostname.toLowerCase();
  if (
    !host ||
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host === "::" ||
    host === "[::]" ||
    host === "::1" ||
    host === "[::1]"
  ) {
    return null;
  }

  // Reject single-number / hex / octal IPv4 representations (e.g. 2130706433, 0x7f000001)
  if (/^(?:\d+|0x[0-9a-f]+)$/i.test(host)) {
    return null;
  }

  // Block private/reserved IPv4 ranges and non-canonical octets (leading zeros)
  const ipv4Match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const octets = ipv4Match.slice(1);
    if (octets.some((o) => o.length > 1 && o.startsWith("0"))) {
      return null;
    }
    const nums = octets.map(Number);
    if (nums.some((n) => n < 0 || n > 255)) {
      return null;
    }
    const [a, b, c] = nums;
    if (
      a === 0 ||
      a === 10 ||
      (a === 100 && b >= 64 && b <= 127) ||
      a === 127 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 0 && (c === 0 || c === 2)) ||
      (a === 192 && b === 168) ||
      (a === 198 && (b === 18 || b === 19)) ||
      (a === 198 && b === 51 && c === 100) ||
      (a === 203 && b === 0 && c === 113) ||
      a >= 224
    ) {
      return null;
    }
  }

  // Block private/link-local/unspecified/loopback/IPv4-mapped IPv6 prefixes
  const bareHost = host.replace(/^\[|\]$/g, "");
  if (
    bareHost === "::" ||
    bareHost === "::1" ||
    bareHost === "0:0:0:0:0:0:0:0" ||
    bareHost === "0:0:0:0:0:0:0:1" ||
    bareHost.startsWith("fe80:") ||
    bareHost.startsWith("fc") ||
    bareHost.startsWith("fd") ||
    bareHost.startsWith("::ffff:") ||
    bareHost.startsWith("0:0:0:0:0:ffff:")
  ) {
    return null;
  }

  return parsed;
}

function resolveHttpUrl(raw: string | null | undefined, base: string): string | null {
  if (!raw) return null;
  try {
    const resolved = new URL(raw.trim(), base);
    if (resolved.protocol !== "http:" && resolved.protocol !== "https:") {
      return null;
    }
    return resolved.toString();
  } catch {
    return null;
  }
}

function normalizeText(value: string | null | undefined, maxLen: number): string | null {
  if (!value) return null;
  const cleaned = value.replace(/\s+/g, " ").trim();
  if (!cleaned) return null;
  return cleaned.length > maxLen ? `${cleaned.slice(0, maxLen - 1)}…` : cleaned;
}

function isValidHexColor(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  return /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(trimmed) ? trimmed : null;
}

export async function readBoundedHtmlResponse(
  response: Response,
  maxBytes: number
): Promise<Response> {
  if (!response.body) {
    return new Response("", { status: response.status, headers: response.headers });
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    while (totalBytes < maxBytes) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value || value.byteLength === 0) continue;

      const remaining = maxBytes - totalBytes;
      if (value.byteLength > remaining) {
        chunks.push(value.subarray(0, remaining));
        totalBytes += remaining;
        await reader.cancel().catch(() => undefined);
        break;
      }

      chunks.push(value);
      totalBytes += value.byteLength;
    }
  } finally {
    reader.releaseLock();
  }

  const combined = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return new Response(combined, {
    status: response.status,
    headers: response.headers,
  });
}

async function getCachedEmbed(url: string): Promise<MessageEmbed | null | undefined> {
  try {
    const cache = (caches as unknown as { default?: Cache }).default;
    if (!cache) return undefined;
    const cacheKey = new Request(`https://ruff-embed-cache.internal/?url=${encodeURIComponent(url)}`);
    const cached = await cache.match(cacheKey);
    if (!cached) return undefined;
    return (await cached.json()) as MessageEmbed | null;
  } catch {
    return undefined;
  }
}

async function putCachedEmbed(url: string, embed: MessageEmbed | null): Promise<void> {
  try {
    const cache = (caches as unknown as { default?: Cache }).default;
    if (!cache) return;
    const cacheKey = new Request(`https://ruff-embed-cache.internal/?url=${encodeURIComponent(url)}`);
    await cache.put(
      cacheKey,
      new Response(JSON.stringify(embed), {
        headers: {
          "Content-Type": "application/json",
          "Cache-Control": `public, max-age=${CACHE_TTL_SECONDS}`,
        },
      })
    );
  } catch {
    // Ignore cache write errors in local dev or restricted environments
  }
}

function matchIframeEmbed(parsed: URL, originalUrl: string): MessageEmbed | null {
  const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
  const path = parsed.pathname;

  // YouTube (youtube.com, youtu.be, music.youtube.com, m.youtube.com)
  if (
    host === "youtu.be" ||
    host === "youtube.com" ||
    host === "m.youtube.com" ||
    host === "music.youtube.com" ||
    host === "youtube-nocookie.com"
  ) {
    let videoId: string | null = null;
    if (host === "youtu.be") {
      videoId = path.split("/").filter(Boolean)[0] ?? null;
    } else if (path === "/watch") {
      videoId = parsed.searchParams.get("v");
    } else {
      const m = path.match(/^\/(shorts|live|embed)\/([^/?#]+)/);
      if (m) videoId = m[2];
    }

    if (videoId && /^[a-zA-Z0-9_-]{6,20}$/.test(videoId)) {
      const start = parsed.searchParams.get("t") ?? parsed.searchParams.get("start");
      const startSec = start ? parseInt(start, 10) : NaN;
      const qs = Number.isFinite(startSec) && startSec > 0 ? `?start=${startSec}` : "";
      return {
        type: "iframe",
        provider: "youtube",
        url: originalUrl,
        embedUrl: `https://www.youtube.com/embed/${videoId}${qs}`,
        aspectRatio: "16/9",
      };
    }
  }

  // Spotify (open.spotify.com/track|album|playlist|artist|episode|show/:id)
  if (host === "open.spotify.com") {
    const m = path.match(
      /^\/(?:intl-[a-z-]+\/)?(track|album|playlist|artist|episode|show)\/([a-zA-Z0-9]+)/
    );
    if (m) {
      const kind = m[1];
      const id = m[2];
      return {
        type: "iframe",
        provider: "spotify",
        url: originalUrl,
        embedUrl: `https://open.spotify.com/embed/${kind}/${id}`,
        aspectRatio: kind === "track" || kind === "episode" ? "compact" : "tall",
      };
    }
  }

  // Deezer (deezer.com/:lang?/track|album|playlist|artist|episode|show/:id)
  if (host === "deezer.com") {
    const m = path.match(
      /^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?(track|album|playlist|artist|episode|show)\/(\d+)/
    );
    if (m) {
      const kind = m[1];
      const id = m[2];
      return {
        type: "iframe",
        provider: "deezer",
        url: originalUrl,
        embedUrl: `https://widget.deezer.com/widget/dark/${kind}/${id}`,
        aspectRatio: kind === "track" || kind === "episode" ? "compact" : "tall",
      };
    }
  }

  // Twitter / X (twitter.com or x.com/:user/status/:id)
  if (host === "twitter.com" || host === "x.com" || host === "mobile.twitter.com") {
    const m = path.match(/^\/[^/]+\/status\/(\d+)/);
    if (m) {
      const tweetId = m[1];
      return {
        type: "iframe",
        provider: "twitter",
        url: originalUrl,
        embedUrl: `https://platform.twitter.com/embed/Tweet.html?id=${tweetId}&theme=dark`,
        aspectRatio: "tall",
      };
    }
  }

  // Vimeo (vimeo.com/:id or vimeo.com/channels/:ch/:id)
  if (host === "vimeo.com" || host === "player.vimeo.com") {
    const m = path.match(/\/(\d+)(?:$|[/?#])/);
    if (m) {
      return {
        type: "iframe",
        provider: "vimeo",
        url: originalUrl,
        embedUrl: `https://player.vimeo.com/video/${m[1]}`,
        aspectRatio: "16/9",
      };
    }
  }

  // Twitch (clips.twitch.tv/:slug, twitch.tv/:channel/clip/:slug, twitch.tv/videos/:id, twitch.tv/:channel)
  if (host === "clips.twitch.tv") {
    const slug = path.split("/").filter(Boolean)[0];
    if (slug) {
      return {
        type: "iframe",
        provider: "twitch",
        url: originalUrl,
        embedUrl: `https://clips.twitch.tv/embed?clip=${encodeURIComponent(slug)}`,
        aspectRatio: "16/9",
      };
    }
  }
  if (host === "twitch.tv" || host === "m.twitch.tv") {
    const clipMatch = path.match(/^\/[^/]+\/clip\/([^/?#]+)/);
    const videoMatch = path.match(/^\/videos\/(\d+)/);
    const channelMatch = path.match(/^\/([a-zA-Z0-9_]{3,25})\/?$/);
    if (clipMatch) {
      return {
        type: "iframe",
        provider: "twitch",
        url: originalUrl,
        embedUrl: `https://clips.twitch.tv/embed?clip=${encodeURIComponent(clipMatch[1])}`,
        aspectRatio: "16/9",
      };
    }
    if (videoMatch) {
      return {
        type: "iframe",
        provider: "twitch",
        url: originalUrl,
        embedUrl: `https://player.twitch.tv/?video=${videoMatch[1]}&autoplay=false`,
        aspectRatio: "16/9",
      };
    }
    if (
      channelMatch &&
      !["directory", "downloads", "jobs", "turbo", "settings", "login", "signup"].includes(
        channelMatch[1].toLowerCase()
      )
    ) {
      return {
        type: "iframe",
        provider: "twitch",
        url: originalUrl,
        embedUrl: `https://player.twitch.tv/?channel=${encodeURIComponent(channelMatch[1])}&autoplay=false`,
        aspectRatio: "16/9",
      };
    }
  }

  // Loom (loom.com/share/:id or loom.com/embed/:id)
  if (host === "loom.com") {
    const m = path.match(/^\/(?:share|embed)\/([a-zA-Z0-9]+)/);
    if (m) {
      return {
        type: "iframe",
        provider: "loom",
        url: originalUrl,
        embedUrl: `https://www.loom.com/embed/${m[1]}`,
        aspectRatio: "16/9",
      };
    }
  }

  // SoundCloud (soundcloud.com/:user/:track-or-set)
  if (host === "soundcloud.com" || host === "m.soundcloud.com") {
    const parts = path.split("/").filter(Boolean);
    if (
      parts.length >= 2 &&
      !["discover", "stream", "search", "you", "upload", "charts", "pages"].includes(
        parts[0].toLowerCase()
      )
    ) {
      return {
        type: "iframe",
        provider: "soundcloud",
        url: originalUrl,
        embedUrl: `https://w.soundcloud.com/player/?url=${encodeURIComponent(originalUrl)}&color=%234c8bf5&auto_play=false&hide_related=true&show_comments=false&show_user=true&show_reposts=false&show_teaser=false&visual=false`,
        aspectRatio: "compact",
      };
    }
  }

  // Apple Music (music.apple.com/:region/album|playlist|song|music-video/...)
  if (host === "music.apple.com") {
    const m = path.match(/^\/[a-z]{2}\/(album|playlist|song|music-video)\//);
    if (m) {
      const isCompact = m[1] === "song" || parsed.searchParams.has("i");
      return {
        type: "iframe",
        provider: "apple_music",
        url: originalUrl,
        embedUrl: `https://embed.music.apple.com${path}${parsed.search}`,
        aspectRatio: isCompact ? "compact" : "tall",
      };
    }
  }

  // TikTok (tiktok.com/@user/video/:id)
  if (host === "tiktok.com" || host === "m.tiktok.com") {
    const m = path.match(/^\/@[^/]+\/video\/(\d+)/);
    if (m) {
      return {
        type: "iframe",
        provider: "tiktok",
        url: originalUrl,
        embedUrl: `https://www.tiktok.com/embed/v2/${m[1]}`,
        aspectRatio: "tall",
      };
    }
  }

  // Instagram (instagram.com/p/:id, /reel/:id, /tv/:id)
  if (host === "instagram.com") {
    const m = path.match(/^\/(p|reel|tv)\/([a-zA-Z0-9_-]+)/);
    if (m) {
      return {
        type: "iframe",
        provider: "instagram",
        url: originalUrl,
        embedUrl: `https://www.instagram.com/${m[1]}/${m[2]}/embed/`,
        aspectRatio: "tall",
      };
    }
  }

  // Figma (figma.com/file|design|proto|board/:key/...)
  if (host === "figma.com") {
    const m = path.match(/^\/(file|design|proto|board)\/[a-zA-Z0-9]+/);
    if (m) {
      return {
        type: "iframe",
        provider: "figma",
        url: originalUrl,
        embedUrl: `https://www.figma.com/embed?embed_host=ruff&url=${encodeURIComponent(originalUrl)}`,
        aspectRatio: "16/9",
      };
    }
  }

  // CodePen (codepen.io/:user/pen/:id)
  if (host === "codepen.io") {
    const m = path.match(/^\/([^/]+)\/pen\/([a-zA-Z0-9]+)/);
    if (m) {
      return {
        type: "iframe",
        provider: "codepen",
        url: originalUrl,
        embedUrl: `https://codepen.io/${m[1]}/embed/${m[2]}?default-tab=result&theme-id=dark`,
        aspectRatio: "16/9",
      };
    }
  }

  return null;
}

async function fetchSafePublicUrl(
  initialUrl: string,
  maxRedirects = 4
): Promise<{ response: Response; finalUrl: string } | null> {
  let currentUrl = initialUrl;

  for (let hop = 0; hop <= maxRedirects; hop++) {
    if (!isSafePublicUrl(currentUrl)) return null;

    const res = await fetch(currentUrl, {
      method: "GET",
      redirect: "manual",
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; RuffBot/1.0; +https://ruff.chat)",
        Accept: "text/html,application/xhtml+xml,image/*,video/*,audio/*;q=0.8,*/*;q=0.5",
      },
    });

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get("location");
      await res.body?.cancel();
      if (!location) return null;
      try {
        currentUrl = new URL(location, currentUrl).toString();
      } catch {
        return null;
      }
      continue;
    }

    return { response: res, finalUrl: currentUrl };
  }

  return null;
}

export async function unfurlUrl(rawUrl: string): Promise<MessageEmbed | null> {
  const safeUrl = isSafePublicUrl(rawUrl);
  if (!safeUrl) return null;

  const normalizedUrl = safeUrl.toString();

  const iframeEmbed = matchIframeEmbed(safeUrl, normalizedUrl);
  if (iframeEmbed) return iframeEmbed;

  const cached = await getCachedEmbed(normalizedUrl);
  if (cached !== undefined) return cached;

  const fetched = await fetchSafePublicUrl(normalizedUrl).catch(() => null);
  if (!fetched) return null;
  const { response, finalUrl } = fetched;

  if (!response.ok) {
    await response.body?.cancel();
    await putCachedEmbed(normalizedUrl, null);
    return null;
  }

  const finalParsed = isSafePublicUrl(finalUrl);
  if (!finalParsed) {
    await response.body?.cancel();
    return null;
  }

  const contentType = (response.headers.get("content-type") ?? "").toLowerCase();

  if (contentType.startsWith("image/")) {
    await response.body?.cancel();
    const embed: MessageEmbed = {
      type: "image",
      url: finalUrl,
      image: finalUrl,
    };
    await putCachedEmbed(normalizedUrl, embed);
    return embed;
  }

  if (contentType.startsWith("video/")) {
    await response.body?.cancel();
    const embed: MessageEmbed = {
      type: "video",
      url: finalUrl,
    };
    await putCachedEmbed(normalizedUrl, embed);
    return embed;
  }

  if (contentType.startsWith("audio/")) {
    await response.body?.cancel();
    const embed: MessageEmbed = {
      type: "audio",
      url: finalUrl,
    };
    await putCachedEmbed(normalizedUrl, embed);
    return embed;
  }

  if (!contentType.includes("text/html") && !contentType.includes("application/xhtml+xml")) {
    await response.body?.cancel();
    await putCachedEmbed(normalizedUrl, null);
    return null;
  }

  let ogTitle: string | null = null;
  let twitterTitle: string | null = null;
  let htmlTitle = "";
  let ogDesc: string | null = null;
  let twitterDesc: string | null = null;
  let metaDesc: string | null = null;
  let ogSiteName: string | null = null;
  let ogImage: string | null = null;
  let twitterImage: string | null = null;
  let favicon: string | null = null;
  let themeColor: string | null = null;

  const rewriter = new HTMLRewriter()
    .on("meta", {
      element(el) {
        const prop = (el.getAttribute("property") ?? "").toLowerCase();
        const name = (el.getAttribute("name") ?? "").toLowerCase();
        const content = el.getAttribute("content");
        if (!content) return;

        if (prop === "og:title" && !ogTitle) ogTitle = content;
        else if (name === "twitter:title" && !twitterTitle) twitterTitle = content;
        else if (prop === "og:description" && !ogDesc) ogDesc = content;
        else if (name === "twitter:description" && !twitterDesc) twitterDesc = content;
        else if (name === "description" && !metaDesc) metaDesc = content;
        else if (prop === "og:site_name" && !ogSiteName) ogSiteName = content;
        else if ((prop === "og:image" || prop === "og:image:secure_url") && !ogImage) {
          ogImage = content;
        } else if ((name === "twitter:image" || name === "twitter:image:src") && !twitterImage) {
          twitterImage = content;
        } else if (name === "theme-color" && !themeColor) {
          themeColor = content;
        }
      },
    })
    .on("title", {
      text(chunk) {
        if (htmlTitle.length < 300) {
          htmlTitle += chunk.text;
        }
      },
    })
    .on("link[rel]", {
      element(el) {
        const rel = (el.getAttribute("rel") ?? "").toLowerCase();
        if (
          !favicon &&
          (rel === "icon" || rel === "shortcut icon" || rel === "apple-touch-icon")
        ) {
          favicon = el.getAttribute("href");
        }
      },
    });

  try {
    const boundedResponse = await readBoundedHtmlResponse(response, MAX_HTML_BYTES);
    await rewriter.transform(boundedResponse).text();
  } catch {
    return null;
  }

  const title = normalizeText(ogTitle ?? twitterTitle ?? htmlTitle, 200);
  const description = normalizeText(ogDesc ?? twitterDesc ?? metaDesc, 320);
  const image = resolveHttpUrl(ogImage ?? twitterImage, finalUrl);

  if (!title && !image) {
    await putCachedEmbed(normalizedUrl, null);
    return null;
  }

  const siteName =
    normalizeText(ogSiteName, 80) ?? finalParsed.hostname.replace(/^www\./, "");
  const resolvedFavicon =
    resolveHttpUrl(favicon, finalUrl) ?? `${finalParsed.origin}/favicon.ico`;

  const embed: MessageEmbed = {
    type: "link",
    url: finalUrl,
    title,
    description,
    siteName,
    image,
    favicon: resolvedFavicon,
    themeColor: isValidHexColor(themeColor),
  };

  await putCachedEmbed(normalizedUrl, embed);
  return embed;
}

export async function unfurlMessageUrls(content: string): Promise<MessageEmbed[]> {
  const urls = extractUrls(content, MAX_EMBEDS_PER_MESSAGE);
  if (urls.length === 0) return [];

  const settled = await Promise.allSettled(urls.map((u) => unfurlUrl(u)));
  const embeds: MessageEmbed[] = [];
  for (const res of settled) {
    if (res.status === "fulfilled" && res.value) {
      embeds.push(res.value);
    }
  }
  return embeds;
}
