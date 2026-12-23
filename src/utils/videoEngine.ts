import type { NetworkProfileState, ResolvedVideoQuality } from '../types/nexora';

const VIDEO_CACHE_NAME = 'nexora-video-cache-v1';
const CACHE_META_STORAGE_KEY = 'nexora_video_cache_metrics_v1';
const MAX_OBJECT_URLS = 16;
const MAX_CACHE_ENTRIES_NORMAL = 24;
const MAX_CACHE_ENTRIES_SAVER = 12;
const MAX_CACHEABLE_BYTES_NORMAL = 6 * 1024 * 1024;
const MAX_CACHEABLE_BYTES_SAVER = 2.5 * 1024 * 1024;

interface CacheStatsStore {
  bytesSaved: number;
  cacheHits: number;
}

const objectUrlRegistry = new Map<string, string>();
const inFlightCacheRequests = new Map<string, Promise<void>>();
const prefetchedUrls = new Set<string>();

function readStatsStore(): CacheStatsStore {
  try {
    const raw = localStorage.getItem(CACHE_META_STORAGE_KEY);
    if (!raw) return { bytesSaved: 0, cacheHits: 0 };
    const parsed = JSON.parse(raw) as Partial<CacheStatsStore>;
    return {
      bytesSaved: Number(parsed.bytesSaved) || 0,
      cacheHits: Number(parsed.cacheHits) || 0,
    };
  } catch {
    return { bytesSaved: 0, cacheHits: 0 };
  }
}

function writeStatsStore(stats: CacheStatsStore): void {
  try {
    localStorage.setItem(CACHE_META_STORAGE_KEY, JSON.stringify(stats));
  } catch {
    // Ignore storage quota errors
  }
}

export function recordCacheHit(bytesEstimate: number): void {
  const prev = readStatsStore();
  writeStatsStore({
    bytesSaved: prev.bytesSaved + Math.max(0, bytesEstimate),
    cacheHits: prev.cacheHits + 1,
  });
}

export function buildAdaptiveMediaUrl(
  rawUrl: string | undefined,
  quality: ResolvedVideoQuality,
  opts?: { poster?: boolean }
): string | undefined {
  if (!rawUrl) return undefined;
  if (
    rawUrl.startsWith('blob:') ||
    rawUrl.startsWith('data:') ||
    !rawUrl.startsWith('/api/media/')
  ) {
    return rawUrl;
  }
  const base = rawUrl.split('?')[0];
  if (opts?.poster) {
    return `${base}?poster=1`;
  }
  return `${base}?quality=${quality}`;
}

function touchObjectUrl(cacheKey: string, blob: Blob): string {
  const existing = objectUrlRegistry.get(cacheKey);
  if (existing) {
    objectUrlRegistry.delete(cacheKey);
    objectUrlRegistry.set(cacheKey, existing);
    return existing;
  }
  if (objectUrlRegistry.size >= MAX_OBJECT_URLS) {
    const oldestKey = objectUrlRegistry.keys().next().value;
    if (oldestKey) {
      const oldestUrl = objectUrlRegistry.get(oldestKey);
      objectUrlRegistry.delete(oldestKey);
      if (oldestUrl) {
        try {
          URL.revokeObjectURL(oldestUrl);
        } catch {
          // Ignore revoke failure
        }
      }
    }
  }
  const url = URL.createObjectURL(blob);
  objectUrlRegistry.set(cacheKey, url);
  return url;
}

export async function getCachedMediaObjectUrl(
  targetUrl: string | undefined
): Promise<string | null> {
  if (!targetUrl || !targetUrl.startsWith('/api/media/')) return null;
  const inMem = objectUrlRegistry.get(targetUrl);
  if (inMem) {
    recordCacheHit(350_000);
    return inMem;
  }
  if (typeof window === 'undefined' || !('caches' in window)) return null;
  try {
    const cache = await window.caches.open(VIDEO_CACHE_NAME);
    const match = await cache.match(targetUrl);
    if (!match) return null;
    const blob = await match.blob();
    if (!blob || blob.size === 0) return null;
    recordCacheHit(blob.size);
    return touchObjectUrl(targetUrl, blob);
  } catch {
    return null;
  }
}

async function trimVideoCacheLru(cache: Cache, maxEntries: number): Promise<void> {
  try {
    const keys = await cache.keys();
    if (keys.length <= maxEntries) return;
    const removeCount = keys.length - maxEntries;
    for (let i = 0; i < removeCount; i++) {
      await cache.delete(keys[i]);
    }
  } catch {
    // Ignore cache trim errors
  }
}

