import { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  EligibleCountryCode,
  NetworkProfileState,
  PreloadStrategy,
  ResolvedVideoQuality,
  VideoQualityMode,
} from '../types/nexora';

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
  const [stallDemotionUntil, setStallDemotionUntil] = useState<number>(0);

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

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    const conn = getNetworkConnection();
    conn?.addEventListener?.('change', syncConn);

    void measureLatency();
    const timer = window.setInterval(() => {
      void measureLatency();
    }, 120_000);

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      conn?.removeEventListener?.('change', syncConn);
      window.clearInterval(timer);
    };
  }, [measureLatency]);

  const reportStall = useCallback(() => {
    setStallDemotionUntil(Date.now() + 3 * 60 * 1000);
  }, []);

  const profile: NetworkProfileState = useMemo(() => {
    const effectiveRtt = connSnapshot.rttMs ?? measuredRttMs;
    const isSlowNet =
      connSnapshot.effectiveType === 'slow-2g' ||
      connSnapshot.effectiveType === '2g' ||
      connSnapshot.effectiveType === '3g' ||
      (connSnapshot.downlinkMbps !== null && connSnapshot.downlinkMbps < 2.2) ||
      (effectiveRtt !== null && effectiveRtt >= 320);

    const isWestAfricaSlowHeuristic =
      WEST_AFRICA_COUNTRIES.has(countryCode) &&
      ((effectiveRtt !== null && effectiveRtt >= 220) ||
        (connSnapshot.downlinkMbps !== null && connSnapshot.downlinkMbps < 3.5));

    const stallDemoted = Date.now() < stallDemotionUntil;

    const isUnknownNetwork =
      connSnapshot.effectiveType === 'unknown' && connSnapshot.downlinkMbps === null;

    let resolvedQuality: ResolvedVideoQuality = isUnknownNetwork ? 'medium' : 'high';
    if (dataSaver || lowBandwidthMode || connSnapshot.saveData) {
      resolvedQuality = 'low';
    } else if (videoQuality !== 'auto') {
      resolvedQuality = videoQuality;
    } else if (
      connSnapshot.effectiveType === 'slow-2g' ||
      connSnapshot.effectiveType === '2g' ||
      (connSnapshot.downlinkMbps !== null && connSnapshot.downlinkMbps < 1.5) ||
      (effectiveRtt !== null && effectiveRtt >= 450)
    ) {
      resolvedQuality = 'low';
    } else if (isSlowNet || isWestAfricaSlowHeuristic || stallDemoted) {
      resolvedQuality = 'medium';
    } else if (
      connSnapshot.downlinkMbps !== null &&
      connSnapshot.downlinkMbps < 5
    ) {
      resolvedQuality = 'medium';
    }

    if (stallDemoted && videoQuality === 'auto' && resolvedQuality === 'medium' && isSlowNet) {
      resolvedQuality = 'low';
    }

    let preloadDepth: NetworkProfileState['preloadDepth'] = 'full_prefetch';
    if (!isOnline || preloadMode === 'off') {
      preloadDepth = 'none';
    } else if (
      lowBandwidthMode ||
      dataSaver ||
      connSnapshot.saveData ||
      connSnapshot.effectiveType === 'slow-2g' ||
      connSnapshot.effectiveType === '2g'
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
      resolvedQuality === 'low' ||
      resolvedQuality === 'medium' ||
      isSlowNet ||
      isUnknownNetwork
    ) {
      preloadDepth = 'initial_chunk';
    }

    return {
      isOnline,
      effectiveType: connSnapshot.effectiveType,
      downlinkMbps: connSnapshot.downlinkMbps,
      rttMs: effectiveRtt,
      saveData: connSnapshot.saveData,
      resolvedQuality,
      isSlowConnection: isSlowNet || isWestAfricaSlowHeuristic || lowBandwidthMode,
      shouldPreloadNext: preloadDepth !== 'none',
      preloadDepth,
    };
  }, [
    isOnline,
    connSnapshot,
    measuredRttMs,
    stallDemotionUntil,
    dataSaver,
    lowBandwidthMode,
    videoQuality,
    preloadMode,
    countryCode,
  ]);

  return {
    networkProfile: profile,
    reportStall,
    refreshLatency: measureLatency,
  };
}
