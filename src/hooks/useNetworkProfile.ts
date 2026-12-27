import { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  EligibleCountryCode,
  NetworkProfileState,
  PreloadStrategy,
  ResolvedVideoQuality,
  VideoQualityMode,
} from '../types/nexora';
import {
  getMeasuredThroughputMbps,
  setMediaCdnBaseUrl,
  subscribeThroughput,
} from '../utils/videoEngine';

interface NavigatorConnectionLike extends EventTarget {
  effectiveType?: 'slow-2g' | '2g' | '3g' | '4g';
  downlink?: number;
  rtt?: number;
  saveData?: boolean;
  type?: string;
}

function getNetworkConnection(): NavigatorConnectionLike | null {
  if (typeof navigator === 'undefined') return null;
  const nav = navigator as Navigator & {
    connection?: NavigatorConnectionLike;
    mozConnection?: NavigatorConnectionLike;
    webkitConnection?: NavigatorConnectionLike;
  };
  return nav.connection || nav.mozConnection || nav.webkitConnection || null;
}

const WEST_AFRICA_COUNTRIES = new Set<EligibleCountryCode>([
  'CI',
  'SN',
  'ML',
  'GN',
  'CM',
  'GH',
  'NG',
]);

const PRELOAD_BYTES_BY_TIER: Record<ResolvedVideoQuality, number> = {
  '144p': 64 * 1024,
  '240p': 96 * 1024,
  '360p': 160 * 1024,
  '480p': 256 * 1024,
  '720p': 384 * 1024,
  '1080p': 512 * 1024,
};

export function stepDownVideoQuality(q: ResolvedVideoQuality): ResolvedVideoQuality {
  switch (q) {
    case '1080p':
      return '720p';
    case '720p':
      return '480p';
    case '480p':
      return '360p';
    case '360p':
      return '240p';
    case '240p':
    case '144p':
    default:
      return '144p';
  }
}

