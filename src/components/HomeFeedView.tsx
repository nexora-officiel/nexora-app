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
  ChevronsUpDown,
  Columns2,
  Copy,
  Download,
  Edit3,
  Eye,
  EyeOff,
  FastForward,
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
  Pin,
  Play,
  Plus,
  Repeat2,
  Search,
  Send,
  Share2,
  Sparkles,
  Star,
  Subtitles,
  Trash2,
  TrendingUp,
  User,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  Video,
  Volume2,
  VolumeX,
  Wifi,
  X,
} from 'lucide-react';
import {
  CreatorDirectoryItem,
  HomeFeedTab,
  LiveRoomSummary,
  NetworkProfileState,
  SoundTrack,
  StoryItem,
  UserRole,
  VideoPost,
  VideoQualityMode,
} from '../types/nexora';
import { NEXORA_LOGO_URL, NexoraAvatarCrest, VerifiedBadge } from './NexoraLogo';
import { PublicCreatorProfilePage } from './PublicCreatorProfilePage';
import { SearchSheetModal } from './SearchSheetModal';
import { HashtagDetailPage, SoundDetailPage } from './ExplorePages';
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
  onOpenCreatorProfile?: (handle: string) => void;
  onOpenFavorites?: () => void;
  onOpenStory?: (storyId: string) => void;
  onAddStoryClick?: () => void;
  onOpenLiveGift: () => void;
  onJoinLiveRoom: (room: LiveRoomSummary) => void;
  onStartLiveClick: () => void;
  onRequireAuth: () => void;
  onViewVideo?: (videoId: string) => void;
  onOpenVideoAnalytics?: (videoId: string) => void;
  onCreateWithHashtag?: (hashtag: string) => void;
  blockedHandles?: string[];
  onBlockHandle?: (handle: string) => void;
  autoPlayVideos?: boolean;
  autoScroll?: boolean;
  showCaptions?: boolean;
  filteredKeywords?: string[];
  dataSaver?: boolean;
  lowBandwidthMode?: boolean;
  videoQuality?: VideoQualityMode;
  smartCacheEnabled?: boolean;
  networkProfile?: NetworkProfileState;
  onChangeVideoQuality?: (q: VideoQualityMode) => void;
  onToggleDataSaver?: (enabled: boolean) => void;
  onToggleLowBandwidth?: (enabled: boolean) => void;
  onToggleAutoScroll?: (enabled: boolean) => void;
  onToggleCaptions?: (enabled: boolean) => void;
  onReportStall?: () => void;
  onOpenCreate?: () => void;
  onUseSound?: (sound: SoundTrack) => void;
  onReplyCommentWithVideo?: (comment: {
    commentId: string;
    authorHandle: string;
    text: string;
  }) => void;
  onPromoteVideo?: (videoId: string) => void;
  onVideoUpdated?: (video: VideoPost) => void;
}

