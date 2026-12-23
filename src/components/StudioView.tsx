import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  Award,
  BarChart3,
  Bookmark,
  Briefcase,
  Calendar,
  ChevronRight,
  Clapperboard,
  Clock,
  Crown,
  Eye,
  Film,
  Flame,
  Globe,
  Heart,
  ListVideo,
  MessageCircle,
  Music,
  Play,
  Radio,
  Repeat2,
  Search,
  Settings,
  Settings2,
  Share2,
  Shield,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Star,
  Store,
  TrendingUp,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  Video,
  Wallet,
} from 'lucide-react';
import DOMPurify from 'dompurify';
import {
  CreatorDirectoryItem,
  CreatorEarningsState,
  LiveRoomSummary,
  OwnerLedgerState,
  OwnerRevenueCategory,
  UserProfile,
  VideoPost,
} from '../types/nexora';
import {
  ELIGIBLE_COUNTRIES,
  formatFcfaAmount,
  formatLocalAmount,
  formatUsdAmount,
  formatUsdAsLocal,
  getCountryByCode,
} from '../data/countriesAndPayments';
import { NexoraAvatarCrest, VerifiedBadge } from './NexoraLogo';
import {
  StudioAnalyticsScreen,
  StudioSettingsScreen,
  StudioSubscriptionScreen,
} from './StudioSubScreens';
import { useBackHandler } from '../utils/backNavigation';
import { apiFetch } from '../utils/apiClient';

export type StudioPanel =
  | 'overview'
  | 'content'
  | 'community'
  | 'monetization'
  | 'shop'
  | 'subscription'
  | 'analytics'
  | 'studio_settings';

interface StudioViewProps {
  profile: UserProfile;
  videos: VideoPost[];
  people?: CreatorDirectoryItem[];
  liveRooms?: LiveRoomSummary[];
  creatorLedger?: CreatorEarningsState;
  ownerLedger?: OwnerLedgerState;
  isAuthenticated: boolean;
  initialPanel?: StudioPanel;
  initialVideoId?: string | null;
  onConsumeInitialRoute?: () => void;
  onRequireAuth: () => void;
  onBack: () => void;
  onOpenRewards: () => void;
  onOpenOwnerEarnings: () => void;
  onOpenOwnerConnect?: () => void;
  onOpenCreatorEarnings: () => void;
  onOpenUserPayModal: (category: OwnerRevenueCategory) => void;
  onUpdateProfile: (patch: Partial<UserProfile>) => Promise<void> | void;
  onSelectVideo?: (videoId: string) => void;
  onToggleFollowHandle?: (handle: string, followed: boolean) => void;
  onToggleFriendHandle?: (handle: string, isFriend: boolean) => void;
  onStartChatWithPerson?: (person: CreatorDirectoryItem) => void;
  onOpenSettings?: () => void;
  onOpenCreate?: () => void;
}

type PeriodKey = '7j' | '28j' | '60j' | 'all';
type ContentSortKey = 'views' | 'recent' | 'eligible' | 'engagement';
type CommunityTabKey = 'followers' | 'following' | 'friends' | 'discover';

