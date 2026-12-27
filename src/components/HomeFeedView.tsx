import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Ban,
  BarChart3,
  Bookmark,
  Check,
  ChevronDown,
  ChevronUp,
  Columns2,
  Copy,
  Download,
  Edit3,
  Eye,
  EyeOff,
  Flag,
  Gamepad2,
  Gauge,
  Gift,
  Heart,
  HeartOff,
  Loader2,
  MessageCircle,
  Music,
  Pause,
  Play,
  Plus,
  Repeat2,
  Search,
  Send,
  Share2,
  Sparkles,
  Star,
  Trash2,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  Volume2,
  VolumeX,
  Wifi,
  X,
} from 'lucide-react';
import DOMPurify from 'dompurify';
import {
  CreatorDirectoryItem,
  HomeFeedTab,
  LiveRoomSummary,
  NetworkProfileState,
  StoryItem,
  UserRole,
  VideoPost,
  VideoQualityMode,
} from '../types/nexora';
import { NexoraAvatarCrest, VerifiedBadge } from './NexoraLogo';
import { PWAInstallButton } from './PWAInstallButton';
import {
  buildAdaptiveMediaUrl,
  getCachedMediaObjectUrl,
  preloadNextSlideMedia,
} from '../utils/videoEngine';
import { useBackHandler } from '../utils/backNavigation';
import { shouldUseContainFit } from '../utils/mediaFit';
import { apiFetch } from '../utils/apiClient';
import {
  TTFeedBookmarkIcon,
  TTFeedCommentIcon,
  TTFeedHeartIcon,
  TTFeedShareIcon,
  TTLiveTvIcon,
  TTPlayOutlineIcon,
} from './TikTokIcons';

interface HomeFeedViewProps {
  videos: VideoPost[];
  liveRooms: LiveRoomSummary[];
  stories?: StoryItem[];
  people?: CreatorDirectoryItem[];
  mode: 'home' | 'friends';
  activeFeedTab: HomeFeedTab;
  currentUserHandle: string;
  currentUserRole: UserRole;
  currentUserAvatar?: string;
  isAuthenticated: boolean;
  focusedVideoId?: string | null;
  onConsumeFocusedVideo?: () => void;
  openedFromProfile?: boolean;
  onBackToProfile?: () => void;
  onChangeFeedTab: (tab: HomeFeedTab) => void;
  onToggleLike: (videoId: string) => void;
  onToggleBookmark: (videoId: string) => void;
  onToggleRepost?: (videoId: string) => void;
  onToggleFollow: (videoId: string) => void;
  onToggleFollowHandle?: (handle: string, followed: boolean) => void;
  onToggleFriendHandle?: (handle: string, isFriend: boolean) => void;
  onStartChatWithPerson?: (person: CreatorDirectoryItem) => void;
  onSendVideoToFriend?: (video: VideoPost, person: CreatorDirectoryItem) => Promise<void> | void;
  onStartDuetOrCollab?: (video: VideoPost, kind: 'duo' | 'collage') => void;
  onAddComment: (
    videoId: string,
    text: string,
    parentId?: string,
    replyToHandle?: string
  ) => void;
  onDeleteComment: (videoId: string, commentId: string) => void;
  onLikeComment?: (videoId: string, commentId: string) => void;
  onEditVideo: (videoId: string, description: string, musicTitle: string) => Promise<void> | void;
  onDeleteVideo: (videoId: string) => Promise<void> | void;
  onShareVideo: (videoId: string) => void;
  onOpenProfile: () => void;
  onOpenFavorites?: () => void;
  onOpenStory?: (storyId: string) => void;
  onAddStoryClick?: () => void;
  onOpenLiveGift: () => void;
  onJoinLiveRoom: (room: LiveRoomSummary) => void;
  onStartLiveClick: () => void;
  onRequireAuth: () => void;
  onViewVideo?: (videoId: string) => void;
  onOpenVideoAnalytics?: (videoId: string) => void;
  blockedHandles?: string[];
  onBlockHandle?: (handle: string) => void;
  autoPlayVideos?: boolean;
  dataSaver?: boolean;
  lowBandwidthMode?: boolean;
  videoQuality?: VideoQualityMode;
  smartCacheEnabled?: boolean;
  networkProfile?: NetworkProfileState;
  onChangeVideoQuality?: (q: VideoQualityMode) => void;
  onToggleDataSaver?: (enabled: boolean) => void;
  onToggleLowBandwidth?: (enabled: boolean) => void;
  onReportStall?: () => void;
  onOpenCreate?: () => void;
}

const TOP_TABS: HomeFeedTab[] = [
  'LIVE',
  'Communauté',
  'Paris',
  'Suivis',
  'Pour toi',
];

const TRENDING_HASHTAGS = [
  '#NEXORA',
  '#PourToi',
  '#Creation',
  '#Musique',
  '#Tendance',
];

const COMMENT_QUICK_EMOJIS = ['🔥', '⚽', '❤️', '👏', '😂', '🎯', '👑'];
const PLAYBACK_SPEEDS = [0.5, 1, 1.5, 2] as const;
const REPORT_REASONS = [
  'Contenu trompeur ou spam',
  'Harcèlement ou discours haineux',
  'Droits d’auteur / musique',
  'Contenu inapproprié ou dangereux',
];

