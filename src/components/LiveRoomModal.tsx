import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Forward,
  Gamepad2,
  Gift,
  Heart,
  Link2,
  MessageSquareText,
  Mic,
  MicOff,
  Monitor,
  MonitorOff,
  MoreHorizontal,
  Power,
  RefreshCw,
  Send,
  Share2,
  Target,
  User,
  UserCheck,
  UserPlus,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type {
  LiveChatMessage,
  LiveGoalState,
  LiveMiniGameState,
  LiveMode,
  LivePollState,
  LiveRoomSummary,
  ResolvedVideoQuality,
} from '../types/nexora';
import { VerifiedBadge } from './NexoraLogo';
import { TTLiveTvIcon } from './TikTokIcons';
import type {
  LiveEndedSummary,
  LiveGameAnswerResult,
  LiveGiftEvent,
  LiveLikeEvent,
  LiveSignalMessage,
} from '../hooks/useLiveSocket';
import { LIVE_GIFT_HOST_SHARE, LIVE_GIFTS, type LiveGiftDef } from '../data/liveGifts';
import { formatUsdAmount, formatUsdAsLocal } from '../data/countriesAndPayments';
import { getLiveModeDef } from '../data/livePresets';
import {
  LiveGameCard,
  LiveGoalBar,
  LiveInteractionDrawer,
  LivePollCard,
} from './LiveGamesPanel';
import { apiFetch, readJsonResponse } from '../utils/apiClient';

interface LiveSocketBridge {
  connected: boolean;
  clientId: string | null;
  chatMessages: LiveChatMessage[];
  activeViewerCount: number;
  activeLikesCount: number;
  activeTotalGiftUsd: number;
  activeUniqueViewsCount?: number;
  activeViewEarningsUsd?: number;
  activeGoal: LiveGoalState | null;
  activePoll: LivePollState | null;
  activeGame: LiveMiniGameState | null;
  lastGameResult: LiveGameAnswerResult | null;
  lastGiftEvent: LiveGiftEvent | null;
  lastLikeEvent: LiveLikeEvent | null;
  endedSummary: LiveEndedSummary | null;
  sendRaw: (payload: Record<string, unknown>) => boolean;
  subscribeSignal: (handler: (msg: LiveSignalMessage) => void) => () => void;
  resetChat: () => void;
}

interface LiveRoomModalProps {
  mode: 'host' | 'viewer';
  roomId: string | null;
  roomSummary?: LiveRoomSummary | null;
  initialTitle?: string;
  initialLiveMode?: LiveMode;
  initialGameCategory?: string;
  initialGoalUsd?: number;
  initialGoalLabel?: string;
  initialQuality?: '720p' | '1080p';
  networkQuality?: ResolvedVideoQuality;
  dataSaver?: boolean;
  currentUserHandle: string;
  currentUserName: string;
  currentUserAvatar?: string;
  currentUserCountryCode?: string;
  currentUserVerified?: boolean;
  isAuthenticated: boolean;
  isFollowingHost?: boolean;
  liveSocket: LiveSocketBridge;
  onRequireAuth: () => void;
  onToggleFollowHost?: (hostHandle: string, nextFollowed: boolean) => void;
  onOpenHostProfile?: (hostHandle: string) => void;
  onGiftCompleted?: () => void;
  onOpenGift?: () => void;
  onClose: () => void;
}

interface FloatingHeart {
  id: number;
  rightOffset: number;
  size: number;
  color: string;
}

const HEART_COLORS = ['#FE2C55', '#25F4EE', '#FFD166', '#FF6B9D'];

function buildIceServers(): RTCIceServer[] {
  const servers: RTCIceServer[] = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ];
  const turnUrl = import.meta.env.VITE_TURN_URL?.trim();
  if (turnUrl) {
    servers.push({
      urls: turnUrl,
      username: import.meta.env.VITE_TURN_USERNAME?.trim() || undefined,
      credential: import.meta.env.VITE_TURN_CREDENTIAL?.trim() || undefined,
    });
  }
  return servers;
}

