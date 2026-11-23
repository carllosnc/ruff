const MAX_DIMENSION = 1280;
const MAX_DATA_URL_CHARS = 420_000;

export async function compressClipboardImage(file: File): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Failed to decode pasted image"));
      el.src = objectUrl;
    });

    let { naturalWidth: width, naturalHeight: height } = img;
    if (width > MAX_DIMENSION || height > MAX_DIMENSION) {
      const scale = Math.min(MAX_DIMENSION / width, MAX_DIMENSION / height);
      width = Math.max(1, Math.round(width * scale));
      height = Math.max(1, Math.round(height * scale));
    }

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Canvas 2D context unavailable");
    }
    ctx.drawImage(img, 0, 0, width, height);

    const qualities = [0.82, 0.65, 0.45];
    for (const q of qualities) {
      const webp = canvas.toDataURL("image/webp", q);
      if (webp.startsWith("data:image/webp") && webp.length <= MAX_DATA_URL_CHARS) {
        return webp;
      }
      const jpeg = canvas.toDataURL("image/jpeg", q);
      if (jpeg.length <= MAX_DATA_URL_CHARS) {
        return jpeg;
      }
    }

    // Fallback: downscale once more if still too large
    canvas.width = Math.max(1, Math.round(width * 0.6));
    canvas.height = Math.max(1, Math.round(height * 0.6));
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const small = canvas.toDataURL("image/jpeg", 0.6);
    if (small.length > MAX_DATA_URL_CHARS) {
      throw new Error("Pasted image is too large");
    }
    return small;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
