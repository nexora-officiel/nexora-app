import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  LiveChatMessage,
  LiveGoalState,
  LiveMiniGameState,
  LiveMode,
  LivePollState,
  LiveRoomSummary,
  ResolvedVideoQuality,
} from '../types/nexora';
import type { LiveGiftDef } from '../data/liveGifts';
import { getAuthToken } from '../utils/apiClient';

export interface LiveEndedSummary {
  durationSec: number;
  peakViewers: number;
  likesCount: number;
  totalGiftUsd: number;
  uniqueViewsCount?: number;
  totalViewEarningsUsd?: number;
}

export interface LiveGiftEvent {
  id: string;
  roomId: string;
  gift: LiveGiftDef;
  fromName: string;
  fromHandle: string;
  hostShareUsd: number;
  totalGiftUsd: number;
}

export interface LiveLikeEvent {
  id: string;
  roomId: string;
  likesCount: number;
  count: number;
  fromName: string;
}

export interface LiveGameAnswerResult {
  roomId: string;
  gameId: string;
  choiceIndex: number;
  isCorrect: boolean;
  pointsAwarded: number;
  correctIndex: number;
}

export type LiveSignalMessage = {
  type:
    | 'rtc:offer'
    | 'rtc:answer'
    | 'rtc:ice'
    | 'live:viewer-joined'
    | 'live:viewer-left'
    | 'live:state'
    | 'live:ended'
    | 'live:frame'
    | 'live:like'
    | 'live:gift'
    | 'live:goal'
    | 'live:poll'
    | 'live:game'
    | 'live:game-result'
    | 'live:quality';
  roomId: string;
  quality?: ResolvedVideoQuality;
  fromId?: string;
  targetId?: string;
  sdp?: RTCSessionDescriptionInit;
  candidate?: RTCIceCandidateInit;
  viewerCount?: number;
  likesCount?: number;
  totalGiftUsd?: number;
  uniqueViewsCount?: number;
  totalViewEarningsUsd?: number;
  count?: number;
  chatHistory?: LiveChatMessage[];
  previewFrame?: string;
  frameDataUrl?: string;
  hostName?: string;
  hostHandle?: string;
  hostAvatar?: string;
  hostVerified?: boolean;
  countryCode?: string;
  liveMode?: LiveMode;
  gameCategory?: string;
  goal?: LiveGoalState | null;
  poll?: LivePollState | null;
  game?: LiveMiniGameState | null;
  gameId?: string;
  choiceIndex?: number;
  isCorrect?: boolean;
  pointsAwarded?: number;
  correctIndex?: number;
  startedAt?: number;
  title?: string;
  summary?: LiveEndedSummary;
  gift?: LiveGiftDef;
  fromName?: string;
  fromHandle?: string;
  hostShareUsd?: number;
};

export type AppRealtimeEvent = {
  type: 'feed:new' | 'feed:counts' | 'feed:deleted' | 'notification:new';
  video?: Record<string, unknown>;
  id?: string;
  likesCount?: number;
  commentsCount?: number;
  viewsCount?: number;
  targetHandle?: string;
  notification?: Record<string, unknown>;
};

type SignalHandler = (msg: LiveSignalMessage) => void;
type AppEventHandler = (ev: AppRealtimeEvent) => void;

