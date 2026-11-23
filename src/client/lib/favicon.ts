const BASE_FAVICON_URL = "/favicon.png";

let cachedBaseImage: HTMLImageElement | null = null;
let loadingImagePromise: Promise<HTMLImageElement | null> | null = null;
let latestHasUnread = false;

function loadBaseFavicon(): Promise<HTMLImageElement | null> {
  if (cachedBaseImage) return Promise.resolve(cachedBaseImage);
  if (loadingImagePromise) return loadingImagePromise;

  loadingImagePromise = new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      cachedBaseImage = img;
      resolve(img);
    };
    img.onerror = () => {
      loadingImagePromise = null;
      resolve(null);
    };
    img.src = BASE_FAVICON_URL;
  });

  return loadingImagePromise;
}

function getFaviconLink(): HTMLLinkElement | null {
  if (typeof document === "undefined") return null;
  let link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
  if (!link) {
    link = document.createElement("link");
    link.rel = "icon";
    link.type = "image/png";
    document.head.appendChild(link);
  }
  return link;
}

function drawBadgeFavicon(baseImg: HTMLImageElement | null): string {
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return BASE_FAVICON_URL;

  ctx.clearRect(0, 0, size, size);
  if (baseImg) {
    ctx.drawImage(baseImg, 0, 0, size, size);
  } else {
    ctx.fillStyle = "#1d4ed8";
    ctx.beginPath();
    ctx.roundRect(4, 4, size - 8, size - 8, 14);
    ctx.fill();
  }

  const cx = 45;
  const cy = 19;

  // Contrast ring around the badge
  ctx.beginPath();
  ctx.arc(cx, cy, 18, 0, Math.PI * 2);
  ctx.fillStyle = "#ffffff";
  ctx.fill();

  // Solid red notification dot
  ctx.beginPath();
  ctx.arc(cx, cy, 14.5, 0, Math.PI * 2);
  ctx.fillStyle = "#ef4444";
  ctx.fill();

  return canvas.toDataURL("image/png");
}

export function setUnreadFavicon(unreadCount: number): void {
  if (typeof document === "undefined") return;
  const hasUnread = unreadCount > 0;
  latestHasUnread = hasUnread;

  const link = getFaviconLink();
  if (!link) return;

  if (!hasUnread) {
    if (link.getAttribute("href") !== BASE_FAVICON_URL) {
      link.href = BASE_FAVICON_URL;
    }
    return;
  }

  void loadBaseFavicon().then((img) => {
    if (!latestHasUnread) return;
    const targetLink = getFaviconLink();
    if (!targetLink) return;
    targetLink.href = drawBadgeFavicon(img);
  });
}
