"use client";

export type Ratio = "4:5" | "1:1";
export type PixelArea = { x: number; y: number; width: number; height: number };

export const RATIOS: Record<Ratio, { aspect: number; width: number; height: number }> = {
  "4:5": { aspect: 4 / 5, width: 1080, height: 1350 },
  "1:1": { aspect: 1, width: 1080, height: 1080 },
};

export function ratioOf(width: number | null, height: number | null): Ratio | null {
  if (!width || !height) return null;
  const r = Math.round((height / width) * 100) / 100;
  if (r === 1.25) return "4:5";
  if (r === 1) return "1:1";
  return null;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("That file could not be opened as an image."));
    img.src = src;
  });
}

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Could not encode the image."))), type, quality),
  );
}

const MAX_BYTES = 300 * 1024;

/**
 * WebP at about 300 KB or less. Browsers that cannot encode WebP (Safari)
 * send a high-quality JPEG to the staff-only converter instead.
 */
async function toWebp(canvas: HTMLCanvasElement): Promise<Blob> {
  let last: Blob | null = null;
  for (const quality of [0.86, 0.8, 0.72, 0.64, 0.56]) {
    const blob = await canvasToBlob(canvas, "image/webp", quality);
    if (blob.type !== "image/webp") {
      last = null;
      break;
    }
    last = blob;
    if (blob.size <= MAX_BYTES) return blob;
  }
  if (last) return last;

  const jpeg = await canvasToBlob(canvas, "image/jpeg", 0.92);
  const res = await fetch(`/api/studio/images/webp?width=${canvas.width}`, { method: "POST", body: jpeg });
  if (!res.ok) throw new Error("The image could not be converted to WebP.");
  return new Blob([await res.arrayBuffer()], { type: "image/webp" });
}

/** Crops, resizes to 1080 px wide plus a 360 px thumbnail, and encodes WebP. */
export async function cropToWebp(
  objectUrl: string,
  area: PixelArea,
  ratio: Ratio,
): Promise<{ full: Blob; thumb: Blob; width: number; height: number }> {
  const img = await loadImage(objectUrl);
  const { width, height } = RATIOS[ratio];

  const full = document.createElement("canvas");
  full.width = width;
  full.height = height;
  const ctx = full.getContext("2d");
  if (!ctx) throw new Error("This browser cannot process images.");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, area.x, area.y, area.width, area.height, 0, 0, width, height);

  const thumb = document.createElement("canvas");
  thumb.width = 360;
  thumb.height = Math.round((360 * height) / width);
  const tctx = thumb.getContext("2d");
  if (!tctx) throw new Error("This browser cannot process images.");
  tctx.imageSmoothingQuality = "high";
  tctx.drawImage(full, 0, 0, thumb.width, thumb.height);

  return { full: await toWebp(full), thumb: await toWebp(thumb), width, height };
}

/** Reads a video's size and length before upload. */
export function readVideoMetadata(file: File): Promise<{ width: number; height: number; duration: number }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    video.preload = "metadata";
    video.muted = true;
    video.onloadedmetadata = () => {
      const result = { width: video.videoWidth, height: video.videoHeight, duration: video.duration };
      URL.revokeObjectURL(url);
      resolve(result);
    };
    video.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("That file could not be read as a video."));
    };
    video.src = url;
  });
}