export async function cacheFullMediaInBackground(
  targetUrl: string,
  options: {
    smartCacheEnabled: boolean;
    dataSaver: boolean;
    signal?: AbortSignal;
  }
): Promise<void> {
  if (
    !options.smartCacheEnabled ||
    !targetUrl.startsWith('/api/media/') ||
    typeof window === 'undefined' ||
    !('caches' in window)
  ) {
    return;
  }

  if (inFlightCacheRequests.has(targetUrl)) {
    return inFlightCacheRequests.get(targetUrl);
  }

  const job = (async () => {
    try {
      const cache = await window.caches.open(VIDEO_CACHE_NAME);
      const existing = await cache.match(targetUrl);
      if (existing) return;

      const res = await fetch(targetUrl, {
        signal: options.signal,
        credentials: 'same-origin',
      });
      if (!res.ok || res.status === 206) return;

      const contentLen = Number(res.headers.get('content-length') ?? 0);
      const cap = options.dataSaver ? MAX_CACHEABLE_BYTES_SAVER : MAX_CACHEABLE_BYTES_NORMAL;
      if (contentLen > cap) return;

      const blob = await res.blob();
      if (blob.size === 0 || blob.size > cap) return;

      await cache.put(
        targetUrl,
        new Response(blob, {
          status: 200,
          headers: {
            'Content-Type': blob.type || 'video/mp4',
            'Content-Length': String(blob.size),
          },
        })
      );
      await trimVideoCacheLru(
        cache,
        options.dataSaver ? MAX_CACHE_ENTRIES_SAVER : MAX_CACHE_ENTRIES_NORMAL
      );
    } catch {
      // Aborted on fast swipe or network error — ignore cleanly
    } finally {
      inFlightCacheRequests.delete(targetUrl);
    }
  })();

  inFlightCacheRequests.set(targetUrl, job);
  return job;
}

export async function preloadNextSlideMedia(params: {
  videoUrl?: string;
  imageUrl?: string;
  quality: ResolvedVideoQuality;
  depth: NetworkProfileState['preloadDepth'];
  smartCacheEnabled: boolean;
  dataSaver: boolean;
  signal: AbortSignal;
}): Promise<void> {
  const { videoUrl, imageUrl, quality, depth, smartCacheEnabled, dataSaver, signal } = params;
  if (depth === 'none' || signal.aborted) return;

  // Always warm lightweight poster/image when allowed
  if (imageUrl && !imageUrl.startsWith('data:') && !prefetchedUrls.has(imageUrl)) {
    try {
      await fetch(
        buildAdaptiveMediaUrl(imageUrl, quality) || imageUrl,
        { signal, credentials: 'same-origin' }
      );
      prefetchedUrls.add(imageUrl);
    } catch {
      if (signal.aborted) return;
    }
  }

  if (!videoUrl || depth === 'poster_only' || signal.aborted) {
    // Optionally warm tiny JPEG poster thumbnail for uploaded video
    if (videoUrl?.startsWith('/api/media/') && depth === 'poster_only') {
      const posterUrl = buildAdaptiveMediaUrl(videoUrl, quality, { poster: true });
      if (posterUrl && !prefetchedUrls.has(posterUrl)) {
        try {
          await fetch(posterUrl, { signal, credentials: 'same-origin' });
          prefetchedUrls.add(posterUrl);
        } catch {
          // Ignore
        }
      }
    }
    return;
  }

  const adaptedVideoUrl = buildAdaptiveMediaUrl(videoUrl, quality);
  if (!adaptedVideoUrl) return;

  if (depth === 'full_prefetch') {
    await cacheFullMediaInBackground(adaptedVideoUrl, {
      smartCacheEnabled,
      dataSaver,
      signal,
    });
    return;
  }

  // depth === 'initial_chunk': fetch only first 256 KB (moov atom + first ~3s frames)
  if (
    adaptedVideoUrl.startsWith('/api/media/') &&
    !prefetchedUrls.has(adaptedVideoUrl)
  ) {
    try {
      const res = await fetch(adaptedVideoUrl, {
        headers: { Range: 'bytes=0-262143' },
        signal,
        credentials: 'same-origin',
      });
      if (res.ok || res.status === 206) {
        await res.arrayBuffer();
        prefetchedUrls.add(adaptedVideoUrl);
      }
    } catch {
      // Aborted on swipe or offline
    }
  }
}

export interface VideoCacheMetrics {
  cachedEntries: number;
  cacheSizeBytes: number;
  bytesSavedEstimate: number;
  cacheHits: number;
}

export async function getVideoCacheMetrics(): Promise<VideoCacheMetrics> {
  const stats = readStatsStore();
  if (typeof window === 'undefined' || !('caches' in window)) {
    return {
      cachedEntries: 0,
      cacheSizeBytes: 0,
      bytesSavedEstimate: stats.bytesSaved,
      cacheHits: stats.cacheHits,
    };
  }
  try {
    const cache = await window.caches.open(VIDEO_CACHE_NAME);
    const keys = await cache.keys();
    let totalBytes = 0;
    for (const req of keys) {
      const resp = await cache.match(req);
      if (resp) {
        const len = Number(resp.headers.get('Content-Length') || 0);
        if (len > 0) {
          totalBytes += len;
        } else {
          const buf = await resp.clone().arrayBuffer();
          totalBytes += buf.byteLength;
        }
      }
    }
    return {
      cachedEntries: keys.length,
      cacheSizeBytes: totalBytes,
      bytesSavedEstimate: stats.bytesSaved,
      cacheHits: stats.cacheHits,
    };
  } catch {
    return {
      cachedEntries: 0,
      cacheSizeBytes: 0,
      bytesSavedEstimate: stats.bytesSaved,
      cacheHits: stats.cacheHits,
    };
  }
}

export async function clearSmartVideoCache(): Promise<void> {
  for (const objUrl of objectUrlRegistry.values()) {
    try {
      URL.revokeObjectURL(objUrl);
    } catch {
      // Ignore
    }
  }
  objectUrlRegistry.clear();
  prefetchedUrls.clear();
  writeStatsStore({ bytesSaved: 0, cacheHits: 0 });
  if (typeof window !== 'undefined' && 'caches' in window) {
    try {
      await window.caches.delete(VIDEO_CACHE_NAME);
    } catch {
      // Ignore
    }
  }
}