export function useNetworkProfile(options: {
  videoQuality: VideoQualityMode;
  dataSaver: boolean;
  lowBandwidthMode: boolean;
  preloadMode: PreloadStrategy;
  countryCode?: EligibleCountryCode;
}) {
  const {
    videoQuality,
    dataSaver,
    lowBandwidthMode,
    preloadMode,
    countryCode = 'CI',
  } = options;

  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [connSnapshot, setConnSnapshot] = useState<{
    effectiveType: NetworkProfileState['effectiveType'];
    downlinkMbps: number | null;
    rttMs: number | null;
    saveData: boolean;
    connType: string | null;
  }>(() => {
    const conn = getNetworkConnection();
    return {
      effectiveType: conn?.effectiveType || 'unknown',
      downlinkMbps: typeof conn?.downlink === 'number' ? conn.downlink : null,
      rttMs: typeof conn?.rtt === 'number' ? conn.rtt : null,
      saveData: Boolean(conn?.saveData),
      connType: conn?.type || null,
    };
  });
  const [measuredRttMs, setMeasuredRttMs] = useState<number | null>(null);
  const [measuredThroughputMbps, setMeasuredThroughputMbps] = useState<number | null>(() =>
    getMeasuredThroughputMbps()
  );
  const [stallDemotionUntil, setStallDemotionUntil] = useState<number>(0);
  const [cdnInfo, setCdnInfo] = useState<{ enabled: boolean; baseUrl?: string }>({
    enabled: false,
  });

  const measureLatency = useCallback(async () => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
    if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
    try {
      const start = performance.now();
      const res = await fetch('/api/health', {
        method: 'GET',
        cache: 'no-store',
        signal: AbortSignal.timeout(5000),
      });
      if (res.ok) {
        const elapsed = Math.round(performance.now() - start);
        setMeasuredRttMs(elapsed);
        try {
          const data = (await res.json()) as {
            cdnEnabled?: boolean;
            cdnBaseUrl?: string;
          };
          if (data.cdnBaseUrl) {
            setMediaCdnBaseUrl(data.cdnBaseUrl);
            setCdnInfo({ enabled: true, baseUrl: data.cdnBaseUrl });
          } else {
            setMediaCdnBaseUrl('');
            setCdnInfo({ enabled: false });
          }
        } catch {
          // Non-fatal metadata parse
        }
      }
    } catch {
      setMeasuredRttMs((prev) => (prev !== null ? Math.max(prev, 850) : 850));
    }
  }, []);

  useEffect(() => {
    const syncConn = () => {
      const conn = getNetworkConnection();
      setConnSnapshot({
        effectiveType: conn?.effectiveType || 'unknown',
        downlinkMbps: typeof conn?.downlink === 'number' ? conn.downlink : null,
        rttMs: typeof conn?.rtt === 'number' ? conn.rtt : null,
        saveData: Boolean(conn?.saveData),
        connType: conn?.type || null,
      });
    };

    const onOnline = () => {
      setIsOnline(true);
      syncConn();
      void measureLatency();
    };
    const onOffline = () => setIsOnline(false);

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void measureLatency();
      }
    };

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    document.addEventListener('visibilitychange', onVisibility);
    const unsubThroughput = subscribeThroughput((mbps) => {
      setMeasuredThroughputMbps(mbps);
    });

    const conn = getNetworkConnection();
    conn?.addEventListener?.('change', syncConn);

    void measureLatency();
    // Poll infrequently (3 min) only while visible to avoid unnecessary server requests
    const timer = window.setInterval(() => {
      void measureLatency();
    }, 180_000);

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      document.removeEventListener('visibilitychange', onVisibility);
      unsubThroughput();
      conn?.removeEventListener?.('change', syncConn);
      window.clearInterval(timer);
    };
  }, [measureLatency]);

  // Automatically re-evaluate & step quality back up once stall demotion cooldown finishes
  useEffect(() => {
    if (stallDemotionUntil <= 0) return;
    const remaining = stallDemotionUntil - Date.now();
    if (remaining <= 0) {
      setStallDemotionUntil(0);
      return;
    }
    const timer = window.setTimeout(() => {
      setStallDemotionUntil(0);
    }, remaining + 250);
    return () => window.clearTimeout(timer);
  }, [stallDemotionUntil]);

  const reportStall = useCallback(() => {
    setStallDemotionUntil(Date.now() + 90_000);
  }, []);

  const profile: NetworkProfileState = useMemo(() => {
    const effectiveRtt = connSnapshot.rttMs ?? measuredRttMs;
    const effectiveDownlink = measuredThroughputMbps ?? connSnapshot.downlinkMbps;
    const isSlowNet =
      connSnapshot.effectiveType === 'slow-2g' ||
      connSnapshot.effectiveType === '2g' ||
      connSnapshot.effectiveType === '3g' ||
      (effectiveDownlink !== null && effectiveDownlink < 2.2) ||
      (effectiveRtt !== null && effectiveRtt >= 300);

    const isVerySlowNet =
      connSnapshot.effectiveType === 'slow-2g' ||
      (effectiveDownlink !== null && effectiveDownlink < 0.45) ||
      (effectiveRtt !== null && effectiveRtt >= 650);

    const isWestAfricaSlowHeuristic =
      WEST_AFRICA_COUNTRIES.has(countryCode) &&
      ((effectiveRtt !== null && effectiveRtt >= 220) ||
        (effectiveDownlink !== null && effectiveDownlink < 3.5));

    const stallDemoted = Date.now() < stallDemotionUntil;
    const isUnknownNetwork =
      connSnapshot.effectiveType === 'unknown' && effectiveDownlink === null;

    let resolvedQuality: ResolvedVideoQuality = isUnknownNetwork ? '480p' : '720p';

    if (dataSaver || lowBandwidthMode || connSnapshot.saveData) {
      resolvedQuality = isVerySlowNet || connSnapshot.effectiveType === '2g' ? '144p' : '240p';
    } else if (
      videoQuality === '144p' ||
      videoQuality === '240p' ||
      videoQuality === '360p' ||
      videoQuality === '480p' ||
      videoQuality === '720p' ||
      videoQuality === '1080p'
    ) {
      resolvedQuality = videoQuality;
    } else if (videoQuality === 'low') {
      resolvedQuality = isVerySlowNet ? '144p' : '240p';
    } else if (videoQuality === 'medium') {
      resolvedQuality = '480p';
    } else if (videoQuality === 'high') {
      resolvedQuality = '720p';
    } else {
      // Automatic adaptive quality across all 6 tiers (144p -> 1080p) using real measured throughput
      if (isVerySlowNet) {
        resolvedQuality = '144p';
      } else if (
        connSnapshot.effectiveType === '2g' ||
        (effectiveDownlink !== null && effectiveDownlink < 0.9) ||
        (effectiveRtt !== null && effectiveRtt >= 480)
      ) {
        resolvedQuality = '240p';
      } else if (
        connSnapshot.effectiveType === '3g' ||
        (effectiveDownlink !== null && effectiveDownlink < 1.8) ||
        (effectiveRtt !== null && effectiveRtt >= 320)
      ) {
        resolvedQuality = '360p';
      } else if (
        isWestAfricaSlowHeuristic ||
        (effectiveDownlink !== null && effectiveDownlink < 3.5) ||
        (effectiveRtt !== null && effectiveRtt >= 180) ||
        isUnknownNetwork
      ) {
        resolvedQuality = '480p';
      } else if (
        effectiveDownlink !== null &&
        effectiveDownlink >= 8 &&
        (effectiveRtt === null || effectiveRtt < 110)
      ) {
        resolvedQuality = '1080p';
      } else {
        resolvedQuality = '720p';
      }
    }

    if (stallDemoted && videoQuality === 'auto') {
      resolvedQuality = stepDownVideoQuality(resolvedQuality);
    }

    let preloadDepth: NetworkProfileState['preloadDepth'] = 'full_prefetch';
    if (!isOnline || preloadMode === 'off') {
      preloadDepth = 'none';
    } else if (
      lowBandwidthMode ||
      dataSaver ||
      connSnapshot.saveData ||
      connSnapshot.effectiveType === 'slow-2g' ||
      connSnapshot.effectiveType === '2g' ||
      resolvedQuality === '144p'
    ) {
      preloadDepth = 'poster_only';
    } else if (
      preloadMode === 'wifi_only' &&
      (connSnapshot.connType === 'cellular' ||
        connSnapshot.effectiveType === '3g' ||
        isUnknownNetwork ||
        (connSnapshot.downlinkMbps !== null && connSnapshot.downlinkMbps < 4))
    ) {
      preloadDepth = 'poster_only';
    } else if (
      resolvedQuality === '240p' ||
      resolvedQuality === '360p' ||
      resolvedQuality === '480p' ||
      resolvedQuality === '720p' ||
      isSlowNet ||
      isUnknownNetwork
    ) {
      // Never eagerly download full next video on normal mobile networks — grab only initial progressive chunk
      preloadDepth = 'initial_chunk';
    }

    return {
      isOnline,
      effectiveType: connSnapshot.effectiveType,
      downlinkMbps: effectiveDownlink,
      rttMs: effectiveRtt,
      saveData: connSnapshot.saveData,
      resolvedQuality,
      isSlowConnection: isSlowNet || isWestAfricaSlowHeuristic || lowBandwidthMode,
      shouldPreloadNext: preloadDepth !== 'none',
      preloadDepth,
      preloadBytesLimit: PRELOAD_BYTES_BY_TIER[resolvedQuality],
      cdnEnabled: cdnInfo.enabled,
      cdnBaseUrl: cdnInfo.baseUrl,
    };
  }, [
    isOnline,
    connSnapshot,
    measuredRttMs,
    measuredThroughputMbps,
    stallDemotionUntil,
    dataSaver,
    lowBandwidthMode,
    videoQuality,
    preloadMode,
    countryCode,
    cdnInfo,
  ]);

  return {
    networkProfile: profile,
    reportStall,
    refreshLatency: measureLatency,
  };
}
