import type { NetworkProfileState, ResolvedVideoQuality } from '../types/nexora';

const VIDEO_CACHE_NAME = 'nexora-video-cache-v2';
const IMAGE_CACHE_NAME = 'nexora-image-cache-v2';
const CACHE_META_STORAGE_KEY = 'nexora_video_cache_metrics_v2';
const MAX_OBJECT_URLS = 16;
const MAX_CACHE_ENTRIES_NORMAL = 28;
const MAX_CACHE_ENTRIES_SAVER = 14;
const MAX_CACHEABLE_BYTES_NORMAL = 6 * 1024 * 1024;
const MAX_CACHEABLE_BYTES_SAVER = 1.5 * 1024 * 1024;

export const VIDEO_QUALITY_OPTIONS: ReadonlyArray<{
  id: ResolvedVideoQuality;
  label: string;
  shortLabel: string;
  approxMbPerMin: string;
}> = [
  { id: '144p', label: '144p (Ultra éco)', shortLabel: '144p', approxMbPerMin: '~0,7 Mo/min' },
  { id: '240p', label: '240p (Éco)', shortLabel: '240p', approxMbPerMin: '~1,3 Mo/min' },
  { id: '360p', label: '360p (Légère)', shortLabel: '360p', approxMbPerMin: '~2,4 Mo/min' },
  { id: '480p', label: '480p (Moyenne)', shortLabel: '480p', approxMbPerMin: '~4,2 Mo/min' },
  { id: '720p', label: '720p (HD)', shortLabel: '720p', approxMbPerMin: '~8,7 Mo/min' },
  { id: '1080p', label: '1080p (Full HD)', shortLabel: '1080p', approxMbPerMin: '~16,8 Mo/min' },
];

export function formatQualityLabel(q: ResolvedVideoQuality): string {
  switch (q) {
    case '144p':
      return '144p';
    case '240p':
      return '240p';
    case '360p':
      return '360p';
    case '480p':
      return '480p';
    case '720p':
      return '720p';
    case '1080p':
      return '1080p';
    default:
      return '480p';
  }
}

interface CacheStatsStore {
  bytesSaved: number;
  bytesDownloaded: number;
  cacheHits: number;
}

const objectUrlRegistry = new Map<string, string>();
const inFlightCacheRequests = new Map<string, Promise<void>>();
const inFlightImageRequests = new Map<string, Promise<void>>();
const prefetchedUrls = new Set<string>();
let activeCdnBaseUrl = '';

// Real EWMA download bandwidth estimator (Mbps) updated from actual image/video fetches
let measuredThroughputMbps: number | null = null;
const throughputListeners = new Set<(mbps: number | null) => void>();

export function getMeasuredThroughputMbps(): number | null {
  return measuredThroughputMbps;
}

export function subscribeThroughput(listener: (mbps: number | null) => void): () => void {
  throughputListeners.add(listener);
  return () => {
    throughputListeners.delete(listener);
  };
}

export function recordMeasuredThroughput(bytes: number, durationMs: number): void {
  if (!Number.isFinite(bytes) || !Number.isFinite(durationMs)) return;
  // Require meaningful transfer size (>= 12 KB) and duration (>= 20 ms) to avoid skewed RTT spikes
  if (bytes < 12 * 1024 || durationMs < 20) return;
  const mbps = (bytes * 8) / (durationMs * 1000);
  if (!Number.isFinite(mbps) || mbps <= 0 || mbps > 500) return;
  measuredThroughputMbps =
    measuredThroughputMbps === null
      ? Math.round(mbps * 100) / 100
      : Math.round((measuredThroughputMbps * 0.65 + mbps * 0.35) * 100) / 100;
  for (const listener of throughputListeners) {
    try {
      listener(measuredThroughputMbps);
    } catch {
      // Ignore subscriber errors
    }
  }
}