function formatDuration(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const rem = safe % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

const LIVE_BITRATE_MAP: Record<
  ResolvedVideoQuality,
  {
    width: number;
    height: number;
    maxBitrate: number;
    maxFramerate: number;
    scaleDown: number;
    frameWidth: number;
    frameQ: number;
    frameIntervalMs: number;
  }
> = {
  '144p': { width: 144, height: 256, maxBitrate: 120_000, maxFramerate: 15, scaleDown: 4, frameWidth: 160, frameQ: 0.32, frameIntervalMs: 8000 },
  '240p': { width: 240, height: 426, maxBitrate: 220_000, maxFramerate: 20, scaleDown: 3, frameWidth: 200, frameQ: 0.36, frameIntervalMs: 6000 },
  '360p': { width: 360, height: 640, maxBitrate: 420_000, maxFramerate: 24, scaleDown: 2, frameWidth: 240, frameQ: 0.4, frameIntervalMs: 5000 },
  '480p': { width: 480, height: 854, maxBitrate: 750_000, maxFramerate: 24, scaleDown: 1.5, frameWidth: 280, frameQ: 0.44, frameIntervalMs: 4200 },
  '720p': { width: 720, height: 1280, maxBitrate: 1_500_000, maxFramerate: 30, scaleDown: 1, frameWidth: 320, frameQ: 0.48, frameIntervalMs: 3500 },
  '1080p': { width: 1080, height: 1920, maxBitrate: 2_800_000, maxFramerate: 30, scaleDown: 1, frameWidth: 320, frameQ: 0.5, frameIntervalMs: 3500 },
};

const LIVE_CYCLE_ORDER: ResolvedVideoQuality[] = ['144p', '240p', '360p', '480p', '720p'];

function applyPeerVideoBitrate(pc: RTCPeerConnection, quality: ResolvedVideoQuality): void {
  const spec = LIVE_BITRATE_MAP[quality] || LIVE_BITRATE_MAP['480p'];
  for (const sender of pc.getSenders()) {
    if (sender.track?.kind !== 'video') continue;
    try {
      const params = sender.getParameters();
      if (!params.encodings || params.encodings.length === 0) {
        params.encodings = [{}];
      }
      params.encodings[0].maxBitrate = spec.maxBitrate;
      params.encodings[0].maxFramerate = spec.maxFramerate;
      params.encodings[0].scaleResolutionDownBy = spec.scaleDown;
      void sender.setParameters(params).catch(() => {});
    } catch {
      // Ignore browsers that do not support setParameters yet
    }
  }
}

export function LiveRoomModal({
  mode,
  roomId: initialRoomId,
  roomSummary,
  initialTitle,
  initialLiveMode = 'cam',
  initialGameCategory,
  initialGoalUsd,
  initialGoalLabel,
  initialQuality = '720p',
  networkQuality = '480p',
  dataSaver = false,
  currentUserHandle,
  currentUserName,
  currentUserAvatar,
  currentUserCountryCode = 'CI',
  currentUserVerified,
  isAuthenticated,
  isFollowingHost = false,
  liveSocket,
  onRequireAuth,
  onToggleFollowHost,
  onOpenHostProfile,
  onGiftCompleted,
  onClose,
}: LiveRoomModalProps) {
  const [liveQualityOverride, setLiveQualityOverride] = useState<ResolvedVideoQuality | null>(null);
  const effectiveLiveQuality: ResolvedVideoQuality =
    liveQualityOverride ??
    (dataSaver
      ? networkQuality === '144p'
        ? '144p'
        : '240p'
      : mode === 'host'
        ? initialQuality === '1080p' && (networkQuality === '720p' || networkQuality === '1080p')
          ? '1080p'
          : networkQuality
        : networkQuality);
  const effectiveLiveQualityRef = useRef<ResolvedVideoQuality>(effectiveLiveQuality);
  useEffect(() => {
    effectiveLiveQualityRef.current = effectiveLiveQuality;
    if (mode === 'viewer' && activeRoomIdRef.current && liveSocket.connected) {
      liveSocket.sendRaw({
        type: 'live:quality',
        roomId: activeRoomIdRef.current,
        quality: effectiveLiveQuality,
      });
    }
  }, [effectiveLiveQuality, mode, liveSocket.connected, liveSocket]);
  const [activeRoomId, setActiveRoomId] = useState<string | null>(initialRoomId);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [micMuted, setMicMuted] = useState(false);
  const [viewerMuted, setViewerMuted] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [liveEnded, setLiveEnded] = useState(false);
  const [localSummary, setLocalSummary] = useState<LiveEndedSummary | null>(null);
  const [fallbackFrame, setFallbackFrame] = useState<string | undefined>(
    roomSummary?.previewFrame
  );
  const [hasRemoteStream, setHasRemoteStream] = useState(false);
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [gamesDrawerOpen, setGamesDrawerOpen] = useState(false);
  const [votedPollMap, setVotedPollMap] = useState<Record<string, string>>({});
  const [answeredGameMap, setAnsweredGameMap] = useState<Record<string, number>>({});
  const [chatText, setChatText] = useState('');
  const [hostMeta, setHostMeta] = useState<{
    hostName: string;
    hostHandle: string;
    hostAvatar?: string;
    hostVerified?: boolean;
    liveMode: LiveMode;
    gameCategory?: string;
    startedAt?: number;
  }>({
    hostName: mode === 'host' ? currentUserName : roomSummary?.hostName || 'LIVE NEXORA',
    hostHandle: mode === 'host' ? currentUserHandle : roomSummary?.hostHandle || '@nexora',
    hostAvatar: mode === 'host' ? currentUserAvatar : roomSummary?.hostAvatar,
    hostVerified:
      mode === 'host'
        ? Boolean(currentUserVerified || currentUserHandle.toLowerCase() === '@nexora')
        : Boolean(roomSummary?.hostVerified || roomSummary?.hostHandle === '@nexora'),
    liveMode: mode === 'host' ? initialLiveMode : roomSummary?.liveMode || 'cam',
    gameCategory: mode === 'host' ? initialGameCategory : roomSummary?.gameCategory,
    startedAt: mode === 'host' ? Date.now() : roomSummary?.startedAt,
  });
  const [elapsedSec, setElapsedSec] = useState(0);
  const [giftTrayOpen, setGiftTrayOpen] = useState(false);
  const [selectedGiftId, setSelectedGiftId] = useState<string>(LIVE_GIFTS[0]?.id || 'rose');
  const [giftQty, setGiftQty] = useState<number>(1);
  const [sendingGiftId, setSendingGiftId] = useState<string | null>(null);
  const [giftFeedback, setGiftFeedback] = useState<string | null>(null);
  const [activeBanner, setActiveBanner] = useState<LiveGiftEvent | null>(null);
  const [hearts, setHearts] = useState<FloatingHeart[]>([]);
  const [shareCopied, setShareCopied] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const pipVideoRef = useRef<HTMLVideoElement | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const peerMapRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const viewerPeerRef = useRef<RTCPeerConnection | null>(null);
  const activeRoomIdRef = useRef<string | null>(initialRoomId);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const startedSentRef = useRef(false);
  const joinedSentRef = useRef(false);
  const heartSeqRef = useRef(0);
  const lastTapRef = useRef(0);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const chatInputRef = useRef<HTMLInputElement | null>(null);

  const iceServers = useMemo(() => buildIceServers(), []);

  useEffect(() => {
    activeRoomIdRef.current = activeRoomId;
  }, [activeRoomId]);

  // Live duration timer
  useEffect(() => {
    if (liveEnded) return;
    const base = hostMeta.startedAt || Date.now();
    const update = () => setElapsedSec(Math.max(0, Math.floor((Date.now() - base) / 1000)));
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [hostMeta.startedAt, liveEnded]);

  // Auto-scroll live chat
  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [liveSocket.chatMessages]);

  const spawnHearts = (count = 2) => {
    const additions: FloatingHeart[] = [];
    for (let i = 0; i < Math.min(5, Math.max(1, count)); i++) {
      heartSeqRef.current += 1;
      additions.push({
        id: heartSeqRef.current,
        rightOffset: 8 + Math.random() * 44,
        size: 18 + Math.round(Math.random() * 14),
        color: HEART_COLORS[heartSeqRef.current % HEART_COLORS.length],
      });
    }
    setHearts((prev) => [...prev.slice(-18), ...additions]);
    window.setTimeout(() => {
      const ids = new Set(additions.map((h) => h.id));
      setHearts((prev) => prev.filter((h) => !ids.has(h.id)));
    }, 1100);
  };

  // React to incoming like events with floating hearts
  useEffect(() => {
    if (!liveSocket.lastLikeEvent) return;
    if (activeRoomIdRef.current && liveSocket.lastLikeEvent.roomId !== activeRoomIdRef.current) {
      return;
    }
    spawnHearts(Math.min(3, liveSocket.lastLikeEvent.count || 1));
  }, [liveSocket.lastLikeEvent]);

  // React to incoming gift events with an animated gift banner
  useEffect(() => {
    if (!liveSocket.lastGiftEvent) return;
    if (activeRoomIdRef.current && liveSocket.lastGiftEvent.roomId !== activeRoomIdRef.current) {
      return;
    }
    setActiveBanner(liveSocket.lastGiftEvent);
    spawnHearts(4);
    const timer = window.setTimeout(() => {
      setActiveBanner((curr) =>
        curr?.id === liveSocket.lastGiftEvent?.id ? null : curr
      );
    }, 3600);
    return () => window.clearTimeout(timer);
  }, [liveSocket.lastGiftEvent]);

  const stopAllPeers = () => {
    for (const pc of peerMapRef.current.values()) {
      pc.close();
    }
    peerMapRef.current.clear();
    if (viewerPeerRef.current) {
      viewerPeerRef.current.close();
      viewerPeerRef.current = null;
    }
  };

  const stopLocalMedia = () => {
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((t) => t.stop());
      screenStreamRef.current = null;
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
  };

  // Queue host live:start once WS is connected
  useEffect(() => {
    if (mode !== 'host' || !liveSocket.connected || startedSentRef.current) return;
    startedSentRef.current = true;
    liveSocket.sendRaw({
      type: 'live:start',
      title: initialTitle || getLiveModeDef(initialLiveMode).defaultTitle,
      liveMode: initialLiveMode,
      gameCategory: initialLiveMode === 'gaming' ? initialGameCategory : undefined,
      goalUsd: initialGoalUsd && initialGoalUsd > 0 ? initialGoalUsd : undefined,
      goalLabel: initialGoalLabel,
    });
  }, [
    mode,
    liveSocket.connected,
    initialTitle,
    initialLiveMode,
    initialGameCategory,
    initialGoalUsd,
    initialGoalLabel,
    liveSocket,
  ]);

  // Queue viewer live:join once WS is connected
  useEffect(() => {
    if (mode !== 'viewer' || !initialRoomId || !liveSocket.connected || joinedSentRef.current) return;
    joinedSentRef.current = true;
    liveSocket.sendRaw({ type: 'live:join', roomId: initialRoomId });
  }, [mode, initialRoomId, liveSocket.connected, liveSocket]);

  // Host camera initialization (with audio-optional fallback) + frame broadcast
  useEffect(() => {
    if (mode !== 'host') return;
    let cancelled = false;
    let frameTimer: number | null = null;

    const startHostBroadcast = async () => {
      setCameraError(null);
      liveSocket.resetChat();

      if (navigator.mediaDevices?.getUserMedia) {
        const isAudioOnly = initialLiveMode === 'audio';
        const capSpec = LIVE_BITRATE_MAP[effectiveLiveQualityRef.current] || LIVE_BITRATE_MAP['480p'];
        const targetWidth = capSpec.width;
        const targetHeight = capSpec.height;
        try {
          const stream = await navigator.mediaDevices.getUserMedia(
            isAudioOnly
              ? { video: false, audio: true }
              : {
                  video: {
                    facingMode,
                    width: { ideal: targetWidth },
                    height: { ideal: targetHeight },
                    frameRate: { ideal: capSpec.maxFramerate, max: 30 },
                  },
                  audio: true,
                }
          );
          if (cancelled) {
            stream.getTracks().forEach((t) => t.stop());
            return;
          }
          localStreamRef.current = stream;
          if (!isAudioOnly && videoRef.current) {
            videoRef.current.srcObject = stream;
          }
        } catch {
          if (isAudioOnly) {
            setCameraError('Micro non autorisé : activez le micro pour parler dans le salon audio.');
          } else {
            // Retry video-only if microphone permission was blocked
            try {
              const videoOnly = await navigator.mediaDevices.getUserMedia({
                video: {
                  facingMode,
                  width: { ideal: targetWidth },
                  height: { ideal: targetHeight },
                  frameRate: { ideal: capSpec.maxFramerate, max: 30 },
                },
                audio: false,
              });
              if (cancelled) {
                videoOnly.getTracks().forEach((t) => t.stop());
                return;
              }
              localStreamRef.current = videoOnly;
              setMicMuted(true);
              if (videoRef.current) {
                videoRef.current.srcObject = videoOnly;
              }
              setCameraError('Micro coupé : diffusion vidéo seule active.');
            } catch {
              setCameraError(
                'Caméra ou micro bloqué. Activez l’autorisation dans votre navigateur pour diffuser en vidéo.'
              );
            }
          }
        }
      } else {
        setCameraError('Diffusion caméra non supportée sur ce navigateur.');
      }

      // Adaptive lightweight fallback frame broadcast (scales down resolution, JPEG quality & interval on weak networks)
      const scheduleNextFrame = () => {
        if (cancelled) return;
        const spec = LIVE_BITRATE_MAP[effectiveLiveQualityRef.current] || LIVE_BITRATE_MAP['480p'];
        const hasPeers = peerMapRef.current.size > 0;
        const interval = hasPeers ? Math.max(spec.frameIntervalMs, 9000) : spec.frameIntervalMs;
        frameTimer = window.setTimeout(() => {
          if (cancelled) return;
          if (typeof document === 'undefined' || document.visibilityState === 'visible') {
            const vid = videoRef.current;
            const rId = activeRoomIdRef.current;
            if (vid && rId && vid.videoWidth > 0) {
              if (!canvasRef.current) {
                canvasRef.current = document.createElement('canvas');
              }
              const canvas = canvasRef.current;
              const targetW = spec.frameWidth;
              const targetH = Math.round((vid.videoHeight / vid.videoWidth) * targetW) || 360;
              canvas.width = targetW;
              canvas.height = targetH;
              const ctx = canvas.getContext('2d');
              if (ctx) {
                ctx.drawImage(vid, 0, 0, targetW, targetH);
                const frameDataUrl = canvas.toDataURL('image/jpeg', spec.frameQ);
                liveSocket.sendRaw({
                  type: 'live:frame',
                  roomId: rId,
                  frameDataUrl,
                });
              }
            }
          }
          scheduleNextFrame();
        }, interval);
      };
      scheduleNextFrame();
    };

    startHostBroadcast();

    return () => {
      cancelled = true;
      startedSentRef.current = false;
      if (frameTimer !== null) window.clearTimeout(frameTimer);
      liveSocket.sendRaw({ type: 'live:stop' });
      stopAllPeers();
      stopLocalMedia();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  const handleSwitchCamera = async () => {
    if (mode !== 'host' || !navigator.mediaDevices?.getUserMedia) return;
    const nextFacing = facingMode === 'user' ? 'environment' : 'user';
    setFacingMode(nextFacing);
    try {
      const nextStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: nextFacing, width: { ideal: 720 }, height: { ideal: 1280 } },
        audio: !micMuted,
      });
      const prevStream = localStreamRef.current;
      localStreamRef.current = nextStream;
      if (videoRef.current) {
        videoRef.current.srcObject = nextStream;
      }
      const nextVideoTrack = nextStream.getVideoTracks()[0];
      const nextAudioTrack = nextStream.getAudioTracks()[0];
      if (nextAudioTrack) nextAudioTrack.enabled = !micMuted;
      for (const pc of peerMapRef.current.values()) {
        for (const sender of pc.getSenders()) {
          if (sender.track?.kind === 'video' && nextVideoTrack) {
            sender.replaceTrack(nextVideoTrack).catch(() => {});
          }
          if (sender.track?.kind === 'audio' && nextAudioTrack) {
            sender.replaceTrack(nextAudioTrack).catch(() => {});
          }
        }
      }
      prevStream?.getTracks().forEach((t) => t.stop());
    } catch {
      setCameraError('Impossible de basculer la caméra sur cet appareil.');
    }
  };

  const toggleHostMic = () => {
    const next = !micMuted;
    setMicMuted(next);
    if (localStreamRef.current) {
      localStreamRef.current.getAudioTracks().forEach((t) => {
        t.enabled = !next;
      });
    }
  };

  const replaceOutboundVideoTrack = (track: MediaStreamTrack | undefined) => {
    if (!track) return;
    for (const pc of peerMapRef.current.values()) {
      for (const sender of pc.getSenders()) {
        if (sender.track?.kind === 'video') {
          sender.replaceTrack(track).catch(() => {});
        }
      }
    }
  };

  const stopScreenShare = () => {
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((t) => t.stop());
      screenStreamRef.current = null;
    }
    setIsScreenSharing(false);
    const camTrack = localStreamRef.current?.getVideoTracks()[0];
    if (videoRef.current && localStreamRef.current) {
      videoRef.current.srcObject = localStreamRef.current;
    }
    replaceOutboundVideoTrack(camTrack);
  };

  const handleToggleScreenShare = async () => {
    if (mode !== 'host') return;
    if (isScreenSharing) {
      stopScreenShare();
      return;
    }
    if (!navigator.mediaDevices?.getDisplayMedia) {
      setCameraError(
        'Le partage d’écran n’est pas disponible sur ce mobile. Utilisez un ordinateur ou la caméra.'
      );
      return;
    }
    try {
      const displayStream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: 30, max: 60 } },
        audio: true,
      });
      screenStreamRef.current = displayStream;
      setIsScreenSharing(true);
      setCameraError(null);
      if (videoRef.current) {
        videoRef.current.srcObject = displayStream;
      }
      if (pipVideoRef.current && localStreamRef.current) {
        pipVideoRef.current.srcObject = localStreamRef.current;
      }
      const screenTrack = displayStream.getVideoTracks()[0];
      replaceOutboundVideoTrack(screenTrack);
      if (screenTrack) {
        screenTrack.addEventListener('ended', () => {
          stopScreenShare();
        });
      }
    } catch {
      setCameraError('Partage d’écran annulé ou refusé.');
    }
  };

  // Keep PIP camera preview synced whenever screen share starts
  useEffect(() => {
    if (isScreenSharing && pipVideoRef.current && localStreamRef.current) {
      pipVideoRef.current.srcObject = localStreamRef.current;
      pipVideoRef.current.play().catch(() => {});
    }
  }, [isScreenSharing]);

  // Viewer join & WebRTC signaling subscription
  useEffect(() => {
    if (mode === 'viewer' && initialRoomId) {
      liveSocket.resetChat();
      setActiveRoomId(initialRoomId);
      joinedSentRef.current = false;
      if (liveSocket.connected) {
        joinedSentRef.current = true;
        liveSocket.sendRaw({ type: 'live:join', roomId: initialRoomId });
      }
    }

    const unsubscribe = liveSocket.subscribeSignal(async (msg) => {
      if (msg.type === 'live:state' && msg.roomId) {
        setActiveRoomId(msg.roomId);
        activeRoomIdRef.current = msg.roomId;
        if (msg.previewFrame) {
          setFallbackFrame(msg.previewFrame);
        }
        setHostMeta((prev) => ({
          hostName: msg.hostName || prev.hostName,
          hostHandle: msg.hostHandle || prev.hostHandle,
          hostAvatar: msg.hostAvatar || prev.hostAvatar,
          hostVerified:
            typeof msg.hostVerified === 'boolean' ? msg.hostVerified : prev.hostVerified,
          liveMode: msg.liveMode || prev.liveMode,
          gameCategory: msg.gameCategory || prev.gameCategory,
          startedAt: msg.startedAt || prev.startedAt,
        }));
      }

      if (msg.type === 'live:frame' && msg.roomId === activeRoomIdRef.current && msg.frameDataUrl) {
        setFallbackFrame(msg.frameDataUrl);
      }

      if (msg.type === 'live:ended' && (!msg.roomId || msg.roomId === activeRoomIdRef.current)) {
        if (msg.summary) {
          setLocalSummary(msg.summary);
        }
        setLiveEnded(true);
        stopAllPeers();
        stopLocalMedia();
      }

      // HOST receives a new viewer -> create WebRTC offer
      if (
        mode === 'host' &&
        msg.type === 'live:viewer-joined' &&
        msg.fromId &&
        msg.roomId === activeRoomIdRef.current
      ) {
        const viewerId = msg.fromId;
        const pc = new RTCPeerConnection({ iceServers });
        peerMapRef.current.set(viewerId, pc);

        if (localStreamRef.current) {
          for (const track of localStreamRef.current.getTracks()) {
            pc.addTrack(track, localStreamRef.current);
          }
        }
        applyPeerVideoBitrate(pc, effectiveLiveQualityRef.current);

        pc.onicecandidate = (ev) => {
          if (ev.candidate && activeRoomIdRef.current) {
            liveSocket.sendRaw({
              type: 'rtc:ice',
              roomId: activeRoomIdRef.current,
              targetId: viewerId,
              candidate: ev.candidate.toJSON(),
            });
          }
        };

        try {
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          liveSocket.sendRaw({
            type: 'rtc:offer',
            roomId: msg.roomId,
            targetId: viewerId,
            sdp: offer,
          });
        } catch {
          // Viewer still sees live JPEG frames & chat
        }
      }

      if (mode === 'host' && msg.type === 'live:quality' && msg.fromId && msg.quality) {
        const pc = peerMapRef.current.get(msg.fromId);
        if (pc) {
          applyPeerVideoBitrate(pc, msg.quality);
        }
      }

      if (mode === 'host' && msg.type === 'live:viewer-left' && msg.fromId) {
        const pc = peerMapRef.current.get(msg.fromId);
        if (pc) {
          pc.close();
          peerMapRef.current.delete(msg.fromId);
        }
      }

      if (mode === 'host' && msg.type === 'rtc:answer' && msg.fromId && msg.sdp) {
        const pc = peerMapRef.current.get(msg.fromId);
        if (pc) {
          await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp)).catch(() => {});
          applyPeerVideoBitrate(pc, effectiveLiveQualityRef.current);
        }
      }

      if (mode === 'host' && msg.type === 'rtc:ice' && msg.fromId && msg.candidate) {
        const pc = peerMapRef.current.get(msg.fromId);
        if (pc) {
          await pc.addIceCandidate(new RTCIceCandidate(msg.candidate)).catch(() => {});
        }
      }

      // VIEWER receives offer from host
      if (mode === 'viewer' && msg.type === 'rtc:offer' && msg.fromId && msg.sdp) {
        const hostId = msg.fromId;
        if (viewerPeerRef.current) {
          viewerPeerRef.current.close();
        }
        const pc = new RTCPeerConnection({ iceServers });
        viewerPeerRef.current = pc;

        pc.ontrack = (ev) => {
          const remoteStream = ev.streams[0];
          if (remoteStream && videoRef.current) {
            videoRef.current.srcObject = remoteStream;
            setHasRemoteStream(true);
            videoRef.current.play().catch(() => {});
          }
        };

        pc.onicecandidate = (ev) => {
          if (ev.candidate && activeRoomIdRef.current) {
            liveSocket.sendRaw({
              type: 'rtc:ice',
              roomId: activeRoomIdRef.current,
              targetId: hostId,
              candidate: ev.candidate.toJSON(),
            });
          }
        };

        try {
          await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          liveSocket.sendRaw({
            type: 'rtc:answer',
            roomId: msg.roomId,
            targetId: hostId,
            sdp: answer,
          });
        } catch {
          // Fallback to previewFrame stream
        }
      }

      if (mode === 'viewer' && msg.type === 'rtc:ice' && msg.candidate && viewerPeerRef.current) {
        await viewerPeerRef.current
          .addIceCandidate(new RTCIceCandidate(msg.candidate))
          .catch(() => {});
      }
    });

    return () => {
      unsubscribe();
      if (mode === 'viewer') {
        joinedSentRef.current = false;
        liveSocket.sendRaw({ type: 'live:leave' });
        stopAllPeers();
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, initialRoomId]);

  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) {
      onRequireAuth();
      return;
    }
    const clean = chatText.trim();
    if (!clean || !activeRoomId) return;
    liveSocket.sendRaw({
      type: 'live:chat',
      roomId: activeRoomId,
      text: clean,
    });
    setChatText('');
  };

  const handleSendLike = (count = 1) => {
    if (!activeRoomId) return;
    spawnHearts(count);
    liveSocket.sendRaw({
      type: 'live:like',
      roomId: activeRoomId,
      count,
    });
  };

  const handleStageTap = () => {
    const now = Date.now();
    if (now - lastTapRef.current < 280) {
      handleSendLike(2);
    }
    lastTapRef.current = now;
  };

  const handleSendGift = async (gift: LiveGiftDef, qty = 1) => {
    if (!isAuthenticated) {
      setGiftTrayOpen(false);
      onRequireAuth();
      return;
    }
    if (!activeRoomId || sendingGiftId) return;
    setSendingGiftId(gift.id);
    setGiftFeedback(null);
    try {
      const res = await apiFetch('/api/live/gift', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roomId: activeRoomId, giftId: gift.id, quantity: qty }),
      });
      const parsed = await readJsonResponse<{
        ok?: boolean;
        error?: string;
        hostShareUsd?: number;
      }>(res);
      if (parsed.isProxyRedirect) {
        setGiftFeedback(
          'Requête bloquée par l’aperçu. Déployez sur Render ou rechargez dans AI Studio.'
        );
        return;
      }
      if (!res.ok) {
        setGiftFeedback(parsed.data?.error || 'Envoi du cadeau impossible.');
        return;
      }
      setGiftFeedback(
        `${gift.emoji} ${qty} x ${gift.label} envoyé ! (${formatUsdAmount(parsed.data?.hostShareUsd ?? gift.usd * qty * LIVE_GIFT_HOST_SHARE)} crédités au créateur)`
      );
      onGiftCompleted?.();
      window.setTimeout(() => {
        setGiftFeedback(null);
      }, 2400);
    } catch {
      setGiftFeedback('Erreur réseau lors de l’envoi du cadeau.');
    } finally {
      setSendingGiftId(null);
    }
  };

  const handleShareLive = () => {
    const text = `Regarde le LIVE de ${hostMeta.hostName} (${hostMeta.hostHandle}) sur NEXORA !`;
    const url = window.location.origin;
    if (navigator.share) {
      navigator.share({ title: 'NEXORA LIVE', text, url }).catch(() => {});
      return;
    }
    navigator.clipboard?.writeText(`${text} ${url}`).catch(() => {});
    setShareCopied(true);
    window.setTimeout(() => setShareCopied(false), 1800);
  };

  const handleEndHostLive = () => {
    if (mode === 'host' && !liveEnded) {
      setLocalSummary({
        durationSec: elapsedSec,
        peakViewers: liveSocket.activeViewerCount,
        likesCount: liveSocket.activeLikesCount,
        totalGiftUsd: liveSocket.activeTotalGiftUsd,
      });
      liveSocket.sendRaw({ type: 'live:stop' });
      stopAllPeers();
      stopLocalMedia();
      setLiveEnded(true);
      return;
    }
    handleCloseModal();
  };

  const handleCloseModal = () => {
    if (mode === 'host' && !liveEnded) {
      liveSocket.sendRaw({ type: 'live:stop' });
    } else if (mode === 'viewer') {
      liveSocket.sendRaw({ type: 'live:leave' });
    }
    stopAllPeers();
    stopLocalMedia();
    onClose();
  };

  const hostTitle =
    initialTitle || roomSummary?.title || 'Diffusion en direct sur NEXORA';
  const summary = liveSocket.endedSummary || localSummary;
  const hostShareTotalUsd = Math.round(liveSocket.activeTotalGiftUsd * LIVE_GIFT_HOST_SHARE * 100) / 100;

  return (
    <div className="fixed inset-0 z-50 bg-black text-white flex items-center justify-center select-none overflow-hidden">
      <div
        className={`relative w-full h-full overflow-hidden bg-black ${
          !liveEnded && (isScreenSharing || hostMeta.liveMode === 'gaming')
            ? 'md:max-w-5xl'
            : 'md:max-w-[calc(100dvh*9/16)] md:max-h-[100dvh]'
        }`}
        onClick={liveEnded ? undefined : handleStageTap}
      >
        {liveEnded ? (
          <div className="w-full h-full flex flex-col items-center justify-center px-6 py-10 bg-neutral-950">
            <div className="w-full max-w-sm text-center space-y-6">
              <div className="w-16 h-16 rounded-full bg-[#FE2C55]/15 border border-[#FE2C55]/30 flex items-center justify-center mx-auto">
                <TTLiveTvIcon className="w-8 h-8 text-[#FE2C55]" />
              </div>
              <div className="space-y-1.5">
                <h2 className="font-display font-bold text-2xl tracking-tight text-white">
                  {mode === 'host' ? 'LIVE terminé' : 'Ce LIVE est terminé'}
                </h2>
                <p className="text-sm text-neutral-400">
                  {mode === 'host'
                    ? 'Tes cadeaux (50 %) et tes gains sur les vues LIVE ont été crédités dans ton solde créateur.'
                    : 'Merci d’avoir regardé ce direct sur NEXORA.'}
                </p>
              </div>

              {summary && (
                <div className="space-y-2.5 text-left">
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="p-4 rounded-2xl bg-white/[0.04] border border-white/10">
                      <span className="text-xs text-neutral-400 block">Durée</span>
                      <span className="font-mono-num tabular-nums font-bold text-lg text-white mt-0.5 block">
                        {formatDuration(summary.durationSec)}
                      </span>
                    </div>
                    <div className="p-4 rounded-2xl bg-white/[0.04] border border-white/10">
                      <span className="text-xs text-neutral-400 block">Pic spectateurs</span>
                      <span className="font-mono-num tabular-nums font-bold text-lg text-[#25F4EE] mt-0.5 block">
                        {summary.peakViewers}
                      </span>
                    </div>
                    <div className="p-4 rounded-2xl bg-white/[0.04] border border-white/10">
                      <span className="text-xs text-neutral-400 block">Vues uniques</span>
                      <span className="font-mono-num tabular-nums font-bold text-lg text-white mt-0.5 block">
                        {summary.uniqueViewsCount ?? summary.peakViewers}
                      </span>
                    </div>
                    <div className="p-4 rounded-2xl bg-white/[0.04] border border-white/10">
                      <span className="text-xs text-neutral-400 block">J&apos;aime reçus</span>
                      <span className="font-mono-num tabular-nums font-bold text-lg text-[#FE2C55] mt-0.5 block">
                        {summary.likesCount}
                      </span>
                    </div>
                  </div>
                  {mode === 'host' && (
                    <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-400/25 flex items-center justify-between gap-3">
                      <div>
                        <span className="text-[11px] font-semibold text-emerald-300 uppercase tracking-wide block">
                          Gains crédités (Cadeaux + Vues LIVE)
                        </span>
                        <span className="text-[11px] text-neutral-300 block mt-0.5">
                          Cadeaux : {formatUsdAmount(summary.totalGiftUsd * LIVE_GIFT_HOST_SHARE)} · Vues :{' '}
                          {formatUsdAmount(summary.totalViewEarningsUsd ?? 0)}
                        </span>
                      </div>
                      <span className="font-mono-num tabular-nums font-extrabold text-xl text-emerald-400 shrink-0">
                        {formatUsdAmount(
                          summary.totalGiftUsd * LIVE_GIFT_HOST_SHARE + (summary.totalViewEarningsUsd ?? 0)
                        )}
                      </span>
                    </div>
                  )}
                </div>
              )}

              <button
                type="button"
                onClick={handleCloseModal}
                className="w-full h-12 rounded-full bg-[#FE2C55] hover:bg-[#e8244b] text-white text-sm font-bold cursor-pointer active:scale-[0.98] transition-transform"
              >
                Retour au fil
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Full-bleed Live Media Stage */}
            {hostMeta.liveMode === 'audio' ? (
              <div className="relative w-full h-full flex flex-col items-center justify-center p-6 text-center bg-gradient-to-b from-neutral-900 via-black to-neutral-950">
                <div className="relative mb-6">
                  <div className="absolute -inset-6 rounded-full bg-[#20D5EC]/10 animate-pulse" />
                  <div className="absolute -inset-3 rounded-full border border-[#20D5EC]/25" />
                  <div className="relative w-28 h-28 rounded-full overflow-hidden border-2 border-[#20D5EC] bg-neutral-900 flex items-center justify-center shadow-2xl">
                    {hostMeta.hostAvatar ? (
                      <img
                        src={hostMeta.hostAvatar}
                        alt={hostMeta.hostName}
                        className="w-full h-full object-cover object-center"
                      />
                    ) : (
                      <Mic className="w-10 h-10 text-[#25F4EE]" />
                    )}
                  </div>
                </div>
                <p className="font-display font-bold text-xl text-white tracking-tight">
                  {hostMeta.hostName}
                </p>
                <p className="text-xs text-white/65 mt-1 max-w-xs">{hostTitle}</p>
                <div className="mt-5 flex items-center gap-1.5 h-7">
                  {[10, 18, 26, 14, 22, 12, 19].map((h, i) => (
                    <span
                      key={i}
                      style={{ height: `${h}px` }}
                      className={`w-1 rounded-full bg-[#25F4EE] ${
                        micMuted && mode === 'host' ? 'opacity-20' : 'opacity-80 animate-pulse'
                      }`}
                    />
                  ))}
                </div>
              </div>
            ) : (
              <>
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted={mode === 'host' ? true : viewerMuted}
                  className={`absolute inset-0 w-full h-full ${
                    isScreenSharing || hostMeta.liveMode === 'gaming'
                      ? 'object-contain bg-black'
                      : 'object-cover object-center'
                  } ${
                    mode === 'host' && facingMode === 'user' && !isScreenSharing
                      ? 'scale-x-[-1]'
                      : ''
                  } ${mode === 'viewer' && !hasRemoteStream ? 'hidden' : 'block'}`}
                />

                {/* Corner Webcam PIP when Host is Screen Sharing */}
                {mode === 'host' && isScreenSharing && (
                  <div className="absolute top-20 right-3 w-24 sm:w-28 aspect-[3/4] rounded-2xl overflow-hidden border-2 border-[#20D5EC] shadow-2xl bg-black z-20">
                    <video
                      ref={pipVideoRef}
                      autoPlay
                      playsInline
                      muted
                      className="w-full h-full object-cover object-center scale-x-[-1]"
                    />
                  </div>
                )}

                {mode === 'viewer' && !hasRemoteStream && (
                  fallbackFrame ? (
                    <img
                      src={fallbackFrame}
                      alt="Flux LIVE"
                      className={`absolute inset-0 w-full h-full ${
                        hostMeta.liveMode === 'gaming'
                          ? 'object-contain bg-black'
                          : 'object-cover object-center'
                      }`}
                    />
                  ) : (
                    <div className="absolute inset-0 bg-black flex flex-col items-center justify-center gap-3 text-center p-6">
                      <div className="relative z-10 flex flex-col items-center gap-3">
                        <div className="w-14 h-14 rounded-full bg-white/10 backdrop-blur-md border border-white/15 flex items-center justify-center">
                          {hostMeta.liveMode === 'gaming' ? (
                            <Gamepad2 className="w-6 h-6 text-[#25F4EE]" />
                          ) : (
                            <Camera className="w-6 h-6 text-[#25F4EE]" />
                          )}
                        </div>
                        <p className="text-sm font-medium text-white">
                          {liveSocket.connected
                            ? 'Connexion au direct…'
                            : 'Reconnexion…'}
                        </p>
                      </div>
                    </div>
                  )
                )}
              </>
            )}

            {/* Subtle top & bottom contrast scrims */}
            <div className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-black/65 via-black/25 to-transparent z-10" />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-72 bg-gradient-to-t from-black/80 via-black/30 to-transparent z-10" />

            {/* Top Header matching Screenshot 2 */}
            <header
              className="absolute top-0 inset-x-0 z-20 px-3 pt-[max(0.75rem,env(safe-area-inset-top))] space-y-2"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Row 1: Host pill + White heart/goal pill   |   Viewer count pill + Circular Power button */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <div className="flex items-center gap-2 pl-1 pr-2.5 py-1 rounded-full bg-black/38 backdrop-blur-md min-w-0 max-w-[205px]">
                    <button
                      type="button"
                      onClick={() => {
                        if (onOpenHostProfile && hostMeta.hostHandle) {
                          onOpenHostProfile(hostMeta.hostHandle);
                        }
                      }}
                      aria-label={`Voir le profil de ${hostMeta.hostName}`}
                      className="flex items-center gap-2 min-w-0 text-left cursor-pointer"
                    >
                      {hostMeta.hostAvatar ? (
                        <img
                          src={hostMeta.hostAvatar}
                          alt={hostMeta.hostName}
                          className="w-8 h-8 rounded-full object-cover object-center shrink-0 ring-[1.5px] ring-[#25F4EE]"
                        />
                      ) : (
                        <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#20D5EC] to-[#FE2C55] flex items-center justify-center text-xs font-extrabold shrink-0">
                          {(hostMeta.hostName || 'N').charAt(0).toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0 leading-tight">
                        <p className="text-[13px] font-bold text-white truncate flex items-center gap-1">
                          <span className="truncate">{hostMeta.hostName}</span>
                          {hostMeta.hostVerified && <VerifiedBadge size={12} />}
                        </p>
                        <div className="flex items-center gap-1 text-[10.5px] text-white/90 font-mono-num tabular-nums whitespace-nowrap">
                          <Heart className="w-2.5 h-2.5 text-white fill-white shrink-0" />
                          <span>{liveSocket.activeLikesCount}</span>
                        </div>
                      </div>
                    </button>
                    {mode === 'viewer' && onToggleFollowHost && hostMeta.hostHandle !== currentUserHandle && (
                      <button
                        type="button"
                        onClick={() => {
                          if (!isAuthenticated) {
                            onRequireAuth();
                            return;
                          }
                          onToggleFollowHost(hostMeta.hostHandle, !isFollowingHost);
                        }}
                        className={`ml-0.5 h-6 px-2.5 rounded-full text-[10.5px] font-bold inline-flex items-center gap-1 shrink-0 whitespace-nowrap cursor-pointer active:scale-95 transition-transform ${
                          isFollowingHost
                            ? 'bg-white/20 text-white'
                            : 'bg-[#FE2C55] text-white'
                        }`}
                      >
                        {isFollowingHost ? (
                          <UserCheck className="w-3 h-3" />
                        ) : (
                          <UserPlus className="w-3 h-3" />
                        )}
                        <span>{isFollowingHost ? 'Suivi' : 'Suivre'}</span>
                      </button>
                    )}
                  </div>

                  {/* White pill with warm orange heart + real gift + LIVE view earnings */}
                  <button
                    type="button"
                    onClick={() => {
                      if (mode === 'host') {
                        setMoreMenuOpen(true);
                      } else if (!isAuthenticated) {
                        onRequireAuth();
                      } else {
                        setGiftTrayOpen(true);
                      }
                    }}
                    title="Soutien, cadeaux & gains LIVE"
                    className="h-8 px-2.5 rounded-full bg-white/95 text-neutral-900 text-[12px] font-bold inline-flex items-center gap-1 shadow-sm shrink-0 cursor-pointer active:scale-95 transition-transform tabular-nums"
                  >
                    <Heart className="w-4 h-4 text-[#FF9259] fill-[#FF9259] shrink-0" />
                    <span>
                      {mode === 'host'
                        ? formatUsdAmount(hostShareTotalUsd + (liveSocket.activeViewEarningsUsd ?? 0))
                        : liveSocket.activeTotalGiftUsd > 0
                          ? formatUsdAmount(liveSocket.activeTotalGiftUsd)
                          : '0'}
                    </span>
                  </button>
                </div>

                {/* Right: Viewer Count Pill + Power Button */}
                <div className="flex items-center gap-2 shrink-0">
                  <div className="h-8 px-2.5 rounded-full bg-black/38 backdrop-blur-md text-[12px] font-semibold inline-flex items-center gap-1 font-mono-num tabular-nums">
                    <User className="w-3.5 h-3.5 text-white/90 fill-white/80" />
                    <span>{liveSocket.activeViewerCount}</span>
                  </div>

                  <button
                    type="button"
                    onClick={mode === 'host' && !liveEnded ? handleEndHostLive : handleCloseModal}
                    aria-label={mode === 'host' ? 'Terminer le LIVE' : 'Quitter le LIVE'}
                    title={mode === 'host' ? 'Terminer le LIVE' : 'Quitter le LIVE'}
                    className="w-8 h-8 rounded-full bg-black/25 hover:bg-black/45 flex items-center justify-center text-white drop-shadow cursor-pointer active:scale-90 transition-transform"
                  >
                    <Power className="w-5 h-5" strokeWidth={2.2} />
                  </button>
                </div>
              </div>

              {/* Row 2: LIVE populaire (left) + Ajouter objectif / Cadeau (right) */}
              <div className="flex items-center justify-between gap-2">
                <div className="h-7 px-2.5 rounded-full bg-black/32 backdrop-blur-sm text-[11.5px] font-semibold text-white inline-flex items-center gap-1.5">
                  <Heart className="w-3.5 h-3.5 text-[#FF9259] fill-[#FF9259] shrink-0" />
                  <span>
                    {hostMeta.liveMode === 'gaming'
                      ? hostMeta.gameCategory || 'LIVE Jeux'
                      : 'LIVE populaire'}
                  </span>
                  <span className="text-white/55 font-mono-num tabular-nums text-[10.5px]">
                    {formatDuration(elapsedSec)}
                  </span>
                </div>

                {mode === 'host' && activeRoomId ? (
                  <button
                    type="button"
                    onClick={() => setGamesDrawerOpen(true)}
                    className="h-7 px-2.5 rounded-full bg-black/32 hover:bg-black/50 backdrop-blur-sm text-[11.5px] font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer active:scale-95 transition-transform"
                  >
                    <Target className="w-3.5 h-3.5 text-[#C084FC] shrink-0" strokeWidth={2.2} />
                    <span>Ajouter objectif</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      if (!isAuthenticated) {
                        onRequireAuth();
                        return;
                      }
                      setGiftTrayOpen(true);
                    }}
                    className="h-7 px-2.5 rounded-full bg-black/32 hover:bg-black/50 backdrop-blur-sm text-[11.5px] font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer active:scale-95 transition-transform"
                  >
                    <Gift className="w-3.5 h-3.5 text-[#FE2C55] shrink-0" strokeWidth={2.2} />
                    <span>Cadeau</span>
                  </button>
                )}
              </div>
            </header>

            {/* Optional subtle Goal Bar + Active Game/Poll HUDs docked below header */}
            {(liveSocket.activeGoal || liveSocket.activeGame || liveSocket.activePoll) && (
              <div
                className="absolute top-[calc(max(0.75rem,env(safe-area-inset-top))+76px)] left-3 z-20 flex flex-col gap-2 max-w-[calc(100%-24px)]"
                onClick={(e) => e.stopPropagation()}
              >
                {liveSocket.activeGoal && (
                  <LiveGoalBar
                    goal={liveSocket.activeGoal}
                    totalGiftUsd={liveSocket.activeTotalGiftUsd}
                  />
                )}

                {liveSocket.activeGame && activeRoomId && (
                  <LiveGameCard
                    game={liveSocket.activeGame}
                    isHost={mode === 'host'}
                    myResult={liveSocket.lastGameResult}
                    selectedOptionIndex={
                      answeredGameMap[liveSocket.activeGame.id] ?? null
                    }
                    onAnswer={(idx) => {
                      const gid = liveSocket.activeGame?.id;
                      if (!gid) return;
                      setAnsweredGameMap((prev) => ({ ...prev, [gid]: idx }));
                      liveSocket.sendRaw({
                        type: 'live:game-answer',
                        roomId: activeRoomId,
                        gameId: gid,
                        optionIndex: idx,
                      });
                    }}
                    onTapChallenge={() => {
                      const gid = liveSocket.activeGame?.id;
                      if (!gid) return;
                      spawnHearts(2);
                      liveSocket.sendRaw({
                        type: 'live:game-tap',
                        roomId: activeRoomId,
                        gameId: gid,
                        count: 1,
                      });
                    }}
                    onStopGame={() => {
                      liveSocket.sendRaw({
                        type: 'live:game-stop',
                        roomId: activeRoomId,
                      });
                    }}
                  />
                )}

                {liveSocket.activePoll && activeRoomId && (
                  <LivePollCard
                    poll={liveSocket.activePoll}
                    isHost={mode === 'host'}
                    hasVotedId={votedPollMap[liveSocket.activePoll.id] ?? null}
                    onVote={(optionId) => {
                      const pid = liveSocket.activePoll?.id;
                      if (!pid) return;
                      setVotedPollMap((prev) => ({ ...prev, [pid]: optionId }));
                      liveSocket.sendRaw({
                        type: 'live:poll-vote',
                        roomId: activeRoomId,
                        pollId: pid,
                        optionId,
                      });
                    }}
                    onClosePoll={() => {
                      liveSocket.sendRaw({
                        type: 'live:poll-close',
                        roomId: activeRoomId,
                      });
                    }}
                  />
                )}
              </div>
            )}

            {/* Quiet camera/stream error alert */}
            {cameraError && (
              <div className="absolute top-[calc(max(0.75rem,env(safe-area-inset-top))+82px)] inset-x-4 max-w-sm mx-auto z-30 px-3.5 py-2.5 rounded-xl bg-black/80 backdrop-blur-md border border-[#FE2C55]/50 text-xs font-medium text-center text-white">
                {cameraError}
              </div>
            )}

            {/* Smooth Rising Floating Hearts */}
            <div className="pointer-events-none absolute right-2 bottom-28 w-20 h-56 overflow-hidden z-20">
              {hearts.map((h) => (
                <Heart
                  key={h.id}
                  style={{
                    right: `${h.rightOffset}px`,
                    width: `${h.size}px`,
                    height: `${h.size}px`,
                    color: h.color,
                    fill: h.color,
                  }}
                  className="absolute bottom-0 animate-live-heart"
                />
              ))}
            </div>

            {/* Bottom Live Chat Stream, Input & Solid-Black Action Bar matching Screenshot 2 */}
            <div
              className="absolute bottom-0 inset-x-0 z-20 flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-3 pb-2.5 space-y-2">
                {/* Gift Toast */}
                {activeBanner && (
                  <div className="inline-flex items-center gap-2.5 pl-1.5 pr-3.5 py-1.5 rounded-full bg-gradient-to-r from-[#FE2C55]/90 to-[#ff6b4a]/85 backdrop-blur-md shadow-xl border border-white/20 animate-gift-banner max-w-[85%]">
                    <div className="w-8 h-8 rounded-full bg-black/25 flex items-center justify-center text-xl shrink-0">
                      {activeBanner.gift.emoji}
                    </div>
                    <div className="min-w-0 leading-tight">
                      <div className="text-xs font-bold text-white truncate">
                        {activeBanner.fromName}
                      </div>
                      <div className="text-[11px] text-white/90 truncate">
                        {activeBanner.gift.label} · {formatUsdAmount(activeBanner.gift.usd)}
                      </div>
                    </div>
                  </div>
                )}

                {/* Translucent Live Chat & Real Host Action Cards */}
                <div
                  ref={chatScrollRef}
                  className="max-h-48 overflow-y-auto no-scrollbar space-y-1.5"
                >
                  {liveSocket.chatMessages.length === 0 ? (
                    mode === 'host' ? (
                      <div className="space-y-1.5">
                        <div className="flex items-center gap-2.5 px-3 py-2 rounded-2xl bg-black/38 backdrop-blur-sm text-[12px] text-white max-w-[96%]">
                          <span className="w-7 h-7 rounded-full bg-white/15 flex items-center justify-center shrink-0">
                            <Heart className="w-3.5 h-3.5 text-white" />
                          </span>
                          <span className="flex-1 min-w-0 leading-snug">
                            Définis un objectif pour motiver tes spectateurs
                          </span>
                          <span className="w-px h-5 bg-white/25 shrink-0" />
                          <button
                            type="button"
                            onClick={() => setGamesDrawerOpen(true)}
                            className="font-semibold text-white whitespace-nowrap cursor-pointer px-1"
                          >
                            Objectif
                          </button>
                        </div>

                        <div className="flex items-center gap-2.5 px-3 py-2 rounded-2xl bg-black/38 backdrop-blur-sm text-[12px] text-white max-w-[96%]">
                          <span className="w-7 h-7 rounded-full bg-white/15 flex items-center justify-center shrink-0">
                            <Link2 className="w-3.5 h-3.5 text-white" />
                          </span>
                          <span className="flex-1 min-w-0 leading-snug">
                            Partage ton lien pour inviter plus de monde en direct
                          </span>
                          <span className="w-px h-5 bg-white/25 shrink-0" />
                          <button
                            type="button"
                            onClick={handleShareLive}
                            className="font-semibold text-white whitespace-nowrap cursor-pointer px-1"
                          >
                            {shareCopied ? 'Copié' : 'Partager'}
                          </button>
                        </div>

                        <div className="flex items-center gap-2.5 px-3 py-2 rounded-2xl bg-black/38 backdrop-blur-sm text-[12px] text-white max-w-[92%]">
                          <span className="w-7 h-7 rounded-full bg-white/15 flex items-center justify-center shrink-0">
                            <Gamepad2 className="w-3.5 h-3.5 text-[#25F4EE]" />
                          </span>
                          <span className="flex-1 min-w-0 leading-snug">
                            Lance un jeu ou un sondage en temps réel
                          </span>
                          <span className="w-px h-5 bg-white/25 shrink-0" />
                          <button
                            type="button"
                            onClick={() => setGamesDrawerOpen(true)}
                            className="font-semibold text-white whitespace-nowrap cursor-pointer px-1"
                          >
                            Animer
                          </button>
                        </div>
                      </div>
                    ) : (
                      <p className="inline-block px-3 py-1.5 rounded-2xl bg-black/38 backdrop-blur-[2px] text-xs text-white/90">
                        Bienvenue dans le LIVE ! Tape deux fois pour envoyer des cœurs.
                      </p>
                    )
                  ) : (
                    liveSocket.chatMessages.map((msg) => {
                      const isJoinMsg = msg.text === 'a rejoint';
                      return (
                        <div key={msg.id} className="flex">
                          <div
                            className={`px-3 py-1.5 rounded-2xl text-[12.5px] leading-snug max-w-[92%] break-words ${
                              msg.isGift
                                ? 'bg-gradient-to-r from-[#FE2C55]/85 to-[#ff6b4a]/80 text-white font-semibold border border-white/20'
                                : isJoinMsg
                                  ? 'bg-black/30 text-white/80'
                                  : 'bg-black/42 backdrop-blur-[2px] text-white'
                            }`}
                          >
                            <span
                              className={`font-bold mr-1.5 ${
                                msg.isGift
                                  ? 'text-white'
                                  : isJoinMsg
                                    ? 'text-white/90'
                                    : 'text-[#25F4EE]'
                              }`}
                            >
                              {msg.authorName}
                            </span>
                            <span>{msg.text}</span>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Compact Live Chat Input Row */}
                <form onSubmit={handleSendChat} className="flex items-center gap-2">
                  <input
                    ref={chatInputRef}
                    type="text"
                    value={chatText}
                    onChange={(e) => setChatText(e.target.value)}
                    placeholder="Saisis ton message..."
                    className="flex-1 min-w-0 h-9 px-3.5 rounded-full bg-black/42 backdrop-blur-md border border-white/12 text-[13px] text-white placeholder:text-white/65 focus:outline-none focus:border-white/40"
                  />
                  {chatText.trim().length > 0 && (
                    <button
                      type="submit"
                      aria-label="Envoyer"
                      className="w-9 h-9 rounded-full bg-[#FE2C55] flex items-center justify-center text-white shrink-0 cursor-pointer active:scale-90 transition-transform"
                    >
                      <Send className="w-4 h-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleSendLike(1)}
                    aria-label="Aimer le LIVE"
                    className="w-9 h-9 rounded-full bg-black/42 backdrop-blur-md border border-white/12 flex items-center justify-center text-[#FE2C55] shrink-0 active:scale-90 transition-transform cursor-pointer"
                  >
                    <Heart className="w-[18px] h-[18px] fill-[#FE2C55]" />
                  </button>
                </form>
              </div>

              {/* Solid-Black Safe-Area Bottom Action Bar matching Screenshot 2 */}
              <div className="bg-black border-t border-white/10 px-4 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] flex items-center justify-between">
                {/* Left: Neon Cyan/Pink Co-LIVE Link + Multi-guest Users */}
                <div className="flex items-center gap-3.5">
                  <button
                    type="button"
                    onClick={() => {
                      if (mode === 'host' && activeRoomId) {
                        setGamesDrawerOpen(true);
                      } else {
                        handleShareLive();
                      }
                    }}
                    aria-label="Inviter ou partager le lien LIVE"
                    className="relative w-9 h-9 flex items-center justify-center cursor-pointer active:scale-90 transition-transform"
                  >
                    <Link2 className="w-[26px] h-[26px] text-[#25F4EE] -translate-x-[1px]" strokeWidth={2.2} />
                    <Link2 className="w-[26px] h-[26px] text-[#FE2C55] absolute translate-x-[1.5px] opacity-80" strokeWidth={2.2} />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (mode === 'host' && activeRoomId) {
                        setGamesDrawerOpen(true);
                      } else {
                        setMoreMenuOpen(true);
                      }
                    }}
                    aria-label="Spectateurs et interactions"
                    className="relative w-9 h-9 flex items-center justify-center cursor-pointer active:scale-90 transition-transform"
                  >
                    <Users className="w-[25px] h-[25px] text-[#25F4EE] -translate-x-[1px]" strokeWidth={2} />
                    <Users className="w-[25px] h-[25px] text-[#FE2C55] absolute translate-x-[1.5px] opacity-80" strokeWidth={2} />
                  </button>
                </div>

                {/* Right: Interagir + Share + Avatar/Gift thumbnail + More (...) */}
                <div className="flex items-center gap-4">
                  <button
                    type="button"
                    onClick={() => {
                      if (mode === 'host' && activeRoomId) {
                        setGamesDrawerOpen(true);
                      } else {
                        chatInputRef.current?.focus();
                      }
                    }}
                    aria-label="Interagir"
                    className="w-8 h-8 flex items-center justify-center text-white cursor-pointer active:scale-90 transition-transform"
                  >
                    <MessageSquareText className="w-[24px] h-[24px]" strokeWidth={1.9} />
                  </button>

                  <button
                    type="button"
                    onClick={handleShareLive}
                    aria-label="Partager le LIVE"
                    className="w-8 h-8 flex items-center justify-center text-white cursor-pointer active:scale-90 transition-transform"
                  >
                    {shareCopied ? (
                      <Check className="w-[24px] h-[24px] text-[#25F4EE]" strokeWidth={2.2} />
                    ) : (
                      <Forward className="w-[25px] h-[25px]" strokeWidth={1.9} />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (mode === 'viewer') {
                        if (!isAuthenticated) {
                          onRequireAuth();
                          return;
                        }
                        setGiftTrayOpen(true);
                      } else {
                        toggleHostMic();
                      }
                    }}
                    aria-label={mode === 'viewer' ? 'Envoyer un cadeau' : micMuted ? 'Activer le micro' : 'Couper le micro'}
                    className="relative w-8 h-8 rounded-lg overflow-hidden border border-white/25 flex items-center justify-center bg-neutral-900 cursor-pointer active:scale-90 transition-transform"
                  >
                    {mode === 'viewer' ? (
                      <Gift className="w-[18px] h-[18px] text-[#FE2C55]" strokeWidth={2.2} />
                    ) : hostMeta.hostAvatar ? (
                      <img
                        src={hostMeta.hostAvatar}
                        alt=""
                        className={`w-full h-full object-cover object-center ${micMuted ? 'opacity-40 grayscale' : ''}`}
                      />
                    ) : (
                      <Mic className={`w-[18px] h-[18px] ${micMuted ? 'text-[#FE2C55]' : 'text-white'}`} />
                    )}
                    <span className="absolute top-0.5 right-0.5 w-2 h-2 rounded-full bg-[#FE2C55] ring-1 ring-black" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setMoreMenuOpen(true)}
                    aria-label="Plus d'options LIVE"
                    className="w-8 h-8 flex items-center justify-center text-white cursor-pointer active:scale-90 transition-transform"
                  >
                    <MoreHorizontal className="w-[25px] h-[25px]" strokeWidth={2.2} />
                  </button>
                </div>
              </div>
            </div>

            {/* More LIVE Controls Bottom Sheet (preserves 100% of host/viewer controls) */}
            {moreMenuOpen && (
              <div
                className="fixed inset-0 z-40 bg-black/60 backdrop-blur-[2px] flex items-end justify-center"
                onClick={() => setMoreMenuOpen(false)}
              >
                <div
                  className="w-full max-w-lg rounded-t-3xl bg-neutral-950/95 backdrop-blur-xl border-t border-white/15 px-5 pt-2.5 pb-[max(1.5rem,env(safe-area-inset-bottom))] space-y-4 animate-sheet-up"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="w-10 h-1 rounded-full bg-white/25 mx-auto" />
                  <div className="flex items-center justify-between">
                    <h3 className="font-display font-bold text-base text-white">
                      Options du LIVE
                    </h3>
                    <button
                      type="button"
                      onClick={() => setMoreMenuOpen(false)}
                      aria-label="Fermer les options"
                      className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="grid grid-cols-3 gap-2.5">
                    {mode === 'host' ? (
                      <>
                        <button
                          type="button"
                          onClick={toggleHostMic}
                          className={`p-3 rounded-2xl border flex flex-col items-center gap-1.5 text-xs font-semibold cursor-pointer ${
                            micMuted
                              ? 'bg-[#FE2C55]/20 border-[#FE2C55] text-white'
                              : 'bg-white/[0.06] border-white/10 text-white'
                          }`}
                        >
                          {micMuted ? <MicOff className="w-5 h-5 text-[#FE2C55]" /> : <Mic className="w-5 h-5" />}
                          <span>{micMuted ? 'Micro coupé' : 'Micro actif'}</span>
                        </button>

                        {hostMeta.liveMode !== 'audio' && !isScreenSharing && (
                          <button
                            type="button"
                            onClick={() => {
                              handleSwitchCamera();
                              setMoreMenuOpen(false);
                            }}
                            className="p-3 rounded-2xl bg-white/[0.06] border border-white/10 flex flex-col items-center gap-1.5 text-xs font-semibold text-white cursor-pointer"
                          >
                            <RefreshCw className="w-5 h-5" />
                            <span>Retourner</span>
                          </button>
                        )}

                        {hostMeta.liveMode !== 'audio' && (
                          <button
                            type="button"
                            onClick={() => {
                              void handleToggleScreenShare();
                              setMoreMenuOpen(false);
                            }}
                            className={`p-3 rounded-2xl border flex flex-col items-center gap-1.5 text-xs font-semibold cursor-pointer ${
                              isScreenSharing
                                ? 'bg-[#20D5EC]/25 border-[#20D5EC] text-[#25F4EE]'
                                : 'bg-white/[0.06] border-white/10 text-white'
                            }`}
                          >
                            {isScreenSharing ? <MonitorOff className="w-5 h-5" /> : <Monitor className="w-5 h-5" />}
                            <span>{isScreenSharing ? 'Stop écran' : 'Partager écran'}</span>
                          </button>
                        )}

                        {activeRoomId && (
                          <button
                            type="button"
                            onClick={() => {
                              setMoreMenuOpen(false);
                              setGamesDrawerOpen(true);
                            }}
                            className="p-3 rounded-2xl bg-white/[0.06] border border-white/10 flex flex-col items-center gap-1.5 text-xs font-semibold text-white cursor-pointer"
                          >
                            <Gamepad2 className="w-5 h-5 text-[#25F4EE]" />
                            <span>Jeux & Sondages</span>
                          </button>
                        )}
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          const next = !viewerMuted;
                          setViewerMuted(next);
                          if (videoRef.current) videoRef.current.muted = next;
                        }}
                        className="p-3 rounded-2xl bg-white/[0.06] border border-white/10 flex flex-col items-center gap-1.5 text-xs font-semibold text-white cursor-pointer"
                      >
                        {viewerMuted ? <VolumeX className="w-5 h-5 text-[#FE2C55]" /> : <Volume2 className="w-5 h-5" />}
                        <span>{viewerMuted ? 'Son coupé' : 'Son actif'}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        const idx = LIVE_CYCLE_ORDER.indexOf(effectiveLiveQuality);
                        const next =
                          liveQualityOverride === null
                            ? '240p'
                            : idx === LIVE_CYCLE_ORDER.length - 1
                              ? null
                              : LIVE_CYCLE_ORDER[idx + 1];
                        setLiveQualityOverride(next);
                        if (mode === 'host' && next) {
                          for (const pc of peerMapRef.current.values()) {
                            applyPeerVideoBitrate(pc, next);
                          }
                        }
                      }}
                      className="p-3 rounded-2xl bg-white/[0.06] border border-white/10 flex flex-col items-center gap-1.5 text-xs font-semibold text-[#25F4EE] cursor-pointer"
                    >
                      <span className="text-sm font-mono-num font-bold leading-5">
                        {liveQualityOverride ? effectiveLiveQuality : 'AUTO'}
                      </span>
                      <span className="text-white">Qualité ({effectiveLiveQuality})</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        handleShareLive();
                        setMoreMenuOpen(false);
                      }}
                      className="p-3 rounded-2xl bg-white/[0.06] border border-white/10 flex flex-col items-center gap-1.5 text-xs font-semibold text-white cursor-pointer"
                    >
                      <Share2 className="w-5 h-5" />
                      <span>Partager</span>
                    </button>
                  </div>

                  {mode === 'host' && (
                    <div className="flex items-center justify-between px-3.5 py-2.5 rounded-2xl bg-white/[0.04] border border-white/10 text-xs">
                      <span className="text-neutral-400">Gains estimés (50 % créateur)</span>
                      <span className="font-mono-num font-bold text-[#25F4EE]">
                        {formatUsdAmount(hostShareTotalUsd)}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* In-Room Gift Tray Bottom Sheet */}
            {giftTrayOpen && (() => {
              const selectedGift =
                LIVE_GIFTS.find((g) => g.id === selectedGiftId) || LIVE_GIFTS[0];
              const totalCoins = selectedGift.coins * giftQty;
              return (
                <div
                  className="fixed inset-0 z-40 bg-black/60 backdrop-blur-[2px] flex items-end justify-center"
                  onClick={() => setGiftTrayOpen(false)}
                >
                  <div
                    className="w-full max-w-lg rounded-t-3xl bg-neutral-950/95 backdrop-blur-xl border-t border-white/15 px-5 pt-2.5 pb-[max(1.5rem,env(safe-area-inset-bottom))] space-y-4 animate-sheet-up"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="w-10 h-1 rounded-full bg-white/25 mx-auto" />
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <h3 className="font-display font-bold text-base text-white truncate">
                          Envoie un premier Cadeau
                        </h3>
                        <p className="text-xs text-neutral-400 truncate">
                          Pour {hostMeta.hostName} · 50 % reversés au créateur
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setGiftTrayOpen(false)}
                        aria-label="Fermer les cadeaux"
                        className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/15 flex items-center justify-center shrink-0 cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    {giftFeedback && (
                      <div className="px-3.5 py-2.5 rounded-xl bg-white/10 border border-white/10 text-xs font-semibold text-[#25F4EE]">
                        {giftFeedback}
                      </div>
                    )}

                    <div className="grid grid-cols-4 gap-2">
                      {LIVE_GIFTS.map((gift) => {
                        const isSelected = gift.id === selectedGift.id;
                        return (
                          <button
                            key={gift.id}
                            type="button"
                            disabled={Boolean(sendingGiftId)}
                            onClick={() => setSelectedGiftId(gift.id)}
                            className={`p-2.5 rounded-2xl border flex flex-col items-center gap-1 text-center transition-colors disabled:opacity-50 active:scale-95 cursor-pointer ${
                              isSelected
                                ? 'bg-[#FE2C55]/20 border-[#FE2C55]'
                                : 'bg-white/[0.04] hover:bg-white/[0.09] border-white/10'
                            }`}
                          >
                            <span className="text-2xl leading-none py-0.5">{gift.emoji}</span>
                            <span className="text-[11px] font-semibold text-white truncate w-full">
                              {gift.label.replace(' NEXORA', '')}
                            </span>
                            <span className="text-[10px] font-mono-num tabular-nums text-amber-300 font-semibold">
                              {gift.coins} pièce{gift.coins > 1 ? 's' : ''}
                            </span>
                            <span className="text-[9.5px] font-mono-num tabular-nums text-neutral-400">
                              {formatUsdAsLocal(gift.usd, currentUserCountryCode)}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex items-center gap-2 pt-1">
                      <div className="flex items-center gap-1 bg-white/10 rounded-full p-1 shrink-0">
                        {[1, 2, 5].map((q) => (
                          <button
                            key={q}
                            type="button"
                            onClick={() => setGiftQty(q)}
                            className={`h-8 min-w-[36px] px-2.5 rounded-full text-xs font-bold tabular-nums cursor-pointer ${
                              giftQty === q
                                ? 'bg-white text-black'
                                : 'text-white/80 hover:text-white'
                            }`}
                          >
                            x{q}
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        disabled={Boolean(sendingGiftId)}
                        onClick={() => void handleSendGift(selectedGift, giftQty)}
                        className="flex-1 h-11 rounded-full bg-[#FE2C55] hover:bg-[#e8244b] text-white text-sm font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 active:scale-[0.98] transition-transform"
                      >
                        <span>
                          {sendingGiftId
                            ? 'Envoi...'
                            : `Envoyer pour ${totalCoins} pièce${totalCoins > 1 ? 's' : ''}`}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* Host Games & Interactions Control Sheet */}
            {gamesDrawerOpen && mode === 'host' && activeRoomId && (
              <LiveInteractionDrawer
                roomId={activeRoomId}
                currentGoal={liveSocket.activeGoal}
                sendRaw={liveSocket.sendRaw}
                onClose={() => setGamesDrawerOpen(false)}
              />
            )}
          </>
        )}
      </div>
    </div>
  );
}
