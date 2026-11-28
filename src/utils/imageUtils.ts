/**
 * Client-side canvas helpers to normalize uploaded files, local asset URLs,
 * and webcam video frames into compact JPEG base64 data URLs.
 */

export async function fileToDataUrl(file: File, maxDim = 960): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    return await imageUrlToDataUrl(objectUrl, maxDim);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function imageUrlToDataUrl(
  url: string,
  maxDim = 640,
  options?: { blurPx?: number; brightness?: number; zoom?: number }
): Promise<string> {
  if (url.startsWith("data:image/") && !options?.blurPx && !options?.brightness && !options?.zoom) {
    return url;
  }

  const img = await loadImage(url);
  const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || img.width, img.naturalHeight || img.height));
  const width = Math.max(1, Math.round((img.naturalWidth || img.width) * scale));
  const height = Math.max(1, Math.round((img.naturalHeight || img.height) * scale));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Unable to initialize 2D canvas context.");
  }

  const filters: string[] = [];
  if (options?.blurPx) {
    filters.push(`blur(${options.blurPx}px)`);
  }
  if (options?.brightness !== undefined) {
    filters.push(`brightness(${options.brightness})`);
  }
  if (filters.length > 0) {
    ctx.filter = filters.join(" ");
  }

  const zoom = options?.zoom ?? 1;
  if (zoom > 1) {
    const sw = (img.naturalWidth || img.width) / zoom;
    const sh = (img.naturalHeight || img.height) / zoom;
    const sx = ((img.naturalWidth || img.width) - sw) / 2;
    const sy = ((img.naturalHeight || img.height) - sh) / 2;
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, width, height);
  } else {
    ctx.drawImage(img, 0, 0, width, height);
  }

  return canvas.toDataURL("image/jpeg", 0.88);
}

export function captureVideoFrame(video: HTMLVideoElement, maxDim = 960): string {
  const vw = video.videoWidth || 640;
  const vh = video.videoHeight || 480;
  const scale = Math.min(1, maxDim / Math.max(vw, vh));
  const width = Math.max(1, Math.round(vw * scale));
  const height = Math.max(1, Math.round(vh * scale));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Unable to capture video frame.");
  }
  ctx.drawImage(video, 0, 0, width, height);
  return canvas.toDataURL("image/jpeg", 0.9);
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load image: ${src}`));
    img.src = src;
  });
}

export function formatTimestamp(date: Date, lang: "ku" | "en"): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  const yyyy = date.getFullYear();
  const mm = pad(date.getMonth() + 1);
  const dd = pad(date.getDate());
  const hh = pad(date.getHours());
  const min = pad(date.getMinutes());
  const ss = pad(date.getSeconds());
  return lang === "ku"
    ? `${yyyy}-${mm}-${dd} · ${hh}:${min}:${ss}`
    : `${yyyy}-${mm}-${dd} ${hh}:${min}:${ss}`;
}