export function setMediaCdnBaseUrl(rawUrl: string | undefined): void {
  const clean = (rawUrl || '').trim().replace(/\/+$/, '');
  if (!clean) {
    activeCdnBaseUrl = '';
    return;
  }
  try {
    const parsed = new URL(clean);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      activeCdnBaseUrl = clean;
    }
  } catch {
    activeCdnBaseUrl = '';
  }
}

export function getMediaCdnBaseUrl(): string {
  return activeCdnBaseUrl;
}

function readStatsStore(): CacheStatsStore {
  try {
    const raw = localStorage.getItem(CACHE_META_STORAGE_KEY);
    if (!raw) return { bytesSaved: 0, bytesDownloaded: 0, cacheHits: 0 };
    const parsed = JSON.parse(raw) as Partial<CacheStatsStore>;
    return {
      bytesSaved: Number(parsed.bytesSaved) || 0,
      bytesDownloaded: Number(parsed.bytesDownloaded) || 0,
      cacheHits: Number(parsed.cacheHits) || 0,
    };
  } catch {
    return { bytesSaved: 0, bytesDownloaded: 0, cacheHits: 0 };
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
    bytesDownloaded: prev.bytesDownloaded,
    cacheHits: prev.cacheHits + 1,
  });
}

export function recordBytesTransferred(bytes: number, estimatedSavedBytes = 0): void {
  if (bytes <= 0 && estimatedSavedBytes <= 0) return;
  const prev = readStatsStore();
  writeStatsStore({
    bytesSaved: prev.bytesSaved + Math.max(0, estimatedSavedBytes),
    bytesDownloaded: prev.bytesDownloaded + Math.max(0, bytes),
    cacheHits: prev.cacheHits,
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
  const originPrefix = activeCdnBaseUrl ? activeCdnBaseUrl : '';
  if (opts?.poster) {
    return `${originPrefix}${base}?poster=1`;
  }
  return `${originPrefix}${base}?quality=${quality}`;
}

function stripCdnPrefixForCacheKey(url: string): string {
  if (activeCdnBaseUrl && url.startsWith(activeCdnBaseUrl)) {
    return url.slice(activeCdnBaseUrl.length);
  }
  return url;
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
  if (!targetUrl) return null;
  const rel = stripCdnPrefixForCacheKey(targetUrl);
  if (!rel.startsWith('/api/media/')) return null;

  const inMem = objectUrlRegistry.get(rel);
  if (inMem) {
    recordCacheHit(240_000);
    return inMem;
  }
  if (typeof window === 'undefined' || !('caches' in window)) return null;
  try {
    const cache = await window.caches.open(VIDEO_CACHE_NAME);
    const match = await cache.match(rel);
    if (!match) return null;
    const blob = await match.blob();
    if (!blob || blob.size === 0) return null;
    recordCacheHit(blob.size);
    return touchObjectUrl(rel, blob);
  } catch {
    return null;
  }
}

async function trimCacheLru(cache: Cache, maxEntries: number): Promise<void> {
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
  const relKey = stripCdnPrefixForCacheKey(targetUrl);
  if (
    !options.smartCacheEnabled ||
    !relKey.startsWith('/api/media/') ||
    typeof window === 'undefined' ||
    !('caches' in window)
  ) {
    return;
  }

  if (inFlightCacheRequests.has(relKey)) {
    return inFlightCacheRequests.get(relKey);
  }

  const job = (async () => {
    try {
      const cache = await window.caches.open(VIDEO_CACHE_NAME);
      const existing = await cache.match(relKey);
      if (existing) return;

      const startedAt = performance.now();
      const res = await fetch(targetUrl, {
        signal: options.signal,
        credentials: activeCdnBaseUrl ? 'omit' : 'same-origin',
      });
      if (!res.ok || res.status === 206) return;

      const contentLen = Number(res.headers.get('content-length') ?? 0);
      const cap = options.dataSaver ? MAX_CACHEABLE_BYTES_SAVER : MAX_CACHEABLE_BYTES_NORMAL;
      if (contentLen > cap) return;

      const blob = await res.blob();
      const elapsedMs = performance.now() - startedAt;
      if (blob.size === 0 || blob.size > cap) return;

      recordMeasuredThroughput(blob.size, elapsedMs);
      recordBytesTransferred(blob.size);
      await cache.put(
        relKey,
        new Response(blob, {
          status: 200,
          headers: {
            'Content-Type': blob.type || 'video/mp4',
            'Content-Length': String(blob.size),
          },
        })
      );
      await trimCacheLru(
        cache,
        options.dataSaver ? MAX_CACHE_ENTRIES_SAVER : MAX_CACHE_ENTRIES_NORMAL
      );
    } catch {
      // Aborted on fast swipe or network error — ignore cleanly
    } finally {
      inFlightCacheRequests.delete(relKey);
    }
  })();

  inFlightCacheRequests.set(relKey, job);
  return job;
}

async function warmImageOnce(imageUrl: string, signal: AbortSignal): Promise<void> {
  const relKey = stripCdnPrefixForCacheKey(imageUrl);
  if (prefetchedUrls.has(relKey)) return;
  const existingJob = inFlightImageRequests.get(relKey);
  if (existingJob) return existingJob;

  const job = (async () => {
    try {
      if (typeof window !== 'undefined' && 'caches' in window) {
        const cache = await window.caches.open(IMAGE_CACHE_NAME);
        const hit = await cache.match(relKey);
        if (hit) {
          prefetchedUrls.add(relKey);
          return;
        }
        const startedAt = performance.now();
        const res = await fetch(imageUrl, {
          signal,
          credentials: activeCdnBaseUrl ? 'omit' : 'same-origin',
        });
        if (res.ok && res.status === 200) {
          const clone = res.clone();
          const len = Number(res.headers.get('content-length') || 0);
          const elapsedMs = performance.now() - startedAt;
          if (len > 0) {
            recordMeasuredThroughput(len, elapsedMs);
            recordBytesTransferred(len);
          }
          await cache.put(relKey, clone);
          await trimCacheLru(cache, 90);
          prefetchedUrls.add(relKey);
        }
        return;
      }
      const res = await fetch(imageUrl, { signal, credentials: 'same-origin' });
      if (res.ok) prefetchedUrls.add(relKey);
    } catch {
      // Aborted on swipe or offline
    } finally {
      inFlightImageRequests.delete(relKey);
    }
  })();

  inFlightImageRequests.set(relKey, job);
  return job;
}

export async function preloadNextSlideMedia(params: {
  videoUrl?: string;
  imageUrl?: string;
  quality: ResolvedVideoQuality;
  depth: NetworkProfileState['preloadDepth'];
  preloadBytesLimit?: number;
  smartCacheEnabled: boolean;
  dataSaver: boolean;
  signal: AbortSignal;
}): Promise<void> {
  const {
    videoUrl,
    imageUrl,
    quality,
    depth,
    preloadBytesLimit = 160 * 1024,
    smartCacheEnabled,
    dataSaver,
    signal,
  } = params;
  if (depth === 'none' || signal.aborted) return;

  // 1. Always warm lightweight compressed WebP/JPEG image when allowed
  if (imageUrl && !imageUrl.startsWith('data:')) {
    const adaptedImageUrl = buildAdaptiveMediaUrl(imageUrl, quality) || imageUrl;
    await warmImageOnce(adaptedImageUrl, signal);
    if (signal.aborted) return;
  }

  // 2. In Data Saver / poster-only mode, NEVER download upcoming video bytes
  if (!videoUrl || depth === 'poster_only' || signal.aborted) {
    if (videoUrl?.startsWith('/api/media/') && depth === 'poster_only') {
      const posterUrl = buildAdaptiveMediaUrl(videoUrl, quality, { poster: true });
      if (posterUrl) await warmImageOnce(posterUrl, signal);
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

  // depth === 'initial_chunk': NEVER download & discard throwaway Range bytes.
  // Warm the lightweight compressed poster image first, then cache the next video ONLY
  // if a zero-body HEAD probe confirms it is small enough to reuse completely from Cache API.
  if (videoUrl.startsWith('/api/media/')) {
    const posterUrl = buildAdaptiveMediaUrl(videoUrl, quality, { poster: true });
    if (posterUrl) await warmImageOnce(posterUrl, signal);
    if (signal.aborted || !smartCacheEnabled) return;
  }

  const relKey = stripCdnPrefixForCacheKey(adaptedVideoUrl);
  if (relKey.startsWith('/api/media/') && !prefetchedUrls.has(relKey) && smartCacheEnabled) {
    try {
      const headRes = await fetch(adaptedVideoUrl, {
        method: 'HEAD',
        signal,
        credentials: activeCdnBaseUrl ? 'omit' : 'same-origin',
      });
      if (!headRes.ok || signal.aborted) return;
      const totalBytes = Number(
        headRes.headers.get('x-nexora-bytes-total') ||
          headRes.headers.get('content-length') ||
          0
      );
      const smallCap = dataSaver ? 1.2 * 1024 * 1024 : 2.8 * 1024 * 1024;
      if (totalBytes > 0 && totalBytes <= smallCap) {
        await cacheFullMediaInBackground(adaptedVideoUrl, {
          smartCacheEnabled,
          dataSaver,
          signal,
        });
      }
      prefetchedUrls.add(relKey);
    } catch {
      // Aborted on swipe or offline
    }
  }
}

export interface VideoCacheMetrics {
  cachedEntries: number;
  imageEntries: number;
  cacheSizeBytes: number;
  bytesDownloadedSession: number;
  bytesSavedEstimate: number;
  cacheHits: number;
}

export async function getVideoCacheMetrics(): Promise<VideoCacheMetrics> {
  const stats = readStatsStore();
  if (typeof window === 'undefined' || !('caches' in window)) {
    return {
      cachedEntries: 0,
      imageEntries: 0,
      cacheSizeBytes: 0,
      bytesDownloadedSession: stats.bytesDownloaded,
      bytesSavedEstimate: stats.bytesSaved,
      cacheHits: stats.cacheHits,
    };
  }
  try {
    const [videoCache, imageCache] = await Promise.all([
      window.caches.open(VIDEO_CACHE_NAME),
      window.caches.open(IMAGE_CACHE_NAME),
    ]);
    const [vKeys, iKeys] = await Promise.all([videoCache.keys(), imageCache.keys()]);
    let totalBytes = 0;
    for (const req of vKeys) {
      const resp = await videoCache.match(req);
      if (resp) {
        const len = Number(resp.headers.get('Content-Length') || 0);
        totalBytes += len > 0 ? len : (await resp.clone().arrayBuffer()).byteLength;
      }
    }
    for (const req of iKeys) {
      const resp = await imageCache.match(req);
      if (resp) {
        const len = Number(resp.headers.get('Content-Length') || 0);
        totalBytes += len > 0 ? len : 24 * 1024;
      }
    }
    return {
      cachedEntries: vKeys.length,
      imageEntries: iKeys.length,
      cacheSizeBytes: totalBytes,
      bytesDownloadedSession: stats.bytesDownloaded,
      bytesSavedEstimate: stats.bytesSaved,
      cacheHits: stats.cacheHits,
    };
  } catch {
    return {
      cachedEntries: 0,
      imageEntries: 0,
      cacheSizeBytes: 0,
      bytesDownloadedSession: stats.bytesDownloaded,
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
  writeStatsStore({ bytesSaved: 0, bytesDownloaded: 0, cacheHits: 0 });
  if (typeof window !== 'undefined' && 'caches' in window) {
    try {
      await Promise.all([
        window.caches.delete(VIDEO_CACHE_NAME),
        window.caches.delete(IMAGE_CACHE_NAME),
      ]);
    } catch {
      // Ignore
    }
  }
}
