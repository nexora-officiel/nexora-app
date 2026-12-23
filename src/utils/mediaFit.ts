/**
 * Nexora enforces TikTok-style vertical 9:16 / 3:4 full-bleed framing everywhere.
 * Published photos and videos always use `object-fit: cover; object-position: center`
 * (no letterbox bars, no `object-fit: contain`).
 */
export function shouldUseContainFit(_width?: number, _height?: number): boolean {
  return false;
}

export function getMediaFitMode(_width?: number, _height?: number): 'cover' | 'contain' {
  return 'cover';
}

export interface VerticalCropState {
  panX: number; // -1 (left) .. 0 (center) .. +1 (right)
  panY: number; // -1 (top)  .. 0 (center) .. +1 (bottom)
  zoom: number; // 1 .. 3
}

export const DEFAULT_VERTICAL_CROP: VerticalCropState = {
  panX: 0,
  panY: 0,
  zoom: 1,
};

export function clampVerticalCrop(crop: VerticalCropState): VerticalCropState {
  return {
    panX: Math.max(-1, Math.min(1, Number.isFinite(crop.panX) ? crop.panX : 0)),
    panY: Math.max(-1, Math.min(1, Number.isFinite(crop.panY) ? crop.panY : 0)),
    zoom: Math.max(1, Math.min(3, Number.isFinite(crop.zoom) ? crop.zoom : 1)),
  };
}

/**
 * Returns CSS styles matching `renderVertical916ImageBlob` pixel-for-pixel.
 */
export function getVerticalCropStyle(crop: VerticalCropState): {
  objectPosition: string;
  transform?: string;
  transformOrigin: string;
} {
  const c = clampVerticalCrop(crop);
  const posX = (50 + c.panX * 50).toFixed(2);
  const posY = (50 + c.panY * 50).toFixed(2);
  const origin = `${posX}% ${posY}%`;
  return {
    objectPosition: origin,
    transform: c.zoom > 1.001 ? `scale(${c.zoom.toFixed(3)})` : undefined,
    transformOrigin: origin,
  };
}

/**
 * Crops any image (horizontal, square, or vertical) into a crisp vertical 9:16 JPEG Blob
 * using the exact user pan/zoom state, with zero black borders or distortion.
 */
export async function renderVertical916ImageBlob(
  imageSrc: string,
  crop: VerticalCropState = DEFAULT_VERTICAL_CROP,
  options?: { width?: number; height?: number; quality?: number }
): Promise<{ blob: Blob; width: number; height: number } | null> {
  if (typeof document === 'undefined' || !imageSrc) return null;
  const outW = options?.width ?? 720;
  const outH = options?.height ?? 1280;
  const quality = options?.quality ?? 0.9;
  const c = clampVerticalCrop(crop);

  const img = await new Promise<HTMLImageElement | null>((resolve) => {
    const el = new Image();
    el.crossOrigin = 'anonymous';
    el.onload = () => resolve(el);
    el.onerror = () => resolve(null);
    el.src = imageSrc;
  });
  if (!img || img.naturalWidth <= 0 || img.naturalHeight <= 0) return null;

  const imgW = img.naturalWidth;
  const imgH = img.naturalHeight;
  const targetRatio = outW / outH;
  const srcRatio = imgW / imgH;

  let baseSw = imgW;
  let baseSh = imgH;
  if (srcRatio > targetRatio) {
    baseSw = imgH * targetRatio;
  } else {
    baseSh = imgW / targetRatio;
  }

  const sw = Math.max(1, baseSw / c.zoom);
  const sh = Math.max(1, baseSh / c.zoom);
  const posX = (50 + c.panX * 50) / 100;
  const posY = (50 + c.panY * 50) / 100;
  const sx = Math.max(0, Math.min(imgW - sw, (imgW - sw) * posX));
  const sy = Math.max(0, Math.min(imgH - sh, (imgH - sh) * posY));

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, outW, outH);

  const blob = await new Promise<Blob | null>((resolve) => {
    try {
      canvas.toBlob((b) => resolve(b), 'image/jpeg', quality);
    } catch {
      resolve(null);
    }
  });
  if (!blob) return null;
  return { blob, width: outW, height: outH };
}