export function useLiveSocket(enabled = true) {
  const wsRef = useRef<WebSocket | null>(null);
  const signalHandlersRef = useRef<Set<SignalHandler>>(new Set());
  const appEventHandlersRef = useRef<Set<AppEventHandler>>(new Set());
  const [rooms, setRooms] = useState<LiveRoomSummary[]>([]);
  const [connected, setConnected] = useState(false);
  const [clientId, setClientId] = useState<string | null>(null);
  const [chatMessages, setChatMessages] = useState<LiveChatMessage[]>([]);
  const [activeViewerCount, setActiveViewerCount] = useState<number>(0);
  const [activeLikesCount, setActiveLikesCount] = useState<number>(0);
  const [activeTotalGiftUsd, setActiveTotalGiftUsd] = useState<number>(0);
  const [activeUniqueViewsCount, setActiveUniqueViewsCount] = useState<number>(0);
  const [activeViewEarningsUsd, setActiveViewEarningsUsd] = useState<number>(0);
  const [lastGiftEvent, setLastGiftEvent] = useState<LiveGiftEvent | null>(null);
  const [lastLikeEvent, setLastLikeEvent] = useState<LiveLikeEvent | null>(null);
  const [activeGoal, setActiveGoal] = useState<LiveGoalState | null>(null);
  const [activePoll, setActivePoll] = useState<LivePollState | null>(null);
  const [activeGame, setActiveGame] = useState<LiveMiniGameState | null>(null);
  const [lastGameResult, setLastGameResult] = useState<LiveGameAnswerResult | null>(null);
  const [endedSummary, setEndedSummary] = useState<LiveEndedSummary | null>(null);

  const sendRaw = useCallback((payload: Record<string, unknown>) => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return false;
    ws.send(JSON.stringify(payload));
    return true;
  }, []);

  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return;

    let closedByUnmount = false;
    let reconnectTimer: number | null = null;

    const connect = () => {
      if (closedByUnmount) return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${proto}//${window.location.host}/ws`);
      wsRef.current = ws;

      ws.onopen = () => {
        setConnected(true);
        const token = getAuthToken();
        if (token) {
          ws.send(JSON.stringify({ type: 'auth', token }));
        }
        ws.send(JSON.stringify({ type: 'live:list' }));
      };

      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(String(event.data));
          if (data.type === 'ws:welcome' && typeof data.clientId === 'string') {
            setClientId(data.clientId);
            if (Array.isArray(data.rooms)) setRooms(data.rooms);
          } else if (data.type === 'live:rooms' && Array.isArray(data.rooms)) {
            setRooms(data.rooms);
          } else if (data.type === 'live:state') {
            if (typeof data.viewerCount === 'number') {
              setActiveViewerCount(data.viewerCount);
            }
            if (typeof data.likesCount === 'number') {
              setActiveLikesCount(data.likesCount);
            }
            if (typeof data.totalGiftUsd === 'number') {
              setActiveTotalGiftUsd(data.totalGiftUsd);
            }
            if (typeof data.uniqueViewsCount === 'number') {
              setActiveUniqueViewsCount(data.uniqueViewsCount);
            }
            if (typeof data.totalViewEarningsUsd === 'number') {
              setActiveViewEarningsUsd(data.totalViewEarningsUsd);
            }
            if (Array.isArray(data.chatHistory)) {
              setChatMessages(data.chatHistory);
            }
            setActiveGoal(data.goal || null);
            setActivePoll(data.poll || null);
            setActiveGame(data.game || null);
            setLastGameResult(null);
            setEndedSummary(null);
            signalHandlersRef.current.forEach((fn) => fn(data));
          } else if (data.type === 'live:earnings') {
            if (typeof data.uniqueViewsCount === 'number') {
              setActiveUniqueViewsCount(data.uniqueViewsCount);
            }
            if (typeof data.totalViewEarningsUsd === 'number') {
              setActiveViewEarningsUsd(data.totalViewEarningsUsd);
            }
            if (typeof data.totalGiftUsd === 'number') {
              setActiveTotalGiftUsd(data.totalGiftUsd);
            }
          } else if (data.type === 'live:goal') {
            setActiveGoal(data.goal || null);
            signalHandlersRef.current.forEach((fn) => fn(data));
          } else if (data.type === 'live:poll') {
            setActivePoll(data.poll || null);
            signalHandlersRef.current.forEach((fn) => fn(data));
          } else if (data.type === 'live:game') {
            setActiveGame(data.game || null);
            signalHandlersRef.current.forEach((fn) => fn(data));
          } else if (data.type === 'live:game-result') {
            setLastGameResult({
              roomId: String(data.roomId || ''),
              gameId: String(data.gameId || ''),
              choiceIndex: Number(data.choiceIndex ?? -1),
              isCorrect: Boolean(data.isCorrect),
              pointsAwarded: Number(data.pointsAwarded || 0),
              correctIndex: Number(data.correctIndex ?? -1),
            });
            signalHandlersRef.current.forEach((fn) => fn(data));
          } else if (data.type === 'live:viewer-count') {
            if (typeof data.viewerCount === 'number') {
              setActiveViewerCount(data.viewerCount);
            }
            setRooms((prev) =>
              prev.map((r) =>
                r.roomId === data.roomId
                  ? { ...r, viewerCount: data.viewerCount }
                  : r
              )
            );
          } else if (data.type === 'live:chat' && data.message) {
            setChatMessages((prev) => [...prev.slice(-49), data.message]);
          } else if (data.type === 'live:like') {
            if (typeof data.likesCount === 'number') {
              setActiveLikesCount(data.likesCount);
            }
            setLastLikeEvent({
              id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              roomId: String(data.roomId || ''),
              likesCount: Number(data.likesCount || 0),
              count: Number(data.count || 1),
              fromName: String(data.fromName || 'Spectateur'),
            });
            signalHandlersRef.current.forEach((fn) => fn(data));
          } else if (data.type === 'live:gift' && data.gift) {
            if (typeof data.totalGiftUsd === 'number') {
              setActiveTotalGiftUsd(data.totalGiftUsd);
            }
            setLastGiftEvent({
              id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              roomId: String(data.roomId || ''),
              gift: data.gift as LiveGiftDef,
              fromName: String(data.fromName || 'Spectateur'),
              fromHandle: String(data.fromHandle || '@nexora'),
              hostShareUsd: Number(data.hostShareUsd || 0),
              totalGiftUsd: Number(data.totalGiftUsd || 0),
            });
            signalHandlersRef.current.forEach((fn) => fn(data));
          } else if (data.type === 'live:ended') {
            if (data.summary && typeof data.summary === 'object') {
              setEndedSummary(data.summary as LiveEndedSummary);
            }
            signalHandlersRef.current.forEach((fn) => fn(data));
          } else if (
            data.type === 'feed:new' ||
            data.type === 'feed:counts' ||
            data.type === 'feed:deleted' ||
            data.type === 'notification:new'
          ) {
            appEventHandlersRef.current.forEach((fn) => fn(data as AppRealtimeEvent));
          } else if (
            data.type === 'rtc:offer' ||
            data.type === 'rtc:answer' ||
            data.type === 'rtc:ice' ||
            data.type === 'live:viewer-joined' ||
            data.type === 'live:viewer-left' ||
            data.type === 'live:frame'
          ) {
            signalHandlersRef.current.forEach((fn) => fn(data));
          }
        } catch {
          // Ignore malformed WS message
        }
      };

      ws.onclose = () => {
        setConnected(false);
        wsRef.current = null;
        if (!closedByUnmount) {
          reconnectTimer = window.setTimeout(connect, 2200);
        }
      };
    };

    connect();

    return () => {
      closedByUnmount = true;
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [enabled]);

  const subscribeSignal = useCallback((handler: SignalHandler) => {
    signalHandlersRef.current.add(handler);
    return () => {
      signalHandlersRef.current.delete(handler);
    };
  }, []);

  const subscribeAppEvent = useCallback((handler: AppEventHandler) => {
    appEventHandlersRef.current.add(handler);
    return () => {
      appEventHandlersRef.current.delete(handler);
    };
  }, []);

  const syncAuth = useCallback(
    (token: string | null) => {
      if (token) {
        sendRaw({ type: 'auth', token });
      }
    },
    [sendRaw]
  );

  const resetChat = useCallback(() => {
    setChatMessages([]);
    setActiveViewerCount(0);
    setActiveLikesCount(0);
    setActiveTotalGiftUsd(0);
    setActiveUniqueViewsCount(0);
    setActiveViewEarningsUsd(0);
    setLastGiftEvent(null);
    setLastLikeEvent(null);
    setActiveGoal(null);
    setActivePoll(null);
    setActiveGame(null);
    setLastGameResult(null);
    setEndedSummary(null);
  }, []);

  return {
    connected,
    clientId,
    rooms,
    chatMessages,
    activeViewerCount,
    activeLikesCount,
    activeTotalGiftUsd,
    activeUniqueViewsCount,
    activeViewEarningsUsd,
    activeGoal,
    activePoll,
    activeGame,
    lastGameResult,
    lastGiftEvent,
    lastLikeEvent,
    endedSummary,
    sendRaw,
    subscribeSignal,
    subscribeAppEvent,
    syncAuth,
    resetChat,
  };
}