const TOP_TABS: HomeFeedTab[] = [
  'LIVE',
  'Communauté',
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

const COMMENT_QUICK_EMOJIS = ['🔥', '🙌', '❤️', '👏', '😂', '😍', '👑'];
const PLAYBACK_SPEEDS = [0.3, 0.5, 1, 2, 3] as const;
const formatSpeedLabel = (s: number) => `${String(s).replace('.', ',')}x`;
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
  onOpenCreatorProfile,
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
  autoScroll = false,
  showCaptions = false,
  filteredKeywords = [],
  dataSaver = false,
  lowBandwidthMode = false,
  videoQuality = 'auto',
  smartCacheEnabled = true,
  networkProfile,
  onChangeVideoQuality,
  onToggleDataSaver,
  onToggleLowBandwidth,
  onToggleAutoScroll,
  onToggleCaptions,
  onReportStall,
  onOpenCreate,
  onUseSound,
  onCreateWithHashtag,
  onReplyCommentWithVideo,
  onPromoteVideo,
  onVideoUpdated,
}: HomeFeedViewProps) {
  const [soundSheetVideo, setSoundSheetVideo] = useState<VideoPost | null>(null);
  const [activeHashtagPage, setActiveHashtagPage] = useState<string | null>(null);
  const [localPinnedOverride, setLocalPinnedOverride] = useState<Record<string, boolean>>({});
  const [localPinnedCommentByVideo, setLocalPinnedCommentByVideo] = useState<Record<string, string | null>>({});
  const [localPollByVideo, setLocalPollByVideo] = useState<Record<string, NonNullable<VideoPost['poll']>>>({});
  useBackHandler(Boolean(soundSheetVideo), () => setSoundSheetVideo(null));
  useBackHandler(Boolean(activeHashtagPage), () => setActiveHashtagPage(null));

  const isCommentPinned = (video: VideoPost, c: VideoPost['comments'][number]) => {
    if (Object.prototype.hasOwnProperty.call(localPinnedCommentByVideo, video.id)) {
      return localPinnedCommentByVideo[video.id] === c.id;
    }
    return Boolean(c.isPinned);
  };

  const canPinComment = (video: VideoPost) =>
    isAuthenticated &&
    (currentUserRole === 'owner' ||
      video.authorHandle.toLowerCase() === currentUserHandle.toLowerCase());

  const handleTogglePinComment = async (videoId: string, commentId: string) => {
    if (!isAuthenticated) {
      onRequireAuth();
      return;
    }
    try {
      const res = await apiFetch(`/api/feed/${encodeURIComponent(videoId)}/comment/${encodeURIComponent(commentId)}/pin`, {
        method: 'POST',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.error || 'Impossible d’épingler ce commentaire');
        return;
      }
      setLocalPinnedCommentByVideo((prev) => ({
        ...prev,
        [videoId]: data.pinnedCommentId || null,
      }));
      if (data.video) onVideoUpdated?.(data.video);
      showToast(data.pinnedCommentId ? 'Commentaire épinglé' : 'Commentaire désépinglé');
    } catch {
      showToast('Erreur réseau');
    }
  };

  const handleVotePoll = async (videoId: string, optionIndex: number) => {
    try {
      const res = await apiFetch(`/api/feed/${encodeURIComponent(videoId)}/poll/vote`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ optionIndex }),
      });
      if (!res.ok) {
        showToast('Vote impossible');
        return;
      }
      const updated = (await res.json()) as VideoPost;
      if (updated.poll) {
        setLocalPollByVideo((prev) => ({ ...prev, [videoId]: updated.poll! }));
      }
      onVideoUpdated?.(updated);
      showToast('Vote enregistré !');
    } catch {
      showToast('Erreur réseau');
    }
  };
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
  const [commentSort, setCommentSort] = useState<'top' | 'recent'>('top');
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
  const [holdFastVideoId, setHoldFastVideoId] = useState<string | null>(null);
  const [localAutoScroll, setLocalAutoScroll] = useState<boolean>(autoScroll);
  const [localShowCaptions, setLocalShowCaptions] = useState<boolean>(showCaptions);
  const [longPressVideo, setLongPressVideo] = useState<VideoPost | null>(null);
  const [shareModalVideo, setShareModalVideo] = useState<VideoPost | null>(null);
  const [reportModalVideo, setReportModalVideo] = useState<VideoPost | null>(null);
  const [shareToast, setShareToast] = useState<string | null>(null);
  const [savedToastVisible, setSavedToastVisible] = useState(false);
  const savedToastTimerRef = useRef<number | null>(null);
  const [suivisStoriesExpanded, setSuivisStoriesExpanded] = useState(false);
  const [viewingCreatorHandle, setViewingCreatorHandle] = useState<string | null>(null);
  const openCreatorProfile = (handle: string) => {
    const clean = handle.trim();
    if (!clean) return;
    if (isAuthenticated && clean.toLowerCase() === currentUserHandle.toLowerCase()) {
      onOpenProfile();
      return;
    }
    if (onOpenCreatorProfile) {
      onOpenCreatorProfile(clean);
    } else {
      setViewingCreatorHandle(clean);
    }
  };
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

  // Press-and-hold (Appui long TikTok) & swipe-left-to-profile gesture tracking
  const longPressTimerRef = useRef<number | null>(null);
  const pointerStartRef = useRef<{ x: number; y: number } | null>(null);
  const swipeStartRef = useRef<{ x: number; y: number; videoId: string } | null>(null);
  const swipeProfileTriggeredRef = useRef(false);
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
  const [commentBtnMenuVideo, setCommentBtnMenuVideo] = useState<VideoPost | null>(null);
  const [commentActionTarget, setCommentActionTarget] = useState<{
    video: VideoPost;
    comment: VideoPost['comments'][number];
    parentIdForReply: string;
    isReply: boolean;
  } | null>(null);
  const commentBtnPressTimerRef = useRef<number | null>(null);
  const commentBtnLongPressRef = useRef(false);
  const commentRowPressTimerRef = useRef<number | null>(null);
  const commentRowLongPressRef = useRef(false);
  const [busyAction, setBusyAction] = useState(false);
  const lastTimeUpdateRef = useRef<Record<string, { ts: number; pct: number }>>({});

  useEffect(() => {
    return () => {
      if (commentBtnPressTimerRef.current !== null) {
        window.clearTimeout(commentBtnPressTimerRef.current);
      }
      if (commentRowPressTimerRef.current !== null) {
        window.clearTimeout(commentRowPressTimerRef.current);
      }
    };
  }, []);

  const clearCommentBtnTimer = () => {
    if (commentBtnPressTimerRef.current !== null) {
      window.clearTimeout(commentBtnPressTimerRef.current);
      commentBtnPressTimerRef.current = null;
    }
  };

  const startCommentBtnPress = (video: VideoPost) => {
    clearCommentBtnTimer();
    commentBtnLongPressRef.current = false;
    commentBtnPressTimerRef.current = window.setTimeout(() => {
      commentBtnLongPressRef.current = true;
      try {
        navigator.vibrate?.(25);
      } catch {}
      setCommentBtnMenuVideo(video);
    }, 400);
  };

  const clearCommentRowTimer = () => {
    if (commentRowPressTimerRef.current !== null) {
      window.clearTimeout(commentRowPressTimerRef.current);
      commentRowPressTimerRef.current = null;
    }
  };

  const startCommentRowPress = (
    video: VideoPost,
    comment: VideoPost['comments'][number],
    parentIdForReply: string,
    isReply: boolean
  ) => {
    clearCommentRowTimer();
    commentRowLongPressRef.current = false;
    commentRowPressTimerRef.current = window.setTimeout(() => {
      commentRowLongPressRef.current = true;
      try {
        navigator.vibrate?.(25);
      } catch {}
      setCommentActionTarget({ video, comment, parentIdForReply, isReply });
    }, 400);
  };

  useBackHandler(gridFullscreen, () => setGridFullscreen(false));
  useBackHandler(Boolean(commentActionTarget), () => setCommentActionTarget(null));
  useBackHandler(Boolean(commentBtnMenuVideo), () => setCommentBtnMenuVideo(null));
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
    const isProfilePlayer = openedFromProfile && mode === 'home';
    const isMediaVideo = (v: VideoPost) => Boolean(v.videoUrl || v.imageUrl);
    const isPublicOnly = (v: VideoPost) =>
      (!v.visibility || v.visibility === 'everyone') &&
      !v.isHiddenByAdmin &&
      isMediaVideo(v);
    const isFriendsOrPublic = (v: VideoPost) =>
      v.visibility !== 'private' && !v.isHiddenByAdmin && isMediaVideo(v);

    const normalizedKeywords = filteredKeywords
      .map((k) => k.trim().toLowerCase())
      .filter(Boolean);

    let list = videos.filter((v) => {
      if (hiddenVideoIds[v.id] || blockedSet.has(v.authorHandle.toLowerCase())) {
        return false;
      }
      if (isProfilePlayer) return true;
      if (normalizedKeywords.length > 0) {
        const haystack = `${v.title || ''} ${v.description || ''} ${(v.hashtags || []).join(' ')}`.toLowerCase();
        if (normalizedKeywords.some((kw) => haystack.includes(kw))) {
          return false;
        }
      }
      if (mode === 'friends' || activeFeedTab === 'Suivis') {
        return isFriendsOrPublic(v);
      }
      return isPublicOnly(v);
    });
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
    } else if (activeFeedTab === 'Explorer' || activeFeedTab === 'Paris') {
      // Global worldwide discovery: keep all public videos in balanced global order
      list = [...list];
    }

    const q = searchQuery.trim().toLowerCase();
    if (q) {
      list = videos.filter(
        (v) =>
          !hiddenVideoIds[v.id] &&
          !blockedSet.has(v.authorHandle.toLowerCase()) &&
          (isProfilePlayer || isPublicOnly(v)) &&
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
          !blockedSet.has(v.authorHandle.toLowerCase()) &&
          (isProfilePlayer || isPublicOnly(v))
      );
      if (exact) {
        list = [exact, ...list];
      }
    }

    return list;
  }, [videos, hiddenVideoIds, blockedSet, people, mode, activeFeedTab, searchQuery, focusedVideoId, openedFromProfile]);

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
      commentBtnMenuVideo ||
      commentActionTarget ||
      shareModalVideo ||
      longPressVideo ||
      editingVideo ||
      reportModalVideo ||
      confirmDeleteVideo
  );
  const canPlayActiveFeed = isDocumentVisible && !hasBlockingSheet;

  const isGridMode =
    mode === 'home' &&
    (activeFeedTab === 'Paris' || activeFeedTab === 'Explorer') &&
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

  // Desktop TikTok keyboard shortcuts: Arrows, Space, M (mute), L (like), S (save), C (comments)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const cur = filteredVideos[activeIndex];
      if ((e.key === 'c' || e.key === 'C') && cur && (!hasBlockingSheet || commentDrawerVideoId)) {
        e.preventDefault();
        setCommentDrawerVideoId((prev) => (prev === cur.id ? null : cur.id));
        return;
      }
      if (hasBlockingSheet) return;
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
      } else if (e.key === ' ' && cur) {
        e.preventDefault();
        togglePlay(cur.id);
      } else if ((e.key === 'm' || e.key === 'M') && cur) {
        e.preventDefault();
        setMutedVideos((prev) => {
          const next = !prev;
          showToast(next ? 'Son coupé' : 'Son activé', 1100);
          return next;
        });
      } else if ((e.key === 'l' || e.key === 'L') && cur) {
        e.preventDefault();
        onToggleLike(cur.id);
      } else if ((e.key === 's' || e.key === 'S') && cur) {
        e.preventDefault();
        handleBookmarkClick(cur);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeIndex, filteredVideos, hasBlockingSheet, commentDrawerVideoId, onToggleLike]);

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

  useEffect(() => {
    setLocalAutoScroll(autoScroll);
  }, [autoScroll]);

  useEffect(() => {
    setLocalShowCaptions(showCaptions);
  }, [showCaptions]);

  // Listen for "Actualiser ton fil" event from SettingsPrivacyView
  useEffect(() => {
    const onReset = () => setHiddenVideoIds({});
    window.addEventListener('nexora:reset-feed-prefs', onReset);
    return () => window.removeEventListener('nexora:reset-feed-prefs', onReset);
  }, []);

  // Record real watch history per account when active video changes
  const activeSlideVideoId = filteredVideos[activeIndex]?.id;
  useEffect(() => {
    if (!activeSlideVideoId || !currentUserHandle) return;
    const vid = filteredVideos.find((v) => v.id === activeSlideVideoId);
    if (!vid) return;
    const key = `nexora_watch_history_${currentUserHandle.toLowerCase()}`;
    try {
      const raw = window.localStorage.getItem(key);
      const prev = raw
        ? (JSON.parse(raw) as Array<{
            id: string;
            title: string;
            authorHandle: string;
            thumbnailUrl?: string;
            watchedAt: number;
          }>)
        : [];
      const cleaned = (Array.isArray(prev) ? prev : []).filter((item) => item.id !== vid.id);
      const next = [
        {
          id: vid.id,
          title: (vid.title || vid.description || 'Vidéo').slice(0, 80),
          authorHandle: vid.authorHandle,
          thumbnailUrl: vid.thumbnailUrl || vid.imageUrl,
          watchedAt: Date.now(),
        },
        ...cleaned,
      ].slice(0, 40);
      window.localStorage.setItem(key, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  }, [activeSlideVideoId, currentUserHandle, filteredVideos]);

  const handleSurfacePointerDown = (
    e: React.PointerEvent<HTMLDivElement>,
    video: VideoPost
  ) => {
    if (e.button === 2) return;
    clearLongPressTimer();
    longPressTriggeredRef.current = false;
    swipeProfileTriggeredRef.current = false;
    pointerStartRef.current = { x: e.clientX, y: e.clientY };
    swipeStartRef.current = { x: e.clientX, y: e.clientY, videoId: video.id };
    const rect = e.currentTarget.getBoundingClientRect();
    const isRightEdgeHold = rect.width > 0 && e.clientX - rect.left > rect.width * 0.78;
    longPressTimerRef.current = window.setTimeout(() => {
      longPressTriggeredRef.current = true;
      pointerStartRef.current = null;
      swipeStartRef.current = null;
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(isRightEdgeHold ? 15 : 25);
      }
      if (isRightEdgeHold && video.videoUrl) {
        setHoldFastVideoId(video.id);
        const vidEl = videoRefs.current[video.id];
        if (vidEl) vidEl.playbackRate = 2;
      } else {
        setLongPressVideo(video);
      }
    }, 380);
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

  const handleSurfacePointerEnd = (e?: React.PointerEvent<HTMLDivElement>, video?: VideoPost) => {
    clearLongPressTimer();
    if (e && video && swipeStartRef.current && swipeStartRef.current.videoId === video.id && !holdFastVideoId && !longPressTriggeredRef.current) {
      const dx = e.clientX - swipeStartRef.current.x;
      const dy = e.clientY - swipeStartRef.current.y;
      if (dx < -78 && Math.abs(dy) < 55) {
        swipeProfileTriggeredRef.current = true;
        openCreatorProfile(video.authorHandle);
      }
    }
    pointerStartRef.current = null;
    swipeStartRef.current = null;
    if (holdFastVideoId) {
      const vidEl = videoRefs.current[holdFastVideoId];
      if (vidEl) vidEl.playbackRate = playbackSpeedById[holdFastVideoId] ?? 1;
      setHoldFastVideoId(null);
    }
  };

  // Double-tap (2 taps) to toggle Like + 1 tap to Play/Pause
  const handleSurfaceTap = (
    e: React.MouseEvent<HTMLDivElement>,
    video: VideoPost
  ) => {
    if (swipeProfileTriggeredRef.current) {
      swipeProfileTriggeredRef.current = false;
      return;
    }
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
      if (!video.isLiked) {
        onToggleLike(video.id);
      }
      const burstId = Date.now() + Math.random();
      setHeartBursts((prev) => [
        ...prev,
        { id: burstId, videoId: video.id, x: centerX, y: centerY },
      ]);
      window.setTimeout(() => {
        setHeartBursts((prev) => prev.filter((b) => b.id !== burstId));
      }, 780);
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
    const safeSlug = (video.authorHandle || 'nexora')
      .replace(/^@/, '')
      .replace(/[^a-zA-Z0-9_-]/g, '')
      .slice(0, 24) || 'nexora';

    // Local blob or dataUrl media (unsaved/local preview)
    if (video.videoDataUrl) {
      showToast('Enregistrement avec le logo NEXORA...');
      const a = document.createElement('a');
      a.href = video.videoDataUrl;
      a.download = `nexora-${safeSlug}-${video.id}.webm`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      return;
    }

    // Server-hosted video, image, or SVG -> dedicated watermarked download endpoint
    if (video.videoUrl || video.imageUrl || video.svgMarkup) {
      const isMediaVideo = Boolean(video.videoUrl);
      showToast(
        isMediaVideo
          ? 'Ajout du logo NEXORA sur la vidéo...'
          : 'Enregistrement avec le logo NEXORA...',
        4500
      );
      const downloadUrl = `/api/feed/${encodeURIComponent(video.id)}/download`;
      const isRestricted = video.visibility === 'private' || video.visibility === 'friends';
      if (isRestricted) {
        try {
          const res = await apiFetch(downloadUrl);
          if (!res.ok) {
            showToast('Téléchargement impossible pour cette publication.');
            return;
          }
          const blob = await res.blob();
          const objUrl = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = objUrl;
          a.download = `nexora-${safeSlug}-${video.id}${isMediaVideo ? '.mp4' : ''}`;
          document.body.appendChild(a);
          a.click();
          a.remove();
          window.setTimeout(() => URL.revokeObjectURL(objUrl), 5000);
          return;
        } catch {
          showToast('Erreur réseau pendant le téléchargement.');
          return;
        }
      }
      const a = document.createElement('a');
      a.href = downloadUrl;
      a.download = `nexora-${safeSlug}-${video.id}${isMediaVideo ? '.mp4' : ''}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      return;
    }

    // Text-only card fallback -> generate crisp PNG card with real NEXORA logo + @handle watermark
    showToast('Création de la carte avec le logo NEXORA...');
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 720;
      canvas.height = 1280;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#0D0D12';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        ctx.fillStyle = '#FFFFFF';
        ctx.font = 'bold 46px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(
          (video.textOverlay || video.description).slice(0, 42),
          360,
          620
        );

        // Load official NEXORA logo image for crisp bottom-right watermark
        const logoImg = await new Promise<HTMLImageElement | null>((resolve) => {
          const img = new Image();
          img.crossOrigin = 'anonymous';
          img.onload = () => resolve(img);
          img.onerror = () => resolve(null);
          img.src = NEXORA_LOGO_URL;
        });

        const handleLabel = video.authorHandle.startsWith('@')
          ? video.authorHandle
          : `@${video.authorHandle}`;

        // Top-center brand header
        if (logoImg) {
          ctx.save();
          ctx.beginPath();
          ctx.roundRect(245, 92, 54, 54, 14);
          ctx.clip();
          ctx.drawImage(logoImg, 245, 92, 54, 54);
          ctx.restore();
          ctx.fillStyle = '#FFFFFF';
          ctx.font = 'bold 38px sans-serif';
          ctx.textAlign = 'left';
          ctx.fillText('NEXORA', 313, 132);
        } else {
          ctx.fillStyle = '#FE2C55';
          ctx.font = 'bold 42px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('NEXORA', 360, 140);
        }

        // Bottom-right TikTok-style watermark badge (Logo + NEXORA + @handle)
        ctx.font = '20px sans-serif';
        const handleW = ctx.measureText(handleLabel).width;
        const badgeTextW = Math.max(115, handleW);
        const iconSize = 56;
        const pad = 28;
        const bx = canvas.width - pad - iconSize - 12 - badgeTextW;
        const by = canvas.height - pad - iconSize;
        if (logoImg) {
          ctx.save();
          ctx.beginPath();
          ctx.roundRect(bx, by, iconSize, iconSize, 13);
          ctx.clip();
          ctx.drawImage(logoImg, bx, by, iconSize, iconSize);
          ctx.restore();
        }
        ctx.textAlign = 'left';
        ctx.fillStyle = 'rgba(255,255,255,0.95)';
        ctx.font = 'bold 26px sans-serif';
        ctx.fillText('NEXORA', bx + iconSize + 12, by + 26);
        ctx.fillStyle = 'rgba(255,255,255,0.88)';
        ctx.font = '20px sans-serif';
        ctx.fillText(handleLabel, bx + iconSize + 12, by + 50);

        const url = canvas.toDataURL('image/png');
        const a = document.createElement('a');
        a.href = url;
        a.download = `nexora-${safeSlug}-${video.id}.png`;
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
              ? 'bg-black pb-2.5 border-b border-white/10 text-white'
              : 'bg-transparent pb-3 text-white'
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
                  {activeFeedTab === 'Paris' ? 'Explorer' : activeFeedTab}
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

                {/* Center exact tabs: Communauté  Suivis  Pour toi */}
                <div className="flex-1 min-w-0 flex items-center justify-center gap-3.5 sm:gap-6 px-1">
                  {TOP_TABS.filter((t) => t !== 'LIVE').map((tab) => {
                    const isActive =
                      activeFeedTab === tab ||
                      (tab === 'Communauté' &&
                        (activeFeedTab === 'Paris' || activeFeedTab === 'Explorer'));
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
                        className={`relative py-2 text-[13.5px] sm:text-[15.5px] whitespace-nowrap shrink-0 transition-colors cursor-pointer inline-flex items-center gap-0.5 ${
                          isActive
                            ? 'text-white font-bold drop-shadow-[0_1px_3px_rgba(0,0,0,0.8)]'
                            : 'text-neutral-300/65 font-semibold hover:text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.8)]'
                        }`}
                      >
                        <span>{tab}</span>
                        {isActive && (
                          <span className="absolute left-1/2 -translate-x-1/2 bottom-0.5 w-7 h-[2.5px] rounded-full bg-white shadow" />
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
                      ? 'text-white'
                      : 'text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.65)]'
                  }`}
                >
                  {searchOpen ? <X className="w-5 h-5" /> : <Search className="w-[22px] h-[22px]" strokeWidth={2.2} />}
                </button>
              </div>
            )}
          </div>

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
                  Abonnements ({followingPeopleCount})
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
                    <button
                      type="button"
                      onClick={() => openCreatorProfile(person.handle)}
                      className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer hover:opacity-85 transition-opacity"
                    >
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
                          <span className="font-display font-bold text-sm text-white truncate hover:underline">
                            {person.displayName}
                          </span>
                          {person.isVerified && <VerifiedBadge size={14} />}
                        </div>
                        <div className="text-[11px] text-neutral-400 truncate">
                          {person.handle} · {formatCompactCount(person.followersCount)} abonnés
                        </div>
                      </div>
                    </button>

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
              <div className="relative h-full flex flex-col items-center justify-center p-6 pt-24 text-center overflow-hidden bg-black">
                <div className="relative z-10 flex flex-col items-center space-y-5 max-w-xs">
                  <div className="w-16 h-16 rounded-full bg-neutral-900 border border-white/15 flex items-center justify-center">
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
          /* Explorer — exact TikTok dark 2-column grid */
          <div className="w-full max-w-2xl h-full overflow-y-auto pt-[calc(max(0.75rem,env(safe-area-inset-top))+54px)] pb-6 px-1.5 sm:px-2 bg-black text-white">
            {filteredVideos.length === 0 ? (
              <div className="py-20 text-center space-y-3">
                <p className="font-display font-bold text-base text-white">
                  Aucune vidéo dans {activeFeedTab === 'Paris' ? 'Explorer' : activeFeedTab}
                </p>
                <p className="text-xs text-neutral-400">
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
                      <div className="relative aspect-[3/4] rounded-lg overflow-hidden bg-neutral-900">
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
                          <div className="w-full h-full bg-[#16161e] flex items-center justify-center p-3 text-neutral-200 text-xs font-bold text-center">
                            {vid.title || vid.textOverlay || vid.description}
                          </div>
                        )}

                        {vid.isLive && (
                          <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded bg-[#FE2C55] text-white text-[10px] font-bold">
                            LIVE
                          </span>
                        )}
                        {rawVidSrc && (
                          <span className="absolute top-2 right-2 w-6 h-6 rounded-full bg-black/50 flex items-center justify-center">
                            <Play className="w-3 h-3 text-white fill-white ml-0.5" />
                          </span>
                        )}
                      </div>

                      <div className="px-0.5 space-y-1">
                        <p className="text-[13px] font-semibold text-white leading-snug line-clamp-2">
                          {vid.title || vid.description}
                        </p>
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <div className="w-5 h-5 rounded-full overflow-hidden bg-neutral-800 flex items-center justify-center shrink-0">
                              {vid.authorAvatar ? (
                                <img
                                  src={vid.authorAvatar}
                                  alt={vid.authorName}
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <span className="text-[8px] font-bold text-white">
                                  {vid.authorName.slice(0, 2).toUpperCase()}
                                </span>
                              )}
                            </div>
                            <span className="text-[12px] text-neutral-400 truncate">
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
                            className="inline-flex items-center gap-1 text-[12px] text-neutral-300 shrink-0 cursor-pointer active:scale-90 transition-transform"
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
            <div className="relative h-full flex flex-col items-center justify-center p-6 pt-28 text-center space-y-5 overflow-y-auto overflow-x-hidden bg-black">
              <div className="w-16 h-16 rounded-full bg-neutral-900 border border-white/15 flex items-center justify-center">
                <Play className="w-7 h-7 text-[#FE2C55] ml-0.5" />
              </div>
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
                      <button
                        type="button"
                        onClick={() => openCreatorProfile(person.handle)}
                        className="min-w-0 flex-1 text-left cursor-pointer hover:opacity-85"
                      >
                        <div className="text-xs font-bold text-white truncate inline-flex items-center gap-1 max-w-full">
                          <span className="truncate hover:underline">{person.displayName}</span>
                          {person.isVerified && <VerifiedBadge size={12} />}
                        </div>
                        <div className="text-[11px] text-neutral-400 truncate">
                          {person.handle}
                        </div>
                      </button>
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
                    onPointerUp={(e) => handleSurfacePointerEnd(e, video)}
                    onPointerCancel={() => handleSurfacePointerEnd()}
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
                          loop={!localAutoScroll}
                          onEnded={() => {
                            if (localAutoScroll && isCurrentSlide && idx < filteredVideos.length - 1) {
                              scrollByStep(1);
                            }
                          }}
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

                    {/* Video Reply-to-Comment Sticker */}
                    {video.replyToComment && (
                      <div className="absolute top-24 left-3.5 z-10 max-w-[225px] bg-white text-black rounded-2xl px-3 py-2 shadow-xl border border-black/10 pointer-events-none">
                        <p className="text-[10px] font-bold text-neutral-500">
                          Répondre à {video.replyToComment.authorHandle}
                        </p>
                        <p className="text-[12px] font-semibold leading-snug line-clamp-3">
                          {video.replyToComment.text}
                        </p>
                      </div>
                    )}

                    {/* Interactive Poll Widget */}
                    {(() => {
                      const activePoll = localPollByVideo[video.id] || video.poll;
                      if (!activePoll || !activePoll.options?.length) return null;
                      const totalVotes = (activePoll.votes || []).reduce((a, b) => a + b, 0);
                      return (
                        <div
                          className="absolute top-40 left-3.5 z-20 w-[210px] rounded-2xl bg-black/75 backdrop-blur-md border border-white/20 p-2.5 text-white shadow-xl"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <p className="text-[11px] font-bold mb-1.5 leading-snug">
                            {activePoll.question}
                          </p>
                          <div className="space-y-1.5">
                            {activePoll.options.map((opt, idx) => {
                              const count = activePoll.votes?.[idx] || 0;
                              const pct = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;
                              const voted = activePoll.myVoteIndex === idx;
                              return (
                                <button
                                  key={`${opt}-${idx}`}
                                  type="button"
                                  onClick={() => void handleVotePoll(video.id, idx)}
                                  className={`relative w-full overflow-hidden rounded-lg px-2.5 py-1.5 text-left text-[11px] font-semibold border cursor-pointer ${
                                    voted ? 'border-[#FE2C55]' : 'border-white/15 bg-white/10'
                                  }`}
                                >
                                  {totalVotes > 0 && (
                                    <span
                                      className={`absolute inset-y-0 left-0 ${
                                        voted ? 'bg-[#FE2C55]/45' : 'bg-white/20'
                                      }`}
                                      style={{ width: `${pct}%` }}
                                    />
                                  )}
                                  <span className="relative flex items-center justify-between gap-2">
                                    <span className="truncate">{opt}</span>
                                    {totalVotes > 0 && <span className="tabular-nums shrink-0">{pct}%</span>}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })()}

                    {/* Question Sticker */}
                    {video.questionSticker?.prompt && (
                      <div className="absolute bottom-44 left-3.5 z-10 max-w-[220px] rounded-2xl bg-gradient-to-br from-[#FE2C55] to-[#b91c47] p-2.5 text-white shadow-xl pointer-events-none">
                        <p className="text-[10px] font-bold uppercase tracking-wider opacity-90">Question</p>
                        <p className="text-[12px] font-bold leading-snug">{video.questionSticker.prompt}</p>
                      </div>
                    )}

                    {/* Auto Captions Overlay */}
                    {video.autoCaptions && (
                      <div className="absolute bottom-36 left-1/2 -translate-x-1/2 z-10 max-w-[82%] px-3 py-1 rounded-lg bg-black/75 text-white text-[12.5px] font-bold text-center shadow-lg pointer-events-none">
                        {video.autoCaptions}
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

                  {/* Floating 2x Hold Speed Indicator */}
                  {holdFastVideoId === video.id && (
                    <div className="absolute top-20 left-1/2 -translate-x-1/2 z-30 px-3.5 py-1.5 rounded-full bg-black/70 backdrop-blur-sm text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-lg pointer-events-none">
                      <span>2x</span>
                      <FastForward className="w-3.5 h-3.5" />
                    </div>
                  )}

                  {/* Accessible Captions Overlay (Sous-titres CC) */}
                  {!clearDisplayMode && localShowCaptions && video.description && (
                    <div className="absolute bottom-28 left-4 right-16 z-20 pointer-events-none">
                      <span className="inline-block px-2.5 py-1 rounded-lg bg-black/65 backdrop-blur-xs text-white text-[12.5px] font-medium leading-snug">
                        {video.description}
                      </span>
                    </div>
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
                      {videoSrc && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setMutedVideos((m) => !m);
                          }}
                          aria-label={mutedVideos ? 'Activer le son' : 'Couper le son'}
                          className={`min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center text-white cursor-pointer transition-colors ${
                            mutedVideos
                              ? 'bg-black/70 border border-white/25'
                              : 'bg-black/40 border border-white/10 opacity-80 hover:opacity-100'
                          }`}
                        >
                          {mutedVideos ? (
                            <VolumeX className="w-4 h-4" />
                          ) : (
                            <Volume2 className="w-4 h-4" />
                          )}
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
                        className="pointer-events-auto px-4 py-2 rounded-full bg-black/75 backdrop-blur-md border border-[#FE2C55]/80 text-white text-xs font-bold inline-flex items-center gap-2 shadow-xl cursor-pointer active:scale-95 transition-transform"
                      >
                        <TTLiveTvIcon className="w-5 h-5 text-[#FE2C55]" />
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
                            openCreatorProfile(video.authorHandle);
                          }
                        }}
                        aria-label={
                          isAuthorLive
                            ? `Regarder le LIVE de ${video.authorName}`
                            : `Profil de ${video.authorName}`
                        }
                        className={`w-12 h-12 rounded-full overflow-hidden bg-black flex items-center justify-center cursor-pointer shadow-md ${
                          isAuthorLive
                            ? 'p-[2px] bg-[#FE2C55] ring-2 ring-[#FE2C55]/60'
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
                        !video.isOwner &&
                        !video.isFollowed &&
                        video.authorHandle.toLowerCase() !==
                          currentUserHandle.toLowerCase() && (
                          <button
                            type="button"
                            onClick={() => onToggleFollow(video.id)}
                            aria-label="Suivre le créateur"
                            title="Suivre"
                            className="absolute -bottom-2 left-1/2 -translate-x-1/2 w-[22px] h-[22px] rounded-full bg-[#FE2C55] flex items-center justify-center text-white shadow cursor-pointer transition-transform active:scale-90"
                          >
                            <Plus className="w-3.5 h-3.5" strokeWidth={3} />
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

                    {/* 3. Commentaire (appuyer = ouvrir, maintenir = menu rapide style TikTok) */}
                    <button
                      type="button"
                      onClick={() => {
                        if (commentBtnLongPressRef.current) {
                          commentBtnLongPressRef.current = false;
                          return;
                        }
                        setCommentDrawerVideoId(video.id);
                      }}
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        startCommentBtnPress(video);
                      }}
                      onPointerUp={(e) => {
                        e.stopPropagation();
                        clearCommentBtnTimer();
                      }}
                      onPointerCancel={clearCommentBtnTimer}
                      onPointerLeave={clearCommentBtnTimer}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        clearCommentBtnTimer();
                        try {
                          navigator.vibrate?.(25);
                        } catch {}
                        setCommentBtnMenuVideo(video);
                      }}
                      aria-label="Commentaires (maintenir pour options rapides)"
                      className="min-w-[44px] flex flex-col items-center justify-center gap-0.5 cursor-pointer active:scale-90 transition-transform select-none"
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

                    {/* Disque musical animé — ouvre les actions du son (Utiliser ce son / Rechercher) */}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSoundSheetVideo(video);
                      }}
                      aria-label={`Options du son ${video.musicTitle}`}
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
                    {/* Clean LIVE indicator when author is live */}
                    {isAuthorLive && activeFeedTab === 'Pour toi' && (
                      <button
                        type="button"
                        onClick={onStartLiveClick}
                        className="mb-0.5 text-[11.5px] font-bold text-[#FE2C55] hover:underline inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <TTLiveTvIcon className="w-3.5 h-3.5 text-[#FE2C55]" />
                        <span>Passer en LIVE</span>
                      </button>
                    )}

                    {isAuthorLive && (
                      <div className="flex items-center gap-1.5 text-[11px] font-extrabold text-[#FE2C55]">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#FE2C55]" />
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
                          openCreatorProfile(video.authorHandle);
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
                        currentUserHandle.toLowerCase() &&
                        !video.isFollowed && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleFollow(video.id);
                          }}
                          title="Suivre ce créateur"
                          className="px-2 py-0.5 rounded-md bg-[#FE2C55] text-white text-[11px] font-bold transition-colors cursor-pointer"
                        >
                          Suivre
                        </button>
                      )}
                      {video.durationSec >= 60 && (
                        <span className="text-[11px] font-medium text-[#25F4EE]">
                          · {Math.floor(video.durationSec / 60)}m
                          {String(video.durationSec % 60).padStart(2, '0')}
                        </span>
                      )}
                    </div>

                    {video.title && (
                      <h3 className="text-[15px] font-display font-bold text-white leading-tight drop-shadow-sm">
                        {video.title}
                      </h3>
                    )}

                    <p className="text-sm text-white/95 leading-snug line-clamp-3">
                      {(video.description || '').split(/(\s+)/).map((tok, ti) => {
                        if (/^#[\p{L}\p{N}_]{2,40}$/u.test(tok)) {
                          return (
                            <button
                              key={`${ti}-${tok}`}
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setActiveHashtagPage(tok);
                              }}
                              className="font-semibold text-white hover:underline cursor-pointer"
                            >
                              {tok}
                            </button>
                          );
                        }
                        if (/^@[a-zA-Z0-9_.-]{2,32}$/.test(tok)) {
                          return (
                            <button
                              key={`${ti}-${tok}`}
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openCreatorProfile(tok);
                              }}
                              className="font-semibold text-[#25F4EE] hover:underline cursor-pointer"
                            >
                              {tok}
                            </button>
                          );
                        }
                        return <React.Fragment key={ti}>{tok}</React.Fragment>;
                      })}
                    </p>

                    {video.hashtags && video.hashtags.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-0.5">
                        {video.hashtags.slice(0, 5).map((tag) => (
                          <button
                            key={tag}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setActiveHashtagPage(tag);
                            }}
                            className="text-[11px] font-semibold text-[#25F4EE] hover:underline cursor-pointer"
                          >
                            {tag}
                          </button>
                        ))}
                      </div>
                    )}

                    <div className="flex items-center gap-3 text-xs text-white/95">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSoundSheetVideo(video);
                        }}
                        aria-label={`Ouvrir le son ${video.musicTitle}`}
                        className="flex items-center gap-1.5 overflow-hidden max-w-[205px] text-left cursor-pointer hover:text-white active:opacity-80"
                      >
                        <Music className="w-3.5 h-3.5 shrink-0" />
                        <div className="overflow-hidden whitespace-nowrap">
                          <span className="inline-block animate-marquee font-medium">
                            {video.musicTitle} &nbsp;&nbsp;·&nbsp;&nbsp;{' '}
                            {video.musicTitle} &nbsp;&nbsp;·&nbsp;&nbsp;
                          </span>
                        </div>
                      </button>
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
                      <Check className="w-3.5 h-3.5" />
                      <span>Abonné(e)</span>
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
            <div className="flex items-center justify-between gap-2 mb-3">
              <h3 className="text-xs font-semibold text-neutral-400">
                Commentaires ({currentVideo.commentsCount})
              </h3>
              <div className="flex items-center gap-1 bg-neutral-900 rounded-lg p-0.5 border border-neutral-800">
                <button
                  type="button"
                  onClick={() => setCommentSort('top')}
                  className={`px-2 py-0.5 rounded-md text-[10.5px] font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                    commentSort === 'top'
                      ? 'bg-white/15 text-white'
                      : 'text-neutral-400 hover:text-neutral-200'
                  }`}
                >
                  Populaires
                </button>
                <button
                  type="button"
                  onClick={() => setCommentSort('recent')}
                  className={`px-2 py-0.5 rounded-md text-[10.5px] font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                    commentSort === 'recent'
                      ? 'bg-white/15 text-white'
                      : 'text-neutral-400 hover:text-neutral-200'
                  }`}
                >
                  Plus récents
                </button>
              </div>
            </div>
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
                (commentSort === 'top'
                  ? currentVideo.comments
                      .slice()
                      .sort((a, b) => {
                        const ap = isCommentPinned(currentVideo, a) ? 1 : 0;
                        const bp = isCommentPinned(currentVideo, b) ? 1 : 0;
                        if (bp !== ap) return bp - ap;
                        return (b.likes || 0) - (a.likes || 0);
                      })
                  : currentVideo.comments
                      .slice()
                      .sort((a, b) => {
                        const ap = isCommentPinned(currentVideo, a) ? 1 : 0;
                        const bp = isCommentPinned(currentVideo, b) ? 1 : 0;
                        return bp - ap;
                      })
                ).map((c) => {
                  const pinnedFlag = isCommentPinned(currentVideo, c);
                  return (
                  <div
                    key={c.id}
                    onPointerDown={() =>
                      startCommentRowPress(currentVideo, c, c.parentId || c.id, Boolean(c.parentId))
                    }
                    onPointerUp={clearCommentRowTimer}
                    onPointerCancel={clearCommentRowTimer}
                    onPointerMove={clearCommentRowTimer}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      clearCommentRowTimer();
                      setCommentActionTarget({
                        video: currentVideo,
                        comment: c,
                        parentIdForReply: c.parentId || c.id,
                        isReply: Boolean(c.parentId),
                      });
                    }}
                    className={`p-3 rounded-xl border select-none transition-colors active:bg-white/10 ${
                      pinnedFlag
                        ? 'bg-[#FE2C55]/10 border-[#FE2C55]/40'
                        : 'bg-neutral-900 border-neutral-800/80'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs gap-2">
                      <span className="font-semibold text-white inline-flex items-center gap-1.5 flex-wrap">
                        <button
                          type="button"
                          onClick={() => openCreatorProfile(c.authorHandle)}
                          className="hover:underline cursor-pointer text-left"
                        >
                          {c.authorHandle}
                        </button>
                        {pinnedFlag && (
                          <span className="px-1.5 py-0.2 rounded bg-white/15 text-white text-[10px] font-bold inline-flex items-center gap-0.5">
                            <Pin className="w-2.5 h-2.5" />
                            Épinglé
                          </span>
                        )}
                        {c.authorHandle.toLowerCase() === currentVideo.authorHandle.toLowerCase() && (
                          <span className="px-1.5 py-0.2 rounded bg-[#FE2C55]/20 text-[#FE2C55] text-[10px] font-bold">
                            Créateur
                          </span>
                        )}
                      </span>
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
                    <div className="mt-2 flex items-center flex-wrap gap-3 text-[11px] text-neutral-400">
                      <button
                        type="button"
                        onClick={() => setCommentInput(`${c.authorHandle} `)}
                        className="hover:text-white font-semibold cursor-pointer"
                      >
                        Répondre
                      </button>
                      {onReplyCommentWithVideo && (
                        <button
                          type="button"
                          onClick={() =>
                            onReplyCommentWithVideo({
                              commentId: c.id,
                              authorHandle: c.authorHandle,
                              text: c.text,
                            })
                          }
                          className="inline-flex items-center gap-1 hover:text-[#FE2C55] font-semibold cursor-pointer"
                        >
                          <Video className="w-3 h-3" />
                          <span>Répondre en vidéo</span>
                        </button>
                      )}
                      {canPinComment(currentVideo) && (
                        <button
                          type="button"
                          onClick={() => void handleTogglePinComment(currentVideo.id, c.id)}
                          className={`inline-flex items-center gap-1 font-semibold cursor-pointer ${
                            pinnedFlag ? 'text-[#FE2C55]' : 'hover:text-white'
                          }`}
                        >
                          <Pin className="w-3 h-3" />
                          <span>{pinnedFlag ? 'Désépingler' : 'Épingler'}</span>
                        </button>
                      )}
                      {onLikeComment && (
                        <button
                          type="button"
                          onClick={() => onLikeComment(currentVideo.id, c.id)}
                          className={`inline-flex items-center gap-1 cursor-pointer ${
                            c.isLiked ? 'text-[#FE2C55] font-semibold' : 'hover:text-[#FE2C55]'
                          }`}
                        >
                          <Heart className={`w-3 h-3 ${c.isLiked ? 'fill-[#FE2C55] text-[#FE2C55]' : ''}`} />
                          <span>{c.likes || 0}</span>
                        </button>
                      )}
                    </div>
                  </div>
                  );
                })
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
        <div
          onClick={() => setCommentDrawerVideoId(null)}
          className="fixed inset-0 z-50 bg-black/70 flex items-end justify-center xl:hidden"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-[#121216] text-white border-t border-white/10 rounded-t-3xl max-h-[75dvh] flex flex-col animate-sheet-up"
          >
            <div className="pt-2.5 flex justify-center">
              <div className="w-10 h-1 rounded-full bg-white/20" />
            </div>
            <div className="px-5 py-3 border-b border-white/10 flex items-center justify-between gap-2">
              <span className="text-sm font-bold whitespace-nowrap">
                {commentVideo.commentsCount} commentaires
              </span>
              <div className="flex items-center gap-2 shrink-0">
                <div className="flex items-center gap-0.5 bg-white/5 rounded-lg p-0.5 border border-white/10">
                  <button
                    type="button"
                    onClick={() => setCommentSort('top')}
                    className={`px-2 py-1 rounded-md text-[10.5px] font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                      commentSort === 'top'
                        ? 'bg-white/15 text-white'
                        : 'text-neutral-400 hover:text-neutral-200'
                    }`}
                  >
                    Populaires
                  </button>
                  <button
                    type="button"
                    onClick={() => setCommentSort('recent')}
                    className={`px-2 py-1 rounded-md text-[10.5px] font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                      commentSort === 'recent'
                        ? 'bg-white/15 text-white'
                        : 'text-neutral-400 hover:text-neutral-200'
                    }`}
                  >
                    Plus récents
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setCommentDrawerVideoId(null)}
                  aria-label="Fermer les commentaires"
                  className="w-9 h-9 rounded-full hover:bg-white/10 text-neutral-300 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {commentVideo.allowComments === false ? (
                <p className="text-sm text-neutral-400 text-center py-6">
                  Les commentaires sont désactivés pour cette vidéo.
                </p>
              ) : commentVideo.comments.length === 0 ? (
                <p className="text-sm text-neutral-400 text-center py-6">
                  Aucun commentaire pour le moment. Lancez la discussion !
                </p>
              ) : (
                (() => {
                  const rawTopLevel = commentVideo.comments.filter((c) => !c.parentId);
                  const topLevel =
                    commentSort === 'top'
                      ? rawTopLevel.slice().sort((a, b) => {
                          const ap = isCommentPinned(commentVideo, a) ? 1 : 0;
                          const bp = isCommentPinned(commentVideo, b) ? 1 : 0;
                          if (bp !== ap) return bp - ap;
                          return (b.likes || 0) - (a.likes || 0);
                        })
                      : rawTopLevel.slice().sort((a, b) => {
                          const ap = isCommentPinned(commentVideo, a) ? 1 : 0;
                          const bp = isCommentPinned(commentVideo, b) ? 1 : 0;
                          return bp - ap;
                        });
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
                  ) => {
                    const pinnedFlag = !isReply && isCommentPinned(commentVideo, c);
                    return (
                    <div
                      key={c.id}
                      onPointerDown={() =>
                        startCommentRowPress(commentVideo, c, parentIdForReply, isReply)
                      }
                      onPointerUp={clearCommentRowTimer}
                      onPointerCancel={clearCommentRowTimer}
                      onPointerMove={clearCommentRowTimer}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        clearCommentRowTimer();
                        setCommentActionTarget({
                          video: commentVideo,
                          comment: c,
                          parentIdForReply,
                          isReply,
                        });
                      }}
                      className={
                        isReply
                          ? 'ml-6 pl-3 border-l-2 border-white/15 space-y-1 pt-1 select-none active:bg-white/5 rounded-r-lg'
                          : pinnedFlag
                            ? 'space-y-1 p-2.5 rounded-xl bg-[#FE2C55]/10 border border-[#FE2C55]/35 select-none active:bg-[#FE2C55]/15'
                            : 'space-y-1 py-1 px-1 -mx-1 rounded-xl select-none active:bg-white/5'
                      }
                    >
                      <div className="flex items-center justify-between text-xs text-neutral-400">
                        <span className="font-semibold text-white inline-flex items-center gap-1.5 flex-wrap">
                          <button
                            type="button"
                            onClick={() => {
                              setCommentDrawerVideoId(null);
                              openCreatorProfile(c.authorHandle);
                            }}
                            className="hover:underline cursor-pointer text-left"
                          >
                            {c.authorHandle}
                          </button>
                          {pinnedFlag && (
                            <span className="px-1.5 py-0.2 rounded bg-white/15 text-white text-[10px] font-bold inline-flex items-center gap-0.5">
                              <Pin className="w-2.5 h-2.5" />
                              Épinglé
                            </span>
                          )}
                          {c.authorHandle.toLowerCase() === commentVideo.authorHandle.toLowerCase() && (
                            <span className="px-1.5 py-0.2 rounded bg-[#FE2C55]/20 text-[#FE2C55] text-[10px] font-bold">
                              Créateur
                            </span>
                          )}
                          {isReply && c.replyToHandle && (
                            <span className="font-normal text-neutral-400">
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
                      <p className="text-sm text-neutral-100 leading-snug">{c.text}</p>
                      <div className="flex items-center flex-wrap gap-3.5 text-xs text-neutral-400 pt-0.5">
                        <button
                          type="button"
                          onClick={() => {
                            setReplyTarget({
                              parentId: parentIdForReply,
                              handle: c.authorHandle,
                            });
                            setCommentInput('');
                          }}
                          className="font-semibold hover:text-white cursor-pointer"
                        >
                          Répondre
                        </button>
                        {onReplyCommentWithVideo && (
                          <button
                            type="button"
                            onClick={() => {
                              setCommentDrawerVideoId(null);
                              onReplyCommentWithVideo({
                                commentId: c.id,
                                authorHandle: c.authorHandle,
                                text: c.text,
                              });
                            }}
                            className="inline-flex items-center gap-1 font-semibold hover:text-[#FE2C55] cursor-pointer"
                          >
                            <Video className="w-3.5 h-3.5" />
                            <span>En vidéo</span>
                          </button>
                        )}
                        {!isReply && canPinComment(commentVideo) && (
                          <button
                            type="button"
                            onClick={() => void handleTogglePinComment(commentVideo.id, c.id)}
                            className={`inline-flex items-center gap-1 font-semibold cursor-pointer ${
                              pinnedFlag ? 'text-[#FE2C55]' : 'hover:text-white'
                            }`}
                          >
                            <Pin className="w-3.5 h-3.5" />
                            <span>{pinnedFlag ? 'Désépingler' : 'Épingler'}</span>
                          </button>
                        )}
                        {onLikeComment && (
                          <button
                            type="button"
                            onClick={() => onLikeComment(commentVideo.id, c.id)}
                            className={`inline-flex items-center gap-1 cursor-pointer ${
                              c.isLiked ? 'text-[#FE2C55] font-semibold' : 'hover:text-[#FE2C55]'
                            }`}
                          >
                            <Heart className={`w-3.5 h-3.5 ${c.isLiked ? 'fill-[#FE2C55] text-[#FE2C55]' : ''}`} />
                            <span>{c.likes || 0}</span>
                          </button>
                        )}
                      </div>
                    </div>
                    );
                  };

                  return topLevel.map((c) => {
                    const replies = (repliesByParent.get(c.id) || []).slice().reverse();
                    return (
                      <div key={c.id} className="space-y-2.5">
                        {renderCommentRow(c, c.id, false)}
                        {replies.map((r) => renderCommentRow(r, c.id, true))}
                      </div>
                    );
                  });
                })()
              )}
            </div>
            {commentVideo.allowComments !== false && (
              <div className="border-t border-white/10 bg-[#121216]">
                {replyTarget && (
                  <div className="px-4 py-1.5 bg-[#1c1c24] flex items-center justify-between text-xs text-neutral-200">
                    <span>
                      Réponse à <strong className="font-semibold text-white">{replyTarget.handle}</strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => setReplyTarget(null)}
                      aria-label="Annuler la réponse"
                      className="text-neutral-400 hover:text-white cursor-pointer"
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
                      className="px-2.5 py-1 rounded-full bg-white/10 hover:bg-white/15 text-sm cursor-pointer shrink-0"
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
                    className="flex-1 h-11 px-4 rounded-xl bg-[#1c1c24] border border-white/10 text-white placeholder:text-neutral-500 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#FE2C55]"
                  />
                  <button
                    type="submit"
                    className="h-11 px-4 rounded-xl bg-[#FE2C55] hover:bg-[#e8244b] text-white text-sm font-bold cursor-pointer"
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
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-[#121216] border border-white/10 text-white rounded-3xl p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-lg">
                Modifier la publication
              </h3>
              <button
                type="button"
                onClick={() => setEditingVideo(null)}
                className="w-9 h-9 rounded-full hover:bg-white/10 text-neutral-300 flex items-center justify-center cursor-pointer"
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
                <label className="block text-xs font-semibold text-neutral-300 mb-1">
                  Description &amp; Hashtags
                </label>
                <textarea
                  rows={3}
                  value={editDesc}
                  onChange={(e) => setEditDesc(e.target.value)}
                  className="w-full p-3 rounded-xl bg-[#1c1c24] border border-white/10 text-white text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#FE2C55]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-neutral-300 mb-1">
                  Musique / Son
                </label>
                <input
                  type="text"
                  value={editMusic}
                  onChange={(e) => setEditMusic(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl bg-[#1c1c24] border border-white/10 text-white text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#FE2C55]"
                />
              </div>
              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setEditingVideo(null)}
                  className="h-11 rounded-xl bg-white/10 hover:bg-white/15 text-white text-sm font-semibold cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={busyAction}
                  className="h-11 rounded-xl bg-[#FE2C55] hover:bg-[#e8244b] text-white text-sm font-bold cursor-pointer disabled:opacity-50"
                >
                  {busyAction ? 'Enregistrement...' : 'Enregistrer'}
                </button>
              </div>
              <div className="pt-2 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => {
                    const target = editingVideo;
                    setEditingVideo(null);
                    setConfirmDeleteVideo(target);
                  }}
                  className="w-full h-10 rounded-xl bg-[#FE2C55]/15 hover:bg-[#FE2C55]/25 text-[#FE2C55] text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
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
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-[#121216] border border-white/10 text-white rounded-3xl p-5 space-y-4 shadow-2xl">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-2xl bg-[#FE2C55]/15 text-[#FE2C55] flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-display font-bold text-base">
                  Supprimer cette vidéo ?
                </h3>
                <p className="text-xs text-neutral-400 mt-1">
                  Cette action est définitive. La publication et son média associé seront supprimés de NEXORA.
                </p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteVideo(null)}
                className="h-11 rounded-xl bg-white/10 hover:bg-white/15 text-white text-sm font-semibold cursor-pointer"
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
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-[#121216] border border-white/10 text-white rounded-3xl p-5 space-y-4 shadow-2xl">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-2xl bg-[#FE2C55]/15 text-[#FE2C55] flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-display font-bold text-base">
                  Supprimer ce commentaire ?
                </h3>
                <p className="text-xs text-neutral-400 mt-1">
                  Voulez-vous vraiment retirer ce commentaire ?
                </p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteComment(null)}
                className="h-11 rounded-xl bg-white/10 hover:bg-white/15 text-white text-sm font-semibold cursor-pointer"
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

      {/* Quick Comments Button Long-Press Menu (TikTok-style) */}
      {commentBtnMenuVideo && (
        <div
          onClick={() => setCommentBtnMenuVideo(null)}
          className="fixed inset-0 z-[70] bg-black/65 backdrop-blur-[2px] flex items-end justify-center p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-[#121216] border-t sm:border border-white/10 text-white rounded-t-3xl sm:rounded-3xl p-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-3 shadow-2xl animate-sheet-up"
          >
            <div className="sm:hidden w-10 h-1 rounded-full bg-white/20 mx-auto" />
            <div className="flex items-center justify-between gap-2 px-1">
              <div className="min-w-0">
                <p className="text-[14px] font-bold text-white truncate">
                  Commentaires · {formatCompactCount(commentBtnMenuVideo.commentsCount)}
                </p>
                <p className="text-[11px] text-neutral-400 truncate">
                  Réaction rapide sur la vidéo de {commentBtnMenuVideo.authorHandle}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCommentBtnMenuVideo(null)}
                aria-label="Fermer"
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/15 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4 text-white" />
              </button>
            </div>

            {/* Quick Emoji Reactions (1 tap sends a real comment) */}
            <div className="grid grid-cols-6 gap-2 py-1">
              {['❤️', '😂', '🔥', '👏', '😍', '😮'].map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => {
                    const targetVideo = commentBtnMenuVideo;
                    setCommentBtnMenuVideo(null);
                    if (!isAuthenticated) {
                      onRequireAuth();
                      return;
                    }
                    onAddComment(targetVideo.id, emoji);
                    showToast(`Commentaire ${emoji} envoyé !`);
                  }}
                  className="h-12 rounded-2xl bg-[#1c1c24] hover:bg-[#2a2a35] active:scale-90 transition-transform text-2xl flex items-center justify-center cursor-pointer border border-white/5"
                  aria-label={`Commenter ${emoji}`}
                >
                  {emoji}
                </button>
              ))}
            </div>

            {/* Action rows */}
            <div className="rounded-2xl bg-[#1c1c24] border border-white/10 overflow-hidden divide-y divide-white/10">
              <button
                type="button"
                onClick={() => {
                  const vidId = commentBtnMenuVideo.id;
                  setCommentBtnMenuVideo(null);
                  setCommentDrawerVideoId(vidId);
                }}
                className="w-full h-12 px-4 flex items-center gap-3 text-left text-[14px] font-semibold text-white hover:bg-white/5 cursor-pointer"
              >
                <MessageCircle className="w-4 h-4 text-[#25F4EE]" />
                <span>Écrire un commentaire</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const vid = commentBtnMenuVideo;
                  setCommentBtnMenuVideo(null);
                  setShareModalVideo(vid);
                }}
                className="w-full h-12 px-4 flex items-center gap-3 text-left text-[14px] font-semibold text-white hover:bg-white/5 cursor-pointer"
              >
                <Share2 className="w-4 h-4 text-neutral-300" />
                <span>Partager cette vidéo</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const vid = commentBtnMenuVideo;
                  setCommentBtnMenuVideo(null);
                  void triggerNativeOrCopyShare(vid.id, true);
                }}
                className="w-full h-12 px-4 flex items-center gap-3 text-left text-[14px] font-semibold text-white hover:bg-white/5 cursor-pointer"
              >
                <Copy className="w-4 h-4 text-neutral-300" />
                <span>Copier le lien</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const vid = commentBtnMenuVideo;
                  setCommentBtnMenuVideo(null);
                  openCreatorProfile(vid.authorHandle);
                }}
                className="w-full h-12 px-4 flex items-center gap-3 text-left text-[14px] font-semibold text-white hover:bg-white/5 cursor-pointer"
              >
                <User className="w-4 h-4 text-neutral-300" />
                <span>Voir le profil de {commentBtnMenuVideo.authorHandle}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setCommentBtnMenuVideo(null)}
              className="w-full h-11 rounded-2xl bg-white/10 hover:bg-white/15 text-sm font-bold text-white cursor-pointer"
            >
              Annuler
            </button>
          </div>
        </div>
      )}

      {/* Individual Comment Long-Press Action Sheet (TikTok-style) */}
      {commentActionTarget && (
        <div
          onClick={() => setCommentActionTarget(null)}
          className="fixed inset-0 z-[75] bg-black/70 backdrop-blur-[2px] flex items-end justify-center p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-[#121216] border-t sm:border border-white/10 text-white rounded-t-3xl sm:rounded-3xl p-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-3 shadow-2xl animate-sheet-up"
          >
            <div className="sm:hidden w-10 h-1 rounded-full bg-white/20 mx-auto" />
            <div className="px-2 py-1.5 rounded-2xl bg-[#1c1c24]/80 border border-white/10 space-y-0.5">
              <p className="text-xs font-bold text-[#25F4EE]">
                {commentActionTarget.comment.authorHandle}
              </p>
              <p className="text-xs text-neutral-200 line-clamp-2">
                {commentActionTarget.comment.text}
              </p>
            </div>

            <div className="rounded-2xl bg-[#1c1c24] border border-white/10 overflow-hidden divide-y divide-white/10">
              <button
                type="button"
                onClick={() => {
                  const target = commentActionTarget;
                  setCommentActionTarget(null);
                  setCommentDrawerVideoId(target.video.id);
                  setReplyTarget({
                    parentId: target.parentIdForReply,
                    handle: target.comment.authorHandle,
                  });
                  setCommentInput('');
                }}
                className="w-full h-12 px-4 flex items-center gap-3 text-left text-[14px] font-semibold text-white hover:bg-white/5 cursor-pointer"
              >
                <MessageCircle className="w-4 h-4 text-neutral-200" />
                <span>Répondre</span>
              </button>

              {onReplyCommentWithVideo && (
                <button
                  type="button"
                  onClick={() => {
                    const target = commentActionTarget;
                    setCommentActionTarget(null);
                    setCommentDrawerVideoId(null);
                    onReplyCommentWithVideo({
                      commentId: target.comment.id,
                      authorHandle: target.comment.authorHandle,
                      text: target.comment.text,
                    });
                  }}
                  className="w-full h-12 px-4 flex items-center gap-3 text-left text-[14px] font-semibold text-white hover:bg-white/5 cursor-pointer"
                >
                  <Video className="w-4 h-4 text-[#FE2C55]" />
                  <span>Répondre avec une vidéo</span>
                </button>
              )}

              {onLikeComment && (
                <button
                  type="button"
                  onClick={() => {
                    const target = commentActionTarget;
                    setCommentActionTarget(null);
                    onLikeComment(target.video.id, target.comment.id);
                  }}
                  className="w-full h-12 px-4 flex items-center gap-3 text-left text-[14px] font-semibold text-white hover:bg-white/5 cursor-pointer"
                >
                  <Heart
                    className={`w-4 h-4 ${
                      commentActionTarget.comment.isLiked
                        ? 'text-[#FE2C55] fill-[#FE2C55]'
                        : 'text-neutral-200'
                    }`}
                  />
                  <span>
                    {commentActionTarget.comment.isLiked ? 'Retirer le j’aime' : 'Aimer'}
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={async () => {
                  const text = commentActionTarget.comment.text;
                  setCommentActionTarget(null);
                  try {
                    await navigator.clipboard.writeText(text);
                    showToast('Commentaire copié !');
                  } catch {
                    showToast('Copie impossible sur cet appareil.');
                  }
                }}
                className="w-full h-12 px-4 flex items-center gap-3 text-left text-[14px] font-semibold text-white hover:bg-white/5 cursor-pointer"
              >
                <Copy className="w-4 h-4 text-neutral-200" />
                <span>Copier</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  const handle = commentActionTarget.comment.authorHandle;
                  setCommentActionTarget(null);
                  setCommentDrawerVideoId(null);
                  openCreatorProfile(handle);
                }}
                className="w-full h-12 px-4 flex items-center gap-3 text-left text-[14px] font-semibold text-white hover:bg-white/5 cursor-pointer"
              >
                <User className="w-4 h-4 text-neutral-200" />
                <span>Voir le profil</span>
              </button>

              {!commentActionTarget.isReply && canPinComment(commentActionTarget.video) && (
                <button
                  type="button"
                  onClick={() => {
                    const target = commentActionTarget;
                    setCommentActionTarget(null);
                    void handleTogglePinComment(target.video.id, target.comment.id);
                  }}
                  className="w-full h-12 px-4 flex items-center gap-3 text-left text-[14px] font-semibold text-white hover:bg-white/5 cursor-pointer"
                >
                  <Pin className="w-4 h-4 text-[#25F4EE]" />
                  <span>
                    {isCommentPinned(commentActionTarget.video, commentActionTarget.comment)
                      ? 'Désépingler'
                      : 'Épingler ce commentaire'}
                  </span>
                </button>
              )}

              {canDeleteComment(
                commentActionTarget.video,
                commentActionTarget.comment.authorHandle
              ) ? (
                <button
                  type="button"
                  onClick={() => {
                    const target = commentActionTarget;
                    setCommentActionTarget(null);
                    setConfirmDeleteComment({
                      videoId: target.video.id,
                      commentId: target.comment.id,
                    });
                  }}
                  className="w-full h-12 px-4 flex items-center gap-3 text-left text-[14px] font-semibold text-[#FE2C55] hover:bg-[#FE2C55]/10 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Supprimer</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={async () => {
                    const target = commentActionTarget;
                    setCommentActionTarget(null);
                    try {
                      const res = await apiFetch('/api/reports', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                          targetType: 'comment',
                          targetId: `${target.video.id}:${target.comment.id}`,
                          targetHandle: target.comment.authorHandle,
                          targetPreview: target.comment.text.slice(0, 140),
                          reason: 'Commentaire signalé par un utilisateur',
                        }),
                      });
                      if (res.ok) {
                        showToast('Commentaire signalé à la modération.');
                      } else {
                        showToast('Signalement impossible pour le moment.');
                      }
                    } catch {
                      showToast('Erreur réseau lors du signalement.');
                    }
                  }}
                  className="w-full h-12 px-4 flex items-center gap-3 text-left text-[14px] font-semibold text-[#FE2C55] hover:bg-[#FE2C55]/10 cursor-pointer"
                >
                  <Flag className="w-4 h-4" />
                  <span>Signaler</span>
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setCommentActionTarget(null)}
              className="w-full h-11 rounded-2xl bg-white/10 hover:bg-white/15 text-sm font-bold text-white cursor-pointer"
            >
              Annuler
            </button>
          </div>
        </div>
      )}

      {/* Dark Native Long-Press Options Sheet */}
      {longPressVideo && (
        <div
          onClick={() => setLongPressVideo(null)}
          className="fixed inset-0 z-50 bg-black/70 flex items-end justify-center p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-[#121216] border-t sm:border border-white/10 text-white rounded-t-3xl sm:rounded-3xl p-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] space-y-4 shadow-2xl max-h-[85dvh] overflow-y-auto animate-sheet-up"
          >
            <div className="sm:hidden w-10 h-1 rounded-full bg-white/20 mx-auto -mt-2" />
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="font-display font-bold text-[15px] text-white truncate">
                  {longPressVideo.authorName}
                </p>
                <p className="text-[11.5px] text-neutral-400 truncate">
                  {longPressVideo.musicTitle}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLongPressVideo(null)}
                aria-label="Fermer le menu"
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/15 text-white flex items-center justify-center cursor-pointer shrink-0 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Action row (circular buttons) */}
            <div className="flex items-start gap-3.5 overflow-x-auto no-scrollbar pb-1">
              <button
                type="button"
                onClick={() => {
                  const target = longPressVideo;
                  setLongPressVideo(null);
                  void triggerDownloadVideo(target);
                }}
                className="flex flex-col items-center gap-1.5 shrink-0 w-16 cursor-pointer active:scale-95 transition-transform"
              >
                <span className="w-12 h-12 rounded-full bg-[#1c1c24] border border-white/10 text-white flex items-center justify-center">
                  <Download className="w-5 h-5" />
                </span>
                <span className="text-[11px] font-medium text-neutral-200 text-center leading-tight">
                  Enregistrer
                </span>
              </button>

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
                className="flex flex-col items-center gap-1.5 shrink-0 w-16 cursor-pointer active:scale-95 transition-transform"
              >
                <span
                  className={`w-12 h-12 rounded-full flex items-center justify-center ${
                    longPressVideo.isBookmarked
                      ? 'bg-[#FACE15]/20 text-[#FACE15] border border-[#FACE15]/40'
                      : 'bg-[#1c1c24] border border-white/10 text-white'
                  }`}
                >
                  <Bookmark
                    className={`w-5 h-5 ${longPressVideo.isBookmarked ? 'fill-[#FACE15]' : ''}`}
                  />
                </span>
                <span className="text-[11px] font-medium text-neutral-200 text-center leading-tight">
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
                className="flex flex-col items-center gap-1.5 shrink-0 w-16 cursor-pointer active:scale-95 transition-transform"
              >
                <span
                  className={`w-12 h-12 rounded-full flex items-center justify-center ${
                    longPressVideo.isReposted
                      ? 'bg-[#FFC83D] text-black'
                      : 'bg-[#1c1c24] border border-white/10 text-white'
                  }`}
                >
                  <Repeat2 className="w-5 h-5" />
                </span>
                <span className="text-[11px] font-medium text-neutral-200 text-center leading-tight">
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
                    className="flex flex-col items-center gap-1.5 shrink-0 w-16 cursor-pointer active:scale-95 transition-transform"
                  >
                    <span className="w-12 h-12 rounded-full bg-[#1c1c24] border border-white/10 text-white flex items-center justify-center">
                      <Columns2 className="w-5 h-5" />
                    </span>
                    <span className="text-[11px] font-medium text-neutral-200 text-center leading-tight">
                      {longPressVideo.allowDuet !== false ? 'Duo' : 'Collage'}
                    </span>
                  </button>
                )}

              <button
                type="button"
                onClick={() => {
                  setClearDisplayMode((v) => !v);
                  setLongPressVideo(null);
                }}
                className="flex flex-col items-center gap-1.5 shrink-0 w-16 cursor-pointer active:scale-95 transition-transform"
              >
                <span className="w-12 h-12 rounded-full bg-[#1c1c24] border border-white/10 text-white flex items-center justify-center">
                  <EyeOff className="w-5 h-5" />
                </span>
                <span className="text-[11px] font-medium text-neutral-200 text-center leading-tight">
                  {clearDisplayMode ? 'Afficher' : 'Effacer affichage'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  const targetId = longPressVideo.id;
                  setHiddenVideoIds((prev) => ({ ...prev, [targetId]: true }));
                  setLongPressVideo(null);
                  showToast('Vidéo masquée de vos recommandations');
                  void apiFetch(`/api/feed/${encodeURIComponent(targetId)}/not-interested`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({}),
                  }).catch(() => {});
                }}
                className="flex flex-col items-center gap-1.5 shrink-0 w-16 cursor-pointer active:scale-95 transition-transform"
              >
                <span className="w-12 h-12 rounded-full bg-[#1c1c24] border border-white/10 text-white flex items-center justify-center">
                  <HeartOff className="w-5 h-5" />
                </span>
                <span className="text-[11px] font-medium text-neutral-200 text-center leading-tight">
                  Pas intéressé
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  const target = longPressVideo;
                  setLongPressVideo(null);
                  setReportModalVideo(target);
                }}
                className="flex flex-col items-center gap-1.5 shrink-0 w-16 cursor-pointer active:scale-95 transition-transform"
              >
                <span className="w-12 h-12 rounded-full bg-[#FE2C55]/15 border border-[#FE2C55]/30 text-[#FE2C55] flex items-center justify-center">
                  <Flag className="w-5 h-5" />
                </span>
                <span className="text-[11px] font-medium text-[#FE2C55] text-center leading-tight">
                  Signaler
                </span>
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
                    className="flex flex-col items-center gap-1.5 shrink-0 w-16 cursor-pointer active:scale-95 transition-transform"
                  >
                    <span className="w-12 h-12 rounded-full bg-[#1c1c24] border border-white/10 text-white flex items-center justify-center">
                      <Ban className="w-5 h-5" />
                    </span>
                    <span className="text-[11px] font-medium text-neutral-200 text-center leading-tight">
                      Bloquer
                    </span>
                  </button>
                )}
            </div>

            {/* Playback Speed selector */}
            <div className="p-3.5 rounded-2xl bg-[#1c1c24] border border-white/10 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-white inline-flex items-center gap-1.5">
                  <Gauge className="w-4 h-4 text-[#FE2C55]" />
                  <span>Vitesse de lecture</span>
                </span>
                <span className="font-mono-num font-bold text-[#FE2C55]">
                  {formatSpeedLabel(playbackSpeedById[longPressVideo.id] ?? 1)}
                </span>
              </div>
              <div className="grid grid-cols-5 gap-1.5">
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
                          : 'bg-white/5 border border-white/10 text-neutral-200 hover:bg-white/10'
                      }`}
                    >
                      {formatSpeedLabel(spd)}
                    </button>
                  );
                })}
              </div>
              <p className="text-[10.5px] text-neutral-400">
                Astuce : maintiens le bord droit de la vidéo pour lire en 2x
              </p>
            </div>

            {/* Défilement automatique & Sous-titres */}
            <div className="divide-y divide-white/10 rounded-2xl bg-[#1c1c24] border border-white/10 px-3.5">
              <div className="py-3 flex items-center justify-between gap-3">
                <span className="text-[13px] font-semibold text-white inline-flex items-center gap-2">
                  <ChevronsUpDown className="w-4 h-4 text-neutral-300" />
                  <span>Défilement automatique</span>
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={localAutoScroll}
                  onClick={() => {
                    const next = !localAutoScroll;
                    setLocalAutoScroll(next);
                    onToggleAutoScroll?.(next);
                    showToast(
                      next
                        ? 'Défilement automatique activé'
                        : 'Défilement automatique désactivé',
                      1600
                    );
                  }}
                  className={`relative w-11 h-6 rounded-full transition-colors cursor-pointer ${
                    localAutoScroll ? 'bg-[#FE2C55]' : 'bg-white/20'
                  }`}
                >
                  <span
                    className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow-sm transition-transform ${
                      localAutoScroll ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              <div className="py-3 flex items-center justify-between gap-3">
                <span className="text-[13px] font-semibold text-white inline-flex items-center gap-2">
                  <Subtitles className="w-4 h-4 text-neutral-300" />
                  <span>Sous-titres (CC)</span>
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={localShowCaptions}
                  onClick={() => {
                    const next = !localShowCaptions;
                    setLocalShowCaptions(next);
                    onToggleCaptions?.(next);
                    showToast(
                      next ? 'Sous-titres affichés' : 'Sous-titres masqués',
                      1600
                    );
                  }}
                  className={`relative w-11 h-6 rounded-full transition-colors cursor-pointer ${
                    localShowCaptions ? 'bg-[#FE2C55]' : 'bg-white/20'
                  }`}
                >
                  <span
                    className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow-sm transition-transform ${
                      localShowCaptions ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            </div>

            {/* Adaptive Quality & Data Saver Quick Control */}
            {(onChangeVideoQuality || onToggleDataSaver || onToggleLowBandwidth) && (
              <div className="p-3.5 rounded-2xl bg-[#1c1c24] border border-white/10 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-white inline-flex items-center gap-1.5">
                    <Wifi className="w-4 h-4 text-neutral-300" />
                    <span>Qualité &amp; Données</span>
                  </span>
                  <span className="text-[11px] font-bold text-[#FE2C55]">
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
                            ? 'bg-[#FE2C55] text-white'
                            : 'bg-white/5 border border-white/10 text-neutral-200 hover:bg-white/10'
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
                        className={`h-9 px-2.5 rounded-xl text-[11px] font-semibold cursor-pointer transition-colors ${
                          dataSaver
                            ? 'bg-[#FE2C55] text-white'
                            : 'bg-white/5 border border-white/10 text-neutral-200 hover:bg-white/10'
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
                              ? 'Mode connexions lentes activé'
                              : 'Mode connexions lentes désactivé',
                            1800
                          );
                        }}
                        className={`h-9 px-2.5 rounded-xl text-[11px] font-semibold cursor-pointer transition-colors ${
                          lowBandwidthMode
                            ? 'bg-white text-black'
                            : 'bg-white/5 border border-white/10 text-neutral-200 hover:bg-white/10'
                        }`}
                      >
                        {lowBandwidthMode ? 'Bas débit : ON' : 'Bas débit : OFF'}
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Enriched Dark Share Sheet */}
      {shareModalVideo && (
        <div
          onClick={() => setShareModalVideo(null)}
          className="fixed inset-0 z-50 bg-black/70 flex items-end justify-center p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-[#121216] border-t sm:border border-white/10 text-white rounded-t-3xl sm:rounded-3xl p-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] space-y-5 shadow-2xl animate-sheet-up"
          >
            <div className="sm:hidden w-10 h-1 rounded-full bg-white/20 mx-auto -mt-2 -mb-2" />
            <div className="flex items-center justify-between">
              <div className="w-8" />
              <h3 className="font-display font-bold text-[15px] text-white text-center">
                Envoyer à
              </h3>
              <button
                type="button"
                onClick={() => setShareModalVideo(null)}
                aria-label="Fermer"
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/15 text-white flex items-center justify-center cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {people.length > 0 && (
              <div className="flex items-start gap-4 overflow-x-auto no-scrollbar pb-1">
                {people.slice(0, 10).map((person) => (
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
                    className="flex flex-col items-center gap-1.5 shrink-0 w-16 cursor-pointer active:scale-95 transition-transform"
                  >
                    <div className="w-14 h-14 rounded-full bg-[#1c1c24] border border-white/15 overflow-hidden flex items-center justify-center">
                      {person.avatarUrl ? (
                        <img
                          src={person.avatarUrl}
                          alt={person.displayName}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span className="text-sm font-bold text-white">
                          {person.displayName.slice(0, 2).toUpperCase()}
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] font-medium text-neutral-200 truncate w-full text-center leading-tight">
                      {person.displayName.split(' ')[0]}
                    </span>
                  </button>
                ))}
              </div>
            )}

            <div className="flex items-start gap-4 overflow-x-auto no-scrollbar pt-1 border-t border-white/10">
              <button
                type="button"
                onClick={() => {
                  onToggleRepost?.(shareModalVideo.id);
                  showToast(
                    shareModalVideo.isReposted ? 'Repost retiré' : 'Vidéo repostée !'
                  );
                  setShareModalVideo(null);
                }}
                className="flex flex-col items-center gap-1.5 shrink-0 w-16 cursor-pointer active:scale-95 transition-transform pt-3"
              >
                <span className="w-12 h-12 rounded-full bg-[#FFC83D] text-black flex items-center justify-center">
                  <Repeat2 className="w-5 h-5" />
                </span>
                <span className="text-[11px] font-medium text-neutral-200 text-center leading-tight">
                  Reposter
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  const target = shareModalVideo;
                  setShareModalVideo(null);
                  void triggerDownloadVideo(target);
                }}
                className="flex flex-col items-center gap-1.5 shrink-0 w-16 cursor-pointer active:scale-95 transition-transform pt-3"
              >
                <span className="w-12 h-12 rounded-full bg-[#1c1c24] border border-white/10 text-white flex items-center justify-center">
                  <Download className="w-5 h-5" />
                </span>
                <span className="text-[11px] font-medium text-neutral-200 text-center leading-tight">
                  Enregistrer
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  const id = shareModalVideo.id;
                  setShareModalVideo(null);
                  void triggerNativeOrCopyShare(id, true);
                }}
                className="flex flex-col items-center gap-1.5 shrink-0 w-16 cursor-pointer active:scale-95 transition-transform pt-3"
              >
                <span className="w-12 h-12 rounded-full bg-[#3A86FF] text-white flex items-center justify-center">
                  <Copy className="w-5 h-5" />
                </span>
                <span className="text-[11px] font-medium text-neutral-200 text-center leading-tight">
                  Copier lien
                </span>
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
                  className="flex flex-col items-center gap-1.5 shrink-0 w-16 cursor-pointer active:scale-95 transition-transform pt-3"
                >
                  <span className="w-12 h-12 rounded-full bg-[#1c1c24] border border-white/10 text-white flex items-center justify-center">
                    <Columns2 className="w-5 h-5" />
                  </span>
                  <span className="text-[11px] font-medium text-neutral-200 text-center leading-tight">
                    Duo
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    const id = shareModalVideo.id;
                    setShareModalVideo(null);
                    void triggerNativeOrCopyShare(id, false);
                  }}
                  className="flex flex-col items-center gap-1.5 shrink-0 w-16 cursor-pointer active:scale-95 transition-transform pt-3"
                >
                  <span className="w-12 h-12 rounded-full bg-[#25D366] text-white flex items-center justify-center">
                    <Share2 className="w-5 h-5" />
                  </span>
                  <span className="text-[11px] font-medium text-neutral-200 text-center leading-tight">
                    Plus
                  </span>
                </button>
              )}

              {currentUserRole !== 'owner' &&
                onStartDuetOrCollab &&
                shareModalVideo.allowStitch !== false && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = shareModalVideo;
                      setShareModalVideo(null);
                      onStartDuetOrCollab(target, 'collage');
                    }}
                    className="flex flex-col items-center gap-1.5 shrink-0 w-16 cursor-pointer active:scale-95 transition-transform pt-3"
                  >
                    <span className="w-12 h-12 rounded-full bg-[#1c1c24] border border-white/10 text-white flex items-center justify-center">
                      <Sparkles className="w-5 h-5" />
                    </span>
                    <span className="text-[11px] font-medium text-neutral-200 text-center leading-tight">
                      Collage
                    </span>
                  </button>
                )}

              <button
                type="button"
                onClick={() => {
                  const id = shareModalVideo.id;
                  setShareModalVideo(null);
                  void triggerNativeOrCopyShare(id, false);
                }}
                className="flex flex-col items-center gap-1.5 shrink-0 w-16 cursor-pointer active:scale-95 transition-transform pt-3"
              >
                <span className="w-12 h-12 rounded-full bg-[#1c1c24] border border-white/10 text-white flex items-center justify-center">
                  <Share2 className="w-5 h-5" />
                </span>
                <span className="text-[11px] font-medium text-neutral-200 text-center leading-tight">
                  Partager
                </span>
              </button>
            </div>

            {isFullHeightPlayer &&
              shareModalVideo.authorHandle.toLowerCase() ===
                currentUserHandle.toLowerCase() && (() => {
                const isPinned =
                  localPinnedOverride[shareModalVideo.id] ?? Boolean(shareModalVideo.isPinned);
                return (
                  <div className="flex items-start gap-4 overflow-x-auto no-scrollbar pt-3 border-t border-white/10">
                    <button
                      type="button"
                      onClick={async () => {
                        const vidId = shareModalVideo.id;
                        setShareModalVideo(null);
                        try {
                          const res = await apiFetch(`/api/feed/${encodeURIComponent(vidId)}/pin`, {
                            method: 'POST',
                          });
                          const data = (await res.json().catch(() => null)) as {
                            ok?: boolean;
                            pinned?: boolean;
                            pinnedVideoIds?: string[];
                            error?: string;
                          } | null;
                          if (res.ok && data?.ok) {
                            setLocalPinnedOverride((prev) => ({ ...prev, [vidId]: Boolean(data.pinned) }));
                            try {
                              const pinKey = `nexora_pinned_videos_${currentUserHandle.toLowerCase()}`;
                              if (Array.isArray(data.pinnedVideoIds)) {
                                window.localStorage.setItem(pinKey, JSON.stringify(data.pinnedVideoIds));
                              }
                            } catch {}
                            showToast(data.pinned ? 'Vidéo épinglée sur votre profil !' : 'Vidéo désépinglée');
                          } else {
                            showToast(data?.error || 'Impossible d’épingler cette vidéo');
                          }
                        } catch {
                          showToast('Erreur réseau');
                        }
                      }}
                      className="flex flex-col items-center gap-1.5 shrink-0 w-16 cursor-pointer active:scale-95 transition-transform"
                    >
                      <span className="w-12 h-12 rounded-full bg-[#1c1c24] border border-white/10 text-white flex items-center justify-center">
                        <Pin className="w-5 h-5" />
                      </span>
                      <span className="text-[11px] font-medium text-neutral-200 text-center leading-tight">
                        {isPinned ? 'Désépingler' : 'Épingler'}
                      </span>
                    </button>
                    {onPromoteVideo && (
                      <button
                        type="button"
                        onClick={() => {
                          const targetId = shareModalVideo.id;
                          setShareModalVideo(null);
                          onPromoteVideo(targetId);
                        }}
                        className="flex flex-col items-center gap-1.5 shrink-0 w-16 cursor-pointer active:scale-95 transition-transform"
                      >
                        <span className="w-12 h-12 rounded-full bg-[#FE2C55]/20 border border-[#FE2C55]/40 text-[#FE2C55] flex items-center justify-center">
                          <TrendingUp className="w-5 h-5" />
                        </span>
                        <span className="text-[11px] font-medium text-neutral-200 text-center leading-tight">
                          Promouvoir
                        </span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        const target = shareModalVideo;
                        setShareModalVideo(null);
                        setEditingVideo(target);
                        setEditDesc(target.description);
                        setEditMusic(target.musicTitle);
                      }}
                      className="flex flex-col items-center gap-1.5 shrink-0 w-16 cursor-pointer active:scale-95 transition-transform"
                    >
                      <span className="w-12 h-12 rounded-full bg-[#1c1c24] border border-white/10 text-white flex items-center justify-center">
                        <Edit3 className="w-5 h-5" />
                      </span>
                      <span className="text-[11px] font-medium text-neutral-200 text-center leading-tight">
                        Modifier
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const target = shareModalVideo;
                        setShareModalVideo(null);
                        setConfirmDeleteVideo(target);
                      }}
                      className="flex flex-col items-center gap-1.5 shrink-0 w-16 cursor-pointer active:scale-95 transition-transform"
                    >
                      <span className="w-12 h-12 rounded-full bg-[#FE2C55]/15 border border-[#FE2C55]/30 text-[#FE2C55] flex items-center justify-center">
                        <Trash2 className="w-5 h-5" />
                      </span>
                      <span className="text-[11px] font-medium text-[#FE2C55] text-center leading-tight">
                        Supprimer
                      </span>
                    </button>
                  </div>
                );
              })()}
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

      {/* Full-Screen Public Creator Profile Page (local fallback when not lifted to App) */}
      {!onOpenCreatorProfile && viewingCreatorHandle && (
        <PublicCreatorProfilePage
          creatorHandle={viewingCreatorHandle}
          videos={videos}
          people={people}
          currentUserHandle={currentUserHandle}
          originVideoId={currentVideo?.id}
          onClose={() => setViewingCreatorHandle(null)}
          onSelectVideo={(vidId) => {
            const idx = filteredVideos.findIndex((f) => f.id === vidId);
            if (idx >= 0) {
              setActiveIndex(idx);
              scrollContainerRef.current?.scrollTo({
                top: idx * (scrollContainerRef.current?.clientHeight || 0),
              });
            }
          }}
          onToggleFollow={(handle, followed, fallbackVideoId) => {
            if (onToggleFollowHandle) {
              onToggleFollowHandle(handle, followed);
            } else if (fallbackVideoId) {
              onToggleFollow(fallbackVideoId);
            }
          }}
          onOpenCreatorProfile={(h) => setViewingCreatorHandle(h)}
          onStartChat={onStartChatWithPerson}
          onShareVideo={(vid) => setShareModalVideo(vid)}
        />
      )}

      {/* Full-Screen Server-Backed Search Sheet (Comptes, Vidéos, Hashtags, Sons, Tendances) */}
      {!isFullHeightPlayer && searchOpen && (
        <SearchSheetModal
          open={searchOpen}
          initialQuery={searchQuery}
          onClose={() => setSearchOpen(false)}
          onSelectVideo={(vidId) => {
            setSearchQuery('');
            setSearchOpen(false);
            const idx = filteredVideos.findIndex((f) => f.id === vidId);
            if (idx >= 0) {
              setActiveIndex(idx);
              const el = scrollContainerRef.current;
              if (el && el.clientHeight > 0) {
                el.scrollTo({ top: idx * el.clientHeight });
              }
            }
          }}
          onSelectAccount={(handle) => {
            setSearchOpen(false);
            openCreatorProfile(handle);
          }}
          onToggleFollowHandle={onToggleFollowHandle}
        />
      )}

      {/* REAL Full-Screen TikTok Sound Page (audio preview + Utiliser ce son + video grid) */}
      {soundSheetVideo && (
        <SoundDetailPage
          sourceVideo={soundSheetVideo}
          allVideos={videos}
          onClose={() => setSoundSheetVideo(null)}
          onSelectVideo={(vidId) => {
            const idx = filteredVideos.findIndex((f) => f.id === vidId);
            if (idx >= 0) {
              setActiveIndex(idx);
              scrollContainerRef.current?.scrollTo({
                top: idx * (scrollContainerRef.current?.clientHeight || 0),
              });
            }
          }}
          onUseSound={onUseSound}
        />
      )}

      {/* REAL Full-Screen TikTok Hashtag Page (#tag + stats + Filmer + video grid) */}
      {activeHashtagPage && (
        <HashtagDetailPage
          hashtag={activeHashtagPage}
          allVideos={videos}
          onClose={() => setActiveHashtagPage(null)}
          onSelectVideo={(vidId) => {
            const idx = filteredVideos.findIndex((f) => f.id === vidId);
            if (idx >= 0) {
              setActiveIndex(idx);
              scrollContainerRef.current?.scrollTo({
                top: idx * (scrollContainerRef.current?.clientHeight || 0),
              });
            }
          }}
          onCreateWithHashtag={onCreateWithHashtag}
        />
      )}
    </div>
  );
}
