const AUTH_TOKEN_STORAGE_KEY = 'nexora_session_token_v1';
const GUEST_ID_STORAGE_KEY = 'nexora_guest_id_v1';

function readStoredString(key: string): string | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const val = window.localStorage.getItem(key);
    return val && val.trim() ? val.trim() : null;
  } catch {
    return null;
  }
}

function writeStoredString(key: string, value: string | null): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    if (value && value.trim()) {
      window.localStorage.setItem(key, value.trim());
    } else {
      window.localStorage.removeItem(key);
    }
  } catch {
    // Ignore storage quota or private-mode restrictions
  }
}

export type AuthTokenChangeReason = 'set' | 'cleared' | 'storage' | 'logout';
type AuthTokenListener = (token: string | null, reason: AuthTokenChangeReason) => void;

const authTokenListeners = new Set<AuthTokenListener>();

function emitAuthTokenChange(token: string | null, reason: AuthTokenChangeReason): void {
  for (const listener of authTokenListeners) {
    try {
      listener(token, reason);
    } catch {
      // Ignore subscriber errors
    }
  }
}

export function onAuthTokenChange(listener: AuthTokenListener): () => void {
  authTokenListeners.add(listener);
  return () => {
    authTokenListeners.delete(listener);
  };
}

// Persistent session token & guest client ID (cleared only on explicit logout or confirmed server invalidation)
let memoryAuthToken: string | null = readStoredString(AUTH_TOKEN_STORAGE_KEY);
let memoryGuestId: string | null = readStoredString(GUEST_ID_STORAGE_KEY);
let authEpoch = 0;

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (ev) => {
    if (ev.key !== AUTH_TOKEN_STORAGE_KEY) return;
    const next = ev.newValue && ev.newValue.trim() ? ev.newValue.trim() : null;
    if (next === memoryAuthToken) return;
    memoryAuthToken = next;
    authEpoch += 1;
    lastSessionCheckAt = next ? Date.now() : 0;
    emitAuthTokenChange(next, 'storage');
  });
}

export function getAuthEpoch(): number {
  return authEpoch;
}

export function setAuthToken(
  token: string | null,
  reason?: AuthTokenChangeReason
): void {
  const clean = token && token.trim() ? token.trim() : null;
  const changed = memoryAuthToken !== clean;
  memoryAuthToken = clean;
  authEpoch += 1;
  lastSessionCheckAt = clean ? Date.now() : 0;
  writeStoredString(AUTH_TOKEN_STORAGE_KEY, clean);
  if (changed || reason === 'logout') {
    emitAuthTokenChange(clean, reason ?? (clean ? 'set' : 'cleared'));
  }
}

export function getAuthToken(): string | null {
  if (!memoryAuthToken) {
    memoryAuthToken = readStoredString(AUTH_TOKEN_STORAGE_KEY);
  }
  return memoryAuthToken;
}

export function clearAuthTokenIfMatches(expectedToken: string | null): boolean {
  const current = getAuthToken();
  if (current === expectedToken) {
    setAuthToken(null, 'cleared');
    return true;
  }
  return false;
}

export function getGuestClientId(): string {
  if (memoryGuestId) return memoryGuestId;
  const stored = readStoredString(GUEST_ID_STORAGE_KEY);
  if (stored) {
    memoryGuestId = stored;
    return memoryGuestId;
  }
  const random =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '')
      : `${Date.now()}${Math.random().toString(36).slice(2, 12)}`;
  memoryGuestId = `guest_${random}`;
  writeStoredString(GUEST_ID_STORAGE_KEY, memoryGuestId);
  return memoryGuestId;
}

