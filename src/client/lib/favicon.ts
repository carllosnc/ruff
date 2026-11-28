const SVG_FAVICON_URL = "/favicon.svg";
const LIGHT_FAVICON_URL = "/favicon-light.png";
const DARK_FAVICON_URL = "/favicon-dark.png";

type FaviconScheme = "light" | "dark";

const cachedBaseImages: Partial<Record<FaviconScheme, HTMLImageElement>> = {};
const loadingImagePromises: Partial<Record<FaviconScheme, Promise<HTMLImageElement | null>>> = {};
let latestHasUnread = false;
let schemeListenerBound = false;

function getFaviconScheme(): FaviconScheme {
  if (typeof window === "undefined") return "dark";
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function getBasePngUrl(scheme: FaviconScheme): string {
  return scheme === "dark" ? DARK_FAVICON_URL : LIGHT_FAVICON_URL;
}

function loadBaseFavicon(scheme: FaviconScheme): Promise<HTMLImageElement | null> {
  const cached = cachedBaseImages[scheme];
  if (cached) return Promise.resolve(cached);
  const inFlight = loadingImagePromises[scheme];
  if (inFlight) return inFlight;

  const promise = new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      cachedBaseImages[scheme] = img;
      resolve(img);
    };
    img.onerror = () => {
      delete loadingImagePromises[scheme];
      resolve(null);
    };
    img.src = getBasePngUrl(scheme);
  });

  loadingImagePromises[scheme] = promise;
  return promise;
}

function getFaviconLink(): HTMLLinkElement | null {
  if (typeof document === "undefined") return null;
  let link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
  if (!link) {
    link = document.createElement("link");
    link.rel = "icon";
    document.head.appendChild(link);
  }
  return link;
}

function drawBadgeFavicon(baseImg: HTMLImageElement | null, scheme: FaviconScheme): string {
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return getBasePngUrl(scheme);

  ctx.clearRect(0, 0, size, size);
  if (baseImg) {
    ctx.drawImage(baseImg, 0, 0, size, size);
  } else {
    ctx.fillStyle = scheme === "dark" ? "#fafafa" : "#09090b";
    ctx.beginPath();
    ctx.roundRect(4, 4, size - 8, size - 8, 14);
    ctx.fill();
  }

  const cx = 45;
  const cy = 19;

  // Contrast ring around the badge
  ctx.beginPath();
  ctx.arc(cx, cy, 18, 0, Math.PI * 2);
  ctx.fillStyle = scheme === "dark" ? "#09090b" : "#ffffff";
  ctx.fill();

  // Solid red notification dot
  ctx.beginPath();
  ctx.arc(cx, cy, 14.5, 0, Math.PI * 2);
  ctx.fillStyle = "#ef4444";
  ctx.fill();

  return canvas.toDataURL("image/png");
}

function renderUnreadBadge(): void {
  const scheme = getFaviconScheme();
  void loadBaseFavicon(scheme).then((img) => {
    if (!latestHasUnread) return;
    const targetLink = getFaviconLink();
    if (!targetLink) return;
    targetLink.type = "image/png";
    targetLink.href = drawBadgeFavicon(img, scheme);
  });
}

function ensureSchemeListener(): void {
  if (schemeListenerBound || typeof window === "undefined") return;
  schemeListenerBound = true;
  const mql = window.matchMedia("(prefers-color-scheme: dark)");
  mql.addEventListener("change", () => {
    if (latestHasUnread) {
      renderUnreadBadge();
    }
  });
}

export function setUnreadFavicon(unreadCount: number): void {
  if (typeof document === "undefined") return;
  ensureSchemeListener();

  const hasUnread = unreadCount > 0;
  latestHasUnread = hasUnread;

  const link = getFaviconLink();
  if (!link) return;

  if (!hasUnread) {
    if (link.getAttribute("href") !== SVG_FAVICON_URL) {
      link.type = "image/svg+xml";
      link.href = SVG_FAVICON_URL;
    }
    return;
  }

  renderUnreadBadge();
}