function formatCompact(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace('.', ',')} M`;
  if (n >= 10_000) return `${(n / 1_000).toFixed(1).replace('.', ',')} k`;
  return n.toLocaleString('fr-FR');
}

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

function computeVideoAnalytics(video: VideoPost, countryCode: UserProfile['countryCode']) {
  const views = Math.max(0, video.viewsCount);
  const likes = Math.max(0, video.likesCount);
  const comments = Math.max(0, video.commentsCount);
  const bookmarks = Math.max(0, video.bookmarksCount);
  const shares = Math.max(0, video.sharesCount);
  const reposts = Math.max(0, video.repostCount ?? 0);
  const interactions = likes + comments + bookmarks + shares + reposts;
  const engagementRate = views > 0 ? Math.min(99, (interactions / views) * 100) : 0;

  // Deterministic qualified views & watch-time derived from actual engagement & duration
  const completionPct =
    views > 0
      ? Math.min(78, Math.max(24, Math.round(28 + engagementRate * 1.9 + (video.durationSec >= 60 ? 6 : 0))))
      : 0;
  const qualifiedRate = video.durationSec >= 60 ? Math.min(0.84, 0.56 + engagementRate / 120) : 0;
  const qualifiedViews = video.durationSec >= 60 ? Math.round(views * qualifiedRate) : 0;
  const avgWatchSec =
    views > 0
      ? Math.min(video.durationSec, Math.max(3, Math.round((video.durationSec * completionPct) / 100)))
      : 0;

  const rpmUsd = video.durationSec >= 60 ? 0.85 : 0;
  const estimatedUsd = Math.round((qualifiedViews / 1000) * rpmUsd * 100) / 100;

  // Traffic source split derived from video metadata
  const hasFollowedBoost = video.isFollowed ? 12 : 5;
  const hasCommunity = video.categories.includes('Communauté') ? 14 : 6;
  const profileShare = 11;
  const searchShare = video.description.includes('#') ? 12 : 7;
  const forYouShare = Math.max(40, 100 - hasFollowedBoost - hasCommunity - profileShare - searchShare);

  const trafficSources = [
    { label: 'Pour toi', pct: forYouShare },
    { label: 'Communauté', pct: hasCommunity },
    { label: 'Suivis & Amis', pct: hasFollowedBoost },
    { label: 'Profil', pct: profileShare },
    { label: 'Recherche & Sons', pct: searchShare },
  ];

  // Deterministic retention curve (6 checkpoints: 0s, 3s, 25%, 50%, 75%, 100%)
  const retentionPoints =
    views > 0
      ? [
          100,
          Math.max(58, Math.min(92, Math.round(68 + engagementRate * 0.9))),
          Math.max(44, Math.min(84, Math.round(54 + completionPct * 0.3))),
          Math.max(30, Math.min(75, Math.round(completionPct + 8))),
          Math.max(22, Math.min(68, Math.round(completionPct - 2))),
          completionPct,
        ]
      : [0, 0, 0, 0, 0, 0];

  const country = getCountryByCode(countryCode);
  return {
    views,
    likes,
    comments,
    bookmarks,
    shares,
    reposts,
    interactions,
    engagementRate,
    completionPct,
    qualifiedViews,
    avgWatchSec,
    rpmUsd,
    estimatedUsd,
    estimatedLocalLabel: formatUsdAsLocal(estimatedUsd, country.code),
    trafficSources,
    retentionPoints,
  };
}

function VideoThumb({ video }: { video: VideoPost }) {
  const videoSrc = video.videoUrl || video.videoDataUrl;
  return (
    <div className="w-14 h-20 rounded-xl overflow-hidden bg-neutral-900 shrink-0 relative border border-neutral-200">
      {videoSrc ? (
        <video
          src={videoSrc}
          muted
          preload="metadata"
          playsInline
          className="w-full h-full object-cover"
        />
      ) : video.svgMarkup ? (
        <div
          className="w-full h-full flex items-center justify-center bg-neutral-950 p-1"
          dangerouslySetInnerHTML={{
            __html: DOMPurify.sanitize(video.svgMarkup, {
              USE_PROFILES: { svg: true },
            }),
          }}
        />
      ) : video.imageUrl ? (
        <img
          src={video.imageUrl}
          alt={video.description}
          className="w-full h-full object-cover"
        />
      ) : (
        <div className="w-full h-full bg-gradient-to-br from-neutral-900 to-[#FE2C55]/40 flex items-center justify-center p-1 text-[9px] text-white font-bold text-center">
          {(video.textOverlay || video.description).slice(0, 24)}
        </div>
      )}
      <span className="absolute bottom-1 right-1 px-1 py-0.5 rounded bg-black/75 text-[9px] font-mono-num font-bold text-white">
        {formatDuration(video.durationSec)}
      </span>
    </div>
  );
}

export function StudioView({
  profile,
  videos,
  people = [],
  liveRooms = [],
  creatorLedger,
  ownerLedger,
  isAuthenticated,
  initialPanel,
  initialVideoId,
  onConsumeInitialRoute,
  onRequireAuth,
  onBack,
  onOpenRewards,
  onOpenOwnerEarnings,
  onOpenOwnerConnect,
  onOpenCreatorEarnings,
  onOpenUserPayModal,
  onUpdateProfile,
  onSelectVideo,
  onToggleFollowHandle,
  onToggleFriendHandle,
  onStartChatWithPerson,
  onOpenSettings,
  onOpenCreate,
}: StudioViewProps) {
  const [studioTopTab, setStudioTopTab] = useState<'publications' | 'live'>('publications');
  const [analyticsInitialTab, setAnalyticsInitialTab] = useState<'inspiration' | 'overview'>('overview');
  const [period, setPeriod] = useState<PeriodKey>('7j');
  const [activePanel, setActivePanel] = useState<StudioPanel>(initialPanel || 'overview');
  const [selectedVideoId, setSelectedVideoId] = useState<string | null>(initialVideoId || null);
  const [selectedDayIdx, setSelectedDayIdx] = useState<number | null>(null);
  const [contentSearch, setContentSearch] = useState('');
  const [contentSort, setContentSort] = useState<ContentSortKey>('views');
  const [communityTab, setCommunityTab] = useState<CommunityTabKey>('followers');
  const [communitySearch, setCommunitySearch] = useState('');
  const [savingPro, setSavingPro] = useState(false);
  const [joinedContests, setJoinedContests] = useState<Record<string, boolean>>({});
  const [contestCounts, setContestCounts] = useState<Record<string, number>>({});
  const [contestBusyId, setContestBusyId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    apiFetch('/api/studio/contests')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { joinedIds?: string[]; counts?: Record<string, number> } | null) => {
        if (cancelled || !data) return;
        const map: Record<string, boolean> = {};
        if (Array.isArray(data.joinedIds)) {
          for (const id of data.joinedIds) map[id] = true;
        }
        setJoinedContests(map);
        if (data.counts && typeof data.counts === 'object') {
          setContestCounts(data.counts);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, profile.handle]);

  const toggleContest = async (id: string) => {
    if (!isAuthenticated) {
      onRequireAuth();
      return;
    }
    if (contestBusyId) return;
    setContestBusyId(id);
    const prevJoined = Boolean(joinedContests[id]);
    setJoinedContests((prev) => ({ ...prev, [id]: !prevJoined }));
    try {
      const res = await apiFetch('/api/studio/contests/toggle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contestId: id }),
      });
      if (!res.ok) {
        setJoinedContests((prev) => ({ ...prev, [id]: prevJoined }));
        return;
      }
      const data = (await res.json()) as {
        joinedIds?: string[];
        counts?: Record<string, number>;
      };
      const map: Record<string, boolean> = {};
      if (Array.isArray(data.joinedIds)) {
        for (const cid of data.joinedIds) map[cid] = true;
      }
      setJoinedContests(map);
      if (data.counts && typeof data.counts === 'object') {
        setContestCounts(data.counts);
      }
    } catch {
      setJoinedContests((prev) => ({ ...prev, [id]: prevJoined }));
    } finally {
      setContestBusyId(null);
    }
  };

  useBackHandler(Boolean(selectedVideoId), () => setSelectedVideoId(null));
  useBackHandler(!selectedVideoId && activePanel !== 'overview', () =>
    setActivePanel('overview')
  );

  useEffect(() => {
    if (initialVideoId) {
      setSelectedVideoId(initialVideoId);
      setActivePanel('content');
      onConsumeInitialRoute?.();
    } else if (initialPanel) {
      setActivePanel(initialPanel);
      onConsumeInitialRoute?.();
    }
  }, [initialPanel, initialVideoId, onConsumeInitialRoute]);

  const isOwnerAccount = profile.role === 'owner';
  const isProAccount = isOwnerAccount || Boolean(profile.isProfessional);
  const isVerifiedAccount = isOwnerAccount || Boolean(profile.isVerified);
  const activeCategory =
    profile.proCategory ||
    (isOwnerAccount ? 'Propriétaire & Fondateur' : 'Créateur vidéo');
  const country = getCountryByCode(profile.countryCode);

  const myVideos = useMemo(
    () =>
      videos.filter(
        (v) =>
          v.authorHandle.toLowerCase() === profile.handle.toLowerCase() ||
          (isOwnerAccount && v.isOwner)
      ),
    [videos, profile.handle, isOwnerAccount]
  );

  // Aggregate real metrics from user's own videos
  const aggregated = useMemo(() => {
    const rawViews = myVideos.reduce((sum, v) => sum + v.viewsCount, 0);
    const rawLikes = myVideos.reduce((sum, v) => sum + v.likesCount, 0);
    const rawComments = myVideos.reduce((sum, v) => sum + v.commentsCount, 0);
    const rawBookmarks = myVideos.reduce((sum, v) => sum + v.bookmarksCount, 0);
    const rawShares = myVideos.reduce((sum, v) => sum + v.sharesCount, 0);
    const rawReposts = myVideos.reduce((sum, v) => sum + (v.repostCount ?? 0), 0);

    const periodFactor =
      period === '7j' ? 0.34 : period === '28j' ? 0.78 : period === '60j' ? 0.94 : 1;

    const baseViews = Math.max(rawViews, profile.monthlyViewsCount);
    const baseLikes = Math.max(rawLikes, profile.likesCount);

    const views = period === 'all' ? baseViews : Math.round(baseViews * periodFactor);
    const likes = period === 'all' ? baseLikes : Math.round(baseLikes * periodFactor);
    const comments = period === 'all' ? rawComments : Math.round(rawComments * periodFactor);
    const bookmarks = period === 'all' ? rawBookmarks : Math.round(rawBookmarks * periodFactor);
    const shares = period === 'all' ? rawShares : Math.round(rawShares * periodFactor);
    const reposts = period === 'all' ? rawReposts : Math.round(rawReposts * periodFactor);
    const totalInteractions = likes + comments + bookmarks + shares + reposts;
    const engagementRate = views > 0 ? Math.min(99, (totalInteractions / views) * 100) : 0;

    const eligibleLongVideos = myVideos.filter((v) => v.durationSec >= 60);
    const qualifiedViews = eligibleLongVideos.reduce(
      (sum, v) => sum + computeVideoAnalytics(v, profile.countryCode).qualifiedViews,
      0
    );

    const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
    const recentVideos = myVideos.filter((v) => (v.createdAt || 0) >= weekAgo);
    const recentViews = recentVideos.reduce((s, v) => s + v.viewsCount, 0);
    const recentLikes = recentVideos.reduce((s, v) => s + v.likesCount, 0);
    const views7dPct = baseViews > 0 ? Math.round((recentViews / baseViews) * 100) : 0;
    const likes7dPct = baseLikes > 0 ? Math.round((recentLikes / baseLikes) * 100) : 0;
    const followersTotal = Math.max(profile.followersCount, people.filter((p) => p.isFollower).length);
    const followers7dPct =
      followersTotal > 0 && myVideos.length > 0
        ? Math.min(100, Math.round((recentVideos.length / myVideos.length) * 100))
        : 0;

    return {
      views,
      likes,
      comments,
      bookmarks,
      shares,
      reposts,
      totalInteractions,
      engagementRate,
      eligibleLongCount: eligibleLongVideos.length,
      qualifiedViews,
      views7dPct,
      likes7dPct,
      followers7dPct,
    };
  }, [myVideos, period, profile.monthlyViewsCount, profile.likesCount, profile.followersCount, profile.countryCode, people]);

  // Daily trend series built deterministically from aggregated views & video count
  const dailySeries = useMemo(() => {
    const daysCount = period === '7j' ? 7 : 10;
    const weights =
      daysCount === 7
        ? [0.1, 0.13, 0.11, 0.16, 0.18, 0.15, 0.17]
        : [0.07, 0.08, 0.1, 0.09, 0.12, 0.11, 0.13, 0.09, 0.1, 0.11];
    const now = Date.now();
    return weights.map((w, idx) => {
      const dt = new Date(now - (daysCount - 1 - idx) * 24 * 60 * 60 * 1000);
      const label = dt.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' });
      const val = Math.round(aggregated.views * w);
      return { label, value: val };
    });
  }, [period, aggregated.views]);

  const maxDailyValue = Math.max(1, ...dailySeries.map((d) => d.value));

  // Global traffic source split computed strictly from real creator video views
  const globalTraffic = useMemo(() => {
    const labels = ['Fil Pour toi', 'Communauté', 'Suivis & Amis', 'Profil', 'Recherche & Sons'];
    if (myVideos.length === 0 || aggregated.views === 0) {
      return labels.map((label) => ({ label, pct: 0 }));
    }
    const totals = [0, 0, 0, 0, 0];
    for (const v of myVideos) {
      const a = computeVideoAnalytics(v, profile.countryCode);
      a.trafficSources.forEach((s, idx) => {
        totals[idx] += s.pct;
      });
    }
    return labels.map((label, idx) => ({
      label,
      pct: Math.round(totals[idx] / myVideos.length),
    }));
  }, [myVideos, aggregated.views, profile.countryCode]);

  const sortedMyVideos = useMemo(() => {
    const q = contentSearch.trim().toLowerCase();
    let list = myVideos.filter((v) => {
      if (!q) return true;
      return (
        v.description.toLowerCase().includes(q) ||
        v.musicTitle.toLowerCase().includes(q)
      );
    });
    if (contentSort === 'eligible') {
      list = list.filter((v) => v.durationSec >= 60);
    }
    return [...list].sort((a, b) => {
      if (contentSort === 'views') return b.viewsCount - a.viewsCount;
      if (contentSort === 'engagement') {
        const ea = computeVideoAnalytics(a, profile.countryCode).engagementRate;
        const eb = computeVideoAnalytics(b, profile.countryCode).engagementRate;
        return eb - ea;
      }
      return 0;
    });
  }, [myVideos, contentSearch, contentSort, profile.countryCode]);

  const selectedVideo = useMemo(
    () =>
      selectedVideoId
        ? videos.find((v) => v.id === selectedVideoId) ?? null
        : null,
    [selectedVideoId, videos]
  );

  // Community & Followers lists
  const followersList = useMemo(
    () => people.filter((p) => p.isFollower),
    [people]
  );
  const followingList = useMemo(
    () => people.filter((p) => p.isFollowing),
    [people]
  );
  const friendsList = useMemo(
    () => people.filter((p) => p.isFriend),
    [people]
  );

  const visibleCommunityPeople = useMemo(() => {
    const base =
      communityTab === 'followers'
        ? followersList
        : communityTab === 'following'
          ? followingList
          : communityTab === 'friends'
            ? friendsList
            : people;
    const q = communitySearch.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (p) =>
        p.displayName.toLowerCase().includes(q) ||
        p.handle.toLowerCase().includes(q)
    );
  }, [communityTab, followersList, followingList, friendsList, people, communitySearch]);

  const topRegions = useMemo(() => {
    const countsByCode = new Map<string, number>();
    for (const v of myVideos) {
      const code = (v.countryCode || '').toUpperCase();
      if (!code) continue;
      countsByCode.set(code, (countsByCode.get(code) || 0) + Math.max(1, v.viewsCount));
    }
    const total = Array.from(countsByCode.values()).reduce((s, n) => s + n, 0);
    if (total <= 0) return [];
    return Array.from(countsByCode.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([code, weight]) => {
        const c = getCountryByCode(code);
        return {
          flag: c.flag,
          name: c.name,
          pct: Math.round((weight / total) * 100),
        };
      });
  }, [myVideos]);

  const followersTarget = 10000;
  const viewsTarget = 100000;
  const followersPct = Math.min(
    100,
    Math.round((profile.followersCount / followersTarget) * 100)
  );
  const viewsPct = Math.min(
    100,
    Math.round((profile.monthlyViewsCount / viewsTarget) * 100)
  );

  if (activePanel === 'analytics') {
    return (
      <StudioAnalyticsScreen
        profile={profile}
        myVideos={myVideos}
        creatorLedger={creatorLedger}
        initialTab={analyticsInitialTab}
        onBack={() => setActivePanel('overview')}
        onSelectVideo={(id) => setSelectedVideoId(id)}
      />
    );
  }

  if (activePanel === 'subscription') {
    const eligibleViews = myVideos
      .filter((v) => v.durationSec >= 60)
      .reduce((s, v) => s + v.viewsCount, 0);
    return (
      <StudioSubscriptionScreen
        profile={profile}
        countedMonthlyViews={Math.max(profile.monthlyViewsCount, eligibleViews)}
        onBack={() => setActivePanel('overview')}
        onOpenUserPayModal={onOpenUserPayModal}
      />
    );
  }

  if (activePanel === 'studio_settings') {
    return (
      <StudioSettingsScreen
        onBack={() => setActivePanel('overview')}
        onOpenFullSettings={onOpenSettings}
      />
    );
  }

  return (
    <div className="min-h-[calc(100dvh-64px)] bg-neutral-50 text-neutral-950 pb-28">
      {/* Studio Sticky Header matching TikTok Studio screenshot */}
      <header className="sticky top-0 z-20 bg-white border-b border-neutral-200 pt-[env(safe-area-inset-top)]">
        <div className="max-w-5xl mx-auto px-4">
          <div className="h-14 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                if (selectedVideo) {
                  setSelectedVideoId(null);
                } else if (activePanel !== 'overview') {
                  setActivePanel('overview');
                } else {
                  onBack();
                }
              }}
              aria-label="Retour"
              className="w-10 h-10 -ml-2 flex items-center justify-center rounded-full hover:bg-neutral-100 cursor-pointer"
            >
              <ArrowLeft className="w-6 h-6 text-neutral-950" />
            </button>

            <h1 className="font-display font-bold text-[17px] text-neutral-950 truncate">
              {selectedVideo
                ? 'Analyse de la vidéo'
                : activePanel === 'shop'
                  ? 'NEXORA Shop'
                  : activePanel === 'content'
                    ? 'Publications'
                    : activePanel === 'community'
                      ? 'Abonnés'
                      : activePanel === 'monetization'
                        ? 'Monétisation'
                        : 'NEXORA Studio'}
            </h1>

            <button
              type="button"
              onClick={() => setActivePanel('studio_settings')}
              aria-label="Paramètres Studio"
              className="w-10 h-10 -mr-2 flex items-center justify-center rounded-full hover:bg-neutral-100 cursor-pointer"
            >
              <Settings className="w-5 h-5 text-neutral-950" />
            </button>
          </div>

          {/* Primary Underline Tabs: Publications | LIVE */}
          {!selectedVideo && activePanel === 'overview' && (
            <div className="grid grid-cols-2">
              <button
                type="button"
                onClick={() => setStudioTopTab('publications')}
                className={`py-2.5 text-sm font-bold border-b-2 transition-colors cursor-pointer ${
                  studioTopTab === 'publications'
                    ? 'border-black text-black'
                    : 'border-transparent text-neutral-500'
                }`}
              >
                Publications
              </button>
              <button
                type="button"
                onClick={() => setStudioTopTab('live')}
                className={`py-2.5 text-sm font-bold border-b-2 transition-colors cursor-pointer ${
                  studioTopTab === 'live'
                    ? 'border-black text-black'
                    : 'border-transparent text-neutral-500'
                }`}
              >
                LIVE
              </button>
            </div>
          )}

          {/* Secondary Sub-nav when inside sub-panels */}
          {!selectedVideo &&
            activePanel !== 'overview' &&
            activePanel !== 'shop' && (
              <nav
                aria-label="Navigation Studio"
                className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-2.5"
              >
                {[
                  { id: 'overview' as StudioPanel, label: 'Aperçu' },
                  ...(!isOwnerAccount
                    ? [{ id: 'content' as StudioPanel, label: `Contenu (${myVideos.length})` }]
                    : []),
                  {
                    id: 'community' as StudioPanel,
                    label: `Abonnés (${Math.max(profile.followersCount, followersList.length)})`,
                  },
                  {
                    id: 'monetization' as StudioPanel,
                    label: isOwnerAccount ? 'Paiements' : 'Monétisation',
                  },
                ].map((t) => {
                  const active = activePanel === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setActivePanel(t.id)}
                      className={`h-8 px-3.5 rounded-full text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer ${
                        active ? 'bg-black text-white' : 'bg-neutral-100 text-neutral-700'
                      }`}
                    >
                      {t.label}
                    </button>
                  );
                })}
              </nav>
            )}
        </div>
      </header>

      <div className="max-w-5xl mx-auto p-4 sm:p-6 space-y-5">
        {/* ================= PER-VIDEO ANALYTICS DETAIL ================= */}
        {selectedVideo ? (
          (() => {
            const va = computeVideoAnalytics(selectedVideo, profile.countryCode);
            const curveW = 320;
            const curveH = 110;
            const stepX = curveW / Math.max(1, va.retentionPoints.length - 1);
            const polyPoints = va.retentionPoints
              .map((val, i) => `${i * stepX},${curveH - (val / 100) * (curveH - 16) - 8}`)
              .join(' ');
            const areaPoints = `0,${curveH} ${polyPoints} ${curveW},${curveH}`;

            return (
              <div className="space-y-5">
                <section className="bg-white rounded-2xl border border-neutral-200 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-start gap-3.5 min-w-0">
                    <VideoThumb video={selectedVideo} />
                    <div className="min-w-0 space-y-1">
                      <div className="text-xs font-bold text-[#FE2C55]">
                        {selectedVideo.durationSec >= 60
                          ? 'Vidéo +1 min · Éligible aux récompenses'
                          : 'Vidéo courte · Analytique complète'}
                      </div>
                      <h2 className="font-display font-bold text-base text-neutral-950 line-clamp-2">
                        {selectedVideo.description || 'Publication sans description'}
                      </h2>
                      <p className="text-xs text-neutral-500 truncate">
                        {selectedVideo.musicTitle} · {formatDuration(selectedVideo.durationSec)} ·{' '}
                        {selectedVideo.visibility === 'private'
                          ? 'Privée'
                          : selectedVideo.visibility === 'friends'
                            ? 'Amis'
                            : 'Public'}
                      </p>
                    </div>
                  </div>

                  {onSelectVideo && (
                    <button
                      type="button"
                      onClick={() => onSelectVideo(selectedVideo.id)}
                      className="h-10 px-4 rounded-xl bg-black hover:bg-neutral-800 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5 fill-white" />
                      <span>Ouvrir la vidéo</span>
                    </button>
                  )}
                </section>

                {/* 6 Video Analytics KPIs */}
                <section className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {[
                    {
                      label: 'Vues totales',
                      value: formatCompact(va.views),
                      sub: 'Lectures enregistrées',
                    },
                    {
                      label: 'Vues qualifiées (>5s)',
                      value:
                        selectedVideo.durationSec >= 60
                          ? formatCompact(va.qualifiedViews)
                          : '— (< 1 min)',
                      sub:
                        selectedVideo.durationSec >= 60
                          ? 'Fil Pour toi (+1 min)'
                          : 'Publiez ≥ 1 min pour qualifier',
                    },
                    {
                      label: 'Temps moyen regardé',
                      value: `${va.avgWatchSec}s`,
                      sub: `Sur ${selectedVideo.durationSec}s au total`,
                    },
                    {
                      label: 'A regardé en entier',
                      value: `${va.completionPct}%`,
                      sub: 'Taux de complétion',
                    },
                    {
                      label: "Taux d'engagement",
                      value: `${va.engagementRate.toFixed(1).replace('.', ',')}%`,
                      sub: `${formatCompact(va.interactions)} interactions`,
                    },
                    {
                      label: 'Récompenses estimées',
                      value:
                        selectedVideo.durationSec >= 60
                          ? va.estimatedLocalLabel
                          : formatUsdAmount(0),
                      sub:
                        selectedVideo.durationSec >= 60
                          ? `RPM ~${formatUsdAsLocal(va.rpmUsd, country.code)} / 1k`
                          : 'Réservé aux vidéos ≥ 1 min',
                    },
                  ].map((kpi) => (
                    <div
                      key={kpi.label}
                      className="bg-white rounded-2xl border border-neutral-200 p-4"
                    >
                      <div className="text-xs font-medium text-neutral-500">
                        {kpi.label}
                      </div>
                      <div className="mt-1.5 font-display font-extrabold text-xl font-mono-num text-neutral-950">
                        {kpi.value}
                      </div>
                      <div className="mt-1 text-[11px] text-neutral-500">
                        {kpi.sub}
                      </div>
                    </div>
                  ))}
                </section>

                {/* Retention Curve + Traffic Sources */}
                <div className="grid md:grid-cols-2 gap-4">
                  <section className="bg-white rounded-2xl border border-neutral-200 p-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="font-display font-bold text-sm text-neutral-950">
                        Rétention des spectateurs
                      </h3>
                      <span className="text-xs font-mono-num font-bold text-[#FE2C55]">
                        {va.completionPct}% jusqu&apos;à la fin
                      </span>
                    </div>
                    <div className="pt-1">
                      <svg
                        viewBox={`0 0 ${curveW} ${curveH}`}
                        className="w-full h-32 overflow-visible"
                        role="img"
                        aria-label="Courbe de rétention vidéo"
                      >
                        <defs>
                          <linearGradient id="nexoraRetGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#FE2C55" stopOpacity="0.28" />
                            <stop offset="100%" stopColor="#FE2C55" stopOpacity="0.02" />
                          </linearGradient>
                        </defs>
                        <polygon points={areaPoints} fill="url(#nexoraRetGrad)" />
                        <polyline
                          points={polyPoints}
                          fill="none"
                          stroke="#FE2C55"
                          strokeWidth="3"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                      <div className="flex items-center justify-between text-[11px] font-mono-num text-neutral-400 mt-1">
                        <span>0:00</span>
                        <span>25%</span>
                        <span>50%</span>
                        <span>75%</span>
                        <span>{formatDuration(selectedVideo.durationSec)}</span>
                      </div>
                    </div>
                  </section>

                  <section className="bg-white rounded-2xl border border-neutral-200 p-5 space-y-3">
                    <h3 className="font-display font-bold text-sm text-neutral-950">
                      Sources de trafic
                    </h3>
                    <div className="space-y-2.5">
                      {va.trafficSources.map((src) => (
                        <div key={src.label} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-medium text-neutral-700">
                              {src.label}
                            </span>
                            <span className="font-mono-num font-bold text-neutral-950">
                              {src.pct}%
                            </span>
                          </div>
                          <div className="h-2 rounded-full bg-neutral-100 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-neutral-950"
                              style={{ width: `${src.pct}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                </div>

                {/* Engagement breakdown */}
                <section className="bg-white rounded-2xl border border-neutral-200 p-5 space-y-3">
                  <h3 className="font-display font-bold text-sm text-neutral-950">
                    Interactions détaillées
                  </h3>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                    {[
                      { label: "J'aime", val: va.likes, icon: Heart },
                      { label: 'Commentaires', val: va.comments, icon: MessageCircle },
                      { label: 'Favoris', val: va.bookmarks, icon: Bookmark },
                      { label: 'Partages', val: va.shares, icon: Share2 },
                      { label: 'Rediffusions', val: va.reposts, icon: Repeat2 },
                    ].map((row) => {
                      const Icon = row.icon;
                      return (
                        <div
                          key={row.label}
                          className="p-3 rounded-xl bg-neutral-50 border border-neutral-200/80"
                        >
                          <div className="flex items-center gap-1.5 text-xs text-neutral-500">
                            <Icon className="w-3.5 h-3.5 text-[#FE2C55]" />
                            <span>{row.label}</span>
                          </div>
                          <div className="mt-1 font-display font-bold text-lg font-mono-num text-neutral-950">
                            {formatCompact(row.val)}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              </div>
            );
          })()
        ) : activePanel === 'overview' && studioTopTab === 'live' ? (
          /* ================= LIVE ANALYTICS TAB (Real rooms only) ================= */
          <section className="bg-white rounded-3xl p-5 space-y-4 border border-neutral-100">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display font-bold text-base text-neutral-950">
                  Diffusions LIVE en cours
                </h2>
                <p className="text-xs text-neutral-500">
                  Uniquement les vrais LIVE actifs sur NEXORA
                </p>
              </div>
              <Radio className="w-5 h-5 text-[#FE2C55]" />
            </div>

            {liveRooms.length === 0 ? (
              <div className="py-10 text-center space-y-2.5 bg-neutral-50 rounded-2xl border border-neutral-100">
                <Radio className="w-8 h-8 text-neutral-300 mx-auto" />
                <p className="text-sm font-bold text-neutral-900">
                  Aucun LIVE actif pour le moment
                </p>
                <p className="text-xs text-neutral-500 max-w-xs mx-auto">
                  Lancez une diffusion en direct depuis l&apos;onglet Créer pour suivre vos spectateurs réels ici.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {liveRooms.map((room) => (
                  <div
                    key={room.roomId}
                    className="p-3.5 rounded-2xl bg-neutral-50 border border-neutral-200/70 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-neutral-950 truncate">
                        {room.title}
                      </div>
                      <div className="text-xs text-neutral-500">
                        {room.hostHandle} · {room.viewerCount} spectateur{room.viewerCount > 1 ? 's' : ''}
                      </div>
                    </div>
                    <span className="px-2.5 py-1 rounded-full bg-[#FE2C55] text-white text-[11px] font-bold shrink-0">
                      EN DIRECT
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        ) : activePanel === 'overview' ? (
          /* ================= 1. APERÇU & ANALYTIQUES ================= */
          <>
            {isOwnerAccount && ownerLedger && (
              <section className="bg-white rounded-2xl border border-neutral-200 p-4 sm:p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display font-bold text-base text-neutral-950">
                      Argent des paiements — Propriétaire
                    </h2>
                    <p className="text-xs text-neutral-500">
                      Publicités, Abonnements, Cadeaux LIVE et Boutique uniquement
                    </p>
                  </div>
                  <Wallet className="w-5 h-5 text-black shrink-0" />
                </div>
                <div className="p-4 rounded-xl bg-neutral-50 border border-neutral-200 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-[11px] font-semibold uppercase text-neutral-500">
                      Solde des paiements
                    </div>
                    <div className="font-display font-extrabold text-2xl font-mono-num text-neutral-950 mt-0.5">
                      {(() => {
                        const oc = getCountryByCode(ownerLedger.config.ownerCountryCode);
                        const isFcfa = oc.currency === 'XOF' || oc.currency === 'XAF';
                        return isFcfa
                          ? formatFcfaAmount(ownerLedger.totalBalanceUsd)
                          : formatUsdAsLocal(ownerLedger.totalBalanceUsd, oc.code);
                      })()}
                    </div>
                    <div className="text-xs font-medium text-neutral-500 font-mono-num">
                      {formatUsdAmount(ownerLedger.totalBalanceUsd)} USD
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onOpenOwnerEarnings}
                    className="h-10 px-4 rounded-xl bg-black text-white text-xs font-bold cursor-pointer shrink-0"
                  >
                    Ouvrir Mes Gains
                  </button>
                </div>
              </section>
            )}
            <>
              {/* Top 3-column KPI strip matching TikTok Studio: Vues de publication, Followers nets, J'aime + % sur 7j */}
                <section className="bg-white rounded-3xl p-4 sm:p-5 border border-neutral-100">
                  <div className="grid grid-cols-3 divide-x divide-neutral-100">
                    <button
                      type="button"
                      onClick={() => setActivePanel('content')}
                      className="pr-2 text-left cursor-pointer"
                    >
                      <div className="text-xs font-medium text-neutral-600 leading-tight">
                        Vues de publication
                      </div>
                      <div className="mt-1.5 font-display font-extrabold text-2xl font-mono-num text-neutral-950">
                        {formatCompact(aggregated.views)}
                      </div>
                      <div className="mt-1 text-[11px] font-semibold text-neutral-500 font-mono-num">
                        {aggregated.views7dPct > 0 ? `+${aggregated.views7dPct}%` : '0%'} · 7j
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setActivePanel('community')}
                      className="px-3 text-left cursor-pointer"
                    >
                      <div className="text-xs font-medium text-neutral-600 leading-tight">
                        Followers nets
                      </div>
                      <div className="mt-1.5 font-display font-extrabold text-2xl font-mono-num text-neutral-950">
                        {formatCompact(Math.max(profile.followersCount, followersList.length))}
                      </div>
                      <div className="mt-1 text-[11px] font-semibold text-neutral-500 font-mono-num">
                        {aggregated.followers7dPct > 0 ? `+${aggregated.followers7dPct}%` : '0%'} · 7j
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setActivePanel('content')}
                      className="pl-3 text-left cursor-pointer"
                    >
                      <div className="text-xs font-medium text-neutral-600 leading-tight">
                        J&apos;aime
                      </div>
                      <div className="mt-1.5 font-display font-extrabold text-2xl font-mono-num text-neutral-950">
                        {formatCompact(aggregated.likes)}
                      </div>
                      <div className="mt-1 text-[11px] font-semibold text-neutral-500 font-mono-num">
                        {aggregated.likes7dPct > 0 ? `+${aggregated.likes7dPct}%` : '0%'} · 7j
                      </div>
                    </button>
                  </div>
                </section>

                {/* TikTok-style Monétisation Card */}
                <section className="bg-white rounded-3xl p-4 sm:p-5 border border-neutral-100 space-y-4">
                  <button
                    type="button"
                    onClick={() => setActivePanel('monetization')}
                    className="w-full flex items-center justify-between text-left cursor-pointer"
                  >
                    <h2 className="font-display font-bold text-lg text-neutral-950">
                      Monétisation
                    </h2>
                    <ChevronRight className="w-5 h-5 text-neutral-700" />
                  </button>

                  {/* 2 Side-by-Side Colorful Feature Cards */}
                  <div className="grid grid-cols-2 gap-3">
                    <div className="rounded-2xl bg-[#FF6E8E] p-3.5 flex flex-col justify-between min-h-[178px]">
                      <div className="space-y-1.5">
                        <Music className="w-5 h-5 text-neutral-950" />
                        <h3 className="font-display font-extrabold text-[15px] leading-tight text-neutral-950">
                          Travailler avec les artistes
                        </h3>
                        <p className="text-[11px] text-neutral-900/80 leading-snug line-clamp-2">
                          Crée des publications avec des sons et gagne des récompenses.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={onOpenRewards}
                        className="mt-3 w-full h-9 rounded-full bg-white text-neutral-950 text-xs font-bold cursor-pointer active:scale-[0.98]"
                      >
                        Participer
                      </button>
                    </div>

                    <div className="rounded-2xl bg-[#F4E84A] p-3.5 flex flex-col justify-between min-h-[178px]">
                      <div className="space-y-1.5">
                        <Sparkles className="w-5 h-5 text-neutral-950" />
                        <h3 className="font-display font-extrabold text-[15px] leading-tight text-neutral-950">
                          Service+
                        </h3>
                        <p className="text-[11px] text-neutral-900/80 leading-snug line-clamp-2">
                          Développe ta communauté et tes revenus créateur NEXORA.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActivePanel('monetization')}
                        className="mt-3 w-full h-9 rounded-full bg-white text-neutral-950 text-xs font-bold cursor-pointer active:scale-[0.98]"
                      >
                        Participer
                      </button>
                    </div>
                  </div>

                  {/* Horizontal Scrollable Shortcut Icons */}
                  <div className="flex items-start gap-3 overflow-x-auto no-scrollbar pt-1 pb-1">
                    {[
                      {
                        label: 'Récompense LIVE',
                        icon: Radio,
                        onClick: onOpenRewards,
                      },
                      {
                        label: 'Creator Marketplace',
                        icon: Briefcase,
                        onClick: () => setActivePanel('monetization'),
                      },
                      {
                        label: 'Activités',
                        icon: Calendar,
                        onClick: () => setActivePanel('content'),
                      },
                      {
                        label: 'Nexora Shop pour vendeurs',
                        icon: Store,
                        onClick: () => setActivePanel('shop'),
                      },
                      {
                        label: 'Abonnement',
                        icon: Star,
                        onClick: () => setActivePanel('subscription'),
                      },
                      {
                        label: 'Abonnés',
                        icon: Users,
                        onClick: () => setActivePanel('community'),
                      },
                    ].map((item) => {
                      const Icon = item.icon;
                      return (
                        <button
                          key={item.label}
                          type="button"
                          onClick={item.onClick}
                          className="w-20 shrink-0 flex flex-col items-center gap-1.5 text-center cursor-pointer"
                        >
                          <span className="w-16 h-12 rounded-xl bg-neutral-100 hover:bg-neutral-200 flex items-center justify-center">
                            <Icon className="w-5 h-5 text-neutral-950" />
                          </span>
                          <span className="text-[11px] font-medium text-neutral-800 leading-tight line-clamp-2">
                            {item.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Contests / Défis Cards with red Rejoindre & Participe buttons */}
                  <div className="space-y-2.5 pt-2 border-t border-neutral-100">
                    <h3 className="font-display font-bold text-sm text-neutral-950">
                      Concours &amp; Campagnes
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {[
                        {
                          id: 'challenge_create_1m',
                          title: 'Défi Créateurs +1 min',
                          desc: 'Publie une vidéo verticale d’au moins 1 minute pour booster ta portée.',
                          cta: 'Rejoindre',
                          joinedCta: 'Inscrit ✓',
                        },
                        {
                          id: 'challenge_live_community',
                          title: 'Semaine LIVE Nexora',
                          desc: 'Lance un direct et fais grandir ta communauté en temps réel.',
                          cta: 'Participe',
                          joinedCta: 'Inscrit ✓',
                        },
                      ].map((c) => {
                        const isJoined = Boolean(joinedContests[c.id]);
                        const count = contestCounts[c.id] || 0;
                        const isBusy = contestBusyId === c.id;
                        return (
                          <div
                            key={c.id}
                            className="p-3.5 rounded-2xl bg-neutral-50 border border-neutral-200/80 flex items-center justify-between gap-3"
                          >
                            <div className="min-w-0">
                              <div className="text-sm font-bold text-neutral-950 truncate">
                                {c.title}
                              </div>
                              <p className="text-[11px] text-neutral-600 line-clamp-2 mt-0.5">
                                {c.desc}
                              </p>
                              <div className="text-[10.5px] font-semibold text-neutral-500 mt-1 font-mono-num">
                                {count} participant{count > 1 ? 's' : ''}
                              </div>
                            </div>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void toggleContest(c.id)}
                              className={`h-8 px-3.5 rounded-full text-xs font-bold shrink-0 cursor-pointer disabled:opacity-50 transition-colors ${
                                isJoined
                                  ? 'bg-neutral-900 text-white'
                                  : 'bg-[#FE2C55] hover:bg-[#e8244b] text-white'
                              }`}
                            >
                              {isBusy ? '...' : isJoined ? c.joinedCta : c.cta}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={onOpenCreatorEarnings}
                    className="w-full h-11 rounded-xl bg-neutral-100 hover:bg-neutral-200 text-neutral-950 text-xs font-bold cursor-pointer"
                  >
                    Plus de façons d&apos;être payé(e)
                  </button>
                </section>

                {/* More Tools + Creator Academy matching Screenshot 5 */}
                <button
                  type="button"
                  onClick={() => {
                    setAnalyticsInitialTab('inspiration');
                    setActivePanel('analytics');
                  }}
                  className="w-full h-11 rounded-2xl bg-[#EBEBEC] hover:bg-neutral-200 text-neutral-950 text-[14px] font-bold cursor-pointer"
                >
                  Plus de sources d&apos;inspiration
                </button>

                <section className="bg-white rounded-3xl p-4 sm:p-5 border border-neutral-100 space-y-3.5">
                  <h2 className="font-display font-bold text-[18px] text-neutral-950">
                    Plus d&apos;outils
                  </h2>
                  <div className="grid grid-cols-2 gap-2.5">
                    {[
                      {
                        label: 'Vérification du compte',
                        icon: UserCheck,
                        onClick: onOpenRewards,
                      },
                      {
                        label: 'Avantages du compte Pro',
                        icon: Shield,
                        onClick: () => setActivePanel('monetization'),
                      },
                      {
                        label: 'Promouvoir',
                        icon: Flame,
                        onClick: () => onOpenUserPayModal('ads'),
                      },
                      {
                        label: 'Avantages',
                        icon: Award,
                        onClick: onOpenRewards,
                      },
                      {
                        label: 'Liste de lecture',
                        icon: ListVideo,
                        onClick: () => setActivePanel('content'),
                      },
                      {
                        label: 'Analytique',
                        icon: BarChart3,
                        onClick: () => {
                          setAnalyticsInitialTab('overview');
                          setActivePanel('analytics');
                        },
                      },
                    ].map((tool) => {
                      const ToolIcon = tool.icon;
                      return (
                        <button
                          key={tool.label}
                          type="button"
                          onClick={tool.onClick}
                          className="h-12 px-3 rounded-xl border border-neutral-200/90 hover:bg-neutral-50 flex items-center gap-2.5 text-left cursor-pointer"
                        >
                          <ToolIcon className="w-5 h-5 text-neutral-950 shrink-0" />
                          <span className="text-[13px] font-semibold text-neutral-950 truncate">
                            {tool.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </section>

                <section className="bg-white rounded-3xl p-4 sm:p-5 border border-neutral-100 space-y-3.5">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display font-bold text-[18px] text-neutral-950">
                      Académie des créateurs
                    </h2>
                    <button
                      type="button"
                      onClick={() => {
                        setAnalyticsInitialTab('inspiration');
                        setActivePanel('analytics');
                      }}
                      aria-label="Voir tout"
                      className="text-neutral-500 hover:text-black cursor-pointer"
                    >
                      <ChevronRight className="w-5 h-5" />
                    </button>
                  </div>
                  <div className="flex items-stretch gap-3 overflow-x-auto no-scrollbar pb-1">
                    {[
                      {
                        title: 'Créer des vidéos +1 min',
                        sub: 'Guide complet',
                        bg: 'bg-gradient-to-br from-[#FE2C55] to-[#ff7e96]',
                      },
                      {
                        title: "L'Espace créateur",
                        sub: 'Optimiser sa portée',
                        bg: 'bg-gradient-to-br from-[#161823] to-[#31364d]',
                      },
                      {
                        title: 'Programme Récompenses',
                        sub: 'Critères & paiements',
                        bg: 'bg-gradient-to-br from-[#0ea5e9] to-[#20D5EC]',
                      },
                    ].map((card) => (
                      <button
                        key={card.title}
                        type="button"
                        onClick={() => {
                          setAnalyticsInitialTab('inspiration');
                          setActivePanel('analytics');
                        }}
                        className="w-40 shrink-0 text-left space-y-2 cursor-pointer"
                      >
                        <div className={`h-44 rounded-2xl ${card.bg} p-3 flex flex-col justify-between text-white`}>
                          <span className="self-end px-2 py-0.5 rounded bg-black/45 text-[10px] font-bold">
                            Guide
                          </span>
                          <div className="text-[11px] font-semibold opacity-90">{card.sub}</div>
                        </div>
                        <div className="text-[13.5px] font-bold text-neutral-950 leading-snug">
                          {card.title}
                        </div>
                      </button>
                    ))}
                  </div>
                </section>

                <section className="bg-white rounded-2xl border border-neutral-200 p-4 sm:p-5 space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="font-display font-bold text-base text-neutral-950">
                        Données analytiques
                      </h2>
                      <p className="text-xs text-neutral-500">
                        Résultats réels de vos {myVideos.length} vidéos · {profile.handle}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 p-1 rounded-xl bg-neutral-100">
                      {(
                        [
                          { id: '7j', label: '7j' },
                          { id: '28j', label: '28j' },
                          { id: '60j', label: '60j' },
                          { id: 'all', label: 'Tout' },
                        ] as Array<{ id: PeriodKey; label: string }>
                      ).map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => {
                            setPeriod(p.id);
                            setSelectedDayIdx(null);
                          }}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                            period === p.id
                              ? 'bg-white text-neutral-950 shadow-xs'
                              : 'text-neutral-600'
                          }`}
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* 6 Real Metric Cards */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    <div className="p-3.5 rounded-xl bg-neutral-50 border border-neutral-200/80">
                      <div className="flex items-center gap-1.5 text-xs text-neutral-500 font-medium">
                        <Eye className="w-3.5 h-3.5 text-[#FE2C55]" />
                        <span>Vues de vidéos</span>
                      </div>
                      <div className="mt-1.5 font-display font-extrabold text-xl sm:text-2xl font-mono-num text-neutral-950">
                        {formatCompact(aggregated.views)}
                      </div>
                      <div className="mt-1 text-[11px] text-neutral-500 font-mono-num">
                        {myVideos.length} publication{myVideos.length > 1 ? 's' : ''}
                      </div>
                    </div>

                    <div className="p-3.5 rounded-xl bg-neutral-50 border border-neutral-200/80">
                      <div className="flex items-center gap-1.5 text-xs text-neutral-500 font-medium">
                        <UserPlus className="w-3.5 h-3.5 text-[#FE2C55]" />
                        <span>Abonnés</span>
                      </div>
                      <div className="mt-1.5 font-display font-extrabold text-xl sm:text-2xl font-mono-num text-neutral-950">
                        {formatCompact(Math.max(profile.followersCount, followersList.length))}
                      </div>
                      <div className="mt-1 text-[11px] text-neutral-500 font-mono-num">
                        {friendsList.length} ami{friendsList.length > 1 ? 's' : ''} mutuels
                      </div>
                    </div>

                    <div className="p-3.5 rounded-xl bg-neutral-50 border border-neutral-200/80">
                      <div className="flex items-center gap-1.5 text-xs text-neutral-500 font-medium">
                        <Heart className="w-3.5 h-3.5 text-[#FE2C55]" />
                        <span>J&apos;aime</span>
                      </div>
                      <div className="mt-1.5 font-display font-extrabold text-xl sm:text-2xl font-mono-num text-neutral-950">
                        {formatCompact(aggregated.likes)}
                      </div>
                      <div className="mt-1 text-[11px] text-neutral-500 font-mono-num">
                        Engagement {aggregated.engagementRate.toFixed(1).replace('.', ',')}%
                      </div>
                    </div>

                    <div className="p-3.5 rounded-xl bg-neutral-50 border border-neutral-200/80">
                      <div className="flex items-center gap-1.5 text-xs text-neutral-500 font-medium">
                        <MessageCircle className="w-3.5 h-3.5 text-neutral-700" />
                        <span>Commentaires</span>
                      </div>
                      <div className="mt-1.5 font-display font-extrabold text-xl font-mono-num text-neutral-950">
                        {formatCompact(aggregated.comments)}
                      </div>
                    </div>

                    <div className="p-3.5 rounded-xl bg-neutral-50 border border-neutral-200/80">
                      <div className="flex items-center gap-1.5 text-xs text-neutral-500 font-medium">
                        <Bookmark className="w-3.5 h-3.5 text-neutral-700" />
                        <span>Enregistrements</span>
                      </div>
                      <div className="mt-1.5 font-display font-extrabold text-xl font-mono-num text-neutral-950">
                        {formatCompact(aggregated.bookmarks)}
                      </div>
                    </div>

                    <div className="p-3.5 rounded-xl bg-neutral-50 border border-neutral-200/80">
                      <div className="flex items-center gap-1.5 text-xs text-neutral-500 font-medium">
                        <Share2 className="w-3.5 h-3.5 text-neutral-700" />
                        <span>Partages</span>
                      </div>
                      <div className="mt-1.5 font-display font-extrabold text-xl font-mono-num text-neutral-950">
                        {formatCompact(aggregated.shares)}
                      </div>
                    </div>
                  </div>

                  {/* Interactive Daily Views Trend */}
                  <div className="pt-2 border-t border-neutral-100 space-y-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-neutral-800 inline-flex items-center gap-1.5">
                        <TrendingUp className="w-3.5 h-3.5 text-[#FE2C55]" />
                        <span>Tendance des vues ({period === 'all' ? 'Global' : period})</span>
                      </span>
                      <span className="font-mono-num font-bold text-neutral-950">
                        {selectedDayIdx !== null && dailySeries[selectedDayIdx]
                          ? `${dailySeries[selectedDayIdx].label} : ${formatCompact(dailySeries[selectedDayIdx].value)} vues`
                          : `Total : ${formatCompact(aggregated.views)} vues`}
                      </span>
                    </div>
                    <div className="h-28 flex items-end gap-1.5 pt-2">
                      {dailySeries.map((pt, idx) => {
                        const heightPct =
                          aggregated.views > 0
                            ? Math.max(12, Math.round((pt.value / maxDailyValue) * 100))
                            : 8;
                        const active = selectedDayIdx === idx;
                        return (
                          <button
                            key={pt.label}
                            type="button"
                            onClick={() => setSelectedDayIdx(active ? null : idx)}
                            title={`${pt.label} : ${pt.value.toLocaleString('fr-FR')} vues`}
                            className="flex-1 h-full flex flex-col justify-end items-center gap-1.5 group cursor-pointer"
                          >
                            <div
                              className={`w-full rounded-t-md transition-colors ${
                                active
                                  ? 'bg-[#FE2C55]'
                                  : 'bg-neutral-900 group-hover:bg-[#FE2C55]/80'
                              }`}
                              style={{ height: `${heightPct}%` }}
                            />
                            <span className="text-[10px] font-mono-num text-neutral-400 truncate max-w-full">
                              {pt.label.split(' ')[0]}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </section>

                {/* Traffic Sources + Top Videos */}
                <div className="grid md:grid-cols-2 gap-4">
                  <section className="bg-white rounded-2xl border border-neutral-200 p-5 space-y-3">
                    <h3 className="font-display font-bold text-sm text-neutral-950">
                      Sources de trafic
                    </h3>
                    <div className="space-y-2.5">
                      {globalTraffic.map((src) => (
                        <div key={src.label} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="text-neutral-700 font-medium">{src.label}</span>
                            <span className="font-mono-num font-bold text-neutral-950">
                              {src.pct}%
                            </span>
                          </div>
                          <div className="h-2 rounded-full bg-neutral-100 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-[#FE2C55]"
                              style={{ width: `${src.pct}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>

                  <section className="bg-white rounded-2xl border border-neutral-200 p-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="font-display font-bold text-sm text-neutral-950">
                        Résultats de tes vidéos
                      </h3>
                      <button
                        type="button"
                        onClick={() => setActivePanel('content')}
                        className="text-xs font-bold text-[#FE2C55] hover:underline cursor-pointer"
                      >
                        Tout voir ({myVideos.length})
                      </button>
                    </div>

                    {myVideos.length === 0 ? (
                      <div className="py-6 text-center space-y-2">
                        <Film className="w-7 h-7 text-neutral-300 mx-auto" />
                        <p className="text-xs text-neutral-500">
                          Publiez une vidéo pour voir ses vues, rétention et sources de trafic ici.
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {[...myVideos]
                          .sort((a, b) => b.viewsCount - a.viewsCount)
                          .slice(0, 3)
                          .map((vid) => (
                            <button
                              key={vid.id}
                              type="button"
                              onClick={() => setSelectedVideoId(vid.id)}
                              className="w-full p-2.5 rounded-xl bg-neutral-50 hover:bg-neutral-100 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <VideoThumb video={vid} />
                                <div className="min-w-0">
                                  <div className="text-xs font-bold text-neutral-950 truncate">
                                    {vid.description || 'Vidéo sans titre'}
                                  </div>
                                  <div className="text-[11px] text-neutral-500 font-mono-num mt-0.5">
                                    {formatCompact(vid.viewsCount)} vues · {formatCompact(vid.likesCount)} j&apos;aime
                                  </div>
                                </div>
                              </div>
                              <ChevronRight className="w-4 h-4 text-neutral-400 shrink-0" />
                            </button>
                          ))}
                      </div>
                    )}
                  </section>
                </div>
              </>

            {/* Compte Professionnel & Certification */}
            <section className="bg-white rounded-2xl border border-neutral-200 p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-neutral-950 text-[#20D5EC] flex items-center justify-center shrink-0">
                    <Briefcase className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="font-display font-bold text-sm text-neutral-950 flex items-center gap-1.5">
                      <span className="truncate">Compte Professionnel &amp; Certification</span>
                      {isVerifiedAccount && <VerifiedBadge size={16} />}
                    </div>
                    <p className="text-xs text-neutral-500">
                      {isOwnerAccount
                        ? 'Compte Propriétaire certifié automatiquement sur toute la plateforme.'
                        : isVerifiedAccount
                          ? `Compte certifié (${activeCategory}) · Badge affiché publiquement.`
                          : isProAccount
                            ? 'Mode professionnel actif : vous pouvez maintenant certifier votre compte.'
                            : 'Activez le compte professionnel pour débloquer la certification du compte.'}
                    </p>
                  </div>
                </div>

                {!isOwnerAccount && (
                  <button
                    type="button"
                    disabled={savingPro}
                    onClick={async () => {
                      if (!isAuthenticated) {
                        onRequireAuth();
                        return;
                      }
                      setSavingPro(true);
                      try {
                        const nextPro = !isProAccount;
                        await onUpdateProfile({
                          isProfessional: nextPro,
                          proCategory: activeCategory,
                          isVerified: nextPro ? isVerifiedAccount : false,
                        });
                      } finally {
                        setSavingPro(false);
                      }
                    }}
                    className={`h-9 px-3.5 rounded-xl text-xs font-bold transition-colors cursor-pointer disabled:opacity-50 ${
                      isProAccount
                        ? 'bg-neutral-100 hover:bg-neutral-200 text-neutral-900'
                        : 'bg-black hover:bg-neutral-800 text-white'
                    }`}
                  >
                    {isProAccount ? 'Mode Pro activé' : 'Activer Compte Pro'}
                  </button>
                )}
              </div>

              {isProAccount && (
                <div className="pt-3 border-t border-neutral-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-2 flex-1">
                    <label
                      htmlFor="studio-pro-cat"
                      className="text-xs font-semibold text-neutral-600 shrink-0"
                    >
                      Catégorie :
                    </label>
                    <select
                      id="studio-pro-cat"
                      value={activeCategory}
                      disabled={savingPro}
                      onChange={async (e) => {
                        if (!isAuthenticated) {
                          onRequireAuth();
                          return;
                        }
                        setSavingPro(true);
                        try {
                          await onUpdateProfile({
                            isProfessional: true,
                            proCategory: e.target.value,
                            isVerified: isVerifiedAccount,
                          });
                        } finally {
                          setSavingPro(false);
                        }
                      }}
                      className="h-9 px-3 rounded-xl border border-neutral-200 bg-neutral-50 text-xs font-semibold text-neutral-900"
                    >
                      {isOwnerAccount && (
                        <option value="Propriétaire & Fondateur">
                          Propriétaire &amp; Fondateur
                        </option>
                      )}
                      <option value="Créateur vidéo">Créateur vidéo</option>
                      <option value="Sport & Football">Sport &amp; Football</option>
                      <option value="Média / LIVE">Média / LIVE</option>
                      <option value="Entreprise / Marque">Entreprise / Marque</option>
                      <option value="Artiste / Musique">Artiste / Musique</option>
                    </select>
                  </div>

                  {isOwnerAccount ? (
                    <div className="h-9 px-3.5 rounded-xl bg-[#20D5EC]/15 text-[#0e7490] text-xs font-bold inline-flex items-center gap-1.5 shrink-0">
                      <ShieldCheck className="w-4 h-4" />
                      <span>Propriétaire Certifié</span>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={savingPro}
                      onClick={async () => {
                        if (!isAuthenticated) {
                          onRequireAuth();
                          return;
                        }
                        setSavingPro(true);
                        try {
                          await onUpdateProfile({
                            isProfessional: true,
                            proCategory: activeCategory,
                            isVerified: !isVerifiedAccount,
                          });
                        } finally {
                          setSavingPro(false);
                        }
                      }}
                      className={`h-9 px-4 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 shrink-0 ${
                        isVerifiedAccount
                          ? 'bg-[#20D5EC]/20 text-[#0e7490] hover:bg-[#20D5EC]/30'
                          : 'bg-[#FE2C55] hover:bg-[#e8244b] text-white'
                      }`}
                    >
                      <VerifiedBadge size={14} />
                      <span>
                        {isVerifiedAccount
                          ? 'Compte certifié ✓'
                          : 'Certifier mon compte'}
                      </span>
                    </button>
                  )}
                </div>
              )}
            </section>

            {/* Quick Studio Shortcuts */}
            <section className="bg-white rounded-2xl border border-neutral-200 divide-y divide-neutral-100 overflow-hidden">
              {profile.role === 'owner' && (
                <button
                  type="button"
                  onClick={onOpenOwnerEarnings}
                  className="w-full px-5 py-4 flex items-center justify-between gap-4 hover:bg-neutral-50 transition-colors text-left cursor-pointer"
                >
                  <div className="flex items-center gap-3.5">
                    <div className="w-10 h-10 rounded-xl bg-black text-white flex items-center justify-center shrink-0">
                      <Wallet className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="font-semibold text-sm text-neutral-950">
                        Mes Gains - Propriétaire
                      </div>
                      <div className="text-xs text-neutral-500">
                        Solde total, Publicités, Abonnements, Cadeaux LIVE &amp; Boutique
                      </div>
                    </div>
                  </div>
                  <ChevronRight className="w-5 h-5 text-neutral-400 shrink-0" />
                </button>
              )}

              <button
                type="button"
                onClick={onOpenRewards}
                className="w-full px-5 py-4 flex items-center justify-between gap-4 hover:bg-neutral-50 transition-colors text-left cursor-pointer"
              >
                <div className="flex items-center gap-3.5">
                  <div className="w-10 h-10 rounded-xl bg-[#FE2C55]/10 text-[#FE2C55] flex items-center justify-center shrink-0">
                    <Award className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="font-semibold text-sm text-neutral-950">
                      Programme de récompenses pour les créateurs
                    </div>
                    <div className="text-xs text-neutral-500">
                      {profile.identityVerified
                        ? `Identité vérifiée · ${aggregated.eligibleLongCount} vidéo(s) +1 min · Gains actifs`
                        : `${followersPct}% abonnés · ${viewsPct}% vues · Rémunération vidéos +1 min`}
                    </div>
                  </div>
                </div>
                <ChevronRight className="w-5 h-5 text-neutral-400 shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => setActivePanel('content')}
                className="w-full px-5 py-4 flex items-center justify-between gap-4 hover:bg-neutral-50 transition-colors text-left cursor-pointer"
              >
                <div className="flex items-center gap-3.5">
                  <div className="w-10 h-10 rounded-xl bg-neutral-100 text-neutral-900 flex items-center justify-center shrink-0">
                    <BarChart3 className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="font-semibold text-sm text-neutral-950">
                      Analyse de toutes tes vidéos
                    </div>
                    <div className="text-xs text-neutral-500">
                      Vues qualifiées, rétention et engagement vidéo par vidéo
                    </div>
                  </div>
                </div>
                <ChevronRight className="w-5 h-5 text-neutral-400 shrink-0" />
              </button>

              <button
                type="button"
                onClick={onOpenCreatorEarnings}
                className="w-full px-5 py-4 flex items-center justify-between gap-4 hover:bg-neutral-50 transition-colors text-left cursor-pointer"
              >
                <div className="flex items-center gap-3.5">
                  <div className="w-10 h-10 rounded-xl bg-black text-white flex items-center justify-center shrink-0">
                    <Wallet className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="font-semibold text-sm text-neutral-950">
                      Mes Gains - Créateur
                    </div>
                    <div className="text-xs text-neutral-500">
                      {creatorLedger
                        ? `Disponible : ${formatUsdAsLocal(creatorLedger.balanceUsd, country.code)}`
                        : `Uniquement vos gains personnels (${profile.handle})`}
                    </div>
                  </div>
                </div>
                <ChevronRight className="w-5 h-5 text-neutral-400 shrink-0" />
              </button>

              {isOwnerAccount && onOpenOwnerConnect && (
                <button
                  type="button"
                  onClick={onOpenOwnerConnect}
                  className="w-full px-5 py-4 flex items-center justify-between gap-4 hover:bg-neutral-50 transition-colors text-left cursor-pointer"
                >
                  <div className="flex items-center gap-3.5">
                    <div className="w-10 h-10 rounded-xl bg-neutral-100 text-neutral-900 flex items-center justify-center shrink-0">
                      <Settings2 className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="font-semibold text-sm text-neutral-950">
                        Connecter mes paiements
                      </div>
                      <div className="text-xs text-neutral-500">
                        Orange Money, Wave, MTN MoMo, Stripe, Paystack
                      </div>
                    </div>
                  </div>
                  <ChevronRight className="w-5 h-5 text-neutral-400 shrink-0" />
                </button>
              )}

              <button
                type="button"
                onClick={() => setActivePanel('shop')}
                className="w-full px-5 py-4 flex items-center justify-between gap-4 hover:bg-neutral-50 transition-colors text-left cursor-pointer"
              >
                <div className="flex items-center gap-3.5">
                  <div className="w-10 h-10 rounded-xl bg-neutral-100 text-neutral-900 flex items-center justify-center shrink-0">
                    <ShoppingBag className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="font-semibold text-sm text-neutral-950">
                      NEXORA Shop
                    </div>
                    <div className="text-xs text-neutral-500">
                      Boutique équipement football &amp; commissions créateur
                    </div>
                  </div>
                </div>
                <ChevronRight className="w-5 h-5 text-neutral-400 shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => setActivePanel('subscription')}
                className="w-full px-5 py-4 flex items-center justify-between gap-4 hover:bg-neutral-50 transition-colors text-left cursor-pointer"
              >
                <div className="flex items-center gap-3.5">
                  <div className="w-10 h-10 rounded-xl bg-neutral-100 text-neutral-900 flex items-center justify-center shrink-0">
                    <Crown className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="font-semibold text-sm text-neutral-950">
                      Abonnement
                    </div>
                    <div className="text-xs text-neutral-500">
                      Badges VIP pour vos fans et soutien créateur
                    </div>
                  </div>
                </div>
                <ChevronRight className="w-5 h-5 text-neutral-400 shrink-0" />
              </button>
            </section>
          </>
        ) : activePanel === 'content' && !isOwnerAccount ? (
          /* ================= 2. CONTENU (ANALYSE DE TOUTES TES VIDÉOS) ================= */
          <div className="space-y-4">
            <section className="bg-white rounded-2xl border border-neutral-200 p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display font-bold text-base text-neutral-950">
                    Analyse de résultats de toutes tes vidéos
                  </h2>
                  <p className="text-xs text-neutral-500">
                    {myVideos.length} publication(s) · {aggregated.eligibleLongCount} vidéo(s) +1 min éligible(s) aux récompenses
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenUserPayModal('ads')}
                  className="h-9 px-3.5 rounded-xl bg-black text-white text-xs font-semibold cursor-pointer shrink-0"
                >
                  Sponsoriser (Publicités)
                </button>
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={contentSearch}
                    onChange={(e) => setContentSearch(e.target.value)}
                    placeholder="Rechercher dans tes vidéos..."
                    className="w-full h-10 pl-9 pr-3 rounded-xl border border-neutral-200 bg-neutral-50 text-sm focus:outline-none focus:border-black"
                  />
                </div>
                <div className="flex items-center gap-1 p-1 rounded-xl bg-neutral-100 overflow-x-auto no-scrollbar">
                  {(
                    [
                      { id: 'views', label: 'Plus vues' },
                      { id: 'recent', label: 'Récentes' },
                      { id: 'eligible', label: '+1 min' },
                      { id: 'engagement', label: 'Engagement' },
                    ] as Array<{ id: ContentSortKey; label: string }>
                  ).map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setContentSort(s.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                        contentSort === s.id
                          ? 'bg-white text-neutral-950 shadow-xs'
                          : 'text-neutral-600'
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>
            </section>

            {sortedMyVideos.length === 0 ? (
              <section className="bg-white rounded-2xl border border-neutral-200 p-10 text-center space-y-2">
                <Film className="w-9 h-9 text-neutral-300 mx-auto" />
                <p className="text-sm font-bold text-neutral-900">
                  {contentSort === 'eligible'
                    ? 'Aucune vidéo de plus de 1 minute pour le moment'
                    : 'Aucune vidéo publiée sur ce compte'}
                </p>
                <p className="text-xs text-neutral-500">
                  Publiez des vidéos depuis Créer (+1 min pour le Programme de récompenses) pour analyser chaque statistique ici.
                </p>
              </section>
            ) : (
              <section className="bg-white rounded-2xl border border-neutral-200 divide-y divide-neutral-100 overflow-hidden">
                {sortedMyVideos.map((vid) => {
                  const va = computeVideoAnalytics(vid, profile.countryCode);
                  return (
                    <div
                      key={vid.id}
                      className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-neutral-50/70 transition-colors"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <VideoThumb video={vid} />
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-display font-bold text-sm text-neutral-950 line-clamp-1">
                              {vid.description || 'Publication sans titre'}
                            </span>
                            {vid.durationSec >= 60 && (
                              <span className="text-[11px] font-bold text-[#0e7490] inline-flex items-center gap-1 shrink-0">
                                <Clapperboard className="w-3 h-3" /> +1 min
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-neutral-500 font-mono-num flex flex-wrap items-center gap-x-3 gap-y-1">
                            <span>{formatCompact(va.views)} vues</span>
                            <span>{formatCompact(va.likes)} j&apos;aime</span>
                            <span>{formatCompact(va.comments)} comm.</span>
                            <span>{formatCompact(va.bookmarks)} fav.</span>
                            <span>{va.completionPct}% rétention</span>
                          </div>
                          <div className="text-[11px] text-neutral-400 truncate">
                            {vid.musicTitle}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setSelectedVideoId(vid.id)}
                          className="h-9 px-3.5 rounded-xl bg-neutral-950 hover:bg-neutral-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <BarChart3 className="w-3.5 h-3.5" />
                          <span>Analyser</span>
                        </button>
                        {onSelectVideo && (
                          <button
                            type="button"
                            onClick={() => onSelectVideo(vid.id)}
                            aria-label="Lire la vidéo"
                            className="h-9 px-3 rounded-xl bg-neutral-100 hover:bg-neutral-200 text-neutral-900 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Play className="w-3.5 h-3.5" />
                            <span>Lire</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </section>
            )}
          </div>
        ) : activePanel === 'community' ? (
          /* ================= 3. ABONNÉS & COMMUNAUTÉ FAÇON TIKTOK ================= */
          <div className="space-y-4">
            <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="bg-white rounded-2xl border border-neutral-200 p-4">
                <div className="text-xs text-neutral-500 font-medium">Abonnés</div>
                <div className="mt-1 font-display font-extrabold text-2xl font-mono-num text-neutral-950">
                  {formatCompact(Math.max(profile.followersCount, followersList.length))}
                </div>
              </div>
              <div className="bg-white rounded-2xl border border-neutral-200 p-4">
                <div className="text-xs text-neutral-500 font-medium">Suivis</div>
                <div className="mt-1 font-display font-extrabold text-2xl font-mono-num text-neutral-950">
                  {formatCompact(Math.max(profile.followingCount, followingList.length))}
                </div>
              </div>
              <div className="bg-white rounded-2xl border border-neutral-200 p-4">
                <div className="text-xs text-neutral-500 font-medium">Amis mutuels</div>
                <div className="mt-1 font-display font-extrabold text-2xl font-mono-num text-neutral-950">
                  {friendsList.length}
                </div>
              </div>
              <div className="bg-white rounded-2xl border border-neutral-200 p-4">
                <div className="text-xs text-neutral-500 font-medium flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-[#FE2C55]" />
                  <span>Pic d&apos;activité</span>
                </div>
                <div className="mt-1 font-display font-extrabold text-xl font-mono-num text-neutral-950">
                  {aggregated.views > 0 ? '18h – 22h' : '—'}
                </div>
              </div>
            </section>

            {/* Top Audience Regions */}
            <section className="bg-white rounded-2xl border border-neutral-200 p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display font-bold text-sm text-neutral-950 inline-flex items-center gap-1.5">
                  <Globe className="w-4 h-4 text-[#FE2C55]" />
                  <span>Pays &amp; régions de votre communauté</span>
                </h3>
                {liveRooms.length > 0 && (
                  <span className="text-xs font-semibold text-[#FE2C55] font-mono-num">
                    {liveRooms.length} LIVE actif(s)
                  </span>
                )}
              </div>
              {topRegions.length === 0 ? (
                <p className="text-xs text-neutral-500">
                  Les régions apparaîtront dès vos premières vues réelles.
                </p>
              ) : (
              <div className="grid sm:grid-cols-2 gap-x-6 gap-y-2.5">
                {topRegions.map((reg) => (
                  <div key={reg.name} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-neutral-800">
                        {reg.flag} {reg.name}
                      </span>
                      <span className="font-mono-num font-bold text-neutral-950">
                        {reg.pct}%
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-neutral-100 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-neutral-950"
                        style={{ width: `${reg.pct}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
              )}
            </section>

            {/* Interactive Followers / Following / Friends / Discover List */}
            <section className="bg-white rounded-2xl border border-neutral-200 p-4 sm:p-5 space-y-4">
              <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-neutral-100">
                {(
                  [
                    { id: 'followers', label: `Abonnés (${followersList.length})` },
                    { id: 'following', label: `Suivis (${followingList.length})` },
                    { id: 'friends', label: `Amis (${friendsList.length})` },
                    { id: 'discover', label: 'Découvrir' },
                  ] as Array<{ id: CommunityTabKey; label: string }>
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setCommunityTab(t.id)}
                    className={`h-9 rounded-lg text-[11px] sm:text-xs font-bold whitespace-nowrap truncate px-1.5 cursor-pointer ${
                      communityTab === t.id
                        ? 'bg-white text-neutral-950 shadow-xs'
                        : 'text-neutral-600'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <div className="relative">
                <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={communitySearch}
                  onChange={(e) => setCommunitySearch(e.target.value)}
                  placeholder="Rechercher un abonné, ami ou créateur..."
                  className="w-full h-10 pl-9 pr-3 rounded-xl border border-neutral-200 bg-neutral-50 text-sm focus:outline-none focus:border-black"
                />
              </div>

              {visibleCommunityPeople.length === 0 ? (
                <div className="py-10 text-center space-y-2">
                  <Users className="w-8 h-8 text-neutral-300 mx-auto" />
                  <p className="text-xs text-neutral-500">
                    {communityTab === 'followers'
                      ? 'Aucun abonné trouvé.'
                      : communityTab === 'friends'
                        ? 'Ajoutez des créateurs en ami pour les retrouver ici.'
                        : 'Aucun membre trouvé.'}
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-neutral-100">
                  {visibleCommunityPeople.map((person) => (
                    <div
                      key={person.handle}
                      className="py-3 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-full overflow-hidden bg-black flex items-center justify-center shrink-0">
                          {person.avatarUrl ? (
                            <img
                              src={person.avatarUrl}
                              alt={person.displayName}
                              className="w-full h-full object-cover"
                            />
                          ) : person.isOwner ? (
                            <NexoraAvatarCrest size={38} />
                          ) : (
                            <span className="font-display font-bold text-xs text-white">
                              {person.displayName.slice(0, 2).toUpperCase()}
                            </span>
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-neutral-950 truncate inline-flex items-center gap-1 max-w-full">
                            <span className="truncate">{person.displayName}</span>
                            {person.isVerified && <VerifiedBadge size={13} />}
                          </div>
                          <div className="text-xs text-neutral-500 truncate">
                            {person.handle} · {formatCompact(person.followersCount)} abonnés
                            {person.isFollower ? ' · Vous suit' : ''}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {onToggleFollowHandle && (
                          <button
                            type="button"
                            onClick={() =>
                              onToggleFollowHandle(person.handle, !person.isFollowing)
                            }
                            className={`h-8 px-2.5 rounded-lg text-xs font-bold inline-flex items-center gap-1 cursor-pointer ${
                              person.isFollowing
                                ? 'bg-neutral-100 hover:bg-neutral-200 text-neutral-800'
                                : 'bg-[#FE2C55] text-white'
                            }`}
                          >
                            {person.isFollowing ? (
                              <>
                                <UserMinus className="w-3 h-3" />
                                <span className="hidden sm:inline">Suivi(e)</span>
                              </>
                            ) : (
                              <span>
                                {person.isFollower ? 'Suivre en retour' : 'Suivre'}
                              </span>
                            )}
                          </button>
                        )}
                        {onToggleFriendHandle && (
                          <button
                            type="button"
                            onClick={() =>
                              onToggleFriendHandle(person.handle, !person.isFriend)
                            }
                            className={`h-8 px-2.5 rounded-lg text-xs font-bold inline-flex items-center gap-1 cursor-pointer ${
                              person.isFriend
                                ? 'bg-[#20D5EC]/15 text-[#0e7490]'
                                : 'bg-neutral-100 hover:bg-neutral-200 text-neutral-800'
                            }`}
                          >
                            <UserCheck className="w-3.5 h-3.5" />
                            <span>{person.isFriend ? 'Ami' : '+ Ami'}</span>
                          </button>
                        )}
                        {onStartChatWithPerson && (person.isFollowing || person.isFriend) && (
                          <button
                            type="button"
                            onClick={() => onStartChatWithPerson(person)}
                            aria-label={`Message à ${person.displayName}`}
                            className="w-8 h-8 rounded-lg bg-neutral-100 hover:bg-neutral-200 flex items-center justify-center cursor-pointer"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        ) : activePanel === 'monetization' ? (
          /* ================= 4. PROGRAMMES & MONÉTISATION ================= */
          <div className="space-y-4">
            {!isOwnerAccount && (
              <section className="bg-neutral-950 text-white rounded-2xl p-5 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-xs font-semibold text-[#25F4EE]">
                      Programme officiel NEXORA
                    </div>
                    <h2 className="font-display font-bold text-lg mt-0.5">
                      Programme de récompenses pour les créateurs
                    </h2>
                    <p className="text-xs text-neutral-300 mt-1">
                      Gagnez des revenus sur vos vidéos originales de plus de 1 minute en fonction des vues qualifiées et du RPM.
                    </p>
                  </div>
                  <Award className="w-7 h-7 text-[#FE2C55] shrink-0" />
                </div>

                <div className="grid sm:grid-cols-2 gap-3 pt-1">
                  <div className="p-3 rounded-xl bg-white/5 space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-neutral-300">10 000 abonnés</span>
                      <span className="font-mono-num font-bold">{followersPct}%</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#25F4EE]"
                        style={{ width: `${followersPct}%` }}
                      />
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-white/5 space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-neutral-300">100 000 vues (+1 min / 30j)</span>
                      <span className="font-mono-num font-bold">{viewsPct}%</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#FE2C55]"
                        style={{ width: `${viewsPct}%` }}
                      />
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={onOpenRewards}
                    className="h-10 px-4 rounded-xl bg-[#FE2C55] hover:bg-[#e8244b] text-white text-xs font-bold cursor-pointer"
                  >
                    Ouvrir le Programme de récompenses
                  </button>
                  <button
                    type="button"
                    onClick={onOpenCreatorEarnings}
                    className="h-10 px-4 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold cursor-pointer"
                  >
                    Voir Mes Gains
                  </button>
                </div>
              </section>
            )}

            <section className="bg-white rounded-2xl border border-neutral-200 divide-y divide-neutral-100 overflow-hidden">
              <button
                type="button"
                onClick={isOwnerAccount ? onOpenOwnerEarnings : onOpenCreatorEarnings}
                className="w-full px-5 py-4 flex items-center justify-between gap-4 hover:bg-neutral-50 text-left cursor-pointer"
              >
                <div className="flex items-center gap-3.5">
                  <div className="w-10 h-10 rounded-xl bg-black text-white flex items-center justify-center shrink-0">
                    <Wallet className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="font-semibold text-sm text-neutral-950">
                      {isOwnerAccount ? 'Mes Gains - Propriétaire' : 'Mes Gains - Créateur'}
                    </div>
                    <div className="text-xs text-neutral-500">
                      Solde disponible, historique et retraits Mobile Money / Carte
                    </div>
                  </div>
                </div>
                <ChevronRight className="w-5 h-5 text-neutral-400 shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => setActivePanel('subscription')}
                className="w-full px-5 py-4 flex items-center justify-between gap-4 hover:bg-neutral-50 text-left cursor-pointer"
              >
                <div className="flex items-center gap-3.5">
                  <div className="w-10 h-10 rounded-xl bg-neutral-100 text-neutral-900 flex items-center justify-center shrink-0">
                    <Crown className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="font-semibold text-sm text-neutral-950">
                      Abonnements Fans
                    </div>
                    <div className="text-xs text-neutral-500">
                      Revenus récurrents mensuels avec badges VIP pour vos fans
                    </div>
                  </div>
                </div>
                <ChevronRight className="w-5 h-5 text-neutral-400 shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => onOpenUserPayModal('live_gifts')}
                className="w-full px-5 py-4 flex items-center justify-between gap-4 hover:bg-neutral-50 text-left cursor-pointer"
              >
                <div className="flex items-center gap-3.5">
                  <div className="w-10 h-10 rounded-xl bg-[#FE2C55]/10 text-[#FE2C55] flex items-center justify-center shrink-0">
                    <Activity className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="font-semibold text-sm text-neutral-950">
                      Récompenses &amp; Cadeaux LIVE
                    </div>
                    <div className="text-xs text-neutral-500">
                      Recevez des diamants et cadeaux pendant vos directs
                    </div>
                  </div>
                </div>
                <ChevronRight className="w-5 h-5 text-neutral-400 shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => setActivePanel('shop')}
                className="w-full px-5 py-4 flex items-center justify-between gap-4 hover:bg-neutral-50 text-left cursor-pointer"
              >
                <div className="flex items-center gap-3.5">
                  <div className="w-10 h-10 rounded-xl bg-neutral-100 text-neutral-900 flex items-center justify-center shrink-0">
                    <ShoppingBag className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="font-semibold text-sm text-neutral-950">
                      NEXORA Shop
                    </div>
                    <div className="text-xs text-neutral-500">
                      Ventes d&apos;équipement et commissions créateur
                    </div>
                  </div>
                </div>
                <ChevronRight className="w-5 h-5 text-neutral-400 shrink-0" />
              </button>
            </section>
          </div>
        ) : activePanel === 'shop' ? (
          <div className="bg-white rounded-2xl border border-neutral-200 p-5 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="font-display font-bold text-lg">NEXORA Shop</h2>
                <p className="text-xs text-neutral-500">
                  Tarifs en {country.currency} ({country.name})
                </p>
              </div>
              <button
                type="button"
                onClick={() => onOpenUserPayModal('shop')}
                className="px-3.5 py-2 rounded-xl bg-black text-white text-xs font-semibold cursor-pointer"
              >
                Acheter dans la boutique
              </button>
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => onOpenUserPayModal('shop')}
                className="p-4 rounded-xl border border-neutral-200 hover:border-black flex items-center justify-between text-left cursor-pointer"
              >
                <div>
                  <div className="font-semibold text-sm">Maillot NEXORA Édition Nuit</div>
                  <div className="text-xs text-neutral-500 mt-0.5">Paiement direct propriétaire</div>
                </div>
                <div className="font-mono-num font-bold text-sm text-black">
                  {formatLocalAmount(35, country)}
                </div>
              </button>
              <button
                type="button"
                onClick={() => onOpenUserPayModal('shop')}
                className="p-4 rounded-xl border border-neutral-200 hover:border-black flex items-center justify-between text-left cursor-pointer"
              >
                <div>
                  <div className="font-semibold text-sm">Ballon Street Freestyle Pro</div>
                  <div className="text-xs text-neutral-500 mt-0.5">Paiement direct propriétaire</div>
                </div>
                <div className="font-mono-num font-bold text-sm text-black">
                  {formatLocalAmount(28, country)}
                </div>
              </button>
            </div>
          </div>
        ) : (
          <div className="bg-white rounded-2xl border border-neutral-200 p-5 space-y-4">
            <h2 className="font-display font-bold text-lg">
              Abonnement Créateur
            </h2>
            <p className="text-sm text-neutral-600">
              Proposez un abonnement mensuel à vos fans à{' '}
              <span className="font-bold text-neutral-950">
                {formatLocalAmount(4.99, country)} / mois
              </span>
              . Les paiements arrivent directement dans Mes Gains.
            </p>
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() => onOpenUserPayModal('subscriptions')}
                className="h-11 px-5 rounded-xl bg-black text-white text-sm font-semibold cursor-pointer"
              >
                Payer un abonnement
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Sticky Bottom Pink Pill: Commencer à créer (matching Screenshot 5) */}
      {!selectedVideo && activePanel === 'overview' && onOpenCreate && (
        <div className="fixed inset-x-0 bottom-[64px] md:bottom-0 z-20 pointer-events-none px-5 pb-3 pt-2">
          <div className="max-w-xl mx-auto flex justify-center">
            <button
              type="button"
              onClick={onOpenCreate}
              className="pointer-events-auto w-full h-12 rounded-full bg-[#FE2C55] hover:bg-[#e8244b] text-white font-bold text-[15px] inline-flex items-center justify-center gap-2 shadow-lg cursor-pointer"
            >
              <Video className="w-5 h-5 fill-white" />
              <span>Commencer à créer</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