export function apiFetch(
  input: string,
  init: RequestInit = {}
): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set('X-Requested-With', 'NEXORA');
  headers.set('X-Nexora-Client-Id', getGuestClientId());

  const activeToken = getAuthToken();
  if (activeToken && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${activeToken}`);
  }

  return fetch(input, {
    ...init,
    headers,
    credentials: 'same-origin',
  });
}

const inFlightGetMap = new Map<string, Promise<Response>>();

/**
 * Deduplicates simultaneous identical GET requests so rapid renders or tab switches
 * share a single network round-trip instead of downloading the same JSON twice.
 */
export function dedupedApiFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const method = (init.method || 'GET').toUpperCase();
  if (method !== 'GET') {
    return apiFetch(input, init);
  }
  const existing = inFlightGetMap.get(input);
  if (existing) {
    return existing.then((res) => res.clone());
  }
  const promise = apiFetch(input, init).finally(() => {
    inFlightGetMap.delete(input);
  });
  inFlightGetMap.set(input, promise);
  return promise.then((res) => res.clone());
}

export interface SessionCheckResult {
  authenticated: boolean;
  networkError: boolean;
  isProxyRedirect: boolean;
  token: string | null;
  sessionUser?: Record<string, unknown> | null;
}

let lastSessionCheckAt = 0;
let inFlightSessionRefresh: Promise<SessionCheckResult> | null = null;

/**
 * Silently refreshes the active session token & cookie before sensitive actions
 * (video/image uploads, publishing, social actions). Never logs the user out on
 * transient network errors or preview proxy redirects.
 */
export async function ensureActiveSession(force = false): Promise<SessionCheckResult> {
  const existingToken = getAuthToken();
  const now = Date.now();
  if (!force && existingToken && now - lastSessionCheckAt < 45_000) {
    return {
      authenticated: true,
      networkError: false,
      isProxyRedirect: false,
      token: existingToken,
    };
  }
  if (inFlightSessionRefresh) {
    return inFlightSessionRefresh;
  }
  const requestEpoch = authEpoch;
  const requestToken = existingToken;
  inFlightSessionRefresh = (async (): Promise<SessionCheckResult> => {
    try {
      const res = await apiFetch('/api/auth/status', { cache: 'no-store' });
      const parsed = await readJsonResponse<{
        sessionUser?: Record<string, unknown> | null;
        token?: string | null;
      }>(res);
      if (parsed.isProxyRedirect) {
        return {
          authenticated: Boolean(getAuthToken()),
          networkError: false,
          isProxyRedirect: true,
          token: getAuthToken(),
        };
      }
      if (!res.ok || !parsed.isJson || !parsed.data) {
        return {
          authenticated: Boolean(getAuthToken()),
          networkError: true,
          isProxyRedirect: false,
          token: getAuthToken(),
        };
      }
      // If user signed in or out while this request was in flight, respect the latest state
      if (authEpoch !== requestEpoch) {
        const latest = getAuthToken();
        return {
          authenticated: Boolean(latest),
          networkError: false,
          isProxyRedirect: false,
          token: latest,
        };
      }
      lastSessionCheckAt = Date.now();
      if (parsed.data.sessionUser) {
        const resolvedToken = parsed.data.token || requestToken;
        if (resolvedToken && resolvedToken !== requestToken) {
          setAuthToken(resolvedToken, 'set');
        }
        return {
          authenticated: true,
          networkError: false,
          isProxyRedirect: false,
          token: resolvedToken,
          sessionUser: parsed.data.sessionUser,
        };
      }
      // Server explicitly confirmed no active session for this exact token
      if (requestToken) {
        clearAuthTokenIfMatches(requestToken);
      }
      return {
        authenticated: false,
        networkError: false,
        isProxyRedirect: false,
        token: null,
        sessionUser: null,
      };
    } catch {
      return {
        authenticated: Boolean(getAuthToken()),
        networkError: true,
        isProxyRedirect: false,
        token: getAuthToken(),
      };
    } finally {
      inFlightSessionRefresh = null;
    }
  })();

  return inFlightSessionRefresh;
}

/**
 * Performs an authenticated fetch and transparently retries once if a 401 is
 * resolved by refreshing the active server session (e.g. HttpOnly cookie valid
 * or stale token renewed).
 */
export async function authFetchWithRetry(
  input: string,
  init: RequestInit = {}
): Promise<{ res: Response | null; refreshed: SessionCheckResult | null }> {
  let res = await apiFetch(input, init).catch(() => null);
  if (!res || res.status !== 401) {
    return { res, refreshed: null };
  }
  const refreshed = await ensureActiveSession(true);
  if (refreshed.authenticated) {
    const retryHeaders = new Headers(init.headers);
    if (refreshed.token) {
      retryHeaders.set('Authorization', `Bearer ${refreshed.token}`);
    } else {
      retryHeaders.delete('Authorization');
    }
    res = await apiFetch(input, { ...init, headers: retryHeaders }).catch(() => null);
  }
  return { res, refreshed };
}

export interface SafeJsonResult<T> {
  data: T | null;
  isProxyRedirect: boolean;
  isJson: boolean;
}

export async function readJsonResponse<T = unknown>(
  res: Response
): Promise<SafeJsonResult<T>> {
  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  const isJson = contentType.includes('application/json');
  const isProxyRedirect =
    res.redirected ||
    (!isJson &&
      contentType.includes('text/html') &&
      res.url.includes('__cookie_check'));

  if (!isJson) {
    // Still attempt parsing only if content-type is empty and body isn't HTML
    if (!contentType) {
      try {
        const text = await res.text();
        if (text && !text.trimStart().startsWith('<')) {
          return {
            data: JSON.parse(text) as T,
            isProxyRedirect: false,
            isJson: true,
          };
        }
        return {
          data: null,
          isProxyRedirect: text.includes('__cookie_check'),
          isJson: false,
        };
      } catch {
        return { data: null, isProxyRedirect, isJson: false };
      }
    }
    return { data: null, isProxyRedirect, isJson: false };
  }

  try {
    const data = (await res.json()) as T;
    return { data, isProxyRedirect: false, isJson: true };
  } catch {
    return { data: null, isProxyRedirect, isJson: false };
  }
}

export function inferMediaMimeType(file: File): string {
  const rawType = (file.type || '').split(';')[0].trim().toLowerCase();
  if (rawType === 'image/jpg' || rawType === 'image/pjpeg') return 'image/jpeg';
  if (rawType === 'image/x-png') return 'image/png';
  if (rawType && rawType !== 'application/octet-stream') return rawType;

  const lowerName = (file.name || '').toLowerCase();
  if (lowerName.endsWith('.jpg') || lowerName.endsWith('.jpeg')) return 'image/jpeg';
  if (lowerName.endsWith('.png')) return 'image/png';
  if (lowerName.endsWith('.webp')) return 'image/webp';
  if (lowerName.endsWith('.gif')) return 'image/gif';
  if (lowerName.endsWith('.webm')) return 'video/webm';
  if (lowerName.endsWith('.mov')) return 'video/quicktime';
  if (lowerName.endsWith('.m4v')) return 'video/x-m4v';
  if (lowerName.endsWith('.3gp')) return 'video/3gpp';
  if (lowerName.endsWith('.mkv')) return 'video/x-matroska';
  if (lowerName.endsWith('.mp4')) return 'video/mp4';

  return 'application/octet-stream';
}

export type MediaBucket = 'videos' | 'thumbnails' | 'avatars';

export interface MediaUploadProgressResult {
  status: number;
  ok: boolean;
  isProxyRedirect: boolean;
  data: {
    ok?: boolean;
    url?: string;
    bucket?: MediaBucket;
    thumbnailUrl?: string;
    mediaType?: 'video' | 'image';
    durationSec?: number;
    width?: number;
    height?: number;
    size?: number;
    compressed?: boolean;
    error?: string;
  } | null;
}

export function uploadMediaWithProgress(
  blob: Blob,
  contentType: string,
  onProgress?: (percent: number) => void,
  options?: { bucket?: MediaBucket }
): Promise<MediaUploadProgressResult> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const bucketParam = options?.bucket
      ? `?bucket=${encodeURIComponent(options.bucket)}`
      : '';
    xhr.open('POST', `/api/media/upload${bucketParam}`, true);
    xhr.withCredentials = true;
    // Allow up to 10 minutes for large/long video uploads on slow connections
    xhr.timeout = 600_000;

    const normalizedType =
      contentType.split(';')[0].trim().toLowerCase() || 'application/octet-stream';
    xhr.setRequestHeader('Content-Type', normalizedType);
    xhr.setRequestHeader('X-Requested-With', 'NEXORA');
    xhr.setRequestHeader('X-Nexora-Client-Id', getGuestClientId());
    xhr.setRequestHeader('Cache-Control', 'no-cache');
    const activeToken = getAuthToken();
    if (activeToken) {
      xhr.setRequestHeader('Authorization', `Bearer ${activeToken}`);
    }

    if (xhr.upload && onProgress) {
      xhr.upload.onprogress = (ev) => {
        if (ev.lengthComputable && ev.total > 0) {
          onProgress(Math.min(100, Math.round((ev.loaded / ev.total) * 100)));
        }
      };
    }

    xhr.onload = () => {
      const ct = (xhr.getResponseHeader('content-type') || '').toLowerCase();
      const responseUrl = xhr.responseURL || '';
      const rawText = xhr.responseText || '';
      const isProxyRedirect =
        responseUrl.includes('__cookie_check') ||
        (ct.includes('text/html') && rawText.includes('__cookie_check'));

      let parsed: MediaUploadProgressResult['data'] = null;
      if (ct.includes('application/json') || (!ct && rawText && !rawText.trimStart().startsWith('<'))) {
        try {
          parsed = JSON.parse(rawText);
        } catch {
          parsed = null;
        }
      }

      resolve({
        status: xhr.status,
        ok: xhr.status >= 200 && xhr.status < 300,
        isProxyRedirect,
        data: parsed,
      });
    };

    xhr.onerror = () => reject(new Error('network_error'));
    xhr.onabort = () => reject(new Error('upload_aborted'));
    xhr.ontimeout = () => reject(new Error('upload_timeout'));
    xhr.send(blob);
  });
}

/**
 * Generates a lightweight crisp JPEG thumbnail blob from a local video File/Blob.
 * Never throws: resolves null if browser codec cannot decode the frame.
 */
export function captureVideoThumbnailBlob(
  videoBlob: Blob,
  seekSec = 0.25,
  maxWidth = 540
): Promise<Blob | null> {
  return new Promise((resolve) => {
    if (typeof document === 'undefined') {
      resolve(null);
      return;
    }
    const url = URL.createObjectURL(videoBlob);
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'metadata';
    let settled = false;
    const finish = (result: Blob | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      video.pause();
      video.removeAttribute('src');
      video.load();
      URL.revokeObjectURL(url);
      resolve(result);
    };
    const timer = window.setTimeout(() => finish(null), 5000);

    video.onerror = () => finish(null);
    video.onloadeddata = () => {
      const targetTime =
        Number.isFinite(video.duration) && video.duration > 0
          ? Math.min(seekSec, Math.max(0, video.duration * 0.2))
          : 0;
      if (targetTime > 0.05) {
        video.onseeked = () => drawFrame();
        try {
          video.currentTime = targetTime;
        } catch {
          drawFrame();
        }
      } else {
        drawFrame();
      }
    };

    const drawFrame = () => {
      try {
        const vw = video.videoWidth;
        const vh = video.videoHeight;
        if (!vw || !vh) {
          finish(null);
          return;
        }
        const scale = Math.min(1, maxWidth / vw);
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(vw * scale));
        canvas.height = Math.max(1, Math.round(vh * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          finish(null);
          return;
        }
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        canvas.toBlob((blob) => finish(blob), 'image/jpeg', 0.82);
      } catch {
        finish(null);
      }
    };

    video.src = url;
  });
}