function formatDurationMMSS(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

function formatCompactCount(num: number): string {
  if (num >= 1000000) return `${(num / 1000000).toFixed(1).replace('.', ',')} M`;
  if (num >= 10000) {
    const k = num / 1000;
    return Number.isInteger(k)
      ? `${k}k`
      : `${k.toFixed(1).replace('.', ',')}k`;
  }
  return String(num);
}

function formatShortDate(createdAt?: number): string {
  if (!createdAt || !Number.isFinite(createdAt)) return '';
  const d = new Date(createdAt);
  if (Number.isNaN(d.getTime())) return '';
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  return `${day}-${month}`;
}

export function HomeFeedView({
  videos,
  liveRooms,
  stories = [],
  people = [],
  mode,
  activeFeedTab,
  currentUserHandle,
  currentUserRole,
  currentUserAvatar,
  isAuthenticated,
  focusedVideoId,
  onConsumeFocusedVideo,
  openedFromProfile = false,
  onBackToProfile,
  onChangeFeedTab,
  onToggleLike,
  onToggleBookmark,
  onToggleRepost,
  onToggleFollow,
  onToggleFollowHandle,
  onToggleFriendHandle,
  onStartChatWithPerson,
  onSendVideoToFriend,
  onStartDuetOrCollab,
  onAddComment,
  onDeleteComment,
  onLikeComment,
  onEditVideo,
  onDeleteVideo,
  onShareVideo,
  onOpenProfile,
  onOpenFavorites,
  onOpenStory,
  onAddStoryClick,
  onOpenLiveGift,
  onJoinLiveRoom,
  onStartLiveClick,
  onRequireAuth,
  onViewVideo,
  onOpenVideoAnalytics,
  blockedHandles = [],
  onBlockHandle,
  autoPlayVideos = true,
  dataSaver = false,
  lowBandwidthMode = false,
  videoQuality = 'auto',
  smartCacheEnabled = true,
  networkProfile,
  onChangeVideoQuality,
  onToggleDataSaver,
  onToggleLowBandwidth,
  onReportStall,
  onOpenCreate,
}: HomeFeedViewProps) {
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const videoRefs = useRef<Record<string, HTMLVideoElement | null>>({});
  const preloadAbortRef = useRef<AbortController | null>(null);
  const stallTimerRef = useRef<number | null>(null);
  const stallToastShownRef = useRef(false);
  const resumeTimeRef = useRef<Record<string, number>>({});
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [friendsSubView, setFriendsSubView] = useState<'videos' | 'people'>('videos');
  const [peopleFilter, setPeopleFilter] = useState<'all' | 'friends' | 'following'>('all');
  const [peopleSearch, setPeopleSearch] = useState('');
  const [commentDrawerVideoId, setCommentDrawerVideoId] = useState<string | null>(
    null
  );
  const [commentInput, setCommentInput] = useState('');
  const [replyTarget, setReplyTarget] = useState<{
    parentId: string;
    handle: string;
  } | null>(null);
  const [pausedIds, setPausedIds] = useState<Record<string, boolean>>({});
  const [mutedVideos, setMutedVideos] = useState(false);
  const [gridFullscreen, setGridFullscreen] = useState(false);
  const [bufferingIds, setBufferingIds] = useState<Record<string, boolean>>({});
  const [readyVideoIds, setReadyVideoIds] = useState<Record<string, boolean>>({});
  const [cachedSrcById, setCachedSrcById] = useState<Record<string, string>>({});
  const [videoErrorIds, setVideoErrorIds] = useState<Record<string, boolean>>({});
  const [progressById, setProgressById] = useState<Record<string, number>>({});
  const [durationById, setDurationById] = useState<Record<string, number>>({});
  const [landscapeById, setLandscapeById] = useState<Record<string, boolean>>({});
  const [currentTimeById, setCurrentTimeById] = useState<Record<string, number>>({});
  const [playbackSpeedById, setPlaybackSpeedById] = useState<Record<string, number>>({});
  const [hiddenVideoIds, setHiddenVideoIds] = useState<Record<string, boolean>>({});
  const [clearDisplayMode, setClearDisplayMode] = useState(false);
  const [longPressVideo, setLongPressVideo] = useState<VideoPost | null>(null);
  const [shareModalVideo, setShareModalVideo] = useState<VideoPost | null>(null);
  const [reportModalVideo, setReportModalVideo] = useState<VideoPost | null>(null);
  const [shareToast, setShareToast] = useState<string | null>(null);
  const [savedToastVisible, setSavedToastVisible] = useState(false);
  const savedToastTimerRef = useRef<number | null>(null);
  const [suivisStoriesExpanded, setSuivisStoriesExpanded] = useState(false);
  const [viewingCreatorHandle, setViewingCreatorHandle] = useState<string | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [isDocumentVisible, setIsDocumentVisible] = useState(
    typeof document !== 'undefined' ? document.visibilityState === 'visible' : true
  );

  const effectiveQuality =
    networkProfile?.resolvedQuality ??
    (dataSaver || lowBandwidthMode
      ? '240p'
      : videoQuality === 'auto'
        ? '480p'
        : videoQuality === 'low'
          ? '240p'
          : videoQuality === 'medium'
            ? '480p'
            : videoQuality === 'high'
              ? '720p'
              : videoQuality);
  const effectivePreloadDepth =
    networkProfile?.preloadDepth ??
    (dataSaver || lowBandwidthMode ? 'poster_only' : 'initial_chunk');

  // Press-and-hold (Appui long TikTok) gesture tracking
  const longPressTimerRef = useRef<number | null>(null);
  const pointerStartRef = useRef<{ x: number; y: number } | null>(null);
  const longPressTriggeredRef = useRef(false);

  // Triple-tap heart bursts
  const [heartBursts, setHeartBursts] = useState<
    Array<{ id: number; videoId: string; x: number; y: number }>
  >([]);
  const tapStateRef = useRef<{
    videoId: string;
    count: number;
    timer: number | null;
  }>({ videoId: '', count: 0, timer: null });

  // Edit & Delete confirmation states
  const [editingVideo, setEditingVideo] = useState<VideoPost | null>(null);
  const [editDesc, setEditDesc] = useState('');
  const [editMusic, setEditMusic] = useState('');
  const [confirmDeleteVideo, setConfirmDeleteVideo] = useState<VideoPost | null>(null);
  const [confirmDeleteComment, setConfirmDeleteComment] = useState<{
    videoId: string;
    commentId: string;
  } | null>(null);
  const [busyAction, setBusyAction] = useState(false);
  const lastTimeUpdateRef = useRef<Record<string, { ts: number; pct: number }>>({});

  useBackHandler(gridFullscreen, () => setGridFullscreen(false));
  useBackHandler(Boolean(commentDrawerVideoId), () => setCommentDrawerVideoId(null));
  useBackHandler(Boolean(longPressVideo), () => setLongPressVideo(null));
  useBackHandler(Boolean(shareModalVideo), () => setShareModalVideo(null));
  useBackHandler(Boolean(reportModalVideo), () => setReportModalVideo(null));
  useBackHandler(Boolean(editingVideo), () => setEditingVideo(null));
  useBackHandler(Boolean(confirmDeleteVideo), () => setConfirmDeleteVideo(null));
  useBackHandler(Boolean(confirmDeleteComment), () => setConfirmDeleteComment(null));
  useBackHandler(Boolean(viewingCreatorHandle), () => setViewingCreatorHandle(null));
  useBackHandler(searchOpen, () => setSearchOpen(false));
  useBackHandler(openedFromProfile && Boolean(onBackToProfile), () => onBackToProfile?.());

  const blockedSet = useMemo(
    () => new Set(blockedHandles.map((h) => h.toLowerCase())),
    [blockedHandles]
  );

  const filteredVideos = useMemo(() => {
    let list = videos.filter(
      (v) => !hiddenVideoIds[v.id] && !blockedSet.has(v.authorHandle.toLowerCase())
    );
    if (mode === 'friends') {
      const friendHandles = new Set(
        people.filter((p) => p.isFriend || p.isFollowing).map((p) => p.handle.toLowerCase())
      );
      list = list.filter(
        (v) =>
          v.isFriendPost ||
          v.isFollowed ||
          friendHandles.has(v.authorHandle.toLowerCase())
      );
    } else if (activeFeedTab === 'Suivis') {
      const followedHandles = new Set(
        people.filter((p) => p.isFollowing).map((p) => p.handle.toLowerCase())
      );
      list = list.filter(
        (v) => v.isFollowed || followedHandles.has(v.authorHandle.toLowerCase())
      );
    } else if (activeFeedTab === 'LIVE') {
      list = list.filter((v) => v.isLive);
    } else if (activeFeedTab === 'Communauté') {
      const communityHandles = new Set(
        people
          .filter((p) => p.isFollowing || p.isFriend)
          .map((p) => p.handle.toLowerCase())
      );
      const matched = list.filter(
        (v) =>
          v.categories.includes('Communauté') ||
          communityHandles.has(v.authorHandle.toLowerCase())
      );
      list = matched.length > 0 ? matched : list;
    } else if (activeFeedTab === 'Paris' || activeFeedTab === 'Explorer') {
      // Show Paris-tagged/located videos first while keeping all public videos visible in the grid
      const parisFirst = [...list].sort((a, b) => {
        const aParis =
          a.categories.includes('Paris') ||
          (a.locationLabel || '').toLowerCase().includes('paris') ||
          a.description.toLowerCase().includes('paris')
            ? 1
            : 0;
        const bParis =
          b.categories.includes('Paris') ||
          (b.locationLabel || '').toLowerCase().includes('paris') ||
          b.description.toLowerCase().includes('paris')
            ? 1
            : 0;
        return bParis - aParis;
      });
      list = parisFirst;
    }

    const q = searchQuery.trim().toLowerCase();
    if (q) {
      list = videos.filter(
        (v) =>
          !hiddenVideoIds[v.id] &&
          !blockedSet.has(v.authorHandle.toLowerCase()) &&
          (v.description.toLowerCase().includes(q) ||
            v.authorName.toLowerCase().includes(q) ||
            v.authorHandle.toLowerCase().includes(q) ||
            v.musicTitle.toLowerCase().includes(q))
      );
    }

    if (focusedVideoId && !list.some((v) => v.id === focusedVideoId)) {
      const exact = videos.find(
        (v) =>
          v.id === focusedVideoId &&
          !hiddenVideoIds[v.id] &&
          !blockedSet.has(v.authorHandle.toLowerCase())
      );
      if (exact) {
        list = [exact, ...list];
      }
    }

    return list;
  }, [videos, hiddenVideoIds, blockedSet, people, mode, activeFeedTab, searchQuery, focusedVideoId]);

  const filteredPeople = useMemo(() => {
    const q = peopleSearch.trim().toLowerCase();
    return people.filter((p) => {
      if (peopleFilter === 'friends' && !p.isFriend) return false;
      if (peopleFilter === 'following' && !p.isFollowing) return false;
      if (!q) return true;
      return (
        p.displayName.toLowerCase().includes(q) ||
        p.handle.toLowerCase().includes(q) ||
        (p.bio || '').toLowerCase().includes(q)
      );
    });
  }, [people, peopleFilter, peopleSearch]);

  const friendsCount = useMemo(
    () => people.filter((p) => p.isFriend).length,
    [people]
  );
  const followingPeopleCount = useMemo(
    () => people.filter((p) => p.isFollowing).length,
    [people]
  );

  const currentVideo =
    filteredVideos[Math.min(activeIndex, Math.max(0, filteredVideos.length - 1))] ??
    filteredVideos[0];

  const commentVideo = videos.find((v) => v.id === commentDrawerVideoId);

  const uniqueStoryAuthors = useMemo(() => {
    const map = new Map<string, StoryItem>();
    for (const s of stories) {
      const key = s.authorHandle.toLowerCase();
      if (!map.has(key)) map.set(key, s);
    }
    return Array.from(map.values());
  }, [stories]);

  // Pause all videos automatically if browser tab / app goes to background
  useEffect(() => {
    const handleVisibility = () => {
      setIsDocumentVisible(document.visibilityState === 'visible');
    };
    const handleBlur = () => setIsDocumentVisible(false);
    const handleFocus = () => setIsDocumentVisible(true);

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('blur', handleBlur);
    window.addEventListener('focus', handleFocus);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('blur', handleBlur);
      window.removeEventListener('focus', handleFocus);
    };
  }, []);

  const hasBlockingSheet = Boolean(
    commentDrawerVideoId ||
      shareModalVideo ||
      longPressVideo ||
      editingVideo ||
      reportModalVideo ||
      confirmDeleteVideo
  );
  const canPlayActiveFeed = isDocumentVisible && !hasBlockingSheet;

  const isGridMode =
    mode === 'home' &&
    (activeFeedTab === 'Paris' ||
      activeFeedTab === 'Explorer' ||
      activeFeedTab === 'Communauté') &&
    !gridFullscreen;

  // Enforce immediate stop of every off-screen or non-visible video element
  useEffect(() => {
    const activeId = currentVideo?.id;
    for (const [id, el] of Object.entries(videoRefs.current)) {
      if (!el) continue;
      const shouldPlay =
        !isGridMode &&
        id === activeId &&
        canPlayActiveFeed &&
        !pausedIds[id] &&
        (autoPlayVideos || el.dataset.userPlayed === '1');
      if (!shouldPlay) {
        if (!el.paused) el.pause();
      } else if (el.paused) {
        el.play().catch((err) => {
          // Browser blocked unmuted autoplay before first gesture: retry muted seamlessly
          if (err?.name === 'NotAllowedError' && !el.muted) {
            el.muted = true;
            setMutedVideos(true);
            el.play().catch(() => {});
          }
        });
      }
    }
  }, [currentVideo?.id, canPlayActiveFeed, pausedIds, autoPlayVideos, isGridMode]);

  // Automatically clear transient network video errors and retry when connection returns
  useEffect(() => {
    const onOnline = () => {
      setVideoErrorIds((prev) => (Object.keys(prev).length > 0 ? {} : prev));
      stallToastShownRef.current = false;
      showToast('Connexion rétablie', 1600);
    };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, []);

  // Turn sound ON automatically after the user's first interaction if autoplay was initially muted
  useEffect(() => {
    if (!mutedVideos) return;
    const enableSound = () => {
      setMutedVideos(false);
    };
    window.addEventListener('touchstart', enableSound, { once: true, passive: true });
    return () => {
      window.removeEventListener('touchstart', enableSound);
    };
  }, [mutedVideos]);

  // Real IntersectionObserver: tracks slide visibility accurately and stops videos leaving viewport
  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!container) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const slideEl = entry.target as HTMLElement;
          const vidId = slideEl.dataset.videoId;
          const idxStr = slideEl.dataset.slideIndex;
          const idx = idxStr ? Number(idxStr) : -1;

          if (!entry.isIntersecting || entry.intersectionRatio < 0.5) {
            if (vidId && videoRefs.current[vidId] && !videoRefs.current[vidId]!.paused) {
              videoRefs.current[vidId]!.pause();
            }
          } else if (entry.intersectionRatio >= 0.65 && idx >= 0) {
            setActiveIndex((prev) => (prev !== idx ? idx : prev));
          }
        }
      },
      {
        root: container,
        threshold: [0.2, 0.5, 0.65, 0.85],
      }
    );

    const slides = container.querySelectorAll<HTMLElement>('article[data-video-id]');
    slides.forEach((s) => observer.observe(s));

    return () => observer.disconnect();
  }, [filteredVideos, mode, friendsSubView, isGridMode]);

  // Resolve cached Blob URL for active & next video (0 mobile bytes on repeat views)
  useEffect(() => {
    if (!smartCacheEnabled) return;
    let cancelled = false;
    const targets = [filteredVideos[activeIndex], filteredVideos[activeIndex + 1]].filter(
      (v): v is VideoPost => Boolean(v && (v.videoUrl || v.videoDataUrl))
    );

    for (const v of targets) {
      const raw = v.videoUrl || v.videoDataUrl;
      const adapted = buildAdaptiveMediaUrl(raw, effectiveQuality);
      if (!adapted || !adapted.startsWith('/api/media/')) continue;
      void getCachedMediaObjectUrl(adapted).then((blobUrl) => {
        if (cancelled || !blobUrl) return;
        setCachedSrcById((prev) =>
          prev[v.id] === blobUrl ? prev : { ...prev, [v.id]: blobUrl }
        );
      });
    }
    return () => {
      cancelled = true;
    };
  }, [activeIndex, filteredVideos, effectiveQuality, smartCacheEnabled]);

  // Smart Next-Video Preloading with instant AbortController cancellation on rapid swipe.
  // Never triggers a duplicate full fetch() of the actively streaming current video.
  useEffect(() => {
    preloadAbortRef.current?.abort();
    const controller = new AbortController();
    preloadAbortRef.current = controller;

    const nextSlide = filteredVideos[activeIndex + 1];
    if (!nextSlide) {
      return () => {
        controller.abort();
      };
    }

    // Delay background preloading slightly so the active video gets the full connection pipe first
    const delayMs = networkProfile?.isSlowConnection ? 600 : 260;
    const timer = window.setTimeout(() => {
      if (controller.signal.aborted) return;
      void preloadNextSlideMedia({
        videoUrl: nextSlide.videoUrl,
        imageUrl: nextSlide.imageUrl,
        quality: effectiveQuality,
        depth: effectivePreloadDepth,
        preloadBytesLimit: networkProfile?.preloadBytesLimit,
        smartCacheEnabled,
        dataSaver,
        signal: controller.signal,
      });
    }, delayMs);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [
    activeIndex,
    filteredVideos,
    effectiveQuality,
    effectivePreloadDepth,
    smartCacheEnabled,
    dataSaver,
    networkProfile?.isSlowConnection,
    networkProfile?.preloadBytesLimit,
  ]);

  // Real view counting: wait ~1.2s of watching someone else's video (never count own views)
  useEffect(() => {
    if (!currentVideo || !onViewVideo || !canPlayActiveFeed) return;
    const isOwnVideo =
      isAuthenticated &&
      currentVideo.authorHandle.toLowerCase() === currentUserHandle.toLowerCase();
    if (isOwnVideo) return;
    const vidId = currentVideo.id;
    const timer = window.setTimeout(() => {
      onViewVideo(vidId);
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [currentVideo?.id, currentVideo?.authorHandle, onViewVideo, canPlayActiveFeed, isAuthenticated, currentUserHandle]);

  // Desktop ArrowUp / ArrowDown navigation for smooth vertical feed control
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (hasBlockingSheet) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        const el = scrollContainerRef.current;
        if (el) {
          const nextIdx = Math.min(filteredVideos.length - 1, activeIndex + 1);
          el.scrollTo({ top: nextIdx * el.clientHeight, behavior: 'smooth' });
        }
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        const el = scrollContainerRef.current;
        if (el) {
          const prevIdx = Math.max(0, activeIndex - 1);
          el.scrollTo({ top: prevIdx * el.clientHeight, behavior: 'smooth' });
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeIndex, filteredVideos.length, hasBlockingSheet]);

  const canDeleteComment = (video: VideoPost, commentAuthorHandle: string): boolean => {
    if (!isAuthenticated) return false;
    const me = currentUserHandle.toLowerCase();
    return (
      commentAuthorHandle.toLowerCase() === me ||
      video.authorHandle.toLowerCase() === me
    );
  };

  const handleScroll = () => {
    const el = scrollContainerRef.current;
    if (!el || el.clientHeight === 0) return;
    const idx = Math.round(el.scrollTop / el.clientHeight);
    if (idx !== activeIndex) {
      setActiveIndex(idx);
    }
  };

  const scrollByStep = (direction: -1 | 1) => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const nextIdx = Math.max(
      0,
      Math.min(filteredVideos.length - 1, activeIndex + direction)
    );
    el.scrollTo({ top: nextIdx * el.clientHeight, behavior: 'smooth' });
  };

  useEffect(() => {
    if (!focusedVideoId) return;
    const idx = filteredVideos.findIndex((v) => v.id === focusedVideoId);
    if (idx >= 0) {
      setActiveIndex(idx);
      const el = scrollContainerRef.current;
      if (el && el.clientHeight > 0) {
        el.scrollTo({ top: idx * el.clientHeight });
      }
      onConsumeFocusedVideo?.();
    }
  }, [focusedVideoId, filteredVideos, onConsumeFocusedVideo]);

  const togglePlay = (id: string) => {
    setPausedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const showToast = (msg: string, ms = 2400) => {
    setShareToast(msg);
    window.setTimeout(() => setShareToast(null), ms);
  };

  const clearLongPressTimer = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => clearLongPressTimer();
  }, []);

  const handleSurfacePointerDown = (
    e: React.PointerEvent<HTMLDivElement>,
    video: VideoPost
  ) => {
    if (e.button === 2) return;
    clearLongPressTimer();
    longPressTriggeredRef.current = false;
    pointerStartRef.current = { x: e.clientX, y: e.clientY };
    longPressTimerRef.current = window.setTimeout(() => {
      longPressTriggeredRef.current = true;
      pointerStartRef.current = null;
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(25);
      }
      setLongPressVideo(video);
    }, 460);
  };

  const handleSurfacePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!pointerStartRef.current) return;
    const dx = Math.abs(e.clientX - pointerStartRef.current.x);
    const dy = Math.abs(e.clientY - pointerStartRef.current.y);
    if (dx > 12 || dy > 12) {
      clearLongPressTimer();
      pointerStartRef.current = null;
    }
  };

  const handleSurfacePointerEnd = () => {
    clearLongPressTimer();
    pointerStartRef.current = null;
  };

  // Double-tap (2 taps) to toggle Like + 1 tap to Play/Pause
  const handleSurfaceTap = (
    e: React.MouseEvent<HTMLDivElement>,
    video: VideoPost
  ) => {
    if (longPressTriggeredRef.current) {
      longPressTriggeredRef.current = false;
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const centerX = rect.width / 2;
    const centerY = rect.height / 2;

    const state = tapStateRef.current;
    if (state.timer !== null) {
      window.clearTimeout(state.timer);
      state.timer = null;
    }

    if (state.videoId !== video.id) {
      state.videoId = video.id;
      state.count = 1;
    } else {
      state.count += 1;
    }

    if (state.count >= 2) {
      state.count = 0;
      const willLike = !video.isLiked;
      onToggleLike(video.id);
      if (willLike) {
        const burstId = Date.now() + Math.random();
        setHeartBursts((prev) => [
          ...prev,
          { id: burstId, videoId: video.id, x: centerX, y: centerY },
        ]);
        window.setTimeout(() => {
          setHeartBursts((prev) => prev.filter((b) => b.id !== burstId));
        }, 780);
      } else {
        showToast('J’aime retiré', 1200);
      }
      return;
    }

    const capturedCount = state.count;
    state.timer = window.setTimeout(() => {
      if (tapStateRef.current.videoId === video.id && capturedCount === 1) {
        togglePlay(video.id);
      }
      tapStateRef.current.count = 0;
      tapStateRef.current.timer = null;
    }, 260);
  };

  const handleBookmarkClick = (video: VideoPost) => {
    const willSave = !video.isBookmarked;
    onToggleBookmark(video.id);
    if (savedToastTimerRef.current !== null) {
      window.clearTimeout(savedToastTimerRef.current);
      savedToastTimerRef.current = null;
    }
    if (willSave) {
      setSavedToastVisible(true);
      savedToastTimerRef.current = window.setTimeout(() => {
        setSavedToastVisible(false);
        savedToastTimerRef.current = null;
      }, 3600);
    } else {
      setSavedToastVisible(false);
      showToast('Retirée des Favoris', 1400);
    }
  };

  const triggerDownloadVideo = async (video: VideoPost) => {
    showToast('Enregistrement de la vidéo sur votre appareil...');

    // Local blob or dataUrl media
    if (video.videoDataUrl) {
      const a = document.createElement('a');
      a.href = video.videoDataUrl;
      a.download = `nexora-${video.id}.webm`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      return;
    }

    // Server-hosted video, image, or SVG -> dedicated attachment endpoint
    if (video.videoUrl || video.imageUrl || video.svgMarkup) {
      const a = document.createElement('a');
      a.href = `/api/feed/${encodeURIComponent(video.id)}/download`;
      a.download = `nexora-${video.id}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      return;
    }

    // Text-only card fallback -> generate crisp PNG card to download
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 720;
      canvas.height = 1280;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#0D0D12';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = '#FE2C55';
        ctx.font = 'bold 42px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('NEXORA', 360, 140);
        ctx.fillStyle = '#FFFFFF';
        ctx.font = 'bold 46px sans-serif';
        ctx.fillText(
          (video.textOverlay || video.description).slice(0, 42),
          360,
          640
        );
        const url = canvas.toDataURL('image/png');
        const a = document.createElement('a');
        a.href = url;
        a.download = `nexora-${video.id}.png`;
        document.body.appendChild(a);
        a.click();
        a.remove();
      }
    } catch {
      showToast('Téléchargement indisponible sur cet appareil.');
    }
  };

  const triggerNativeOrCopyShare = async (videoId: string, copyOnly = false) => {
    onShareVideo(videoId);
    const shareUrl = `${window.location.origin}/?video=${encodeURIComponent(videoId)}`;
    if (
      !copyOnly &&
      typeof navigator !== 'undefined' &&
      typeof navigator.share === 'function'
    ) {
      try {
        await navigator.share({
          title: 'NEXORA',
          text: 'Regarde cette vidéo sur NEXORA :',
          url: shareUrl,
        });
        showToast('Vidéo partagée');
        return;
      } catch {
        // Fallback to clipboard
      }
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      showToast('Lien vidéo copié · Prêt à partager');
    } catch {
      showToast('Partage enregistré');
    }
  };

  const handleSetPlaybackSpeed = (videoId: string, speed: number) => {
    setPlaybackSpeedById((prev) => ({ ...prev, [videoId]: speed }));
    const el = videoRefs.current[videoId];
    if (el) {
      el.playbackRate = speed;
    }
    showToast(`Vitesse : ${speed}x`, 1400);
  };

  const submitComment = (e: React.FormEvent, targetVideoId: string) => {
    e.preventDefault();
    if (!commentInput.trim()) return;
    onAddComment(
      targetVideoId,
      commentInput.trim(),
      replyTarget?.parentId,
      replyTarget?.handle
    );
    setCommentInput('');
    setReplyTarget(null);
  };

  const isFullHeightPlayer = openedFromProfile && mode === 'home';

  return (
    <div
      className={`relative w-full flex overflow-hidden ${
        isFullHeightPlayer ? 'h-dvh' : 'h-[calc(100dvh-60px)] lg:h-dvh'
      } ${isGridMode ? 'bg-white text-neutral-950' : 'bg-black text-white'}`}
    >
      {/* Left column: Main video viewport + optional Profile solid-black bottom bar */}
      <div className="relative flex-1 min-w-0 min-h-0 flex flex-col">
      {/* Main Vertical Snap-Scroll Video Viewport */}
      <div
        className={`relative flex-1 min-h-0 flex items-center justify-center lg:py-3 ${
          isGridMode ? 'bg-white' : 'bg-black'
        }`}
      >
        {/* Top Overlay Bar: [LIVE]  Communauté  Paris  Suivis  Pour toi  [Loupe] */}
        {!clearDisplayMode && (
        <header
          className={`absolute top-0 left-0 right-0 z-30 pt-[max(0.75rem,env(safe-area-inset-top))] px-3 sm:px-5 ${
            isGridMode
              ? 'bg-white pb-2.5 border-b border-neutral-100 text-neutral-950'
              : 'bg-gradient-to-b from-black/70 via-black/25 to-transparent pb-5 text-white'
          }`}
        >
          <div className="max-w-lg mx-auto flex items-center justify-between gap-2">
            {isFullHeightPlayer && onBackToProfile ? (
              <>
                <button
                  type="button"
                  onClick={onBackToProfile}
                  aria-label="Retour au profil"
                  className="w-9 h-9 rounded-full flex items-center justify-center text-white shrink-0 cursor-pointer active:scale-95 transition-transform drop-shadow-[0_1px_3px_rgba(0,0,0,0.75)]"
                >
                  <ArrowLeft className="w-[24px] h-[24px]" strokeWidth={2.3} />
                </button>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    setActiveIndex(0);
                    scrollContainerRef.current?.scrollTo({ top: 0 });
                  }}
                  className="flex-1 h-10 px-3 rounded-lg bg-black/40 backdrop-blur-md border border-white/25 flex items-center gap-2 min-w-0"
                >
                  <Search className="w-4 h-4 text-white/85 shrink-0" strokeWidth={2.2} />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Trouver du contenu..."
                    className="flex-1 min-w-0 bg-transparent text-[13.5px] text-white placeholder:text-white/75 focus:outline-none"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      aria-label="Effacer la recherche"
                      className="text-white/70 hover:text-white cursor-pointer shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <span aria-hidden="true" className="w-px h-4 bg-white/30 shrink-0" />
                  <button
                    type="submit"
                    className="text-[13px] font-bold text-white whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Rechercher
                  </button>
                </form>
              </>
            ) : mode === 'friends' ? (
              <>
                <button
                  type="button"
                  onClick={() =>
                    setFriendsSubView((v) => (v === 'people' ? 'videos' : 'people'))
                  }
                  aria-label={friendsSubView === 'people' ? 'Retour aux vidéos' : 'Ajouter des amis'}
                  className="min-w-[38px] min-h-[38px] flex items-center justify-center text-white shrink-0 cursor-pointer active:scale-95 transition-transform drop-shadow-[0_1px_3px_rgba(0,0,0,0.65)]"
                >
                  {friendsSubView === 'people' ? (
                    <ArrowLeft className="w-[22px] h-[22px]" strokeWidth={2.2} />
                  ) : (
                    <UserPlus className="w-[21px] h-[21px]" strokeWidth={2.1} />
                  )}
                </button>
                <span className="font-display font-bold text-[17px] text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.65)]">
                  Amis
                </span>
              </>
            ) : gridFullscreen ? (
              <>
                <button
                  type="button"
                  onClick={() => setGridFullscreen(false)}
                  aria-label="Retour à la grille"
                  className="w-9 h-9 rounded-full bg-black/50 backdrop-blur-sm flex items-center justify-center text-white shrink-0 cursor-pointer active:scale-95 transition-transform"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>
                <span className="flex-1 text-center font-display font-bold text-sm text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.65)]">
                  {activeFeedTab === 'Explorer' ? 'Paris' : activeFeedTab}
                </span>
              </>
            ) : (
              <>
                {/* Left TikTok-style TV-with-antennas LIVE Icon */}
                <button
                  type="button"
                  onClick={() => {
                    setGridFullscreen(false);
                    onChangeFeedTab('LIVE');
                    setActiveIndex(0);
                    scrollContainerRef.current?.scrollTo({ top: 0 });
                  }}
                  aria-label="Directs LIVE"
                  className={`relative min-w-[38px] min-h-[38px] flex items-center justify-center shrink-0 cursor-pointer transition-transform active:scale-95 ${
                    activeFeedTab === 'LIVE'
                      ? 'text-[#FE2C55]'
                      : isGridMode
                        ? 'text-neutral-950'
                        : 'text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.65)]'
                  }`}
                >
                  <TTLiveTvIcon className="w-[30px] h-[30px]" />
                  {liveRooms.length > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-[16px] px-1 rounded-full bg-[#FE2C55] text-white text-[9px] font-bold flex items-center justify-center leading-none tabular-nums">
                      {liveRooms.length}
                    </span>
                  )}
                </button>

                {/* Center minimal text tabs: Communauté  Paris  Suivis  Pour toi */}
                <div className="flex-1 flex items-center justify-center gap-3 sm:gap-5 overflow-x-auto no-scrollbar">
                  {TOP_TABS.filter((t) => t !== 'LIVE').map((tab) => {
                    const isActive =
                      activeFeedTab === tab ||
                      (tab === 'Paris' && activeFeedTab === 'Explorer');
                    return (
                      <button
                        key={tab}
                        type="button"
                        onClick={() => {
                          setGridFullscreen(false);
                          onChangeFeedTab(tab);
                          setActiveIndex(0);
                          scrollContainerRef.current?.scrollTo({ top: 0 });
                        }}
                        className={`relative py-2 text-[13px] sm:text-[15px] whitespace-nowrap shrink-0 transition-colors cursor-pointer inline-flex items-center gap-0.5 ${
                          isGridMode
                            ? isActive
                              ? 'text-neutral-950 font-bold'
                              : 'text-neutral-500 font-semibold hover:text-neutral-900'
                            : isActive
                              ? 'text-white font-bold drop-shadow-[0_1px_3px_rgba(0,0,0,0.65)]'
                              : 'text-white/75 font-semibold hover:text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.65)]'
                        }`}
                      >
                        <span>{tab}</span>
                        {tab === 'Paris' && isActive && (
                          <ChevronDown className="w-3.5 h-3.5" strokeWidth={2.5} />
                        )}
                        {isActive && !isGridMode && (
                          <span className="absolute left-1/2 -translate-x-1/2 bottom-0.5 w-7 h-[2.5px] rounded-full bg-white shadow" />
                        )}
                        {isActive && isGridMode && (
                          <span className="absolute left-1/2 -translate-x-1/2 bottom-0.5 w-6 h-[2.5px] rounded-full bg-neutral-950" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </>
            )}

            {!isFullHeightPlayer && (
              <div className="flex items-center gap-0.5 shrink-0">
                <div className="hidden sm:block lg:hidden">
                  <PWAInstallButton iconOnly dark={!isGridMode} />
                </div>
                <button
                  type="button"
                  onClick={() => setSearchOpen((v) => !v)}
                  aria-label="Rechercher une vidéo"
                  className={`min-w-[38px] min-h-[38px] flex items-center justify-center hover:text-[#FE2C55] transition-colors shrink-0 cursor-pointer ${
                    isGridMode
                      ? 'text-neutral-950'
                      : 'text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.65)]'
                  }`}
                >
                  {searchOpen ? <X className="w-5 h-5" /> : <Search className="w-[22px] h-[22px]" strokeWidth={2.2} />}
                </button>
              </div>
            )}
          </div>

          {!isFullHeightPlayer && searchOpen && (
            <div className="max-w-lg mx-auto mt-2 space-y-2">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Rechercher un créateur, un #hashtag, un son..."
                autoFocus
                className="w-full h-10 px-4 rounded-xl bg-black/80 border border-white/20 text-base sm:text-sm text-white placeholder:text-white/50 focus:outline-none focus:border-[#FE2C55]"
              />
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                {TRENDING_HASHTAGS.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setSearchQuery(tag)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap cursor-pointer ${
                      searchQuery.toLowerCase() === tag.toLowerCase()
                        ? 'bg-[#FE2C55] text-white'
                        : 'bg-black/70 border border-white/15 text-neutral-200 hover:border-white/40'
                    }`}
                  >
                    {tag}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Stories 24h bar in Amis mode */}
          {mode === 'friends' && (onAddStoryClick || uniqueStoryAuthors.length > 0) && (
            <div className="max-w-lg mx-auto mt-2.5 flex items-center gap-3 overflow-x-auto no-scrollbar pb-1">
              {onAddStoryClick && (
                <button
                  type="button"
                  onClick={onAddStoryClick}
                  className="flex flex-col items-center gap-1 shrink-0 cursor-pointer"
                >
                  <div className="relative w-12 h-12 rounded-full border-2 border-dashed border-[#25F4EE] p-0.5 bg-neutral-900 flex items-center justify-center overflow-hidden">
                    {currentUserAvatar ? (
                      <img
                        src={currentUserAvatar}
                        alt="Ma story"
                        className="w-full h-full rounded-full object-cover opacity-80"
                      />
                    ) : (
                      <NexoraAvatarCrest size={40} />
                    )}
                    <span className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-[#FE2C55] text-white flex items-center justify-center">
                      <Plus className="w-3 h-3" strokeWidth={3} />
                    </span>
                  </div>
                  <span className="text-[10px] font-semibold text-white/90 max-w-[58px] truncate">
                    Votre story
                  </span>
                </button>
              )}

              {uniqueStoryAuthors.map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => onOpenStory?.(st.id)}
                  className="flex flex-col items-center gap-1 shrink-0 cursor-pointer"
                >
                  <div className="w-12 h-12 rounded-full p-[2px] bg-gradient-to-tr from-[#25F4EE] via-[#FE2C55] to-amber-400">
                    <div className="w-full h-full rounded-full bg-black border border-black overflow-hidden flex items-center justify-center">
                      {st.authorAvatar || st.imageUrl ? (
                        <img
                          src={st.authorAvatar || st.imageUrl}
                          alt={st.authorName}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span className="font-display font-bold text-xs text-white">
                          {st.authorName.slice(0, 2).toUpperCase()}
                        </span>
                      )}
                    </div>
                  </div>
                  <span className="text-[10px] font-semibold text-white/90 max-w-[62px] truncate">
                    {st.authorName}
                  </span>
                </button>
              ))}
            </div>
          )}

          {/* Real active WebSocket LIVE rooms switcher (only shown when at least one LIVE is running) */}
          {activeFeedTab === 'LIVE' && mode === 'home' && liveRooms.length > 0 && (
            <div className="max-w-lg mx-auto mt-2 flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
              {liveRooms.map((room) => (
                <button
                  key={room.roomId}
                  type="button"
                  onClick={() => onJoinLiveRoom(room)}
                  className="h-8 pl-1 pr-2.5 rounded-full bg-black/55 backdrop-blur-md border border-white/15 hover:border-white/35 text-xs text-white inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap cursor-pointer"
                >
                  {room.hostAvatar ? (
                    <img
                      src={room.hostAvatar}
                      alt=""
                      className="w-6 h-6 rounded-full object-cover object-center ring-1 ring-[#FE2C55]"
                    />
                  ) : (
                    <span className="w-6 h-6 rounded-full bg-gradient-to-br from-[#20D5EC] to-[#FE2C55] flex items-center justify-center text-[10px] font-bold">
                      {(room.hostName || 'N').charAt(0).toUpperCase()}
                    </span>
                  )}
                  <span className="font-semibold truncate max-w-[96px]">
                    {room.hostName}
                  </span>
                  <span className="text-[11px] text-white/75 font-mono-num tabular-nums inline-flex items-center gap-0.5">
                    <Eye className="w-3 h-3" />
                    {room.viewerCount}
                  </span>
                </button>
              ))}
            </div>
          )}

          {/* Suivis Stories toggle button: "{N} Stories" with arrow */}
          {mode === 'home' && activeFeedTab === 'Suivis' && (
            <div className="max-w-lg mx-auto mt-2 flex flex-col items-center">
              <button
                type="button"
                onClick={() => setSuivisStoriesExpanded((v) => !v)}
                className="h-7 px-3 rounded-full bg-black/55 backdrop-blur-sm border border-white/20 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer active:scale-95 transition-transform"
              >
                <span>
                  {uniqueStoryAuthors.length > 0
                    ? `${uniqueStoryAuthors.length} Storie${uniqueStoryAuthors.length > 1 ? 's' : ''}`
                    : 'Stories'}
                </span>
                {suivisStoriesExpanded ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>

              {suivisStoriesExpanded && (
                <div className="w-full mt-2 px-1 py-2 rounded-2xl bg-black/65 backdrop-blur-md border border-white/15 flex items-center gap-3 overflow-x-auto no-scrollbar">
                  {onAddStoryClick && (
                    <button
                      type="button"
                      onClick={onAddStoryClick}
                      className="flex flex-col items-center gap-1 shrink-0 cursor-pointer"
                    >
                      <div className="relative w-12 h-12 rounded-full border-2 border-dashed border-[#25F4EE] p-0.5 bg-neutral-900 flex items-center justify-center overflow-hidden">
                        {currentUserAvatar ? (
                          <img
                            src={currentUserAvatar}
                            alt="Ma story"
                            className="w-full h-full rounded-full object-cover opacity-80"
                          />
                        ) : (
                          <NexoraAvatarCrest size={40} />
                        )}
                        <span className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-[#FE2C55] text-white flex items-center justify-center">
                          <Plus className="w-3 h-3" strokeWidth={3} />
                        </span>
                      </div>
                      <span className="text-[10px] font-semibold text-white/90 max-w-[58px] truncate">
                        Ta story
                      </span>
                    </button>
                  )}

                  {uniqueStoryAuthors.length === 0 ? (
                    <p className="text-xs text-white/75 px-2 whitespace-nowrap">
                      Aucune story active de tes suivis pour le moment.
                    </p>
                  ) : (
                    uniqueStoryAuthors.map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => onOpenStory?.(st.id)}
                        className="flex flex-col items-center gap-1 shrink-0 cursor-pointer"
                      >
                        <div className="w-12 h-12 rounded-full p-[2px] bg-gradient-to-tr from-[#25F4EE] via-[#FE2C55] to-amber-400">
                          <div className="w-full h-full rounded-full bg-black border border-black overflow-hidden flex items-center justify-center">
                            {st.authorAvatar || st.imageUrl ? (
                              <img
                                src={st.authorAvatar || st.imageUrl}
                                alt={st.authorName}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <span className="font-display font-bold text-xs text-white">
                                {st.authorName.slice(0, 2).toUpperCase()}
                              </span>
                            )}
                          </div>
                        </div>
                        <span className="text-[10px] font-semibold text-white/90 max-w-[62px] truncate">
                          {st.authorName}
                        </span>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>
          )}

          {/* Hide extra Communauté pill strip inside 2-column grid to match clean TikTok layout */}
        </header>
        )}

        {/* Share / Action toast */}
        {shareToast && (
          <div className="absolute top-20 left-1/2 -translate-x-1/2 z-40 px-4 py-2 rounded-xl bg-neutral-900/95 border border-white/15 text-xs font-semibold text-white shadow-lg pointer-events-none">
            {shareToast}
          </div>
        )}

        {/* Black bottom toast when saving a video: "Enregistrée" + "Voir" */}
        {savedToastVisible && (
          <div className="fixed bottom-[calc(68px+env(safe-area-inset-bottom))] left-3 right-3 max-w-md mx-auto z-50 px-4 py-3 rounded-xl bg-neutral-950/95 border border-white/10 text-white shadow-2xl flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <Star className="w-4 h-4 text-yellow-400 fill-yellow-400 shrink-0" />
              <span className="text-sm font-semibold truncate">Enregistrée</span>
            </div>
            <button
              type="button"
              onClick={() => {
                setSavedToastVisible(false);
                if (savedToastTimerRef.current !== null) {
                  window.clearTimeout(savedToastTimerRef.current);
                  savedToastTimerRef.current = null;
                }
                if (onOpenFavorites) {
                  onOpenFavorites();
                } else {
                  onOpenProfile();
                }
              }}
              className="text-sm font-bold text-[#25F4EE] hover:underline shrink-0 cursor-pointer"
            >
              Voir
            </button>
          </div>
        )}

        {/* Amis & Suivre Directory Panel OR Real LIVE Rooms Stage OR Snap-Scroll Video Feed */}
        {mode === 'friends' && friendsSubView === 'people' ? (
          <div className="w-full max-w-lg h-full overflow-y-auto pt-36 pb-24 px-4 space-y-4 bg-black">
            <div className="space-y-3">
              <div className="relative">
                <Search className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={peopleSearch}
                  onChange={(e) => setPeopleSearch(e.target.value)}
                  placeholder="Rechercher un ami ou @identifiant..."
                  className="w-full h-10 pl-10 pr-4 rounded-xl bg-neutral-900 border border-neutral-800 text-sm text-white placeholder:text-neutral-500 focus:outline-none focus:border-[#25F4EE]"
                />
              </div>

              <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-neutral-900 border border-neutral-800">
                <button
                  type="button"
                  onClick={() => setPeopleFilter('all')}
                  className={`h-9 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                    peopleFilter === 'all'
                      ? 'bg-white text-black'
                      : 'text-neutral-400 hover:text-white'
                  }`}
                >
                  Découvrir ({people.length})
                </button>
                <button
                  type="button"
                  onClick={() => setPeopleFilter('friends')}
                  className={`h-9 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                    peopleFilter === 'friends'
                      ? 'bg-[#25F4EE] text-black'
                      : 'text-neutral-400 hover:text-white'
                  }`}
                >
                  Amis ({friendsCount})
                </button>
                <button
                  type="button"
                  onClick={() => setPeopleFilter('following')}
                  className={`h-9 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                    peopleFilter === 'following'
                      ? 'bg-[#FE2C55] text-white'
                      : 'text-neutral-400 hover:text-white'
                  }`}
                >
                  Suivis ({followingPeopleCount})
                </button>
              </div>
            </div>

            {filteredPeople.length === 0 ? (
              <div className="py-12 text-center space-y-2">
                <Users className="w-9 h-9 text-neutral-600 mx-auto" />
                <p className="text-sm font-semibold text-white">
                  {peopleFilter === 'friends'
                    ? 'Aucun ami ajouté pour le moment'
                    : peopleFilter === 'following'
                      ? 'Vous ne suivez encore personne'
                      : 'Aucun créateur trouvé'}
                </p>
                {peopleFilter !== 'all' && (
                  <button
                    type="button"
                    onClick={() => setPeopleFilter('all')}
                    className="mt-2 px-4 py-2 rounded-xl bg-[#FE2C55] text-white text-xs font-bold cursor-pointer"
                  >
                    Découvrir des personnes
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-2.5">
                {filteredPeople.map((person) => (
                  <div
                    key={person.handle}
                    className="p-3.5 rounded-2xl bg-neutral-900/90 border border-neutral-800 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-11 h-11 rounded-full overflow-hidden bg-black border border-neutral-700 flex items-center justify-center shrink-0">
                        {person.avatarUrl ? (
                          <img
                            src={person.avatarUrl}
                            alt={person.displayName}
                            className="w-full h-full object-cover"
                          />
                        ) : person.isOwner ? (
                          <NexoraAvatarCrest size={42} />
                        ) : (
                          <span className="font-display font-bold text-xs text-white">
                            {person.displayName.slice(0, 2).toUpperCase()}
                          </span>
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1 min-w-0">
                          <span className="font-display font-bold text-sm text-white truncate">
                            {person.displayName}
                          </span>
                          {person.isVerified && <VerifiedBadge size={14} />}
                        </div>
                        <div className="text-[11px] text-neutral-400 truncate">
                          {person.handle} · {formatCompactCount(person.followersCount)} abonnés
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          onToggleFollowHandle?.(person.handle, !person.isFollowing)
                        }
                        className={`h-8 px-2.5 rounded-lg text-xs font-bold inline-flex items-center gap-1 transition-colors cursor-pointer ${
                          person.isFollowing
                            ? 'bg-neutral-800 hover:bg-neutral-700 text-neutral-200 border border-neutral-700'
                            : 'bg-[#FE2C55] hover:bg-[#e8244b] text-white'
                        }`}
                      >
                        {person.isFollowing ? (
                          <>
                            <UserMinus className="w-3.5 h-3.5" />
                            <span>Se désabonner</span>
                          </>
                        ) : (
                          <>
                            <Plus className="w-3.5 h-3.5" />
                            <span>Suivre</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          onToggleFriendHandle?.(person.handle, !person.isFriend)
                        }
                        aria-label={
                          person.isFriend ? 'Retirer des amis' : 'Ajouter en ami'
                        }
                        className={`h-8 px-2.5 rounded-lg text-xs font-bold inline-flex items-center gap-1 transition-colors cursor-pointer ${
                          person.isFriend
                            ? 'bg-[#25F4EE]/20 text-[#25F4EE] border border-[#25F4EE]/40'
                            : 'bg-neutral-800 hover:bg-neutral-700 text-white'
                        }`}
                      >
                        {person.isFriend ? (
                          <>
                            <UserCheck className="w-3.5 h-3.5" />
                            <span>Ami</span>
                          </>
                        ) : (
                          <>
                            <UserPlus className="w-3.5 h-3.5" />
                            <span>Ami</span>
                          </>
                        )}
                      </button>

                      {onStartChatWithPerson && (person.isFriend || person.isFollowing) && (
                        <button
                          type="button"
                          onClick={() => onStartChatWithPerson(person)}
                          aria-label={`Envoyer un message à ${person.displayName}`}
                          className="w-8 h-8 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-white flex items-center justify-center cursor-pointer"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : mode === 'home' && activeFeedTab === 'LIVE' ? (
          <div className="w-full md:w-[min(100%,calc((100dvh-60px)*9/16))] lg:w-[min(100%,calc((100dvh-24px)*9/16))] lg:max-w-[500px] lg:rounded-2xl lg:border lg:border-white/10 h-full overflow-y-scroll snap-y snap-mandatory overscroll-y-contain no-scrollbar bg-black shadow-2xl">
            {liveRooms.length === 0 ? (
              <div className="relative h-full flex flex-col items-center justify-center p-6 pt-24 text-center overflow-hidden">
                <img
                  src="/assets/images/live-backdrop.jpg"
                  alt=""
                  aria-hidden="true"
                  className="absolute inset-0 w-full h-full object-cover object-center opacity-75"
                />
                <div className="absolute inset-0 bg-gradient-to-b from-black/70 via-black/45 to-black/85" />
                <div className="relative z-10 flex flex-col items-center space-y-5 max-w-xs">
                  <div className="w-16 h-16 rounded-full bg-white/10 backdrop-blur-md border border-white/15 flex items-center justify-center">
                    <TTLiveTvIcon className="w-9 h-9 text-[#FE2C55]" />
                  </div>
                  <div className="space-y-1.5">
                    <h2 className="font-display font-bold text-2xl text-white tracking-tight">
                      Aucun direct en cours
                    </h2>
                    <p className="text-sm text-white/70 leading-relaxed">
                      Passe en direct pour échanger en temps réel avec ta communauté.
                    </p>
                  </div>
                  {currentUserRole !== 'owner' && (
                    <button
                      type="button"
                      onClick={onStartLiveClick}
                      className="h-12 px-7 rounded-full bg-[#FE2C55] hover:bg-[#e8244b] text-white text-sm font-bold inline-flex items-center gap-2 shadow-lg shadow-[#FE2C55]/25 active:scale-[0.98] transition-transform cursor-pointer"
                    >
                      <TTLiveTvIcon className="w-5 h-5" />
                      <span>Passer en LIVE</span>
                    </button>
                  )}
                </div>
              </div>
            ) : (
              liveRooms.map((room) => (
                <div
                  key={room.roomId}
                  onClick={() => onJoinLiveRoom(room)}
                  className="relative w-full h-full snap-start snap-always overflow-hidden bg-neutral-950 flex flex-col justify-between p-4 pt-28 pb-6 cursor-pointer"
                >
                  {room.previewFrame ? (
                    <img
                      src={room.previewFrame}
                      alt={room.title}
                      className="absolute inset-0 w-full h-full object-cover object-center"
                    />
                  ) : (
                    <div className="absolute inset-0 bg-gradient-to-b from-neutral-900 via-black to-neutral-950 flex items-center justify-center">
                      <TTLiveTvIcon className="w-16 h-16 text-[#FE2C55]/70 animate-pulse" />
                    </div>
                  )}
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-black/15 to-black/60" />

                  {/* Clean Top Indicator Row */}
                  <div className="relative z-10 flex items-center justify-between gap-2">
                    <div className="inline-flex items-center gap-2">
                      <span className="h-6 px-2.5 rounded-full bg-[#FE2C55] text-white text-[11px] font-bold inline-flex items-center gap-1.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                        <span>LIVE</span>
                      </span>
                      {(room.liveMode === 'gaming' || room.liveMode === 'audio') && (
                        <span className="text-xs font-medium text-white/90 drop-shadow">
                          {room.liveMode === 'gaming'
                            ? room.gameCategory || 'Jeux LIVE'
                            : 'Audio'}
                        </span>
                      )}
                    </div>
                    <div className="h-6 px-2.5 rounded-full bg-black/45 backdrop-blur-md text-xs font-mono-num tabular-nums text-white inline-flex items-center gap-1">
                      <Eye className="w-3.5 h-3.5 text-white/90" />
                      <span>{room.viewerCount}</span>
                    </div>
                  </div>

                  {/* Clean Bottom Creator Info & Watch CTA */}
                  <div className="relative z-10 space-y-3.5">
                    <div className="flex items-center gap-3">
                      {room.hostAvatar ? (
                        <img
                          src={room.hostAvatar}
                          alt={room.hostName}
                          className="w-11 h-11 rounded-full object-cover object-center ring-2 ring-[#FE2C55] shrink-0"
                        />
                      ) : (
                        <div className="w-11 h-11 rounded-full bg-gradient-to-br from-[#20D5EC] to-[#FE2C55] flex items-center justify-center font-extrabold text-white shrink-0">
                          {(room.hostName || 'N').charAt(0).toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="font-display font-bold text-base text-white flex items-center gap-1.5">
                          <span className="truncate">{room.hostName}</span>
                          {room.hostVerified && <VerifiedBadge size={14} />}
                        </div>
                        <p className="text-xs text-white/80 line-clamp-1">{room.title}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onJoinLiveRoom(room);
                      }}
                      className="w-full h-11 rounded-full bg-[#FE2C55] hover:bg-[#e8244b] text-white font-bold text-sm inline-flex items-center justify-center gap-2 shadow-lg cursor-pointer active:scale-[0.98] transition-transform"
                    >
                      <span>Regarder le LIVE</span>
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        ) : isGridMode ? (
          /* Paris & Communauté — EXACT TikTok video (0:30–0:48): WHITE 2-column grid with caption, avatar & likes BELOW thumbnail */
          <div className="w-full max-w-2xl h-full overflow-y-auto pt-[calc(max(0.75rem,env(safe-area-inset-top))+54px)] pb-6 px-1.5 sm:px-2 bg-white">
            {filteredVideos.length === 0 ? (
              <div className="py-20 text-center space-y-3">
                <p className="font-display font-bold text-base text-neutral-900">
                  Aucune vidéo dans {activeFeedTab === 'Explorer' ? 'Paris' : activeFeedTab}
                </p>
                <p className="text-xs text-neutral-500">
                  Publiez une vidéo pour apparaître ici.
                </p>
                {onOpenCreate && (
                  <button
                    type="button"
                    onClick={onOpenCreate}
                    className="px-5 py-2.5 rounded-xl bg-[#FE2C55] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Publier</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-x-1.5 gap-y-3 sm:gap-3 pt-1">
                {filteredVideos.map((vid, idx) => {
                  const rawVidSrc = vid.videoUrl || vid.videoDataUrl;
                  const thumbSrc =
                    buildAdaptiveMediaUrl(vid.thumbnailUrl, '360p') ||
                    buildAdaptiveMediaUrl(vid.imageUrl, '360p') ||
                    buildAdaptiveMediaUrl(vid.videoUrl, '360p', { poster: true });
                  return (
                    <div
                      key={vid.id}
                      onClick={() => {
                        setActiveIndex(idx);
                        setGridFullscreen(true);
                        window.setTimeout(() => {
                          const el = scrollContainerRef.current;
                          if (el && el.clientHeight > 0) {
                            el.scrollTo({ top: idx * el.clientHeight });
                          }
                        }, 40);
                      }}
                      className="flex flex-col gap-1.5 cursor-pointer group"
                    >
                      <div className="relative aspect-[3/4] rounded-md overflow-hidden bg-neutral-100">
                        {rawVidSrc && !dataSaver && !lowBandwidthMode ? (
                          <video
                            src={buildAdaptiveMediaUrl(rawVidSrc, '240p') || rawVidSrc}
                            poster={thumbSrc || undefined}
                            autoPlay
                            muted
                            loop
                            playsInline
                            preload="metadata"
                            className="w-full h-full object-cover object-center group-hover:scale-[1.02] transition-transform duration-300"
                          />
                        ) : thumbSrc ? (
                          <img
                            src={thumbSrc}
                            alt={vid.title || vid.description}
                            loading="lazy"
                            decoding="async"
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover object-center group-hover:scale-[1.02] transition-transform duration-300"
                          />
                        ) : rawVidSrc ? (
                          <video
                            src={buildAdaptiveMediaUrl(rawVidSrc, '240p') || rawVidSrc}
                            muted
                            playsInline
                            preload="metadata"
                            className="w-full h-full object-cover object-center"
                          />
                        ) : (
                          <div className="w-full h-full bg-gradient-to-br from-neutral-200 to-neutral-300 flex items-center justify-center p-3 text-neutral-800 text-xs font-bold text-center">
                            {vid.title || vid.textOverlay || vid.description}
                          </div>
                        )}

                        {vid.isLive && (
                          <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded bg-[#FE2C55] text-white text-[10px] font-bold">
                            LIVE
                          </span>
                        )}
                        {rawVidSrc && (
                          <span className="absolute top-2 right-2 w-6 h-6 rounded-full bg-black/35 flex items-center justify-center">
                            <Play className="w-3 h-3 text-white fill-white ml-0.5" />
                          </span>
                        )}
                      </div>

                      <div className="px-0.5 space-y-1">
                        <p className="text-[13px] font-semibold text-neutral-950 leading-snug line-clamp-2">
                          {vid.title || vid.description}
                        </p>
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <div className="w-5 h-5 rounded-full overflow-hidden bg-neutral-200 flex items-center justify-center shrink-0">
                              {vid.authorAvatar ? (
                                <img
                                  src={vid.authorAvatar}
                                  alt={vid.authorName}
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <span className="text-[8px] font-bold text-neutral-700">
                                  {vid.authorName.slice(0, 2).toUpperCase()}
                                </span>
                              )}
                            </div>
                            <span className="text-[12px] text-neutral-500 truncate">
                              {vid.authorName}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onToggleLike(vid.id);
                            }}
                            aria-label="J'aime"
                            className="inline-flex items-center gap-1 text-[12px] text-neutral-600 shrink-0 cursor-pointer active:scale-90 transition-transform"
                          >
                            <Heart
                              className={`w-3.5 h-3.5 ${
                                vid.isLiked
                                  ? 'text-[#FE2C55] fill-[#FE2C55]'
                                  : 'text-neutral-500'
                              }`}
                            />
                            <span className="tabular-nums">
                              {formatCompactCount(vid.likesCount)}
                            </span>
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
        <div
          ref={scrollContainerRef}
          onScroll={handleScroll}
          className="w-full md:w-[min(100%,calc((100dvh-60px)*9/16))] lg:w-[min(100%,calc((100dvh-24px)*9/16))] lg:rounded-2xl lg:border lg:border-white/10 h-full overflow-y-scroll snap-y snap-mandatory overscroll-y-contain no-scrollbar bg-black scroll-smooth will-change-scroll shadow-2xl"
        >
          {filteredVideos.length === 0 ? (
            <div className="relative h-full flex flex-col items-center justify-center p-6 pt-28 text-center space-y-5 overflow-y-auto overflow-x-hidden">
              <img
                src="/assets/images/live-backdrop.jpg"
                alt=""
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-55"
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/80 via-black/60 to-black/95" />
              <div className="relative z-10 space-y-1.5 max-w-xs">
                <h2 className="font-display font-bold text-xl text-white tracking-tight">
                  {videos.length === 0
                    ? 'Votre fil est prêt'
                    : activeFeedTab === 'Suivis' && mode === 'home'
                      ? 'Aucun abonnement pour le moment'
                      : 'Aucune vidéo trouvée'}
                </h2>
                <p className="text-xs text-white/70 leading-relaxed">
                  {videos.length === 0
                    ? 'Publiez votre première vidéo ou suivez des créateurs pour remplir le fil.'
                    : activeFeedTab === 'Suivis' && mode === 'home'
                      ? 'Suivez des créateurs ou ajoutez des amis pour voir leurs vidéos ici.'
                      : 'Essayez un autre mot-clé ou revenez sur Pour toi.'}
                </p>
              </div>

              {people.length > 0 && (
                <div className="w-full max-w-sm space-y-2 text-left">
                  {people.slice(0, 4).map((person) => (
                    <div
                      key={person.handle}
                      className="p-3 rounded-xl bg-neutral-900 border border-neutral-800 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-white truncate inline-flex items-center gap-1">
                          <span className="truncate">{person.displayName}</span>
                          {person.isVerified && <VerifiedBadge size={12} />}
                        </div>
                        <div className="text-[11px] text-neutral-400 truncate">
                          {person.handle}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            onToggleFollowHandle?.(person.handle, !person.isFollowing)
                          }
                          className={`h-7 px-2.5 rounded-lg text-[11px] font-bold cursor-pointer ${
                            person.isFollowing
                              ? 'bg-neutral-800 text-neutral-300'
                              : 'bg-[#FE2C55] text-white'
                          }`}
                        >
                          {person.isFollowing ? 'Se désabonner' : 'Suivre'}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onToggleFriendHandle?.(person.handle, !person.isFriend)
                          }
                          className={`h-7 px-2.5 rounded-lg text-[11px] font-bold cursor-pointer ${
                            person.isFriend
                              ? 'bg-[#25F4EE]/20 text-[#25F4EE]'
                              : 'bg-neutral-800 text-white'
                          }`}
                        >
                          {person.isFriend ? 'Ami ✓' : '+ Ami'}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {videos.length === 0 && currentUserRole !== 'owner' && onOpenCreate ? (
                <button
                  type="button"
                  onClick={onOpenCreate}
                  className="px-5 py-2.5 rounded-xl bg-[#FE2C55] hover:bg-[#e8244b] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Publier une vidéo</span>
                </button>
              ) : (activeFeedTab !== 'Pour toi' || searchQuery.trim() !== '' || mode === 'friends') && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    if (mode === 'friends') {
                      setFriendsSubView('people');
                    } else {
                      onChangeFeedTab('Pour toi');
                    }
                  }}
                  className="px-4 py-2 rounded-xl bg-[#FE2C55] text-white text-xs font-semibold cursor-pointer"
                >
                  {mode === 'friends' ? 'Trouver des amis' : 'Voir Pour toi'}
                </button>
              )}
            </div>
          ) : (
            filteredVideos.map((video, idx) => {
              const isPaused = !!pausedIds[video.id];
              const isCurrentSlide = idx === activeIndex;
              const isNextSlide = idx === activeIndex + 1;
              const shouldRenderMedia = Math.abs(idx - activeIndex) <= 1;
              const rawVideoSrc = video.videoUrl || video.videoDataUrl;
              const adaptedVideoSrc = buildAdaptiveMediaUrl(rawVideoSrc, effectiveQuality);
              const videoSrc = cachedSrcById[video.id] || adaptedVideoSrc;
              const posterSrc =
                buildAdaptiveMediaUrl(video.thumbnailUrl, effectiveQuality) ||
                buildAdaptiveMediaUrl(video.imageUrl, effectiveQuality) ||
                buildAdaptiveMediaUrl(video.videoUrl, effectiveQuality, { poster: true });
              const isVideoReady = !!readyVideoIds[video.id];
              const videoPreloadMode: 'auto' | 'metadata' | 'none' =
                isCurrentSlide && !dataSaver && !lowBandwidthMode
                  ? 'auto'
                  : isCurrentSlide
                    ? 'metadata'
                    : isNextSlide &&
                        effectivePreloadDepth !== 'none' &&
                        effectivePreloadDepth !== 'poster_only'
                      ? 'metadata'
                      : 'none';
              const progressPct = progressById[video.id] ?? 0;
              const activeSpeed = playbackSpeedById[video.id] ?? video.playbackSpeed ?? 1;
              const totalDur = durationById[video.id] || video.durationSec || 60;
              const curTime = currentTimeById[video.id] || 0;
              const slideBursts = heartBursts.filter((b) => b.videoId === video.id);
              const authorStory = stories.find(
                (s) => s.authorHandle.toLowerCase() === video.authorHandle.toLowerCase()
              );
              const matchingLiveRoom = liveRooms.find(
                (r) => r.hostHandle.toLowerCase() === video.authorHandle.toLowerCase()
              );
              const isAuthorLive = Boolean(video.isLive || matchingLiveRoom);

              const useContainFit = false;

              return (
                <article
                  key={video.id}
                  data-slide-index={idx}
                  data-video-id={video.id}
                  className="relative w-full h-full snap-start snap-always overflow-hidden bg-black select-none"
                >
                  {/* Visual media surface (1 tap = pause/play, 3 taps = J'aime, appui long = menu TikTok télécharger) */}
                  <div
                    onClick={(e) => handleSurfaceTap(e, video)}
                    onPointerDown={(e) => handleSurfacePointerDown(e, video)}
                    onPointerMove={handleSurfacePointerMove}
                    onPointerUp={handleSurfacePointerEnd}
                    onPointerCancel={handleSurfacePointerEnd}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      setLongPressVideo(video);
                    }}
                    className="absolute inset-0 cursor-pointer flex items-center justify-center touch-pan-y"
                  >
                    {!shouldRenderMedia ? (
                      <div className="w-full h-full bg-black" />
                    ) : videoSrc && !videoErrorIds[video.id] ? (
                      <div className="relative w-full h-full bg-black overflow-hidden">
                        {/* TikTok-style ambient blurred same-video fill behind horizontal, square, or mismatched videos */}
                        {useContainFit && posterSrc && (
                          <img
                            src={posterSrc}
                            alt=""
                            aria-hidden="true"
                            referrerPolicy="no-referrer"
                            className="absolute inset-0 w-full h-full object-cover scale-125 blur-2xl brightness-75 opacity-75 pointer-events-none"
                          />
                        )}
                        {/* Instant Poster Layer: eliminates black screen while buffering */}
                        {posterSrc && !isVideoReady && (
                          <img
                            src={posterSrc}
                            alt={video.description}
                            decoding="async"
                            referrerPolicy="no-referrer"
                            style={{ filter: video.filterCss }}
                            className="absolute inset-0 z-[1] w-full h-full object-cover object-center"
                          />
                        )}
                        <video
                          src={videoSrc}
                          poster={posterSrc}
                          ref={(el) => {
                            videoRefs.current[video.id] = el;
                            if (!el) return;
                            if (el.playbackRate !== activeSpeed) {
                              el.playbackRate = activeSpeed;
                            }
                            const wantPause =
                              !canPlayActiveFeed ||
                              isPaused ||
                              (!autoPlayVideos && !el.dataset.userPlayed);
                            if ((!isCurrentSlide || wantPause) && !el.paused) {
                              el.pause();
                            } else if (isCurrentSlide && !wantPause && el.paused) {
                              el.play().catch(() => {});
                            }
                          }}
                          onPlay={(e) => {
                            e.currentTarget.dataset.userPlayed = '1';
                          }}
                          autoPlay={isCurrentSlide && autoPlayVideos && canPlayActiveFeed}
                          loop
                          muted={mutedVideos}
                          playsInline
                          preload={videoPreloadMode}
                          style={{ filter: video.filterCss }}
                          onLoadedMetadata={(e) => {
                            const vidEl = e.currentTarget;
                            const dur = vidEl.duration;
                            if (Number.isFinite(dur) && dur > 0) {
                              setDurationById((prev) => ({ ...prev, [video.id]: dur }));
                            }
                            const savedTime = resumeTimeRef.current[video.id];
                            if (savedTime && savedTime > 0.5 && savedTime < (dur || Infinity) - 0.5) {
                              try {
                                vidEl.currentTime = savedTime;
                              } catch {
                                // Ignore seek error before buffer ready
                              }
                              delete resumeTimeRef.current[video.id];
                            }
                            if (vidEl.videoWidth > 0 && vidEl.videoHeight > 0) {
                              const needsContain = shouldUseContainFit(
                                vidEl.videoWidth,
                                vidEl.videoHeight
                              );
                              setLandscapeById((prev) =>
                                prev[video.id] === needsContain
                                  ? prev
                                  : { ...prev, [video.id]: needsContain }
                              );
                            }
                          }}
                          onLoadedData={() =>
                            setReadyVideoIds((prev) =>
                              prev[video.id] ? prev : { ...prev, [video.id]: true }
                            )
                          }
                          onWaiting={(e) => {
                            const waitingEl = e.currentTarget;
                            setBufferingIds((prev) => ({ ...prev, [video.id]: true }));
                            if (isCurrentSlide && !isPaused) {
                              if (stallTimerRef.current !== null) {
                                window.clearTimeout(stallTimerRef.current);
                              }
                              stallTimerRef.current = window.setTimeout(() => {
                                if (waitingEl.currentTime > 0.5) {
                                  resumeTimeRef.current[video.id] = waitingEl.currentTime;
                                }
                                onReportStall?.();
                                if (!stallToastShownRef.current && videoQuality === 'auto') {
                                  stallToastShownRef.current = true;
                                  showToast('Connexion lente · Qualité adaptée automatiquement');
                                }
                              }, 3500);
                            }
                          }}
                          onCanPlay={() => {
                            if (stallTimerRef.current !== null) {
                              window.clearTimeout(stallTimerRef.current);
                              stallTimerRef.current = null;
                            }
                            setReadyVideoIds((prev) =>
                              prev[video.id] ? prev : { ...prev, [video.id]: true }
                            );
                            setBufferingIds((prev) => ({ ...prev, [video.id]: false }));
                          }}
                          onPlaying={() => {
                            if (stallTimerRef.current !== null) {
                              window.clearTimeout(stallTimerRef.current);
                              stallTimerRef.current = null;
                            }
                            setReadyVideoIds((prev) =>
                              prev[video.id] ? prev : { ...prev, [video.id]: true }
                            );
                            setBufferingIds((prev) => ({ ...prev, [video.id]: false }));
                          }}
                          onTimeUpdate={(e) => {
                            const el = e.currentTarget;
                            if (el.duration > 0) {
                              const now = performance.now();
                              const pct = Math.min(100, (el.currentTime / el.duration) * 100);
                              const prev = lastTimeUpdateRef.current[video.id];
                              if (
                                prev &&
                                now - prev.ts < 350 &&
                                Math.abs(pct - prev.pct) < 1 &&
                                pct < 99.5
                              ) {
                                return;
                              }
                              lastTimeUpdateRef.current[video.id] = { ts: now, pct };
                              setProgressById((map) => ({ ...map, [video.id]: pct }));
                              setCurrentTimeById((map) => ({
                                ...map,
                                [video.id]: el.currentTime,
                              }));
                            }
                          }}
                          onError={() =>
                            setVideoErrorIds((prev) => ({ ...prev, [video.id]: true }))
                          }
                          className={`relative z-[2] w-full h-full object-cover object-center transition-opacity duration-150 ${
                            isVideoReady || !posterSrc ? 'opacity-100' : 'opacity-0'
                          }`}
                        />
                      </div>
                    ) : video.svgMarkup ? (
                      <div
                        className="w-full h-full flex items-center justify-center bg-neutral-950 p-4"
                        dangerouslySetInnerHTML={{
                          __html: DOMPurify.sanitize(video.svgMarkup, {
                            USE_PROFILES: { svg: true },
                          }),
                        }}
                      />
                    ) : video.imageUrl ? (
                      <div className="relative w-full h-full bg-black overflow-hidden">
                        {useContainFit && (
                          <img
                            src={buildAdaptiveMediaUrl(video.imageUrl, '240p') || video.imageUrl}
                            alt=""
                            aria-hidden="true"
                            referrerPolicy="no-referrer"
                            className="absolute inset-0 w-full h-full object-cover scale-125 blur-2xl brightness-75 opacity-75 pointer-events-none"
                          />
                        )}
                        <img
                          src={buildAdaptiveMediaUrl(video.imageUrl, effectiveQuality) || video.imageUrl}
                          alt={video.description}
                          loading={isCurrentSlide || isNextSlide ? 'eager' : 'lazy'}
                          decoding="async"
                          referrerPolicy="no-referrer"
                          onLoad={(e) => {
                            const imgEl = e.currentTarget;
                            if (imgEl.naturalWidth > 0 && imgEl.naturalHeight > 0) {
                              const needsContain = shouldUseContainFit(
                                imgEl.naturalWidth,
                                imgEl.naturalHeight
                              );
                              setLandscapeById((prev) =>
                                prev[video.id] === needsContain
                                  ? prev
                                  : { ...prev, [video.id]: needsContain }
                              );
                            }
                          }}
                          style={{ filter: video.filterCss }}
                          className={`relative z-[1] w-full h-full object-cover object-center transition-transform duration-700 ${
                            isPaused || !isCurrentSlide ? 'scale-100' : 'scale-[1.02]'
                          }`}
                        />
                      </div>
                    ) : (
                      <div
                        className={`w-full h-full flex items-center justify-center p-8 text-center ${
                          video.bgGradient ??
                          'bg-gradient-to-br from-neutral-900 via-black to-[#FE2C55]/30'
                        }`}
                      >
                        <p className="font-display text-2xl font-extrabold text-white max-w-xs">
                          {video.textOverlay || video.description}
                        </p>
                      </div>
                    )}

                    {/* Optional Text Overlay & Stickers */}
                    {video.textOverlay && (videoSrc || video.imageUrl) && (
                      <div className="absolute top-1/4 left-6 right-6 z-10 flex justify-center pointer-events-none">
                        <span className="px-4 py-2 rounded-2xl bg-black/60 border border-white/15 font-display font-extrabold text-lg text-white text-center shadow-lg">
                          {video.textOverlay}
                        </span>
                      </div>
                    )}

                    {video.stickers && video.stickers.length > 0 && (
                      <div className="absolute top-28 left-4 z-10 flex flex-wrap gap-1.5 max-w-[220px] pointer-events-none">
                        {video.stickers.map((stk, sIdx) => (
                          <span
                            key={`${stk}-${sIdx}`}
                            className="text-2xl sm:text-3xl drop-shadow-lg select-none"
                          >
                            {stk}
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Subtle edge-only contrast scrims so the center of the video stays 100% vivid & unobstructed */}
                    {!clearDisplayMode && (
                      <>
                        <div className="absolute inset-x-0 top-0 h-28 z-[3] bg-gradient-to-b from-black/45 to-transparent pointer-events-none" />
                        <div className="absolute inset-x-0 bottom-0 h-48 z-[3] bg-gradient-to-t from-black/70 via-black/25 to-transparent pointer-events-none" />
                      </>
                    )}

                    {/* Double-Tap Centered Red Heart Burst */}
                    {slideBursts.map((b) => (
                      <div
                        key={b.id}
                        style={{ left: b.x, top: b.y }}
                        className="absolute z-30 -translate-x-1/2 -translate-y-1/2 pointer-events-none animate-heart-burst"
                      >
                        <Heart className="w-28 h-28 text-[#FE2C55] fill-[#FE2C55] drop-shadow-2xl" />
                      </div>
                    ))}

                    {/* Buffering Spinner */}
                    {bufferingIds[video.id] && !isPaused && (
                      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                        <Loader2 className="w-10 h-10 text-white animate-spin" />
                      </div>
                    )}

                    {/* Play/Pause indicator */}
                    {isPaused && (
                      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                        <div className="w-16 h-16 rounded-full bg-black/55 flex items-center justify-center">
                          <Play className="w-8 h-8 text-white fill-white ml-1" />
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Clear Display Mode Restore Button */}
                  {clearDisplayMode && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setClearDisplayMode(false);
                      }}
                      className="absolute bottom-6 right-4 z-30 px-3.5 py-2 rounded-full bg-black/75 border border-white/25 text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5 text-[#25F4EE]" />
                      <span>Afficher l’interface</span>
                    </button>
                  )}

                  {/* Only show floating mute badge if browser forced muted playback */}
                  {!clearDisplayMode && ((videoSrc && mutedVideos) || activeSpeed !== 1) && (
                    <div className="absolute top-20 right-3 z-20 flex items-center gap-1.5">
                      {activeSpeed !== 1 && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setLongPressVideo(video);
                          }}
                          className="h-9 px-2.5 rounded-full bg-black/65 border border-[#25F4EE]/50 text-[#25F4EE] text-[11px] font-mono-num font-bold cursor-pointer"
                        >
                          {activeSpeed}x
                        </button>
                      )}
                      {videoSrc && mutedVideos && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setMutedVideos(false);
                          }}
                          aria-label="Activer le son"
                          className="w-9 h-9 rounded-full bg-black/60 border border-white/20 flex items-center justify-center text-white cursor-pointer"
                        >
                          <VolumeX className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  )}

                  {/* LIVE centered prompt on Suivis/live authors */}
                  {!clearDisplayMode && isAuthorLive && activeFeedTab === 'Suivis' && (
                    <div className="absolute inset-0 z-[15] flex items-center justify-center pointer-events-none">
                      <button
                        type="button"
                        onClick={() => {
                          if (matchingLiveRoom) {
                            onJoinLiveRoom(matchingLiveRoom);
                          } else {
                            onChangeFeedTab('LIVE');
                          }
                        }}
                        className="pointer-events-auto px-4 py-2 rounded-full bg-black/70 backdrop-blur-md border border-[#FE2C55]/80 text-white text-xs font-bold inline-flex items-center gap-2 shadow-xl cursor-pointer active:scale-95 transition-transform"
                      >
                        <TTLiveTvIcon className="w-5 h-5 text-[#FE2C55] animate-pulse" />
                        <span>Appuie pour regarder le LIVE</span>
                      </button>
                    </div>
                  )}

                  {/* LIVE indicator if live + direct gift button */}
                  {!clearDisplayMode && isAuthorLive && (
                    <div className="absolute top-20 left-4 z-20 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          if (matchingLiveRoom) {
                            onJoinLiveRoom(matchingLiveRoom);
                          } else {
                            onChangeFeedTab('LIVE');
                          }
                        }}
                        className="flex items-center gap-2 bg-[#FE2C55] px-2.5 py-1 rounded-md text-[11px] font-bold tracking-wide cursor-pointer"
                      >
                        <span>LIVE</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-num">
                          {formatCompactCount(
                            matchingLiveRoom?.viewerCount ?? video.liveViewers ?? 0
                          )}{' '}
                          spectateurs
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (matchingLiveRoom) {
                            onJoinLiveRoom(matchingLiveRoom);
                          } else {
                            onOpenLiveGift();
                          }
                        }}
                        className="px-2.5 py-1 rounded-md bg-black/80 hover:bg-black border border-white/25 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Gift className="w-3.5 h-3.5 text-[#25F4EE]" />
                        <span>Cadeau</span>
                      </button>
                    </div>
                  )}

                  {/* RIGHT ACTION RAIL: Profil +, Cœur, Commentaire, Enregistrer, Partage, Disque */}
                  {!clearDisplayMode && (
                  <div className="absolute right-2.5 bottom-4 z-20 flex flex-col items-center gap-3.5">
                    {/* 1. Photo de profil (anneau rose LIVE si en direct) + bouton + */}
                    <div className="relative mb-2">
                      <button
                        type="button"
                        onClick={() => {
                          if (isAuthorLive) {
                            if (matchingLiveRoom) {
                              onJoinLiveRoom(matchingLiveRoom);
                            } else {
                              onChangeFeedTab('LIVE');
                            }
                          } else if (authorStory && onOpenStory) {
                            onOpenStory(authorStory.id);
                          } else {
                            onOpenProfile();
                          }
                        }}
                        aria-label={
                          isAuthorLive
                            ? `Regarder le LIVE de ${video.authorName}`
                            : `Profil de ${video.authorName}`
                        }
                        className={`w-12 h-12 rounded-full overflow-hidden bg-black flex items-center justify-center cursor-pointer shadow-md ${
                          isAuthorLive
                            ? 'p-[2px] bg-[#FE2C55] ring-2 ring-[#FE2C55]/60 animate-pulse'
                            : authorStory
                              ? 'p-[2px] bg-gradient-to-tr from-[#25F4EE] via-[#FE2C55] to-amber-400'
                              : 'border-[1.5px] border-white'
                        }`}
                      >
                        <div className="w-full h-full rounded-full overflow-hidden bg-black flex items-center justify-center">
                          {video.authorAvatar ? (
                            <img
                              src={video.authorAvatar}
                              alt={video.authorName}
                              className="w-full h-full object-cover"
                            />
                          ) : video.isOwner ? (
                            <NexoraAvatarCrest size={48} />
                          ) : (
                            <span className="font-display font-bold text-sm text-white">
                              {video.authorName.slice(0, 2).toUpperCase()}
                            </span>
                          )}
                        </div>
                      </button>
                      {isAuthorLive ? (
                        <button
                          type="button"
                          onClick={() => {
                            if (matchingLiveRoom) {
                              onJoinLiveRoom(matchingLiveRoom);
                            } else {
                              onChangeFeedTab('LIVE');
                            }
                          }}
                          className="absolute -bottom-2 left-1/2 -translate-x-1/2 px-1.5 py-[1px] rounded bg-[#FE2C55] text-white text-[8px] font-extrabold tracking-wider shadow cursor-pointer"
                        >
                          LIVE
                        </button>
                      ) : (
                        !video.isOwner && (
                          <button
                            type="button"
                            onClick={() => onToggleFollow(video.id)}
                            aria-label={
                              video.isFollowed ? 'Se désabonner' : 'Suivre le créateur'
                            }
                            title={video.isFollowed ? 'Se désabonner' : 'Suivre'}
                            className={`absolute -bottom-2 left-1/2 -translate-x-1/2 w-[22px] h-[22px] rounded-full flex items-center justify-center text-white shadow cursor-pointer transition-colors ${
                              video.isFollowed ? 'bg-neutral-800' : 'bg-[#FE2C55]'
                            }`}
                          >
                            {video.isFollowed ? (
                              <Check className="w-3 h-3" strokeWidth={3} />
                            ) : (
                              <Plus className="w-3.5 h-3.5" strokeWidth={3} />
                            )}
                          </button>
                        )
                      )}
                    </div>

                    {/* 2. Cœur */}
                    <button
                      type="button"
                      onClick={() => onToggleLike(video.id)}
                      className="min-w-[44px] flex flex-col items-center justify-center gap-0.5 cursor-pointer active:scale-90 transition-transform"
                    >
                      <TTFeedHeartIcon
                        className={`w-[34px] h-[34px] drop-shadow-[0_1px_4px_rgba(0,0,0,0.65)] ${
                          video.isLiked ? 'text-[#FE2C55]' : 'text-white'
                        }`}
                      />
                      <span className="text-[11.5px] font-semibold font-mono-num drop-shadow-[0_1px_3px_rgba(0,0,0,0.75)]">
                        {formatCompactCount(video.likesCount)}
                      </span>
                    </button>

                    {/* 3. Commentaire */}
                    <button
                      type="button"
                      onClick={() => setCommentDrawerVideoId(video.id)}
                      className="min-w-[44px] flex flex-col items-center justify-center gap-0.5 cursor-pointer active:scale-90 transition-transform"
                    >
                      <TTFeedCommentIcon className="w-[34px] h-[34px] text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.65)]" />
                      <span className="text-[11.5px] font-semibold font-mono-num drop-shadow-[0_1px_3px_rgba(0,0,0,0.75)]">
                        {formatCompactCount(video.commentsCount)}
                      </span>
                    </button>

                    {/* 4. Favoris (Ruban jaune quand enregistrée) */}
                    <button
                      type="button"
                      onClick={() => handleBookmarkClick(video)}
                      aria-label="Enregistrer en favoris"
                      className="min-w-[44px] flex flex-col items-center justify-center gap-0.5 cursor-pointer active:scale-90 transition-transform"
                    >
                      <TTFeedBookmarkIcon
                        className={`w-[32px] h-[32px] drop-shadow-[0_1px_4px_rgba(0,0,0,0.65)] ${
                          video.isBookmarked ? 'text-[#FACE15]' : 'text-white'
                        }`}
                      />
                      <span className="text-[11.5px] font-semibold font-mono-num drop-shadow-[0_1px_3px_rgba(0,0,0,0.75)]">
                        {formatCompactCount(video.bookmarksCount)}
                      </span>
                    </button>

                    {/* 5. Flèche partager */}
                    <button
                      type="button"
                      onClick={() => setShareModalVideo(video)}
                      aria-label="Partager"
                      className="min-w-[44px] flex flex-col items-center justify-center gap-0.5 cursor-pointer active:scale-90 transition-transform"
                    >
                      <TTFeedShareIcon className="w-[34px] h-[34px] text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.65)]" />
                      <span className="text-[11.5px] font-semibold font-mono-num drop-shadow-[0_1px_3px_rgba(0,0,0,0.75)]">
                        {formatCompactCount(video.sharesCount)}
                      </span>
                    </button>

                    {/* Disque musical animé — filtre réellement le fil par ce son */}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSearchQuery(video.musicTitle);
                        setSearchOpen(true);
                      }}
                      aria-label={`Voir les vidéos avec le son ${video.musicTitle}`}
                      title={video.musicTitle}
                      className={`mt-1 w-10 h-10 rounded-full border-[6px] border-neutral-900 bg-neutral-800 overflow-hidden flex items-center justify-center shadow-lg cursor-pointer active:scale-90 transition-transform ${
                        isPaused ? '' : 'animate-spin-slow'
                      }`}
                    >
                      {video.authorAvatar ? (
                        <img
                          src={video.authorAvatar}
                          alt=""
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <Music className="w-3.5 h-3.5 text-white" />
                      )}
                    </button>
                  </div>
                  )}

                  {/* BOTTOM-LEFT OVERLAY: @utilisateur, Description, Hashtags, Musique */}
                  {!clearDisplayMode && (
                  <div className="absolute left-3.5 right-16 bottom-4 z-20 space-y-1.5 pointer-events-auto">
                    {/* "Passe en LIVE - Agrandis ta communauté" on LIVE videos in Pour toi */}
                    {isAuthorLive && activeFeedTab === 'Pour toi' && (
                      <button
                        type="button"
                        onClick={onStartLiveClick}
                        className="mb-1 px-3 py-1.5 rounded-full bg-black/75 backdrop-blur-md border border-[#FE2C55]/70 text-white text-[11px] font-bold inline-flex items-center gap-1.5 shadow cursor-pointer active:scale-95 transition-transform"
                      >
                        <TTLiveTvIcon className="w-4 h-4 text-[#FE2C55]" />
                        <span>Passe en LIVE - Agrandis ta communauté</span>
                      </button>
                    )}

                    {/* "LIVE maintenant" pink label at bottom when followed author is live */}
                    {isAuthorLive && (
                      <div className="flex items-center gap-1.5 text-[11px] font-extrabold text-[#FE2C55]">
                        <span className="w-2 h-2 rounded-full bg-[#FE2C55] animate-pulse" />
                        <span>LIVE maintenant</span>
                      </div>
                    )}

                    {/* Latest real comment preview pill above author name when opened from Profile */}
                    {isFullHeightPlayer && video.comments.length > 0 && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setCommentDrawerVideoId(video.id);
                        }}
                        className="mb-1 max-w-[260px] px-2.5 py-1.5 rounded-xl bg-black/45 backdrop-blur-sm text-left text-[12px] text-white/95 line-clamp-1 inline-flex items-center gap-1.5 cursor-pointer hover:bg-black/60 transition-colors"
                      >
                        <span className="font-bold shrink-0">
                          {video.comments[0].authorHandle.replace(/^@/, '')}
                        </span>
                        <span className="truncate text-white/85">{video.comments[0].text}</span>
                      </button>
                    )}

                    <div className="flex items-center gap-2 flex-wrap">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (
                            video.authorHandle.toLowerCase() ===
                            currentUserHandle.toLowerCase()
                          ) {
                            onOpenProfile();
                          } else {
                            setViewingCreatorHandle(video.authorHandle);
                          }
                        }}
                        className="font-display font-bold text-[15px] text-white hover:underline cursor-pointer inline-flex items-center gap-1"
                      >
                        <span>
                          {isFullHeightPlayer
                            ? video.authorName
                            : video.authorHandle.startsWith('@')
                              ? video.authorHandle
                              : `@${video.authorHandle}`}
                        </span>
                        {(video.authorVerified || video.isOwner) && (
                          <VerifiedBadge size={14} />
                        )}
                      </button>
                      {isFullHeightPlayer && video.createdAt && (
                        <span className="text-[12.5px] font-medium text-white/75">
                          · {formatShortDate(video.createdAt)}
                        </span>
                      )}
                      {video.authorHandle.toLowerCase() !==
                        currentUserHandle.toLowerCase() && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleFollow(video.id);
                          }}
                          title={video.isFollowed ? 'Cliquer pour se désabonner' : 'Suivre ce créateur'}
                          className={`px-2 py-0.5 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                            video.isFollowed
                              ? 'bg-white/15 hover:bg-white/25 text-white/95'
                              : 'bg-[#FE2C55] text-white'
                          }`}
                        >
                          {video.isFollowed ? 'Se désabonner' : 'Suivre'}
                        </button>
                      )}
                      {video.durationSec >= 60 && (
                        <span className="text-[11px] font-medium text-[#25F4EE]">
                          · {Math.floor(video.durationSec / 60)}m
                          {String(video.durationSec % 60).padStart(2, '0')}
                        </span>
                      )}
                      {video.templateLabel && (
                        <span className="px-1.5 py-0.5 rounded bg-white/15 text-[10px] font-semibold text-white">
                          {video.templateLabel}
                        </span>
                      )}
                      {video.duetFromHandle && (
                        <span className="px-1.5 py-0.5 rounded bg-[#25F4EE]/20 text-[#25F4EE] text-[10px] font-semibold">
                          Duo · {video.duetFromHandle}
                        </span>
                      )}
                      {video.effectLabel && (
                        <span className="px-1.5 py-0.5 rounded bg-[#FE2C55]/25 text-white text-[10px] font-semibold">
                          {video.effectLabel}
                        </span>
                      )}
                      {video.isReposted && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-400/20 text-amber-300 text-[10px] font-semibold inline-flex items-center gap-1">
                          <Repeat2 className="w-3 h-3" />
                          Reposté
                        </span>
                      )}
                    </div>

                    {video.title && (
                      <h3 className="text-[15px] font-display font-bold text-white leading-tight drop-shadow-sm">
                        {video.title}
                      </h3>
                    )}

                    <p className="text-sm text-white/95 leading-snug line-clamp-3">
                      {video.description}
                    </p>

                    {video.hashtags && video.hashtags.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-0.5">
                        {video.hashtags.slice(0, 5).map((tag) => (
                          <button
                            key={tag}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSearchQuery(tag);
                              setSearchOpen(true);
                            }}
                            className="text-[11px] font-semibold text-[#25F4EE] hover:underline cursor-pointer"
                          >
                            {tag}
                          </button>
                        ))}
                      </div>
                    )}

                    <div className="flex items-center gap-3 text-xs text-white/90">
                      <div className="flex items-center gap-1.5 overflow-hidden max-w-[190px]">
                        <Music className="w-3.5 h-3.5 shrink-0" />
                        <div className="overflow-hidden whitespace-nowrap">
                          <span className="inline-block animate-marquee">
                            {video.musicTitle} &nbsp;&nbsp;·&nbsp;&nbsp;{' '}
                            {video.musicTitle} &nbsp;&nbsp;·&nbsp;&nbsp;
                          </span>
                        </div>
                      </div>
                      <span className="text-[11px] text-white/75 font-mono-num inline-flex items-center gap-1 shrink-0">
                        <Eye className="w-3 h-3" />
                        {formatCompactCount(video.viewsCount)}
                      </span>
                      {videoSrc && isPaused && (
                        <span className="text-[11px] font-mono-num text-[#25F4EE] shrink-0">
                          {formatDurationMMSS(curTime)} / {formatDurationMMSS(totalDur)}
                        </span>
                      )}
                    </div>
                  </div>
                  )}

                  {/* Interactive TikTok Seek Scrubber Progress Bar */}
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="absolute bottom-0 left-0 right-0 z-25 px-1 pb-0.5 group"
                  >
                    <div className="relative h-3 flex items-end">
                      <div className="w-full h-0.5 group-hover:h-1 bg-white/20 rounded-full overflow-hidden transition-all">
                        <div
                          className="h-full bg-white transition-all duration-100"
                          style={{ width: `${progressPct}%` }}
                        />
                      </div>
                      {videoSrc && (
                        <input
                          type="range"
                          min={0}
                          max={100}
                          step={0.5}
                          value={progressPct}
                          aria-label="Avancer ou reculer dans la vidéo"
                          onChange={(e) => {
                            const nextPct = Number(e.target.value);
                            setProgressById((prev) => ({
                              ...prev,
                              [video.id]: nextPct,
                            }));
                            const el = videoRefs.current[video.id];
                            if (el && el.duration > 0) {
                              const nextTime = (nextPct / 100) * el.duration;
                              el.currentTime = nextTime;
                              setCurrentTimeById((prev) => ({
                                ...prev,
                                [video.id]: nextTime,
                              }));
                            }
                          }}
                          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                        />
                      )}
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </div>
        )}

        {/* Desktop Up/Down navigation arrows */}
        <div className="hidden md:flex flex-col gap-2 absolute right-6 top-1/2 -translate-y-1/2 z-30">
          <button
            type="button"
            onClick={() => scrollByStep(-1)}
            disabled={activeIndex === 0}
            aria-label="Vidéo précédente"
            className="w-11 h-11 rounded-full bg-neutral-900/90 border border-neutral-800 flex items-center justify-center text-white disabled:opacity-30 hover:bg-neutral-800 cursor-pointer"
          >
            <ChevronUp className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => scrollByStep(1)}
            disabled={activeIndex >= filteredVideos.length - 1}
            aria-label="Vidéo suivante"
            className="w-11 h-11 rounded-full bg-neutral-900/90 border border-neutral-800 flex items-center justify-center text-white disabled:opacity-30 hover:bg-neutral-800 cursor-pointer"
          >
            <ChevronDown className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Solid-black Profile-opened Video Bottom Bar (Owner Analytics / Viewer Comment Input) */}
      {isFullHeightPlayer && currentVideo && (
        <div className="shrink-0 bg-black border-t border-white/10 px-3.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:hidden">
          {isAuthenticated &&
          currentVideo.authorHandle.toLowerCase() === currentUserHandle.toLowerCase() ? (
            <div className="space-y-1.5 pt-2">
              {onOpenVideoAnalytics && (
                <button
                  type="button"
                  onClick={() => onOpenVideoAnalytics(currentVideo.id)}
                  className="w-full flex items-center justify-between gap-2 text-[11.5px] text-white/80 hover:text-white cursor-pointer"
                >
                  <span className="inline-flex items-center gap-1.5 truncate">
                    <Sparkles className="w-3.5 h-3.5 text-[#20D5EC] shrink-0" />
                    <span className="truncate">Voir les performances de cette vidéo</span>
                  </span>
                </button>
              )}
              <div className="h-10 flex items-center justify-between gap-3">
                <div className="flex items-center gap-4 text-[13.5px] font-semibold text-white tabular-nums">
                  <span className="inline-flex items-center gap-1.5">
                    <TTPlayOutlineIcon className="w-4 h-4 text-white" />
                    <span>{formatCompactCount(currentVideo.viewsCount)}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setShareModalVideo(currentVideo)}
                    className="inline-flex items-center gap-1.5 text-white hover:text-white/80 cursor-pointer"
                  >
                    <TTFeedShareIcon className="w-4 h-4" />
                    <span>{formatCompactCount(currentVideo.sharesCount)}</span>
                  </button>
                </div>

                {onOpenVideoAnalytics && (
                  <button
                    type="button"
                    onClick={() => onOpenVideoAnalytics(currentVideo.id)}
                    className="h-8 px-3.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/20 text-white text-[12px] font-bold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
                  >
                    <BarChart3 className="w-3.5 h-3.5 text-white" />
                    <span>Plus de données</span>
                  </button>
                )}
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setCommentDrawerVideoId(currentVideo.id)}
              className="mt-2 w-full h-10 px-3.5 rounded-full bg-white/12 text-left text-[13px] text-white/75 flex items-center justify-between cursor-pointer hover:bg-white/18 transition-colors"
            >
              <span>Ajouter un commentaire...</span>
              <Send className="w-4 h-4 text-white/70" />
            </button>
          )}
        </div>
      )}
      </div>

      {/* Wide Desktop Context Column */}
      {currentVideo && (
        <aside className="hidden xl:flex flex-col w-96 h-full border-l border-neutral-800 bg-neutral-950 p-5">
          <div className="flex items-center justify-between pb-4 border-b border-neutral-800">
            <div className="min-w-0">
              <h2 className="font-display font-bold text-base text-white truncate inline-flex items-center gap-1.5 max-w-full">
                <span className="truncate">{currentVideo.authorName}</span>
                {(currentVideo.authorVerified || currentVideo.isOwner) && (
                  <VerifiedBadge size={15} />
                )}
              </h2>
              <p className="text-xs text-neutral-400">
                {currentVideo.authorHandle}
              </p>
            </div>
            <button
              type="button"
              onClick={() => togglePlay(currentVideo.id)}
              className="px-3 py-1.5 rounded-lg bg-neutral-900 border border-neutral-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              {pausedIds[currentVideo.id] ? (
                <>
                  <Play className="w-3.5 h-3.5" /> Lire
                </>
              ) : (
                <>
                  <Pause className="w-3.5 h-3.5" /> Pause
                </>
              )}
            </button>
          </div>

          <div className="py-4 border-b border-neutral-800">
            <p className="text-sm text-neutral-200 leading-relaxed">
              {currentVideo.description}
            </p>
            <div className="mt-3 flex items-center gap-4 text-xs text-neutral-400 font-mono-num">
              <span>{formatCompactCount(currentVideo.viewsCount)} vues</span>
              <span aria-hidden="true">·</span>
              <span>{formatCompactCount(currentVideo.likesCount)} j’aime</span>
              <span aria-hidden="true">·</span>
              <span>{currentVideo.durationSec}s</span>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {currentVideo.authorHandle.toLowerCase() !==
                currentUserHandle.toLowerCase() && (
                <button
                  type="button"
                  onClick={() => onToggleFollow(currentVideo.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                    currentVideo.isFollowed
                      ? 'bg-neutral-800 border border-neutral-700 text-neutral-200 hover:bg-neutral-700'
                      : 'bg-[#FE2C55] text-white hover:bg-[#e8244b]'
                  }`}
                >
                  {currentVideo.isFollowed ? (
                    <>
                      <UserMinus className="w-3.5 h-3.5" />
                      <span>Se désabonner</span>
                    </>
                  ) : (
                    <>
                      <Plus className="w-3.5 h-3.5" />
                      <span>Suivre</span>
                    </>
                  )}
                </button>
              )}
              <button
                type="button"
                onClick={() => void triggerDownloadVideo(currentVideo)}
                className="px-3 py-1.5 rounded-lg bg-neutral-900 border border-[#25F4EE]/50 text-[#25F4EE] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Télécharger</span>
              </button>
              <button
                type="button"
                onClick={() => setLongPressVideo(currentVideo)}
                className="px-3 py-1.5 rounded-lg bg-neutral-900 border border-neutral-700 text-neutral-200 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Gauge className="w-3.5 h-3.5 text-[#25F4EE]" />
                <span>{playbackSpeedById[currentVideo.id] ?? 1}x · Options</span>
              </button>
            </div>
          </div>

          <div className="flex-1 flex flex-col min-h-0 pt-4">
            <h3 className="text-xs font-semibold text-neutral-400 mb-3">
              Commentaires ({currentVideo.commentsCount})
            </h3>
            <div className="flex-1 overflow-y-auto space-y-3 pr-1">
              {currentVideo.allowComments === false ? (
                <p className="text-xs text-neutral-500 py-4">
                  Le créateur a désactivé les commentaires sur cette publication.
                </p>
              ) : currentVideo.comments.length === 0 ? (
                <p className="text-xs text-neutral-500">
                  Soyez le premier à commenter cette vidéo.
                </p>
              ) : (
                currentVideo.comments.map((c) => (
                  <div
                    key={c.id}
                    className="p-3 rounded-xl bg-neutral-900 border border-neutral-800/80"
                  >
                    <div className="flex items-center justify-between text-xs gap-2">
                      <span className="font-semibold text-white">{c.authorHandle}</span>
                      <div className="flex items-center gap-2">
                        <span className="text-neutral-500">{c.timeAgo}</span>
                        {canDeleteComment(currentVideo, c.authorHandle) && (
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmDeleteComment({
                                videoId: currentVideo.id,
                                commentId: c.id,
                              })
                            }
                            aria-label="Supprimer le commentaire"
                            className="text-neutral-400 hover:text-[#FE2C55] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                    <p className="text-xs text-neutral-300 mt-1">{c.text}</p>
                    <div className="mt-2 flex items-center gap-3 text-[11px] text-neutral-400">
                      <button
                        type="button"
                        onClick={() => setCommentInput(`${c.authorHandle} `)}
                        className="hover:text-white font-semibold cursor-pointer"
                      >
                        Répondre
                      </button>
                      {onLikeComment && (
                        <button
                          type="button"
                          onClick={() => onLikeComment(currentVideo.id, c.id)}
                          className="inline-flex items-center gap-1 hover:text-[#FE2C55] cursor-pointer"
                        >
                          <Heart className="w-3 h-3" />
                          <span>{c.likes || 0}</span>
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>

            {currentVideo.allowComments !== false && (
              <div className="mt-3 space-y-2">
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                  {COMMENT_QUICK_EMOJIS.map((em) => (
                    <button
                      key={em}
                      type="button"
                      onClick={() => setCommentInput((prev) => `${prev}${em}`)}
                      className="px-2 py-1 rounded-lg bg-neutral-900 border border-neutral-800 hover:border-neutral-700 text-sm cursor-pointer shrink-0"
                    >
                      {em}
                    </button>
                  ))}
                </div>
                <form
                  onSubmit={(e) => submitComment(e, currentVideo.id)}
                  className="flex items-center gap-2"
                >
                  <input
                    type="text"
                    value={commentInput}
                    onChange={(e) => setCommentInput(e.target.value)}
                    placeholder={
                      isAuthenticated
                        ? 'Ajouter un commentaire...'
                        : 'Connectez-vous pour commenter...'
                    }
                    className="flex-1 h-10 px-3.5 rounded-xl bg-neutral-900 border border-neutral-800 text-xs text-white focus:outline-none focus:border-[#FE2C55]"
                  />
                  <button
                    type="submit"
                    aria-label="Envoyer le commentaire"
                    className="w-10 h-10 rounded-xl bg-[#FE2C55] flex items-center justify-center text-white shrink-0 cursor-pointer"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </form>
              </div>
            )}
          </div>
        </aside>
      )}

      {/* Mobile/Tablet Comments Bottom Sheet */}
      {commentVideo && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-end justify-center xl:hidden">
          <div className="w-full max-w-lg bg-white text-neutral-950 rounded-t-3xl max-h-[75dvh] flex flex-col">
            <div className="px-5 py-3.5 border-b border-neutral-200 flex items-center justify-between">
              <span className="text-sm font-bold">
                {commentVideo.commentsCount} commentaires
              </span>
              <button
                type="button"
                onClick={() => setCommentDrawerVideoId(null)}
                aria-label="Fermer les commentaires"
                className="w-9 h-9 rounded-full hover:bg-neutral-100 flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5 space-y-3">
              {commentVideo.allowComments === false ? (
                <p className="text-sm text-neutral-500 text-center py-6">
                  Les commentaires sont désactivés pour cette vidéo.
                </p>
              ) : commentVideo.comments.length === 0 ? (
                <p className="text-sm text-neutral-500 text-center py-6">
                  Aucun commentaire pour le moment. Lancez la discussion !
                </p>
              ) : (
                (() => {
                  const topLevel = commentVideo.comments.filter((c) => !c.parentId);
                  const repliesByParent = new Map<string, typeof commentVideo.comments>();
                  for (const c of commentVideo.comments) {
                    if (!c.parentId) continue;
                    const arr = repliesByParent.get(c.parentId) || [];
                    arr.push(c);
                    repliesByParent.set(c.parentId, arr);
                  }
                  const renderCommentRow = (
                    c: (typeof commentVideo.comments)[number],
                    parentIdForReply: string,
                    isReply = false
                  ) => (
                    <div
                      key={c.id}
                      className={
                        isReply
                          ? 'ml-6 pl-3 border-l-2 border-neutral-200 space-y-1 pt-1'
                          : 'space-y-1'
                      }
                    >
                      <div className="flex items-center justify-between text-xs text-neutral-500">
                        <span className="font-semibold text-neutral-900">
                          {c.authorHandle}
                          {isReply && c.replyToHandle && (
                            <span className="font-normal text-neutral-500">
                              {' '}
                              → {c.replyToHandle}
                            </span>
                          )}
                        </span>
                        <div className="flex items-center gap-2">
                          <span>{c.timeAgo}</span>
                          {canDeleteComment(commentVideo, c.authorHandle) && (
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmDeleteComment({
                                  videoId: commentVideo.id,
                                  commentId: c.id,
                                })
                              }
                              aria-label="Supprimer le commentaire"
                              className="text-neutral-400 hover:text-[#FE2C55] cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                      <p className="text-sm text-neutral-800">{c.text}</p>
                      <div className="flex items-center gap-3 text-xs text-neutral-500 pt-0.5">
                        <button
                          type="button"
                          onClick={() => {
                            setReplyTarget({
                              parentId: parentIdForReply,
                              handle: c.authorHandle,
                            });
                            setCommentInput('');
                          }}
                          className="font-semibold hover:text-neutral-900 cursor-pointer"
                        >
                          Répondre
                        </button>
                        {onLikeComment && (
                          <button
                            type="button"
                            onClick={() => onLikeComment(commentVideo.id, c.id)}
                            className="inline-flex items-center gap-1 hover:text-[#FE2C55] cursor-pointer"
                          >
                            <Heart className="w-3.5 h-3.5" />
                            <span>{c.likes || 0}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );

                  return topLevel.map((c) => {
                    const replies = (repliesByParent.get(c.id) || []).slice().reverse();
                    return (
                      <div key={c.id} className="space-y-2">
                        {renderCommentRow(c, c.id, false)}
                        {replies.map((r) => renderCommentRow(r, c.id, true))}
                      </div>
                    );
                  });
                })()
              )}
            </div>
            {commentVideo.allowComments !== false && (
              <div className="border-t border-neutral-200">
                {replyTarget && (
                  <div className="px-4 py-1.5 bg-neutral-100 flex items-center justify-between text-xs text-neutral-700">
                    <span>
                      Réponse à <strong className="font-semibold">{replyTarget.handle}</strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => setReplyTarget(null)}
                      aria-label="Annuler la réponse"
                      className="text-neutral-500 hover:text-neutral-950 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
                <div className="px-4 pt-2.5 flex items-center gap-2 overflow-x-auto no-scrollbar">
                  {COMMENT_QUICK_EMOJIS.map((em) => (
                    <button
                      key={em}
                      type="button"
                      onClick={() => setCommentInput((prev) => `${prev}${em}`)}
                      className="px-2.5 py-1 rounded-full bg-neutral-100 hover:bg-neutral-200 text-sm cursor-pointer shrink-0"
                    >
                      {em}
                    </button>
                  ))}
                </div>
                <form
                  onSubmit={(e) => submitComment(e, commentVideo.id)}
                  className="p-4 pb-[max(1rem,env(safe-area-inset-bottom))] flex items-center gap-2"
                >
                  <input
                    type="text"
                    value={commentInput}
                    onChange={(e) => setCommentInput(e.target.value)}
                    placeholder={
                      replyTarget
                        ? `Répondre à ${replyTarget.handle}...`
                        : isAuthenticated
                          ? 'Ajouter un commentaire...'
                          : 'Connectez-vous pour commenter...'
                    }
                    className="flex-1 h-11 px-4 rounded-xl bg-neutral-100 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#FE2C55]"
                  />
                  <button
                    type="submit"
                    className="h-11 px-4 rounded-xl bg-[#FE2C55] text-white text-sm font-semibold cursor-pointer"
                  >
                    Envoyer
                  </button>
                </form>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Edit Video Modal */}
      {editingVideo && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white text-neutral-950 rounded-3xl p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-lg">
                Modifier la publication
              </h3>
              <button
                type="button"
                onClick={() => setEditingVideo(null)}
                className="w-9 h-9 rounded-full hover:bg-neutral-100 flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setBusyAction(true);
                try {
                  await onEditVideo(editingVideo.id, editDesc, editMusic);
                  setEditingVideo(null);
                } finally {
                  setBusyAction(false);
                }
              }}
              className="space-y-3"
            >
              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Description &amp; Hashtags
                </label>
                <textarea
                  rows={3}
                  value={editDesc}
                  onChange={(e) => setEditDesc(e.target.value)}
                  className="w-full p-3 rounded-xl border border-neutral-300 text-base sm:text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Musique / Son
                </label>
                <input
                  type="text"
                  value={editMusic}
                  onChange={(e) => setEditMusic(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl border border-neutral-300 text-base sm:text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setEditingVideo(null)}
                  className="h-11 rounded-xl bg-neutral-100 text-neutral-800 text-sm font-semibold cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={busyAction}
                  className="h-11 rounded-xl bg-[#FE2C55] text-white text-sm font-bold cursor-pointer disabled:opacity-50"
                >
                  {busyAction ? 'Enregistrement...' : 'Enregistrer'}
                </button>
              </div>
              <div className="pt-2 border-t border-neutral-100">
                <button
                  type="button"
                  onClick={() => {
                    const target = editingVideo;
                    setEditingVideo(null);
                    setConfirmDeleteVideo(target);
                  }}
                  className="w-full h-10 rounded-xl bg-rose-50 hover:bg-rose-100 text-[#FE2C55] text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Supprimer cette publication</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirm Delete Video Modal */}
      {confirmDeleteVideo && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white text-neutral-950 rounded-3xl p-5 space-y-4 shadow-2xl">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-2xl bg-[#FE2C55]/10 text-[#FE2C55] flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-display font-bold text-base">
                  Supprimer cette vidéo ?
                </h3>
                <p className="text-xs text-neutral-600 mt-1">
                  Cette action est définitive. La publication et son média associé seront supprimés de NEXORA.
                </p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteVideo(null)}
                className="h-11 rounded-xl bg-neutral-100 hover:bg-neutral-200 text-neutral-900 text-sm font-semibold cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={busyAction}
                onClick={async () => {
                  setBusyAction(true);
                  try {
                    await onDeleteVideo(confirmDeleteVideo.id);
                    setConfirmDeleteVideo(null);
                  } finally {
                    setBusyAction(false);
                  }
                }}
                className="h-11 rounded-xl bg-[#FE2C55] hover:bg-[#e8244b] text-white text-sm font-bold cursor-pointer disabled:opacity-50"
              >
                {busyAction ? 'Suppression...' : 'Supprimer'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Delete Comment Modal */}
      {confirmDeleteComment && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white text-neutral-950 rounded-3xl p-5 space-y-4 shadow-2xl">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-2xl bg-[#FE2C55]/10 text-[#FE2C55] flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-display font-bold text-base">
                  Supprimer ce commentaire ?
                </h3>
                <p className="text-xs text-neutral-600 mt-1">
                  Voulez-vous vraiment retirer ce commentaire ?
                </p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteComment(null)}
                className="h-11 rounded-xl bg-neutral-100 hover:bg-neutral-200 text-neutral-900 text-sm font-semibold cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteComment(
                    confirmDeleteComment.videoId,
                    confirmDeleteComment.commentId
                  );
                  setConfirmDeleteComment(null);
                }}
                  className="h-11 rounded-xl bg-[#FE2C55] hover:bg-[#e8244b] text-white text-sm font-bold cursor-pointer"
                >
                  Supprimer
                </button>
              </div>
            </div>
          </div>
        )}

      {/* TikTok-Style Long-Press Action Sheet (Appui maintenu sur l'écran) */}
      {longPressVideo && (
        <div
          onClick={() => setLongPressVideo(null)}
          className="fixed inset-0 z-50 bg-black/75 flex items-end justify-center p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-neutral-950 border border-neutral-800 text-white rounded-t-3xl sm:rounded-3xl p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <div className="min-w-0">
                <p className="font-display font-bold text-sm text-white truncate">
                  {longPressVideo.authorName} · {longPressVideo.authorHandle}
                </p>
                <p className="text-[11px] text-neutral-400 truncate">
                  {longPressVideo.musicTitle}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLongPressVideo(null)}
                aria-label="Fermer le menu"
                className="w-8 h-8 rounded-full bg-neutral-900 hover:bg-neutral-800 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Primary Download CTA */}
            <button
              type="button"
              onClick={() => {
                const target = longPressVideo;
                setLongPressVideo(null);
                void triggerDownloadVideo(target);
              }}
              className="w-full h-12 rounded-2xl bg-gradient-to-r from-[#25F4EE] to-[#00d4ce] text-black font-display font-extrabold text-sm flex items-center justify-center gap-2 shadow-lg cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Enregistrer la vidéo (Télécharger)</span>
            </button>

            {/* Playback Speed selector */}
            <div className="p-3 rounded-2xl bg-neutral-900 border border-neutral-800 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-neutral-200 inline-flex items-center gap-1.5">
                  <Gauge className="w-3.5 h-3.5 text-[#25F4EE]" />
                  <span>Vitesse de lecture</span>
                </span>
                <span className="font-mono-num font-bold text-[#25F4EE]">
                  {playbackSpeedById[longPressVideo.id] ?? 1}x
                </span>
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {PLAYBACK_SPEEDS.map((spd) => {
                  const active = (playbackSpeedById[longPressVideo.id] ?? 1) === spd;
                  return (
                    <button
                      key={spd}
                      type="button"
                      onClick={() => handleSetPlaybackSpeed(longPressVideo.id, spd)}
                      className={`h-9 rounded-xl text-xs font-mono-num font-bold cursor-pointer transition-colors ${
                        active
                          ? 'bg-[#FE2C55] text-white'
                          : 'bg-neutral-950 text-neutral-300 hover:bg-neutral-800'
                      }`}
                    >
                      {spd}x
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Adaptive Quality & Data Saver Quick Control */}
            {(onChangeVideoQuality || onToggleDataSaver || onToggleLowBandwidth) && (
              <div className="p-3 rounded-2xl bg-neutral-900 border border-neutral-800 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-neutral-200 inline-flex items-center gap-1.5">
                    <Wifi className="w-3.5 h-3.5 text-[#25F4EE]" />
                    <span>Qualité &amp; Données mobiles</span>
                  </span>
                  <span className="text-[11px] font-semibold text-[#25F4EE]">
                    {dataSaver ? `Éco · ${effectiveQuality}` : effectiveQuality}
                  </span>
                </div>
                {onChangeVideoQuality && (
                  <div className="grid grid-cols-4 gap-1.5">
                    {(
                      [
                        { id: 'auto', label: 'Auto' },
                        { id: '144p', label: '144p' },
                        { id: '240p', label: '240p' },
                        { id: '360p', label: '360p' },
                        { id: '480p', label: '480p' },
                        { id: '720p', label: '720p' },
                        { id: '1080p', label: '1080p' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          onChangeVideoQuality(opt.id);
                          showToast(`Qualité : ${opt.label}`, 1600);
                        }}
                        className={`h-8 rounded-xl text-[11px] font-bold cursor-pointer transition-colors ${
                          videoQuality === opt.id
                            ? 'bg-[#25F4EE] text-black'
                            : 'bg-neutral-950 text-neutral-300 hover:bg-neutral-800'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                )}
                {(onToggleDataSaver || onToggleLowBandwidth) && (
                  <div className="grid grid-cols-2 gap-1.5 pt-0.5">
                    {onToggleDataSaver && (
                      <button
                        type="button"
                        onClick={() => {
                          onToggleDataSaver(!dataSaver);
                          showToast(
                            !dataSaver
                              ? 'Économiseur de données activé'
                              : 'Économiseur de données désactivé',
                            1800
                          );
                        }}
                        className={`h-9 px-2.5 rounded-xl text-[11px] font-semibold cursor-pointer ${
                          dataSaver
                            ? 'bg-[#FE2C55] text-white'
                            : 'bg-neutral-950 text-neutral-300 hover:bg-neutral-800'
                        }`}
                      >
                        {dataSaver ? 'Éco données : ON' : 'Éco données : OFF'}
                      </button>
                    )}
                    {onToggleLowBandwidth && (
                      <button
                        type="button"
                        onClick={() => {
                          onToggleLowBandwidth(!lowBandwidthMode);
                          showToast(
                            !lowBandwidthMode
                              ? 'Mode Côte d’Ivoire (bas débit) activé'
                              : 'Mode bas débit désactivé',
                            1800
                          );
                        }}
                        className={`h-9 px-2.5 rounded-xl text-[11px] font-semibold cursor-pointer ${
                          lowBandwidthMode
                            ? 'bg-[#25F4EE] text-black'
                            : 'bg-neutral-950 text-neutral-300 hover:bg-neutral-800'
                        }`}
                      >
                        {lowBandwidthMode ? 'Bas débit CI : ON' : 'Bas débit CI : OFF'}
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* TikTok Action Grid */}
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => {
                  onToggleBookmark(longPressVideo.id);
                  showToast(
                    longPressVideo.isBookmarked
                      ? 'Retiré des favoris'
                      : 'Ajouté aux favoris'
                  );
                  setLongPressVideo(null);
                }}
                className="p-3 rounded-2xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 flex flex-col items-center gap-1.5 text-center cursor-pointer"
              >
                <Bookmark
                  className={`w-5 h-5 ${
                    longPressVideo.isBookmarked
                      ? 'text-amber-400 fill-amber-400'
                      : 'text-white'
                  }`}
                />
                <span className="text-[11px] font-semibold">
                  {longPressVideo.isBookmarked ? 'Enregistré' : 'Favoris'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onToggleRepost?.(longPressVideo.id);
                  showToast(
                    longPressVideo.isReposted ? 'Repost retiré' : 'Vidéo repostée !'
                  );
                  setLongPressVideo(null);
                }}
                className="p-3 rounded-2xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 flex flex-col items-center gap-1.5 text-center cursor-pointer"
              >
                <Repeat2
                  className={`w-5 h-5 ${
                    longPressVideo.isReposted ? 'text-amber-400' : 'text-white'
                  }`}
                />
                <span className="text-[11px] font-semibold">
                  {longPressVideo.isReposted ? 'Reposté' : 'Reposter'}
                </span>
              </button>

              {currentUserRole !== 'owner' &&
                onStartDuetOrCollab &&
                (longPressVideo.allowDuet !== false || longPressVideo.allowStitch !== false) && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = longPressVideo;
                      setLongPressVideo(null);
                      onStartDuetOrCollab(
                        target,
                        target.allowDuet !== false ? 'duo' : 'collage'
                      );
                    }}
                    className="p-3 rounded-2xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 flex flex-col items-center gap-1.5 text-center cursor-pointer"
                  >
                    <Columns2 className="w-5 h-5 text-[#25F4EE]" />
                    <span className="text-[11px] font-semibold">
                      {longPressVideo.allowDuet !== false && longPressVideo.allowStitch !== false
                        ? 'Duo / Collage'
                        : longPressVideo.allowDuet !== false
                          ? 'Duo'
                          : 'Collage'}
                    </span>
                  </button>
                )}

              <button
                type="button"
                onClick={() => {
                  setClearDisplayMode((v) => !v);
                  setLongPressVideo(null);
                }}
                className="p-3 rounded-2xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 flex flex-col items-center gap-1.5 text-center cursor-pointer"
              >
                <EyeOff className="w-5 h-5 text-neutral-200" />
                <span className="text-[11px] font-semibold">
                  {clearDisplayMode ? 'Afficher tout' : 'Masquer l’interface'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  const targetId = longPressVideo.id;
                  setHiddenVideoIds((prev) => ({ ...prev, [targetId]: true }));
                  setLongPressVideo(null);
                  showToast('Vidéo masquée de votre fil');
                }}
                className="p-3 rounded-2xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 flex flex-col items-center gap-1.5 text-center cursor-pointer"
              >
                <HeartOff className="w-5 h-5 text-neutral-300" />
                <span className="text-[11px] font-semibold">Pas intéressé</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  const target = longPressVideo;
                  setLongPressVideo(null);
                  setReportModalVideo(target);
                }}
                className="p-3 rounded-2xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 flex flex-col items-center gap-1.5 text-center cursor-pointer"
              >
                <Flag className="w-5 h-5 text-[#FE2C55]" />
                <span className="text-[11px] font-semibold">Signaler</span>
              </button>

              {onBlockHandle &&
                longPressVideo.authorHandle.toLowerCase() !==
                  currentUserHandle.toLowerCase() && (
                  <button
                    type="button"
                    onClick={() => {
                      const handle = longPressVideo.authorHandle;
                      setLongPressVideo(null);
                      onBlockHandle(handle);
                      showToast(`${handle} bloqué · Gérable dans Paramètres`);
                    }}
                    className="p-3 rounded-2xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 flex flex-col items-center gap-1.5 text-center cursor-pointer"
                  >
                    <Ban className="w-5 h-5 text-neutral-300" />
                    <span className="text-[11px] font-semibold">Bloquer</span>
                  </button>
                )}
            </div>
          </div>
        </div>
      )}

      {/* TikTok Enriched Share Sheet */}
      {shareModalVideo && (
        <div
          onClick={() => setShareModalVideo(null)}
          className="fixed inset-0 z-50 bg-black/75 flex items-end justify-center p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-neutral-950 border border-neutral-800 text-white rounded-t-3xl sm:rounded-3xl p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-sm text-white">
                Envoyer et partager
              </h3>
              <button
                type="button"
                onClick={() => setShareModalVideo(null)}
                className="w-8 h-8 rounded-full bg-neutral-900 hover:bg-neutral-800 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {people.length > 0 && (
              <div className="space-y-2">
                <p className="text-[11px] font-semibold text-neutral-400">
                  Envoyer à un ami
                </p>
                <div className="flex items-center gap-3 overflow-x-auto no-scrollbar pb-1">
                  {people.slice(0, 8).map((person) => (
                    <button
                      key={person.handle}
                      type="button"
                      onClick={() => {
                        const targetVideo = shareModalVideo;
                        setShareModalVideo(null);
                        onShareVideo(targetVideo.id);
                        if (onSendVideoToFriend) {
                          void onSendVideoToFriend(targetVideo, person);
                          showToast(`Vidéo envoyée à ${person.displayName}`);
                        } else if (onStartChatWithPerson) {
                          onStartChatWithPerson(person);
                        }
                      }}
                      className="flex flex-col items-center gap-1 shrink-0 w-14 cursor-pointer"
                    >
                      <div className="w-11 h-11 rounded-full bg-neutral-900 border border-neutral-700 overflow-hidden flex items-center justify-center">
                        {person.avatarUrl ? (
                          <img
                            src={person.avatarUrl}
                            alt={person.displayName}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <span className="text-xs font-bold text-white">
                            {person.displayName.slice(0, 2).toUpperCase()}
                          </span>
                        )}
                      </div>
                      <span className="text-[10px] text-neutral-300 truncate w-full text-center">
                        {person.displayName}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-4 gap-2">
              <button
                type="button"
                onClick={() => {
                  onToggleRepost?.(shareModalVideo.id);
                  showToast(
                    shareModalVideo.isReposted ? 'Repost retiré' : 'Vidéo repostée !'
                  );
                  setShareModalVideo(null);
                }}
                className="p-2.5 rounded-2xl bg-neutral-900 hover:bg-neutral-800 flex flex-col items-center gap-1.5 cursor-pointer"
              >
                <span className="w-10 h-10 rounded-full bg-amber-400/20 text-amber-300 flex items-center justify-center">
                  <Repeat2 className="w-5 h-5" />
                </span>
                <span className="text-[11px] font-semibold">Reposter</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  const target = shareModalVideo;
                  setShareModalVideo(null);
                  void triggerDownloadVideo(target);
                }}
                className="p-2.5 rounded-2xl bg-neutral-900 hover:bg-neutral-800 flex flex-col items-center gap-1.5 cursor-pointer"
              >
                <span className="w-10 h-10 rounded-full bg-[#25F4EE]/20 text-[#25F4EE] flex items-center justify-center">
                  <Download className="w-5 h-5" />
                </span>
                <span className="text-[11px] font-semibold">Enregistrer</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  const id = shareModalVideo.id;
                  setShareModalVideo(null);
                  void triggerNativeOrCopyShare(id, true);
                }}
                className="p-2.5 rounded-2xl bg-neutral-900 hover:bg-neutral-800 flex flex-col items-center gap-1.5 cursor-pointer"
              >
                <span className="w-10 h-10 rounded-full bg-white/10 text-white flex items-center justify-center">
                  <Copy className="w-5 h-5" />
                </span>
                <span className="text-[11px] font-semibold">Copier lien</span>
              </button>

              {currentUserRole !== 'owner' &&
              onStartDuetOrCollab &&
              shareModalVideo.allowDuet !== false ? (
                <button
                  type="button"
                  onClick={() => {
                    const target = shareModalVideo;
                    setShareModalVideo(null);
                    onStartDuetOrCollab(target, 'duo');
                  }}
                  className="p-2.5 rounded-2xl bg-neutral-900 hover:bg-neutral-800 flex flex-col items-center gap-1.5 cursor-pointer"
                >
                  <span className="w-10 h-10 rounded-full bg-[#FE2C55]/20 text-[#FE2C55] flex items-center justify-center">
                    <Columns2 className="w-5 h-5" />
                  </span>
                  <span className="text-[11px] font-semibold">Duo</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    const id = shareModalVideo.id;
                    setShareModalVideo(null);
                    void triggerNativeOrCopyShare(id, false);
                  }}
                  className="p-2.5 rounded-2xl bg-neutral-900 hover:bg-neutral-800 flex flex-col items-center gap-1.5 cursor-pointer"
                >
                  <span className="w-10 h-10 rounded-full bg-[#FE2C55]/20 text-[#FE2C55] flex items-center justify-center">
                    <Share2 className="w-5 h-5" />
                  </span>
                  <span className="text-[11px] font-semibold">Plus</span>
                </button>
              )}
            </div>

            {currentUserRole !== 'owner' && onStartDuetOrCollab && (
              <div
                className={`grid gap-2 ${
                  shareModalVideo.allowStitch !== false ? 'grid-cols-2' : 'grid-cols-1'
                }`}
              >
                {shareModalVideo.allowStitch !== false && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = shareModalVideo;
                      setShareModalVideo(null);
                      onStartDuetOrCollab(target, 'collage');
                    }}
                    className="h-10 rounded-xl bg-neutral-900 border border-neutral-800 hover:border-neutral-700 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-[#25F4EE]" />
                    <span>Collage vidéo</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    const id = shareModalVideo.id;
                    setShareModalVideo(null);
                    void triggerNativeOrCopyShare(id, false);
                  }}
                  className="h-10 rounded-xl bg-neutral-900 border border-neutral-800 hover:border-neutral-700 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Share2 className="w-3.5 h-3.5 text-[#FE2C55]" />
                  <span>Partager via...</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Report Video Sheet */}
      {reportModalVideo && (
        <div
          onClick={() => setReportModalVideo(null)}
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm bg-neutral-950 border border-neutral-800 text-white rounded-3xl p-5 space-y-3 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base">
                Signaler la vidéo
              </h3>
              <button
                type="button"
                onClick={() => setReportModalVideo(null)}
                className="w-8 h-8 rounded-full hover:bg-neutral-800 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-neutral-400">
              Choisissez un motif pour cette publication de {reportModalVideo.authorHandle} :
            </p>
            <div className="space-y-2">
              {REPORT_REASONS.map((reason) => (
                <button
                  key={reason}
                  type="button"
                  onClick={async () => {
                    const target = reportModalVideo;
                    setHiddenVideoIds((prev) => ({
                      ...prev,
                      [target.id]: true,
                    }));
                    setReportModalVideo(null);
                    try {
                      const res = await apiFetch('/api/reports', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                          targetType: 'video',
                          targetId: target.id,
                          targetHandle: target.authorHandle,
                          targetPreview: target.description || target.title || '',
                          reason,
                        }),
                      });
                      if (res.ok) {
                        showToast('Signalement enregistré et transmis à l’administration NEXORA.');
                      } else {
                        showToast('Signalement impossible pour le moment.');
                      }
                    } catch {
                      showToast('Erreur réseau lors de l’envoi du signalement.');
                    }
                  }}
                  className="w-full p-3 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-left text-xs font-semibold text-white cursor-pointer"
                >
                  {reason}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Real In-Feed Creator Profile Sheet */}
      {viewingCreatorHandle && (() => {
        const handleLower = viewingCreatorHandle.toLowerCase();
        const creatorVideos = videos.filter(
          (v) => v.authorHandle.toLowerCase() === handleLower
        );
        const creatorPerson = people.find(
          (p) => p.handle.toLowerCase() === handleLower
        );
        const firstVid = creatorVideos[0];
        const displayName =
          creatorPerson?.displayName || firstVid?.authorName || viewingCreatorHandle;
        const avatar = creatorPerson?.avatarUrl || firstVid?.authorAvatar;
        const isVerified = Boolean(
          creatorPerson?.isVerified || firstVid?.authorVerified || firstVid?.isOwner
        );
        const isFollowed = Boolean(
          creatorPerson?.isFollowing ?? firstVid?.isFollowed
        );
        const totalLikes = creatorVideos.reduce((s, v) => s + v.likesCount, 0);
        const followersCount = creatorPerson?.followersCount ?? 0;

        return (
          <div
            onClick={() => setViewingCreatorHandle(null)}
            className="fixed inset-0 z-50 bg-black/60 flex items-end sm:items-center justify-center p-0 sm:p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:max-w-md max-h-[82dvh] rounded-t-3xl sm:rounded-3xl bg-white text-neutral-950 overflow-y-auto p-5 space-y-4 shadow-2xl"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-16 h-16 rounded-full overflow-hidden bg-neutral-900 border border-neutral-200 flex items-center justify-center shrink-0">
                    {avatar ? (
                      <img
                        src={avatar}
                        alt={displayName}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span className="font-display font-bold text-lg text-white">
                        {displayName.slice(0, 2).toUpperCase()}
                      </span>
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="font-display font-bold text-base text-neutral-950 inline-flex items-center gap-1 max-w-full">
                      <span className="truncate">{displayName}</span>
                      {isVerified && <VerifiedBadge size={15} />}
                    </div>
                    <p className="text-xs text-neutral-500 truncate">
                      {viewingCreatorHandle.startsWith('@')
                        ? viewingCreatorHandle
                        : `@${viewingCreatorHandle}`}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setViewingCreatorHandle(null)}
                  aria-label="Fermer"
                  className="w-8 h-8 rounded-full bg-neutral-100 hover:bg-neutral-200 flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-3 gap-2 text-center py-2 border-y border-neutral-100">
                <div>
                  <div className="font-display font-bold text-base tabular-nums">
                    {formatCompactCount(followersCount)}
                  </div>
                  <div className="text-[11px] text-neutral-500">Abonnés</div>
                </div>
                <div>
                  <div className="font-display font-bold text-base tabular-nums">
                    {creatorVideos.length}
                  </div>
                  <div className="text-[11px] text-neutral-500">Vidéos</div>
                </div>
                <div>
                  <div className="font-display font-bold text-base tabular-nums">
                    {formatCompactCount(totalLikes)}
                  </div>
                  <div className="text-[11px] text-neutral-500">J&apos;aime</div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (onToggleFollowHandle) {
                      onToggleFollowHandle(viewingCreatorHandle, !isFollowed);
                    } else if (firstVid) {
                      onToggleFollow(firstVid.id);
                    }
                  }}
                  className={`flex-1 h-10 rounded-xl text-sm font-bold cursor-pointer transition-colors ${
                    isFollowed
                      ? 'bg-neutral-100 text-neutral-900 hover:bg-neutral-200'
                      : 'bg-[#FE2C55] text-white hover:bg-[#e8244b]'
                  }`}
                >
                  {isFollowed ? 'Suivi ✓' : 'Suivre'}
                </button>
                {onStartChatWithPerson && creatorPerson && (
                  <button
                    type="button"
                    onClick={() => {
                      setViewingCreatorHandle(null);
                      onStartChatWithPerson(creatorPerson);
                    }}
                    className="h-10 px-4 rounded-xl bg-neutral-950 text-white text-sm font-bold cursor-pointer"
                  >
                    Message
                  </button>
                )}
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {creatorVideos.map((cv) => {
                  const thumb =
                    buildAdaptiveMediaUrl(cv.thumbnailUrl, '240p') ||
                    buildAdaptiveMediaUrl(cv.imageUrl, '240p') ||
                    buildAdaptiveMediaUrl(cv.videoUrl, '240p', { poster: true });
                  return (
                    <button
                      key={cv.id}
                      type="button"
                      onClick={() => {
                        setViewingCreatorHandle(null);
                        const idx = filteredVideos.findIndex((f) => f.id === cv.id);
                        if (idx >= 0) {
                          setActiveIndex(idx);
                          scrollContainerRef.current?.scrollTo({
                            top: idx * (scrollContainerRef.current?.clientHeight || 0),
                          });
                        }
                      }}
                      className="relative aspect-[3/4] rounded-lg overflow-hidden bg-neutral-900 cursor-pointer"
                    >
                      {thumb ? (
                        <img
                          src={thumb}
                          alt={cv.description}
                          className="w-full h-full object-cover object-center"
                        />
                      ) : (
                        <div className="w-full h-full bg-gradient-to-br from-neutral-800 to-neutral-950 flex items-center justify-center p-2 text-[10px] text-white text-center font-semibold">
                          {(cv.title || cv.description).slice(0, 28)}
                        </div>
                      )}
                      <span className="absolute bottom-1 left-1 text-[10px] font-bold text-white drop-shadow flex items-center gap-0.5 tabular-nums">
                        <Play className="w-2.5 h-2.5 fill-white" />
                        {formatCompactCount(cv.viewsCount)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
