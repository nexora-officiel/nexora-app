import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpDown,
  ArrowUpRight,
  BarChart3,
  Bookmark,
  Briefcase,
  Calendar,
  Camera,
  Check,
  ChevronDown,
  ChevronRight,
  Clapperboard,
  Clock,
  CloudOff,
  Coins,
  Copy,
  Edit3,
  FileEdit,
  FolderPlus,
  Gift,
  Grid3X3,
  Heart,
  Link2,
  ListPlus,
  Loader2,
  LogIn,
  LogOut,
  Megaphone,
  MessageCircle,
  MoreHorizontal,
  Pin,
  Plus,
  QrCode,
  Search,
  Settings,
  Settings2,
  Share2,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Trash2,
  TrendingUp,
  UserCheck,
  UserMinus,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import {
  CreatorDirectoryItem,
  DraftPost,
  OwnerLedgerState,
  StoryItem,
  UserProfile,
  VideoPost,
} from '../types/nexora';
import { NexoraAvatarCrest, VerifiedBadge } from './NexoraLogo';
import {
  TTBookmarkIcon,
  TTCalendarIcon,
  TTCarouselStackIcon,
  TTDraftStackIcon,
  TTHeartIcon,
  TTLockIcon,
  TTMenuLinesIcon,
  TTPencilEditIcon,
  TTPlayOutlineIcon,
  TTRepostIcon,
  TTStudioBadgeIcon,
  TTUserPlusIcon,
  TTVideosSortIcon,
} from './TikTokIcons';
import { useBackHandler } from '../utils/backNavigation';
import {
  buildAdaptiveMediaUrl,
  clearSmartVideoCache,
  getVideoCacheMetrics,
  type VideoCacheMetrics,
} from '../utils/videoEngine';
import { PWAInstallButton } from './PWAInstallButton';
import { LiveEventsModal } from './LiveEventsModal';
import { apiFetch } from '../utils/apiClient';
import {
  formatFcfaAmount,
  formatUsdAmount,
  formatUsdAsLocal,
  getCountryByCode,
} from '../data/countriesAndPayments';

interface ProfileViewProps {
  profile: UserProfile;
  videos: VideoPost[];
  drafts: DraftPost[];
  userStories: StoryItem[];
  people?: CreatorDirectoryItem[];
  ownerLedger?: OwnerLedgerState;
  isAuthenticated: boolean;
  unreadNotificationsCount?: number;
  onOpenStudio: () => void;
  onOpenVideoAnalytics?: (videoId: string) => void;
  onOpenRewards?: () => void;
  onOpenOwnerEarnings: () => void;
  onOpenOwnerConnect?: () => void;
  onOpenAdmin?: () => void;
  onOpenCreatorEarnings: () => void;
  onOpenSettings?: () => void;
  onOpenCoinsModal?: (tab: 'coins' | 'promote' | 'subscriptions' | 'shop') => void;
  initialSubTab?: ProfileSubTab;
  onConsumeInitialSubTab?: () => void;
  initialEditOpen?: boolean;
  onConsumeInitialEditOpen?: () => void;
  onSwitchAccount: () => void;
  onLogout: () => void;
  onAddStoryClick: () => void;
  onOpenStory: (storyId: string) => void;
  onSelectVideo: (videoId: string) => void;
  onEditVideo: (videoId: string, description: string, musicTitle: string) => Promise<void> | void;
  onDeleteVideo: (videoId: string) => Promise<void> | void;
  onLoadDraft: (draftId: string) => void;
  onDeleteDraft: (draftId: string) => void;
  onUpdateProfile: (patch: Partial<UserProfile>) => Promise<void> | void;
  onToggleFollowHandle?: (handle: string, followed: boolean) => void;
  onToggleFriendHandle?: (handle: string, isFriend: boolean) => void;
  onStartChatWithPerson?: (person: CreatorDirectoryItem) => void;
  onOpenCreatorProfile?: (handle: string) => void;
}

export type ProfileSubTab = 'videos' | 'drafts' | 'reposted' | 'saved' | 'liked';

export function ProfileView({
  profile,
  videos,
  drafts,
  userStories,
  people = [],
  ownerLedger,
  isAuthenticated,
  unreadNotificationsCount = 0,
  onOpenStudio,
  onOpenVideoAnalytics,
  onOpenRewards,
  onOpenOwnerEarnings,
  onOpenOwnerConnect,
  onOpenAdmin,
  onOpenCreatorEarnings,
  onOpenSettings,
  onOpenCoinsModal,
  initialSubTab,
  onConsumeInitialSubTab,
  initialEditOpen,
  onConsumeInitialEditOpen,
  onSwitchAccount,
  onLogout,
  onAddStoryClick,
  onOpenStory,
  onSelectVideo,
  onEditVideo,
  onDeleteVideo,
  onLoadDraft,
  onDeleteDraft,
  onUpdateProfile,
  onToggleFollowHandle,
  onToggleFriendHandle,
  onStartChatWithPerson,
  onOpenCreatorProfile,
}: ProfileViewProps) {
  const [subTab, setSubTab] = useState<ProfileSubTab>(initialSubTab || 'videos');
  const [socialModalTab, setSocialModalTab] = useState<
    'following' | 'followers' | 'friends' | 'discover' | null
  >(null);
  const [socialSearch, setSocialSearch] = useState('');
  const [likesInfoOpen, setLikesInfoOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);

  useEffect(() => {
    if (initialSubTab) {
      setSubTab(initialSubTab);
      onConsumeInitialSubTab?.();
    }
  }, [initialSubTab, onConsumeInitialSubTab]);

  React.useEffect(() => {
    if (initialEditOpen) {
      setEditName(profile.displayName);
      setEditBio(profile.bio);
      setEditAvatar(profile.avatarUrl);
      setEditIsPro(profile.role === 'owner' || Boolean(profile.isProfessional));
      setEditProCategory(
        profile.proCategory ||
          (profile.role === 'owner' ? 'Propriétaire & Fondateur' : 'Créateur vidéo')
      );
      setEditIsVerified(profile.role === 'owner' || Boolean(profile.isVerified));
      setEditOpen(true);
      onConsumeInitialEditOpen?.();
    }
  }, [initialEditOpen, profile, onConsumeInitialEditOpen]);
  const [editName, setEditName] = useState(profile.displayName);
  const [editBio, setEditBio] = useState(profile.bio);
  const [editAvatar, setEditAvatar] = useState<string | undefined>(profile.avatarUrl);
  const [editIsPro, setEditIsPro] = useState(
    profile.role === 'owner' || Boolean(profile.isProfessional)
  );
  const [editProCategory, setEditProCategory] = useState(
    profile.proCategory || (profile.role === 'owner' ? 'Propriétaire & Fondateur' : 'Créateur vidéo')
  );
  const [editIsVerified, setEditIsVerified] = useState(
    profile.role === 'owner' || Boolean(profile.isVerified)
  );
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);

  const [editingVideo, setEditingVideo] = useState<VideoPost | null>(null);
  const [editVideoDesc, setEditVideoDesc] = useState('');
  const [editVideoMusic, setEditVideoMusic] = useState('');
  const [confirmDeleteVideo, setConfirmDeleteVideo] = useState<VideoPost | null>(null);
  const [confirmDeleteDraft, setConfirmDeleteDraft] = useState<DraftPost | null>(null);
  const [busyAction, setBusyAction] = useState(false);
  const [profileDrawerOpen, setProfileDrawerOpen] = useState(false);
  const [activityCenterOpen, setActivityCenterOpen] = useState(false);
  const [offlineModalOpen, setOfflineModalOpen] = useState(false);
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [cacheMetrics, setCacheMetrics] = useState<VideoCacheMetrics | null>(null);
  const [clearingCache, setClearingCache] = useState(false);
  const [qrCopied, setQrCopied] = useState(false);
  const [manageMenuVideo, setManageMenuVideo] = useState<VideoPost | null>(null);

  // Real persisted user note ("Comment ça va ?"), custom playlists, sort & banner state
  const normHandleKey = (profile.handle || '@nexora').toLowerCase();
  const noteStorageKey = `nexora_profile_note_${normHandleKey}`;
  const playlistStorageKey = `nexora_playlists_${normHandleKey}`;
  const expiredBannerKey = `nexora_expired_banner_${normHandleKey}`;

  const [profileNote, setProfileNote] = useState<string>('');
  const [noteModalOpen, setNoteModalOpen] = useState(false);
  const [noteDraft, setNoteDraft] = useState('');
  const [expiredBannerDismissed, setExpiredBannerDismissed] = useState(false);
  const [videoSortOrder, setVideoSortOrder] = useState<'recent' | 'views'>('recent');
  const [sortBarOpen, setSortBarOpen] = useState(false);
  const [customPlaylists, setCustomPlaylists] = useState<
    Array<{ id: string; name: string; videoIds: string[] }>
  >([]);
  const [selectedPlaylistKey, setSelectedPlaylistKey] = useState<string>('all');
  const [playlistModalOpen, setPlaylistModalOpen] = useState(false);
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [activeEditPlaylistId, setActiveEditPlaylistId] = useState<string | null>(null);
  const [liveEventsOpen, setLiveEventsOpen] = useState(false);
  const pinnedStorageKey = `nexora_pinned_videos_${normHandleKey}`;
  const profileLinkStorageKey = `nexora_profile_link_${normHandleKey}`;
  const [pinnedVideoIds, setPinnedVideoIds] = useState<string[]>([]);
  const [editProfileLink, setEditProfileLink] = useState('');
  const [profileLinkCopied, setProfileLinkCopied] = useState(false);

  useEffect(() => {
    try {
      setProfileNote(localStorage.getItem(noteStorageKey) || '');
      setExpiredBannerDismissed(localStorage.getItem(expiredBannerKey) === '1');
      const raw = localStorage.getItem(playlistStorageKey);
      const parsed = raw ? JSON.parse(raw) : [];
      setCustomPlaylists(Array.isArray(parsed) ? parsed : []);
      const rawPins = localStorage.getItem(pinnedStorageKey);
      const parsedPins = rawPins ? JSON.parse(rawPins) : [];
      setPinnedVideoIds(Array.isArray(parsedPins) ? parsedPins : []);
      setEditProfileLink(localStorage.getItem(profileLinkStorageKey) || '');
    } catch {
      setProfileNote('');
      setCustomPlaylists([]);
      setExpiredBannerDismissed(false);
      setPinnedVideoIds([]);
      setEditProfileLink('');
    }
    setSelectedPlaylistKey('all');
    if (isAuthenticated && profile.handle) {
      void apiFetch(`/api/playlists?handle=${encodeURIComponent(profile.handle)}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((data: { playlists?: Array<{ id: string; name: string; videoIds: string[] }> } | null) => {
          if (data && Array.isArray(data.playlists)) {
            setCustomPlaylists(data.playlists);
            try {
              localStorage.setItem(playlistStorageKey, JSON.stringify(data.playlists));
            } catch {}
          }
        })
        .catch(() => {});
    }
  }, [noteStorageKey, playlistStorageKey, expiredBannerKey, pinnedStorageKey, profileLinkStorageKey, isAuthenticated, profile.handle]);

  const togglePinVideo = async (videoId: string) => {
    setPinnedVideoIds((prev) => {
      const exists = prev.includes(videoId);
      const next = exists ? prev.filter((id) => id !== videoId) : [videoId, ...prev].slice(0, 3);
      try {
        localStorage.setItem(pinnedStorageKey, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
    try {
      const res = await apiFetch(`/api/feed/${encodeURIComponent(videoId)}/pin`, {
        method: 'POST',
      });
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        pinnedVideoIds?: string[];
      } | null;
      if (res.ok && data?.ok && Array.isArray(data.pinnedVideoIds)) {
        setPinnedVideoIds(data.pinnedVideoIds);
        try {
          localStorage.setItem(pinnedStorageKey, JSON.stringify(data.pinnedVideoIds));
        } catch {}
      }
    } catch {
      // keep optimistic update on transient network error
    }
  };

  const saveProfileNote = (nextNote: string) => {
    const clean = nextNote.trim().slice(0, 60);
    setProfileNote(clean);
    try {
      if (clean) localStorage.setItem(noteStorageKey, clean);
      else localStorage.removeItem(noteStorageKey);
    } catch {
      // ignore storage errors
    }
    setNoteModalOpen(false);
  };

  const persistPlaylists = (
    next: Array<{ id: string; name: string; videoIds: string[] }>
  ) => {
    setCustomPlaylists(next);
    try {
      localStorage.setItem(playlistStorageKey, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  };

  const dismissExpiredBanner = () => {
    setExpiredBannerDismissed(true);
    try {
      localStorage.setItem(expiredBannerKey, '1');
    } catch {
      // ignore storage errors
    }
  };

  useBackHandler(Boolean(manageMenuVideo), () => setManageMenuVideo(null));
  useBackHandler(noteModalOpen, () => setNoteModalOpen(false));
  useBackHandler(playlistModalOpen, () => setPlaylistModalOpen(false));

  useBackHandler(editOpen, () => setEditOpen(false));
  useBackHandler(Boolean(socialModalTab), () => setSocialModalTab(null));
  useBackHandler(likesInfoOpen, () => setLikesInfoOpen(false));
  useBackHandler(Boolean(editingVideo), () => setEditingVideo(null));
  useBackHandler(Boolean(confirmDeleteVideo), () => setConfirmDeleteVideo(null));
  useBackHandler(Boolean(confirmDeleteDraft), () => setConfirmDeleteDraft(null));
  useBackHandler(activityCenterOpen, () => setActivityCenterOpen(false));
  useBackHandler(offlineModalOpen, () => setOfflineModalOpen(false));
  useBackHandler(qrModalOpen, () => setQrModalOpen(false));
  useBackHandler(profileDrawerOpen, () => setProfileDrawerOpen(false));

  const openOfflineModal = async () => {
    setProfileDrawerOpen(false);
    setOfflineModalOpen(true);
    try {
      const m = await getVideoCacheMetrics();
      setCacheMetrics(m);
    } catch {
      setCacheMetrics({
        cachedEntries: 0,
        imageEntries: 0,
        cacheSizeBytes: 0,
        bytesDownloadedSession: 0,
        bytesSavedEstimate: 0,
        cacheHits: 0,
      });
    }
  };

  const isOwnerAccount = profile.role === 'owner';
  const isProAccount = isOwnerAccount || Boolean(profile.isProfessional);
  const isVerifiedAccount = isOwnerAccount || Boolean(profile.isVerified);
  const followingCountDisplay = Math.max(
    profile.followingCount,
    people.filter((p) => p.isFollowing).length
  );
  const followersCountDisplay = Math.max(
    profile.followersCount,
    people.filter((p) => p.isFollower).length
  );
  const friendsCountDisplay = people.filter((p) => p.isFriend).length;

  const allMyVideos = videos.filter(
    (v) => v.authorHandle.toLowerCase() === profile.handle.toLowerCase()
  );
  const myVideos = allMyVideos.filter((v) => v.visibility !== 'private');
  const myPrivateVideos = allMyVideos.filter((v) => v.visibility === 'private');
  const repostedVideos = videos.filter((v) => Boolean(v.isReposted));
  const savedVideos = videos.filter((v) => v.isBookmarked);
  const likedVideos = videos.filter((v) => v.isLiked);

  const autoTagChips = React.useMemo(() => {
    const map = new Map<string, number>();
    for (const v of myVideos) {
      const tags = (v.hashtags || []).map((t) => t.replace(/^#/, '').trim()).filter(Boolean);
      for (const t of tags) {
        const key = t.toLowerCase();
        map.set(key, (map.get(key) || 0) + 1);
      }
      for (const cat of v.categories || []) {
        if (cat === 'Pour toi' || cat === 'Suivis' || cat === 'LIVE') continue;
        const key = cat.toLowerCase();
        if (!map.has(key)) map.set(key, 1);
      }
    }
    return Array.from(map.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([name]) => name);
  }, [myVideos]);

  const filteredMyVideos = React.useMemo(() => {
    let list = [...myVideos];
    if (selectedPlaylistKey.startsWith('pl:')) {
      const plId = selectedPlaylistKey.slice(3);
      const pl = customPlaylists.find((p) => p.id === plId);
      if (pl) {
        const idSet = new Set(pl.videoIds);
        list = list.filter((v) => idSet.has(v.id));
      }
    } else if (selectedPlaylistKey.startsWith('tag:')) {
      const tag = selectedPlaylistKey.slice(4).toLowerCase();
      list = list.filter(
        (v) =>
          (v.hashtags || []).some((h) => h.replace(/^#/, '').toLowerCase() === tag) ||
          (v.categories || []).some((c) => c.toLowerCase() === tag)
      );
    }
    if (videoSortOrder === 'views') {
      list.sort((a, b) => b.viewsCount - a.viewsCount);
    } else {
      list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    }
    const pinSet = new Set(pinnedVideoIds);
    list.sort((a, b) => (pinSet.has(b.id) ? 1 : 0) - (pinSet.has(a.id) ? 1 : 0));
    return list;
  }, [myVideos, selectedPlaylistKey, customPlaylists, videoSortOrder, pinnedVideoIds]);

  const displayedVideos =
    subTab === 'videos'
      ? filteredMyVideos
      : subTab === 'reposted'
        ? repostedVideos
        : subTab === 'saved'
          ? savedVideos
          : likedVideos;

  const canManageVideo = (vid: VideoPost) => {
    if (!isAuthenticated) return false;
    return vid.authorHandle.toLowerCase() === profile.handle.toLowerCase();
  };

  const formatStat = (n: number) => n.toLocaleString('fr-FR');

  const formatViews = (n: number) => {
    if (n >= 1000000) return `${(n / 1000000).toFixed(1).replace('.', ',')} M`;
    if (n >= 10000) {
      const k = n / 1000;
      return Number.isInteger(k)
        ? `${k}k`
        : `${k.toFixed(1).replace('.', ',')}k`;
    }
    return String(n);
  };

  const handleAvatarFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingAvatar(true);
    try {
      if (isAuthenticated) {
        const rawType = (file.type || '').split(';')[0].trim().toLowerCase();
        const normalizedType =
          rawType === 'image/jpg' || rawType === 'image/pjpeg'
            ? 'image/jpeg'
            : rawType === 'image/x-png'
              ? 'image/png'
              : rawType || 'image/jpeg';
        const res = await apiFetch('/api/media/upload?bucket=avatars', {
          method: 'POST',
          headers: { 'Content-Type': normalizedType },
          body: file,
        });
        const data = (await res.json().catch(() => null)) as { url?: string } | null;
        if (res.ok && data?.url) {
          setEditAvatar(data.url);
          return;
        }
      }
      // Compressed canvas fallback
      const img = new Image();
      const objUrl = URL.createObjectURL(file);
      img.onload = () => {
        const size = 256;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const minDim = Math.min(img.width, img.height);
          const sx = (img.width - minDim) / 2;
          const sy = (img.height - minDim) / 2;
          ctx.drawImage(img, sx, sy, minDim, minDim, 0, 0, size, size);
          setEditAvatar(canvas.toDataURL('image/jpeg', 0.85));
        }
        URL.revokeObjectURL(objUrl);
      };
      img.src = objUrl;
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction(true);
    try {
      const nextPro = isOwnerAccount ? true : editIsPro;
      const nextVerified = isOwnerAccount ? true : nextPro ? editIsVerified : false;
      await onUpdateProfile({
        displayName: editName.trim() || profile.displayName,
        bio: editBio.trim(),
        avatarUrl: editAvatar ?? '',
        isProfessional: nextPro,
        proCategory: editProCategory,
        isVerified: nextVerified,
      });
      const cleanLink = editProfileLink.trim();
      try {
        if (cleanLink && /^https?:\/\//i.test(cleanLink)) {
          localStorage.setItem(profileLinkStorageKey, cleanLink);
        } else {
          localStorage.removeItem(profileLinkStorageKey);
        }
      } catch {
        // ignore storage errors
      }
      setEditOpen(false);
    } finally {
      setBusyAction(false);
    }
  };

  const handleShareProfile = async () => {
    const shareUrl = `${window.location.origin}/?u=${encodeURIComponent(profile.handle)}`;
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `${profile.displayName} (${profile.handle}) · NEXORA`,
          text: `Découvre ${profile.displayName} sur NEXORA`,
          url: shareUrl,
        });
        return;
      } catch {
        // Fallback to clipboard copy
      }
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
    } catch {
      // Ignore clipboard failures
    }
    setShareCopied(true);
    window.setTimeout(() => setShareCopied(false), 2000);
  };

  const openEditProfileModal = () => {
    setEditName(profile.displayName);
    setEditBio(profile.bio);
    setEditAvatar(profile.avatarUrl);
    setEditIsPro(isProAccount);
    setEditProCategory(
      profile.proCategory ||
        (isOwnerAccount ? 'Propriétaire & Fondateur' : 'Créateur vidéo')
    );
    setEditIsVerified(isVerifiedAccount);
    setEditOpen(true);
  };

  return (
    <div className="min-h-dvh bg-white text-neutral-950 pb-24 lg:pb-12">
      {/* Top Header: [Edit]   DisplayName v [9+]   [Calendar] [UserPlus] [Menu] */}
      <header className="sticky top-0 z-20 bg-black/95 border-b border-white/10 pt-[env(safe-area-inset-top)]">
        <div className="relative max-w-4xl mx-auto h-12 px-2.5 sm:px-4 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={openEditProfileModal}
            aria-label="Modifier le profil"
            title="Modifier le profil"
            className="w-10 h-10 flex items-center justify-center rounded-full hover:bg-white/10 transition-colors cursor-pointer shrink-0 text-white"
          >
            <TTPencilEditIcon className="w-[21px] h-[21px]" />
          </button>

          <button
            type="button"
            onClick={onSwitchAccount}
            className="absolute left-1/2 -translate-x-1/2 inline-flex items-center gap-1 max-w-[50%] cursor-pointer hover:opacity-80"
          >
            <span className="font-display font-extrabold text-[17px] tracking-tight text-white truncate">
              {profile.displayName || 'Profil'}
            </span>
            {isVerifiedAccount && <VerifiedBadge size={15} />}
            <ChevronDown className="w-4 h-4 text-neutral-400 shrink-0" />
            {unreadNotificationsCount > 0 && (
              <span className="min-w-[20px] h-[18px] px-1 rounded-full bg-[#FE2C55] text-white text-[10px] font-bold flex items-center justify-center leading-none tabular-nums shrink-0">
                {unreadNotificationsCount > 9 ? '9+' : String(unreadNotificationsCount)}
              </span>
            )}
          </button>

          <div className="flex items-center gap-0.5 shrink-0 text-white">
            <button
              type="button"
              onClick={() => setLiveEventsOpen(true)}
              aria-label="Événements LIVE"
              title="Événements LIVE"
              className="w-9 h-9 flex items-center justify-center rounded-full hover:bg-white/10 transition-colors cursor-pointer"
            >
              <TTCalendarIcon className="w-[21px] h-[21px]" />
            </button>
            <button
              type="button"
              onClick={() => setSocialModalTab('discover')}
              aria-label="Découvrir des amis"
              title="Découvrir des amis"
              className="w-9 h-9 flex items-center justify-center rounded-full hover:bg-white/10 transition-colors cursor-pointer"
            >
              <TTUserPlusIcon className="w-[21px] h-[21px]" />
            </button>
            <button
              type="button"
              onClick={() => setProfileDrawerOpen(true)}
              aria-label="Menu du profil"
              title="Menu du profil"
              className="w-9 h-9 flex items-center justify-center rounded-full hover:bg-white/10 transition-colors cursor-pointer"
            >
              <TTMenuLinesIcon className="w-[21px] h-[21px]" />
            </button>
          </div>
        </div>
      </header>

      {shareCopied && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-40 px-4 py-2 rounded-xl bg-neutral-950 text-white text-xs font-semibold shadow-lg pointer-events-none whitespace-nowrap">
          Lien du profil {profile.handle} copié
        </div>
      )}

      {/* Exact TikTok Centered Profile Identity */}
      <div className="max-w-4xl mx-auto px-4 pt-5 pb-4 flex flex-col items-center text-center space-y-3">
        {/* Centered circular avatar with editable note bubble & cyan + story button */}
        <div className="relative pt-3">
          <button
            type="button"
            onClick={() => {
              setNoteDraft(profileNote);
              setNoteModalOpen(true);
            }}
            aria-label="Modifier la note du profil"
            className="absolute -top-2.5 left-1/2 -translate-x-1/2 z-10 max-w-[160px] px-3 py-1 rounded-2xl bg-[#1c1c24] border border-white/15 shadow-sm text-[11px] font-medium text-neutral-200 leading-tight truncate cursor-pointer hover:bg-[#252530] transition-colors whitespace-nowrap"
          >
            {profileNote || 'Pensée du jour...'}
            <span
              aria-hidden="true"
              className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-2 h-2 bg-[#1c1c24] border-r border-b border-white/15 rotate-45"
            />
          </button>
          <button
            type="button"
            onClick={() => {
              if (userStories.length > 0) {
                onOpenStory(userStories[0].id);
              } else {
                openEditProfileModal();
              }
            }}
            aria-label={
              userStories.length > 0 ? 'Voir ma story' : 'Modifier la photo de profil'
            }
            className={`rounded-full p-[3px] cursor-pointer active:scale-95 transition-transform block ${
              userStories.length > 0
                ? 'bg-gradient-to-tr from-[#25F4EE] via-[#FE2C55] to-amber-400'
                : 'bg-white/15'
            }`}
          >
            <div className="w-[92px] h-[92px] rounded-full overflow-hidden bg-black border-[3px] border-black flex items-center justify-center">
              {profile.avatarUrl ? (
                <img
                  src={profile.avatarUrl}
                  alt={profile.displayName}
                  className="w-full h-full object-cover"
                />
              ) : (
                <NexoraAvatarCrest size={84} />
              )}
            </div>
          </button>

          <button
            type="button"
            onClick={onAddStoryClick}
            aria-label="Ajouter une story"
            className="absolute bottom-0.5 right-0.5 w-7 h-7 rounded-full bg-[#20D5EC] hover:bg-[#19c3d8] text-black border-[2.5px] border-black flex items-center justify-center shadow-xs cursor-pointer transition-colors"
          >
            <Plus className="w-4 h-4" strokeWidth={3} />
          </button>
        </div>

        {/* Centered @handle */}
        <button
          type="button"
          onClick={onSwitchAccount}
          className="inline-flex items-center gap-1 cursor-pointer hover:opacity-80"
        >
          <span className="text-[14.5px] font-bold text-white">
            {profile.handle.startsWith('@') ? profile.handle : `@${profile.handle}`}
          </span>
        </button>

        {/* Exact centered 3 stats: Abonnements | Abonnés | J'aime */}
        <div className="flex items-center justify-center gap-7 pt-0.5">
          <button
            type="button"
            onClick={() => setSocialModalTab('following')}
            className="flex flex-col items-center hover:opacity-75 transition-opacity cursor-pointer"
          >
            <span className="font-display font-bold text-[18px] text-white tabular-nums leading-tight">
              {formatStat(followingCountDisplay)}
            </span>
            <span className="text-[12px] text-neutral-400">Abonnements</span>
          </button>

          <button
            type="button"
            onClick={() => setSocialModalTab('followers')}
            className="flex flex-col items-center hover:opacity-75 transition-opacity cursor-pointer"
          >
            <span className="font-display font-bold text-[18px] text-white tabular-nums leading-tight">
              {formatStat(followersCountDisplay)}
            </span>
            <span className="text-[12px] text-neutral-400">Abonnés</span>
          </button>

          <button
            type="button"
            onClick={() => setLikesInfoOpen(true)}
            className="flex flex-col items-center hover:opacity-75 transition-opacity cursor-pointer"
          >
            <span className="font-display font-bold text-[18px] text-white tabular-nums leading-tight">
              {formatStat(profile.likesCount)}
            </span>
            <span className="text-[12px] text-neutral-400">J&apos;aime</span>
          </button>
        </div>

        {/* Exact TikTok centered action buttons: Modifier le profil | Partager le profil | [+] */}
        <div className="flex items-center justify-center gap-2 pt-1">
          <button
            type="button"
            onClick={openEditProfileModal}
            className="h-10 px-4 rounded-lg bg-[#1c1c24] hover:bg-white/15 border border-white/10 text-white text-[13.5px] font-semibold whitespace-nowrap cursor-pointer transition-colors"
          >
            Modifier le profil
          </button>
          <button
            type="button"
            onClick={handleShareProfile}
            className="h-10 px-4 rounded-lg bg-[#1c1c24] hover:bg-white/15 border border-white/10 text-white text-[13.5px] font-semibold whitespace-nowrap cursor-pointer transition-colors"
          >
            Partager le profil
          </button>
          <button
            type="button"
            onClick={() => setSocialModalTab('discover')}
            aria-label="Découvrir des amis"
            className="w-10 h-10 rounded-lg bg-[#1c1c24] hover:bg-white/15 border border-white/10 text-white flex items-center justify-center cursor-pointer transition-colors shrink-0"
          >
            <TTUserPlusIcon className="w-[18px] h-[18px]" />
          </button>
        </div>

        {/* Bio centered */}
        {profile.bio ? (
          <p className="max-w-sm text-[13.5px] text-neutral-200 whitespace-pre-line leading-relaxed">
            {profile.bio}
          </p>
        ) : (
          <button
            type="button"
            onClick={openEditProfileModal}
            className="text-[13px] text-neutral-500 hover:text-neutral-300 cursor-pointer"
          >
            Ajouter une bio
          </button>
        )}

        {/* Compact Studio & Owner shortcuts */}
        <div className="flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={onOpenStudio}
            className="h-8 px-3 rounded-lg bg-[#16161e] hover:bg-white/10 border border-white/10 text-neutral-200 text-[12px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
          >
            <TTStudioBadgeIcon className="w-[15px] h-[15px] shrink-0" />
            <span>NEXORA Studio</span>
          </button>

          {profile.role === 'owner' && (
            <button
              type="button"
              onClick={onOpenOwnerEarnings}
              className="h-8 px-3 rounded-lg bg-[#FE2C55] hover:bg-[#e8244b] text-white text-[12px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
            >
              <Wallet className="w-3.5 h-3.5" />
              <span>Paiements</span>
            </button>
          )}
        </div>

        {/* Squircle Story Highlights Strip matching reference screenshot */}
        {(userStories.length > 0 || !isOwnerAccount) && (
          <div className="w-full flex items-start justify-start gap-4 overflow-x-auto no-scrollbar pt-1">
            <button
              type="button"
              onClick={onAddStoryClick}
              className="flex flex-col items-center gap-1.5 shrink-0 cursor-pointer"
            >
              <span className="w-16 h-16 rounded-[20px] bg-white border border-neutral-200 flex items-center justify-center hover:bg-neutral-50 transition-colors">
                <Plus className="w-6 h-6 text-neutral-950" strokeWidth={2.2} />
              </span>
              <span className="text-[11.5px] font-medium text-neutral-800">
                Nouveau
              </span>
            </button>

            {userStories.map((st, idx) => (
              <button
                key={st.id}
                type="button"
                onClick={() => onOpenStory(st.id)}
                className="flex flex-col items-center gap-1.5 shrink-0 cursor-pointer"
              >
                <span className="w-16 h-16 rounded-[20px] p-[3px] border border-neutral-200 bg-white flex items-center justify-center overflow-hidden">
                  <span className="w-full h-full rounded-[16px] overflow-hidden bg-neutral-900 flex items-center justify-center">
                    {st.imageUrl ? (
                      <img
                        src={st.imageUrl}
                        alt={st.textOverlay || `Story ${idx + 1}`}
                        className="w-full h-full object-cover"
                      />
                    ) : st.videoUrl ? (
                      <video
                        src={st.videoUrl}
                        muted
                        playsInline
                        preload="none"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span className="text-[10px] font-bold text-white px-1 text-center line-clamp-2">
                        {st.textOverlay || 'Story'}
                      </span>
                    )}
                  </span>
                </span>
                <span className="text-[11.5px] font-medium text-neutral-800 max-w-[68px] truncate">
                  {st.textOverlay || 'Temps fort'}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      {isOwnerAccount && ownerLedger && (
        <div className="max-w-2xl mx-auto px-4 pb-4">
          <section className="rounded-2xl border border-neutral-200 bg-neutral-50/80 p-4 sm:p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-xs font-medium text-neutral-500">
                  Espace Propriétaire · Créateur &amp; Paiements
                </div>
                <div className="font-display font-bold text-2xl text-neutral-950 tabular-nums mt-0.5">
                  {(() => {
                    const c = getCountryByCode(ownerLedger.config.ownerCountryCode);
                    const isFcfa = c.currency === 'XOF' || c.currency === 'XAF';
                    return isFcfa
                      ? formatFcfaAmount(ownerLedger.totalBalanceUsd)
                      : formatUsdAsLocal(ownerLedger.totalBalanceUsd, c.code);
                  })()}
                </div>
                <div className="text-[11px] font-medium text-neutral-500 tabular-nums">
                  {formatUsdAmount(ownerLedger.totalBalanceUsd)} USD
                </div>
              </div>
              <div className="w-10 h-10 rounded-xl bg-black text-white flex items-center justify-center shrink-0">
                <Wallet className="w-5 h-5" />
              </div>
            </div>

            <div className="grid grid-cols-4 gap-1.5">
              {[
                { label: 'Pubs', val: ownerLedger.breakdownUsd.ads, icon: Megaphone },
                { label: 'Abonn.', val: ownerLedger.breakdownUsd.subscriptions, icon: Sparkles },
                { label: 'LIVE', val: ownerLedger.breakdownUsd.live_gifts, icon: Gift },
                { label: 'Boutique', val: ownerLedger.breakdownUsd.shop, icon: ShoppingBag },
              ].map((item) => {
                const Icon = item.icon;
                const c = getCountryByCode(ownerLedger.config.ownerCountryCode);
                const isFcfa = c.currency === 'XOF' || c.currency === 'XAF';
                return (
                  <div
                    key={item.label}
                    className="rounded-xl bg-white border border-neutral-200 p-2"
                  >
                    <div className="flex items-center justify-between text-[10px] font-semibold text-neutral-500">
                      <span className="truncate">{item.label}</span>
                      <Icon className="w-3 h-3 text-black shrink-0" />
                    </div>
                    <div className="mt-0.5 font-display font-bold text-[11px] text-black font-mono-num truncate">
                      {isFcfa
                        ? formatFcfaAmount(item.val)
                        : formatUsdAsLocal(item.val, c.code)}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="grid sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={onOpenOwnerEarnings}
                className="h-10 px-3 rounded-xl bg-black hover:bg-neutral-800 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <ArrowUpRight className="w-4 h-4" />
                <span>Retirer &amp; Voir mes paiements</span>
              </button>
              {onOpenOwnerConnect && (
                <button
                  type="button"
                  onClick={onOpenOwnerConnect}
                  className="h-10 px-3 rounded-xl bg-white hover:bg-neutral-100 border border-neutral-300 text-black text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Settings2 className="w-4 h-4" />
                  <span>Connecter mes paiements</span>
                </button>
              )}
              {onOpenAdmin && (
                <button
                  type="button"
                  onClick={onOpenAdmin}
                  className="h-10 px-3 sm:col-span-2 rounded-xl bg-[#FE2C55] hover:bg-[#e8244b] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>Administration NEXORA (Utilisateurs, Vidéos, Signalements, Règles)</span>
                </button>
              )}
            </div>
          </section>
        </div>
      )}

      {/* 5-icon Sub-navigation Tabs with authentic vector drawings & short underline */}
      <div className="border-b border-neutral-200/80 bg-white sticky top-12 z-10">
        <div className="max-w-4xl mx-auto grid grid-cols-5">
          {[
            { id: 'videos' as ProfileSubTab, label: 'Vidéos', icon: TTVideosSortIcon, wide: true },
            { id: 'drafts' as ProfileSubTab, label: 'Privées', icon: TTLockIcon, wide: false },
            { id: 'reposted' as ProfileSubTab, label: 'Republications', icon: TTRepostIcon, wide: false },
            { id: 'saved' as ProfileSubTab, label: 'Favoris', icon: TTBookmarkIcon, wide: false },
            { id: 'liked' as ProfileSubTab, label: "J'aime", icon: TTHeartIcon, wide: false },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = subTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-label={tab.label}
                onClick={() => {
                  if (tab.id === 'videos' && subTab === 'videos') {
                    setSortBarOpen((v) => !v);
                  } else {
                    setSortBarOpen(false);
                    setSubTab(tab.id);
                  }
                }}
                className={`relative h-11 flex items-center justify-center transition-colors cursor-pointer ${
                  active ? 'text-neutral-950' : 'text-neutral-400 hover:text-neutral-700'
                }`}
              >
                <Icon
                  className={tab.wide ? 'w-7 h-6' : 'w-[22px] h-[22px]'}
                  active={active}
                />
                {active && (
                  <span className="absolute bottom-0 left-1/2 -translate-x-1/2 w-11 h-[2.5px] rounded-full bg-neutral-950" />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Playlists / Category strip, sort toggle & dismissible private-videos banner (Vidéos tab) */}
      {subTab === 'videos' && (
        <div className="max-w-4xl mx-auto bg-white">
          {sortBarOpen && (
            <div className="px-3 py-2 border-b border-neutral-100 flex items-center gap-2 text-xs">
              <ArrowUpDown className="w-3.5 h-3.5 text-neutral-500 shrink-0" />
              <span className="text-neutral-500 font-medium">Trier :</span>
              <button
                type="button"
                onClick={() => {
                  setVideoSortOrder('recent');
                  setSortBarOpen(false);
                }}
                className={`h-7 px-2.5 rounded-full font-semibold cursor-pointer ${
                  videoSortOrder === 'recent'
                    ? 'bg-neutral-950 text-white'
                    : 'bg-neutral-100 text-neutral-700 hover:bg-neutral-200'
                }`}
              >
                Plus récentes
              </button>
              <button
                type="button"
                onClick={() => {
                  setVideoSortOrder('views');
                  setSortBarOpen(false);
                }}
                className={`h-7 px-2.5 rounded-full font-semibold cursor-pointer ${
                  videoSortOrder === 'views'
                    ? 'bg-neutral-950 text-white'
                    : 'bg-neutral-100 text-neutral-700 hover:bg-neutral-200'
                }`}
              >
                Plus vues
              </button>
            </div>
          )}

          {(myVideos.length > 0 || customPlaylists.length > 0) && (
            <div className="px-3 py-2.5 flex items-center gap-2 overflow-x-auto no-scrollbar">
              <button
                type="button"
                onClick={() => {
                  setActiveEditPlaylistId(null);
                  setPlaylistModalOpen(true);
                }}
                className="h-8 px-2.5 rounded-lg bg-[#F1F1F2] hover:bg-neutral-200 text-neutral-950 text-[12px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              >
                <ListPlus className="w-3.5 h-3.5 text-neutral-700" />
                <span>Gérer les listes de lecture</span>
              </button>

              <button
                type="button"
                onClick={() => setSelectedPlaylistKey('all')}
                className={`h-8 px-3 rounded-lg text-[12px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  selectedPlaylistKey === 'all'
                    ? 'bg-neutral-950 text-white'
                    : 'bg-[#F1F1F2] text-neutral-800 hover:bg-neutral-200'
                }`}
              >
                Toutes
              </button>

              {customPlaylists.map((pl) => {
                const key = `pl:${pl.id}`;
                const active = selectedPlaylistKey === key;
                return (
                  <button
                    key={pl.id}
                    type="button"
                    onClick={() => setSelectedPlaylistKey(active ? 'all' : key)}
                    className={`h-8 px-3 rounded-lg text-[12px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      active
                        ? 'bg-neutral-950 text-white'
                        : 'bg-[#F1F1F2] text-neutral-800 hover:bg-neutral-200'
                    }`}
                  >
                    {pl.name}
                  </button>
                );
              })}

              {autoTagChips.map((tag) => {
                const key = `tag:${tag}`;
                const active = selectedPlaylistKey === key;
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setSelectedPlaylistKey(active ? 'all' : key)}
                    className={`h-8 px-3 rounded-lg text-[12px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      active
                        ? 'bg-neutral-950 text-white'
                        : 'bg-[#F1F1F2] text-neutral-800 hover:bg-neutral-200'
                    }`}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>
          )}

          {!expiredBannerDismissed && isAuthenticated && (
            <div className="mx-3 mb-2 px-3 py-2 rounded-lg bg-[#F5F5F7] flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setSubTab('drafts')}
                className="flex-1 min-w-0 flex items-center gap-2 text-left text-[11.5px] font-medium text-neutral-700 hover:text-neutral-950 cursor-pointer"
              >
                <TTLockIcon className="w-3.5 h-3.5 text-neutral-600 shrink-0" />
                <span className="truncate">
                  Consulte les Stories expirées dans «&nbsp;Tes vidéos privées&nbsp;»
                </span>
              </button>
              <button
                type="button"
                onClick={dismissExpiredBanner}
                aria-label="Fermer ce message"
                className="w-6 h-6 rounded-full hover:bg-neutral-200/80 flex items-center justify-center text-neutral-500 shrink-0 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      )}

      {/* Content Grid — tight edge-to-edge 3:4 grid matching reference screenshot */}
      <div className="max-w-4xl mx-auto p-0 sm:p-4">
        {subTab === 'drafts' ? (
          myPrivateVideos.length === 0 && drafts.length === 0 ? (
            <div className="py-16 text-center text-sm text-neutral-500">
              Aucune vidéo privée ou brouillon enregistré.
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-[1.5px] sm:gap-2">
              {myPrivateVideos.map((vid) => {
                const videoSrc = vid.videoUrl || vid.videoDataUrl;
                return (
                  <div
                    key={vid.id}
                    className="relative aspect-[3/4] bg-neutral-950 sm:rounded-lg overflow-hidden group"
                  >
                    <button
                      type="button"
                      onClick={() => onSelectVideo(vid.id)}
                      className="w-full h-full cursor-pointer block"
                    >
                      {vid.imageUrl ? (
                        <img
                          src={buildAdaptiveMediaUrl(vid.imageUrl, '240p') || vid.imageUrl}
                          alt={vid.description}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover object-center"
                        />
                      ) : videoSrc ? (
                        <video
                          src={buildAdaptiveMediaUrl(videoSrc, '240p') || videoSrc}
                          poster={buildAdaptiveMediaUrl(videoSrc, '240p', { poster: true })}
                          muted
                          preload="none"
                          playsInline
                          className="w-full h-full object-cover object-center"
                        />
                      ) : (
                        <div className="w-full h-full bg-neutral-900 flex items-center justify-center p-2 text-white text-xs font-semibold text-center">
                          {vid.description}
                        </div>
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/25" />
                      <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-black/70 text-[10px] font-bold text-white inline-flex items-center gap-1">
                        <TTLockIcon className="w-2.5 h-2.5" />
                        Privée
                      </span>
                      <div className="absolute bottom-1.5 left-2 flex items-center gap-1 text-white text-[12px] font-semibold tabular-nums drop-shadow">
                        <TTPlayOutlineIcon className="w-3.5 h-3.5" />
                        <span>{formatViews(vid.viewsCount)}</span>
                      </div>
                    </button>
                  </div>
                );
              })}
              {drafts.map((draft) => (
                <div
                  key={draft.id}
                  className="relative aspect-[3/4] bg-neutral-900 sm:rounded-xl overflow-hidden text-left group"
                >
                  <button
                    type="button"
                    onClick={() => onLoadDraft(draft.id)}
                    className="w-full h-full text-left cursor-pointer"
                  >
                    {draft.imageUrl ? (
                      <img
                        src={draft.imageUrl}
                        alt={draft.description}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover object-center opacity-80 group-hover:scale-105 transition-transform"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center p-3 text-white text-xs font-semibold text-center">
                        {draft.description}
                      </div>
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/30" />
                    <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-black/70 text-[10px] font-bold text-white">
                      Brouillon · {draft.mode}
                    </span>
                    <div className="absolute bottom-2 left-2 right-2 text-[11px] text-white font-medium line-clamp-2">
                      {draft.description || 'Sans titre'}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteDraft(draft)}
                    aria-label="Supprimer le brouillon"
                    className="absolute top-2 right-2 z-10 w-7 h-7 rounded-full bg-black/75 hover:bg-[#FE2C55] text-white flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )
        ) : displayedVideos.length === 0 && !(subTab === 'videos' && drafts.length > 0) ? (
          <div className="py-16 text-center text-sm text-neutral-500">
            {subTab === 'reposted'
              ? 'Aucune vidéo rediffusée pour le moment.'
              : subTab === 'saved'
                ? 'Aucune vidéo enregistrée en favoris.'
                : subTab === 'liked'
                  ? 'Aucune vidéo aimée pour le moment.'
                  : 'Aucune vidéo publiée pour le moment.'}
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-[1.5px] sm:gap-2">
            {subTab === 'videos' && drafts.length > 0 && (() => {
              const firstDraft = drafts[0];
              return (
                <button
                  type="button"
                  onClick={() => setSubTab('drafts')}
                  className="relative aspect-[3/4] bg-neutral-900 sm:rounded-lg overflow-hidden text-left cursor-pointer group"
                >
                  {firstDraft.imageUrl ? (
                    <img
                      src={firstDraft.imageUrl}
                      alt="Brouillons"
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover object-center opacity-85 group-hover:scale-[1.03] transition-transform duration-300"
                    />
                  ) : firstDraft.videoUrl ? (
                    <video
                      src={firstDraft.videoUrl}
                      muted
                      preload="none"
                      playsInline
                      className="w-full h-full object-cover object-center opacity-85"
                    />
                  ) : (
                    <div className="w-full h-full bg-neutral-800 flex items-center justify-center p-2 text-white/80 text-xs font-semibold text-center">
                      {firstDraft.description || 'Brouillons'}
                    </div>
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/10 to-black/45" />
                  <span className="absolute top-1.5 left-2 text-white text-[12px] font-bold drop-shadow">
                    Brouillons: {drafts.length}
                  </span>
                  <div className="absolute bottom-1.5 left-2 flex items-center gap-1 text-white text-[11.5px] font-semibold tabular-nums drop-shadow">
                    <TTDraftStackIcon className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {firstDraft.durationSec > 0
                        ? `${Math.floor(firstDraft.durationSec / 60)}:${String(firstDraft.durationSec % 60).padStart(2, '0')}`
                        : firstDraft.mode}
                    </span>
                  </div>
                </button>
              );
            })()}
            {displayedVideos.map((vid) => {
              const videoSrc = vid.videoUrl || vid.videoDataUrl;
              const isPhotoTile = Boolean(vid.imageUrl && !videoSrc);
              const manageable = subTab === 'videos' && canManageVideo(vid);
              return (
                <div
                  key={vid.id}
                  className="relative aspect-[3/4] bg-neutral-950 sm:rounded-lg overflow-hidden group"
                >
                  <button
                    type="button"
                    onClick={() => onSelectVideo(vid.id)}
                    className="w-full h-full cursor-pointer block"
                  >
                    {vid.imageUrl ? (
                      <img
                        src={buildAdaptiveMediaUrl(vid.imageUrl, '240p') || vid.imageUrl}
                        alt={vid.description}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover object-center group-hover:scale-[1.03] transition-transform duration-300"
                      />
                    ) : videoSrc ? (
                      <video
                        src={buildAdaptiveMediaUrl(videoSrc, '240p') || videoSrc}
                        poster={buildAdaptiveMediaUrl(videoSrc, '240p', { poster: true })}
                        muted
                        preload="none"
                        playsInline
                        className="w-full h-full object-cover object-center group-hover:scale-[1.03] transition-transform duration-300"
                      />
                    ) : (
                      <div className="w-full h-full bg-gradient-to-br from-neutral-900 to-[#FE2C55]/35 flex items-center justify-center p-3 text-white text-xs font-bold text-center">
                        {vid.textOverlay || vid.description}
                      </div>
                    )}

                    <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/20" />

                    {isPhotoTile && (
                      <span
                        aria-hidden="true"
                        className="absolute top-2 right-2 text-white drop-shadow"
                      >
                        <TTCarouselStackIcon className="w-[17px] h-[17px]" />
                      </span>
                    )}

                    {subTab === 'videos' && (vid.isPinned || pinnedVideoIds.includes(vid.id)) ? (
                      <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-[#FE2C55] text-white text-[10px] font-bold shadow">
                        Épinglé
                      </span>
                    ) : vid.durationSec >= 60 ? (
                      <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-black/65 backdrop-blur-xs text-[10px] font-semibold text-white inline-flex items-center gap-1 tabular-nums">
                        {Math.floor(vid.durationSec / 60)}:{String(vid.durationSec % 60).padStart(2, '0')}
                      </span>
                    ) : null}

                    <div className="absolute bottom-1.5 left-2 flex items-center gap-1 text-white text-[12px] font-semibold tabular-nums drop-shadow">
                      <TTPlayOutlineIcon className="w-3.5 h-3.5" />
                      <span>{formatViews(vid.viewsCount)}</span>
                    </div>
                  </button>

                  {/* Single clean ⋯ menu button (shifted to bottom-right on photo tiles so carousel icon stays visible) */}
                  {manageable && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setManageMenuVideo(vid);
                      }}
                      aria-label="Gérer cette vidéo"
                      className={`absolute ${
                        isPhotoTile ? 'bottom-1.5 right-1.5' : 'top-1.5 right-1.5'
                      } z-10 w-7 h-7 rounded-full bg-black/55 hover:bg-black/80 backdrop-blur-xs text-white flex items-center justify-center cursor-pointer transition-colors`}
                    >
                      <MoreHorizontal className="w-4 h-4" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Edit Profile Full-Screen White Page */}
      {editOpen && (
        <div className="fixed inset-0 z-50 bg-white text-neutral-950 flex flex-col">
          {/* Sticky Top Bar */}
          <header className="sticky top-0 z-10 h-14 px-3 bg-white border-b border-neutral-100 flex items-center justify-between pt-[env(safe-area-inset-top)] shrink-0">
            <button
              type="button"
              onClick={() => setEditOpen(false)}
              aria-label="Retour"
              className="w-10 h-10 -ml-1 rounded-full hover:bg-neutral-100 flex items-center justify-center text-neutral-950 cursor-pointer transition-colors"
            >
              <ArrowLeft className="w-5 h-5" strokeWidth={2.2} />
            </button>
            <h3 className="font-display font-bold text-[16px] text-neutral-950">
              Modifier le profil
            </h3>
            <button
              type="submit"
              form="edit-profile-form"
              disabled={busyAction || uploadingAvatar}
              className="px-2.5 h-9 rounded-lg text-[14px] font-bold text-[#FE2C55] hover:bg-rose-50 disabled:opacity-40 cursor-pointer transition-colors"
            >
              {busyAction ? '...' : 'Enregistrer'}
            </button>
          </header>

          {/* Scrollable Form Body */}
          <form
            id="edit-profile-form"
            onSubmit={handleSaveProfile}
            className="flex-1 overflow-y-auto px-5 py-6 pb-[max(2.5rem,env(safe-area-inset-bottom))] max-w-lg w-full mx-auto space-y-6"
          >
            {/* Centered Avatar with translucent camera overlay */}
            <div className="flex flex-col items-center gap-2.5 pb-2">
              <label className="relative w-24 h-24 rounded-full overflow-hidden bg-neutral-950 border border-neutral-200 flex items-center justify-center cursor-pointer group">
                {editAvatar ? (
                  <img
                    src={editAvatar}
                    alt="Photo de profil"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <NexoraAvatarCrest size={92} />
                )}
                <span className="absolute inset-0 bg-black/35 group-hover:bg-black/45 flex items-center justify-center transition-colors">
                  {uploadingAvatar ? (
                    <Loader2 className="w-6 h-6 text-white animate-spin" />
                  ) : (
                    <Camera className="w-6 h-6 text-white drop-shadow" strokeWidth={2} />
                  )}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  disabled={uploadingAvatar}
                  onChange={handleAvatarFileChange}
                  className="hidden"
                />
              </label>
              <div className="flex items-center gap-3 text-[13px]">
                <label className="font-semibold text-neutral-950 hover:opacity-70 cursor-pointer">
                  Modifier la photo ou l&apos;avatar
                  <input
                    type="file"
                    accept="image/*"
                    disabled={uploadingAvatar}
                    onChange={handleAvatarFileChange}
                    className="hidden"
                  />
                </label>
                {editAvatar && (
                  <button
                    type="button"
                    onClick={() => setEditAvatar(undefined)}
                    className="text-neutral-500 hover:text-[#FE2C55] font-medium cursor-pointer"
                  >
                    Retirer
                  </button>
                )}
              </div>
            </div>

            {/* Clean hairline-divided rows */}
            <div className="divide-y divide-neutral-100 border-t border-b border-neutral-100">
              <div className="py-3.5 space-y-1.5">
                <label className="block text-[12px] font-semibold text-neutral-500">
                  Nom
                </label>
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full h-9 bg-transparent text-[15px] font-medium text-neutral-950 placeholder:text-neutral-400 focus:outline-none"
                />
              </div>

              <div className="py-3.5 space-y-1.5">
                <label className="block text-[12px] font-semibold text-neutral-500">
                  Nom d&apos;utilisateur
                </label>
                <input
                  type="text"
                  value={`@${profile.handle}`}
                  disabled
                  className="w-full h-9 bg-transparent text-[15px] text-neutral-500 focus:outline-none"
                />
              </div>

              <div className="py-3.5 space-y-1.5">
                <label className="block text-[12px] font-semibold text-neutral-500">
                  Lien du profil
                </label>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[14px] text-neutral-600 truncate">
                    nexora/{profile.handle}
                  </span>
                  <button
                    type="button"
                    onClick={async () => {
                      const url = `${window.location.origin}/?u=${encodeURIComponent(profile.handle)}`;
                      try {
                        await navigator.clipboard.writeText(url);
                      } catch {
                        // ignore clipboard errors
                      }
                      setProfileLinkCopied(true);
                      window.setTimeout(() => setProfileLinkCopied(false), 1800);
                    }}
                    className="h-8 px-3 rounded-lg bg-[#F1F1F2] hover:bg-neutral-200 text-neutral-950 text-[12px] font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0 transition-colors"
                  >
                    {profileLinkCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{profileLinkCopied ? 'Copié' : 'Copier'}</span>
                  </button>
                </div>
              </div>

              <div className="py-3.5 space-y-1.5">
                <label className="block text-[12px] font-semibold text-neutral-500">
                  Biographie
                </label>
                <textarea
                  rows={3}
                  value={editBio}
                  onChange={(e) => setEditBio(e.target.value)}
                  placeholder="Ajoute une biographie à ton profil"
                  className="w-full bg-transparent text-[15px] text-neutral-950 placeholder:text-neutral-400 focus:outline-none resize-none leading-relaxed"
                />
              </div>

              <div className="py-3.5 space-y-1.5">
                <label className="block text-[12px] font-semibold text-neutral-500">
                  Liens
                </label>
                <div className="flex items-center gap-2">
                  <Link2 className="w-4 h-4 text-neutral-400 shrink-0" />
                  <input
                    type="url"
                    value={editProfileLink}
                    onChange={(e) => setEditProfileLink(e.target.value)}
                    placeholder="Ajouter un site web ou un lien"
                    className="w-full h-9 bg-transparent text-[15px] text-neutral-950 placeholder:text-neutral-400 focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Compte Professionnel & Certification */}
            <div className="p-4 rounded-2xl bg-[#F8F8F8] border border-neutral-200/80 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <Briefcase className="w-4 h-4 text-[#20D5EC] shrink-0" />
                  <div>
                    <div className="text-[13px] font-bold text-neutral-950">
                      Compte Professionnel
                    </div>
                    <div className="text-[11px] text-neutral-500">
                      Active l&apos;accès à la certification du compte
                    </div>
                  </div>
                </div>
                {isOwnerAccount ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700">
                    <VerifiedBadge size={14} /> Actif
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      const next = !editIsPro;
                      setEditIsPro(next);
                      if (!next) setEditIsVerified(false);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                      editIsPro
                        ? 'bg-black text-white'
                        : 'bg-neutral-200 text-neutral-800 hover:bg-neutral-300'
                    }`}
                  >
                    {editIsPro ? 'Activé' : 'Activer'}
                  </button>
                )}
              </div>

              {(isOwnerAccount || editIsPro) && (
                <>
                  <div>
                    <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
                      Catégorie professionnelle
                    </label>
                    <select
                      value={editProCategory}
                      onChange={(e) => setEditProCategory(e.target.value)}
                      className="w-full h-10 px-3 rounded-xl border border-neutral-300 bg-white text-xs font-semibold text-neutral-900"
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

                  <div className="pt-2 border-t border-neutral-200 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <VerifiedBadge size={16} />
                      <div>
                        <div className="text-xs font-bold text-neutral-950">
                          Certification du compte
                        </div>
                        <div className="text-[11px] text-neutral-500">
                          {isOwnerAccount
                            ? 'Propriétaire certifié automatiquement'
                            : 'Affiche le badge certifié sur votre profil et vidéos'}
                        </div>
                      </div>
                    </div>
                    {isOwnerAccount ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0891b2]">
                        <ShieldCheck className="w-3.5 h-3.5" /> Certifié
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setEditIsVerified((v) => !v)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                          editIsVerified
                            ? 'bg-[#20D5EC] text-black'
                            : 'bg-black text-white hover:bg-neutral-800'
                        }`}
                      >
                        {editIsVerified ? 'Certifié ✓' : 'Certifier'}
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>
          </form>
        </div>
      )}

      {/* Edit Publication Modal */}
      {editingVideo && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-3xl p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-lg">
                Gérer la publication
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
                  await onEditVideo(editingVideo.id, editVideoDesc, editVideoMusic);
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
                  value={editVideoDesc}
                  onChange={(e) => setEditVideoDesc(e.target.value)}
                  className="w-full p-3 rounded-xl border border-neutral-300 text-base sm:text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Musique / Son
                </label>
                <input
                  type="text"
                  value={editVideoMusic}
                  onChange={(e) => setEditVideoMusic(e.target.value)}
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
            </form>
          </div>
        </div>
      )}

      {/* Confirm Delete Video Modal */}
      {confirmDeleteVideo && (
        <div className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white rounded-3xl p-5 space-y-4 shadow-2xl">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-2xl bg-[#FE2C55]/10 text-[#FE2C55] flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-display font-bold text-base">
                  Supprimer cette publication ?
                </h3>
                <p className="text-xs text-neutral-600 mt-1">
                  Cette action est irréversible. La vidéo sera définitivement retirée de votre profil et du fil public.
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

      {/* Confirm Delete Draft Modal */}
      {confirmDeleteDraft && (
        <div className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white rounded-3xl p-5 space-y-4 shadow-2xl">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-2xl bg-[#FE2C55]/10 text-[#FE2C55] flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-display font-bold text-base">
                  Supprimer ce brouillon ?
                </h3>
                <p className="text-xs text-neutral-600 mt-1">
                  Ce brouillon sera définitivement effacé.
                </p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteDraft(null)}
                className="h-11 rounded-xl bg-neutral-100 hover:bg-neutral-200 text-neutral-900 text-sm font-semibold cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteDraft(confirmDeleteDraft.id);
                  setConfirmDeleteDraft(null);
                }}
                className="h-11 rounded-xl bg-[#FE2C55] hover:bg-[#e8244b] text-white text-sm font-bold cursor-pointer"
              >
                Supprimer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Abonnements, Abonnés, Amis & Découverte Modal (TikTok style) */}
      {socialModalTab && (
        <div
          onClick={() => setSocialModalTab(null)}
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4 overflow-y-auto"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-[#121216] text-white border border-white/10 rounded-3xl p-5 space-y-4 shadow-2xl my-auto max-h-[85dvh] flex flex-col"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-lg flex items-center gap-2 text-white">
                <Users className="w-5 h-5 text-[#FE2C55]" />
                <span>{profile.displayName}</span>
              </h3>
              <button
                type="button"
                onClick={() => setSocialModalTab(null)}
                aria-label="Fermer"
                className="w-9 h-9 rounded-full hover:bg-white/10 text-neutral-300 flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-[#1c1c24]">
              <button
                type="button"
                onClick={() => setSocialModalTab('following')}
                aria-label={`Abonnements (${followingCountDisplay})`}
                className={`h-9 rounded-lg text-[10.5px] font-bold cursor-pointer whitespace-nowrap truncate px-1 transition-colors ${
                  socialModalTab === 'following'
                    ? 'bg-white/15 text-white'
                    : 'text-neutral-400 hover:text-neutral-200'
                }`}
              >
                Abonn. ({followingCountDisplay})
              </button>
              <button
                type="button"
                onClick={() => setSocialModalTab('followers')}
                className={`h-9 rounded-lg text-[10.5px] font-bold cursor-pointer whitespace-nowrap truncate px-1 transition-colors ${
                  socialModalTab === 'followers'
                    ? 'bg-white/15 text-white'
                    : 'text-neutral-400 hover:text-neutral-200'
                }`}
              >
                Abonnés ({followersCountDisplay})
              </button>
              <button
                type="button"
                onClick={() => setSocialModalTab('friends')}
                className={`h-9 rounded-lg text-[10.5px] font-bold cursor-pointer whitespace-nowrap truncate px-1 transition-colors ${
                  socialModalTab === 'friends'
                    ? 'bg-white/15 text-white'
                    : 'text-neutral-400 hover:text-neutral-200'
                }`}
              >
                Amis ({friendsCountDisplay})
              </button>
              <button
                type="button"
                onClick={() => setSocialModalTab('discover')}
                className={`h-9 rounded-lg text-[10.5px] font-bold cursor-pointer whitespace-nowrap truncate px-1 transition-colors ${
                  socialModalTab === 'discover'
                    ? 'bg-white/15 text-white'
                    : 'text-neutral-400 hover:text-neutral-200'
                }`}
              >
                Découvrir
              </button>
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={socialSearch}
                onChange={(e) => setSocialSearch(e.target.value)}
                placeholder="Rechercher un nom ou @identifiant..."
                className="w-full h-10 pl-9 pr-3 rounded-xl border border-white/10 bg-[#1c1c24] text-sm text-white placeholder:text-neutral-500 focus:outline-none focus:border-[#FE2C55]"
              />
            </div>

            {socialModalTab === 'discover' && (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSocialModalTab(null);
                    setQrModalOpen(true);
                  }}
                  className="h-10 rounded-xl bg-[#1c1c24] hover:bg-white/15 border border-white/10 text-xs font-bold text-white inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <QrCode className="w-4 h-4" />
                  <span>Utiliser un code QR</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleShareProfile()}
                  className="h-10 rounded-xl bg-[#1c1c24] hover:bg-white/15 border border-white/10 text-xs font-bold text-white inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Share2 className="w-4 h-4" />
                  <span>Inviter des ami(e)s</span>
                </button>
              </div>
            )}

            <div className="flex-1 overflow-y-auto space-y-2 pr-1">
              {(() => {
                const q = socialSearch.trim().toLowerCase();
                const list = people.filter((p) => {
                  if (socialModalTab === 'following' && !p.isFollowing) return false;
                  if (socialModalTab === 'followers' && !p.isFollower) return false;
                  if (socialModalTab === 'friends' && !p.isFriend) return false;
                  if (!q) return true;
                  return (
                    p.displayName.toLowerCase().includes(q) ||
                    p.handle.toLowerCase().includes(q)
                  );
                });
                if (list.length === 0) {
                  return (
                    <div className="py-10 text-center text-xs text-neutral-500 space-y-2">
                      <p>
                        {socialModalTab === 'following'
                          ? 'Vous ne suivez encore personne.'
                          : socialModalTab === 'followers'
                            ? 'Aucun abonné pour le moment.'
                            : socialModalTab === 'friends'
                              ? 'Ajoutez des créateurs en ami pour échanger ici.'
                              : 'Aucun créateur trouvé.'}
                      </p>
                      {socialModalTab !== 'discover' && (
                        <button
                          type="button"
                          onClick={() => setSocialModalTab('discover')}
                          className="px-3.5 py-2 rounded-xl bg-[#FE2C55] text-white text-xs font-semibold cursor-pointer"
                        >
                          Découvrir des créateurs
                        </button>
                      )}
                    </div>
                  );
                }
                return list.map((person) => {
                  const previewVids =
                    socialModalTab === 'discover'
                      ? videos
                          .filter(
                            (v) =>
                              v.authorHandle.toLowerCase() === person.handle.toLowerCase() &&
                              (!v.visibility || v.visibility === 'everyone') &&
                              !v.isHiddenByAdmin &&
                              Boolean(v.videoUrl || v.imageUrl)
                          )
                          .slice(0, 4)
                      : [];
                  return (
                  <div
                    key={person.handle}
                    className="p-3 rounded-2xl bg-[#1c1c24]/70 border border-white/10 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (onOpenCreatorProfile) {
                          setSocialModalTab(null);
                          onOpenCreatorProfile(person.handle);
                        }
                      }}
                      className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer hover:opacity-85 transition-opacity"
                    >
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
                        <div className="text-xs font-bold text-white truncate inline-flex items-center gap-1 max-w-full">
                          <span className="truncate hover:underline">{person.displayName}</span>
                          {person.isVerified && <VerifiedBadge size={12} />}
                        </div>
                        <div className="text-[11px] text-neutral-400 truncate">
                          {person.handle}
                          {person.isFollower ? ' · Vous suit' : ''}
                        </div>
                      </div>
                    </button>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          onToggleFollowHandle?.(person.handle, !person.isFollowing)
                        }
                        className={`h-8 px-2.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer ${
                          person.isFollowing
                            ? 'bg-white/10 hover:bg-white/20 text-white'
                            : 'bg-[#FE2C55] text-white'
                        }`}
                      >
                        {person.isFollowing ? (
                          <>
                            <UserMinus className="w-3 h-3" />
                            <span>Abonné(e)</span>
                          </>
                        ) : (
                          <span>
                            {person.isFollower ? 'Suivre en retour' : 'Suivre'}
                          </span>
                        )}
                      </button>
                      {onToggleFriendHandle && (
                        <button
                          type="button"
                          onClick={() =>
                            onToggleFriendHandle(person.handle, !person.isFriend)
                          }
                          aria-label={person.isFriend ? 'Retirer des amis' : 'Ajouter en ami'}
                          className={`h-8 px-2 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer ${
                            person.isFriend
                              ? 'bg-[#20D5EC]/20 text-[#20D5EC]'
                              : 'bg-white/10 hover:bg-white/20 text-white'
                          }`}
                        >
                          <UserCheck className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {onStartChatWithPerson && (person.isFollowing || person.isFriend) && (
                        <button
                          type="button"
                          onClick={() => {
                            setSocialModalTab(null);
                            onStartChatWithPerson(person);
                          }}
                          aria-label={`Message à ${person.displayName}`}
                          className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    </div>
                    {previewVids.length > 0 && (
                      <div className="grid grid-cols-4 gap-1">
                        {previewVids.map((pv) => {
                          const thumb =
                            buildAdaptiveMediaUrl(pv.thumbnailUrl, '240p') ||
                            buildAdaptiveMediaUrl(pv.imageUrl, '240p') ||
                            buildAdaptiveMediaUrl(pv.videoUrl, '240p', { poster: true });
                          return (
                            <button
                              key={pv.id}
                              type="button"
                              onClick={() => {
                                setSocialModalTab(null);
                                onSelectVideo(pv.id);
                              }}
                              className="relative aspect-[3/4] rounded-lg overflow-hidden bg-neutral-900 cursor-pointer"
                            >
                              {thumb && (
                                <img
                                  src={thumb}
                                  alt={pv.description}
                                  loading="lazy"
                                  className="w-full h-full object-cover"
                                />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                  );
                });
              })()}
            </div>
          </div>
        </div>
      )}

      {/* Total des J'aime Modal */}
      {likesInfoOpen && (
        <div
          onClick={() => setLikesInfoOpen(false)}
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xs bg-[#121216] text-white border border-white/10 rounded-3xl p-6 text-center space-y-4 shadow-2xl"
          >
            <div className="w-12 h-12 mx-auto rounded-full bg-[#FE2C55]/15 flex items-center justify-center">
              <Heart className="w-6 h-6 text-[#FE2C55] fill-[#FE2C55]" />
            </div>
            <div className="space-y-1.5">
              <h3 className="font-display font-bold text-lg text-white">
                Total des J&apos;aime
              </h3>
              <p className="text-sm text-neutral-300 leading-relaxed">
                {profile.displayName} a reçu{' '}
                <strong className="text-white font-bold tabular-nums">
                  {profile.likesCount.toLocaleString('fr-FR')}
                </strong>{' '}
                J&apos;aime sur{' '}
                <strong className="text-white font-bold tabular-nums">
                  {myVideos.length}
                </strong>{' '}
                {myVideos.length > 1 ? 'vidéos publiées' : 'vidéo publiée'}.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setLikesInfoOpen(false)}
              className="w-full h-11 rounded-xl bg-[#FE2C55] hover:bg-[#e8244b] text-white text-sm font-bold cursor-pointer transition-colors"
            >
              OK
            </button>
          </div>
        </div>
      )}

      {/* Slide-Over Profile Drawer Menu */}
      {profileDrawerOpen && (
        <div
          onClick={() => setProfileDrawerOpen(false)}
          className="fixed inset-0 z-50 bg-black/70 flex justify-end"
        >
          <aside
            onClick={(e) => e.stopPropagation()}
            aria-label="Menu du profil"
            className="w-[82vw] max-w-[340px] h-full bg-[#0b0b0f] border-l border-white/10 text-white p-4 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] overflow-y-auto space-y-3 shadow-2xl"
          >
            {/* Card 1: Portefeuille */}
            <div className="bg-[#16161e] border border-white/5 rounded-2xl overflow-hidden">
              <button
                type="button"
                onClick={() => {
                  setProfileDrawerOpen(false);
                  if (isOwnerAccount) onOpenOwnerEarnings();
                  else onOpenCreatorEarnings();
                }}
                className="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-white/5 text-left cursor-pointer"
              >
                <span className="flex items-center gap-3">
                  <Wallet className="w-5 h-5 text-neutral-300" />
                  <span className="text-[15px] font-bold text-white">
                    Portefeuille
                  </span>
                </span>
                <ChevronRight className="w-4 h-4 text-neutral-500" />
              </button>
              {isOwnerAccount && onOpenAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    setProfileDrawerOpen(false);
                    onOpenAdmin();
                  }}
                  className="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-white/5 border-t border-white/10 text-left cursor-pointer"
                >
                  <span className="flex items-center gap-3">
                    <ShieldCheck className="w-5 h-5 text-[#FE2C55]" />
                    <span className="text-[15px] font-bold text-white">
                      Administration NEXORA
                    </span>
                  </span>
                  <ChevronRight className="w-4 h-4 text-neutral-500" />
                </button>
              )}
            </div>

            {/* Card 2: Centre des activités & Vidéos hors ligne */}
            <div className="bg-[#16161e] border border-white/5 rounded-2xl overflow-hidden divide-y divide-white/10">
              <button
                type="button"
                onClick={() => {
                  setProfileDrawerOpen(false);
                  setActivityCenterOpen(true);
                }}
                className="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-white/5 text-left cursor-pointer"
              >
                <span className="flex items-center gap-3">
                  <Clock className="w-5 h-5 text-neutral-300" />
                  <span className="text-[15px] font-bold text-white">
                    Centre des activités
                  </span>
                </span>
                <ChevronRight className="w-4 h-4 text-neutral-500" />
              </button>

              <button
                type="button"
                onClick={() => void openOfflineModal()}
                className="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-white/5 text-left cursor-pointer"
              >
                <span className="flex items-center gap-3">
                  <CloudOff className="w-5 h-5 text-neutral-300" />
                  <span className="text-[15px] font-bold text-white">
                    Vidéos hors ligne
                  </span>
                </span>
                <ChevronRight className="w-4 h-4 text-neutral-500" />
              </button>
            </div>

            {/* Card 3: Ton code QR */}
            <div className="bg-[#16161e] border border-white/5 rounded-2xl overflow-hidden">
              <button
                type="button"
                onClick={() => {
                  setProfileDrawerOpen(false);
                  setQrModalOpen(true);
                }}
                className="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-white/5 text-left cursor-pointer"
              >
                <span className="flex items-center gap-3">
                  <QrCode className="w-5 h-5 text-neutral-300" />
                  <span className="text-[15px] font-bold text-white">
                    Ton code QR
                  </span>
                </span>
                <ChevronRight className="w-4 h-4 text-neutral-500" />
              </button>
            </div>

            {/* Card 4: NEXORA Studio */}
            <div className="bg-[#16161e] border border-white/5 rounded-2xl overflow-hidden">
              <button
                type="button"
                onClick={() => {
                  setProfileDrawerOpen(false);
                  onOpenStudio();
                }}
                className="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-white/5 text-left cursor-pointer"
              >
                <span className="flex items-center gap-3">
                  <Sparkles className="w-5 h-5 text-[#FE2C55]" />
                  <span className="text-[15px] font-bold text-white">
                    NEXORA Studio
                  </span>
                </span>
                <ChevronRight className="w-4 h-4 text-neutral-500" />
              </button>
            </div>

            {/* Card 4b: Pièces, Promouvoir & Boutique */}
            {onOpenCoinsModal && (
              <div className="bg-[#16161e] border border-white/5 rounded-2xl overflow-hidden divide-y divide-white/5">
                <button
                  type="button"
                  onClick={() => {
                    setProfileDrawerOpen(false);
                    onOpenCoinsModal('coins');
                  }}
                  className="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-white/5 text-left cursor-pointer"
                >
                  <span className="flex items-center gap-3">
                    <Coins className="w-5 h-5 text-amber-400" />
                    <span className="text-[15px] font-bold text-white">
                      Pièces et Recharge
                    </span>
                  </span>
                  <ChevronRight className="w-4 h-4 text-neutral-500" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setProfileDrawerOpen(false);
                    onOpenCoinsModal('promote');
                  }}
                  className="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-white/5 text-left cursor-pointer"
                >
                  <span className="flex items-center gap-3">
                    <TrendingUp className="w-5 h-5 text-[#FE2C55]" />
                    <span className="text-[15px] font-bold text-white">
                      Promouvoir une vidéo
                    </span>
                  </span>
                  <ChevronRight className="w-4 h-4 text-neutral-500" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setProfileDrawerOpen(false);
                    onOpenCoinsModal('shop');
                  }}
                  className="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-white/5 text-left cursor-pointer"
                >
                  <span className="flex items-center gap-3">
                    <ShoppingBag className="w-5 h-5 text-emerald-400" />
                    <span className="text-[15px] font-bold text-white">
                      Boutique
                    </span>
                  </span>
                  <ChevronRight className="w-4 h-4 text-neutral-500" />
                </button>
              </div>
            )}

            {/* Card 5: Paramètres et confidentialité */}
            {onOpenSettings && (
              <div className="bg-[#16161e] border border-white/5 rounded-2xl overflow-hidden">
                <button
                  type="button"
                  onClick={() => {
                    setProfileDrawerOpen(false);
                    onOpenSettings();
                  }}
                  className="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-white/5 text-left cursor-pointer"
                >
                  <span className="flex items-center gap-3">
                    <Settings className="w-5 h-5 text-neutral-300" />
                    <span className="text-[15px] font-bold text-white">
                      Paramètres et confidentialité
                    </span>
                  </span>
                  <ChevronRight className="w-4 h-4 text-neutral-400" />
                </button>
              </div>
            )}

            {/* Account Actions Card */}
            <div className="bg-white rounded-2xl overflow-hidden divide-y divide-neutral-100 mt-4">
              <button
                type="button"
                onClick={() => {
                  setProfileDrawerOpen(false);
                  onSwitchAccount();
                }}
                className="w-full px-4 py-3 flex items-center justify-between gap-3 hover:bg-neutral-50 text-left cursor-pointer"
              >
                <span className="flex items-center gap-3">
                  <LogIn className="w-4 h-4 text-neutral-600" />
                  <span className="text-sm font-semibold text-neutral-900">
                    {isAuthenticated ? 'Changer de compte' : 'Se connecter'}
                  </span>
                </span>
                <ChevronRight className="w-4 h-4 text-neutral-400" />
              </button>
              {isAuthenticated && (
                <button
                  type="button"
                  onClick={() => {
                    setProfileDrawerOpen(false);
                    onLogout();
                  }}
                  className="w-full px-4 py-3 flex items-center gap-3 hover:bg-neutral-50 text-left text-[#FE2C55] cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  <span className="text-sm font-semibold">Se déconnecter</span>
                </button>
              )}
            </div>
          </aside>
        </div>
      )}

      {/* Offline Cached Videos Modal */}
      {offlineModalOpen && (
        <div
          onClick={() => setOfflineModalOpen(false)}
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm bg-white text-neutral-950 rounded-3xl p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base flex items-center gap-2">
                <CloudOff className="w-4 h-4 text-[#FE2C55]" />
                <span>Vidéos hors ligne</span>
              </h3>
              <button
                type="button"
                onClick={() => setOfflineModalOpen(false)}
                aria-label="Fermer"
                className="w-8 h-8 rounded-full hover:bg-neutral-100 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 rounded-2xl bg-neutral-50 space-y-1.5 text-sm">
              <div className="flex justify-between">
                <span className="text-neutral-500">Vidéos en cache</span>
                <span className="font-bold font-mono-num">
                  {cacheMetrics ? cacheMetrics.cachedEntries : '...'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-neutral-500">Espace utilisé</span>
                <span className="font-bold font-mono-num">
                  {cacheMetrics
                    ? `${(cacheMetrics.cacheSizeBytes / (1024 * 1024)).toFixed(1)} Mo`
                    : '...'}
                </span>
              </div>
            </div>
            <p className="text-xs text-neutral-500">
              Les vidéos déjà visionnées sont conservées localement pour réduire votre consommation de données mobiles.
            </p>
            <button
              type="button"
              disabled={clearingCache}
              onClick={async () => {
                setClearingCache(true);
                try {
                  await clearSmartVideoCache();
                  setCacheMetrics({
                    cachedEntries: 0,
                    imageEntries: 0,
                    cacheSizeBytes: 0,
                    bytesDownloadedSession: 0,
                    bytesSavedEstimate: 0,
                    cacheHits: 0,
                  });
                } finally {
                  setClearingCache(false);
                }
              }}
              className="w-full h-11 rounded-full bg-black text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
            >
              {clearingCache ? 'Nettoyage...' : 'Vider le cache vidéo'}
            </button>
          </div>
        </div>
      )}

      {/* Shareable Profile QR / Link Card Modal */}
      {qrModalOpen && (
        <div
          onClick={() => setQrModalOpen(false)}
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm bg-white text-neutral-950 rounded-3xl p-6 text-center space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold">Ton code QR NEXORA</span>
              <button
                type="button"
                onClick={() => setQrModalOpen(false)}
                aria-label="Fermer"
                className="w-8 h-8 rounded-full hover:bg-neutral-100 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="mx-auto w-44 h-44 rounded-3xl bg-neutral-50 border border-neutral-200 flex flex-col items-center justify-center gap-2">
              <QrCode className="w-24 h-24 text-neutral-950" />
              <span className="text-xs font-bold text-[#FE2C55]">{profile.handle}</span>
            </div>
            <div className="space-y-0.5">
              <div className="font-display font-bold text-base inline-flex items-center gap-1">
                <span>{profile.displayName}</span>
                {isVerifiedAccount && <VerifiedBadge size={15} />}
              </div>
              <p className="text-xs text-neutral-500">
                Partage ce lien pour permettre aux autres utilisateurs de retrouver ton profil NEXORA.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={async () => {
                  const url = `${window.location.origin}/?u=${encodeURIComponent(profile.handle)}`;
                  try {
                    await navigator.clipboard.writeText(url);
                  } catch {
                    // ignore clipboard fallback
                  }
                  setQrCopied(true);
                  setTimeout(() => setQrCopied(false), 1800);
                }}
                className="h-10 rounded-full bg-neutral-100 hover:bg-neutral-200 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>{qrCopied ? 'Copié !' : 'Copier le lien'}</span>
              </button>
              <button
                type="button"
                onClick={async () => {
                  const url = `${window.location.origin}/?u=${encodeURIComponent(profile.handle)}`;
                  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
                    try {
                      await navigator.share({
                        title: `${profile.displayName} (${profile.handle}) · NEXORA`,
                        url,
                      });
                    } catch {
                      // cancelled
                    }
                  }
                }}
                className="h-10 rounded-full bg-black text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>Partager</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Clean Video Manage Bottom Sheet (Analyser / Modifier / Supprimer) */}
      {manageMenuVideo && (
        <div
          onClick={() => setManageMenuVideo(null)}
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm bg-white text-neutral-950 rounded-t-3xl sm:rounded-2xl p-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-2 shadow-2xl animate-sheet-up"
          >
            <div className="w-9 h-1 rounded-full bg-neutral-200 mx-auto mb-2 sm:hidden" />
            <p className="text-xs font-medium text-neutral-500 px-2 truncate">
              {manageMenuVideo.description || 'Publication NEXORA'}
            </p>
            <div className="divide-y divide-neutral-100 rounded-xl border border-neutral-200/80 overflow-hidden">
              <button
                type="button"
                onClick={() => {
                  const target = manageMenuVideo.id;
                  setManageMenuVideo(null);
                  togglePinVideo(target);
                }}
                className="w-full h-12 px-4 flex items-center gap-3 text-sm font-semibold text-neutral-950 hover:bg-neutral-50 cursor-pointer"
              >
                <Pin className="w-4.5 h-4.5 text-[#FE2C55]" />
                <span>
                  {pinnedVideoIds.includes(manageMenuVideo.id)
                    ? 'Désépingler la vidéo'
                    : 'Épingler en haut du profil'}
                </span>
              </button>
              {onOpenVideoAnalytics && (
                <button
                  type="button"
                  onClick={() => {
                    const target = manageMenuVideo.id;
                    setManageMenuVideo(null);
                    onOpenVideoAnalytics(target);
                  }}
                  className="w-full h-12 px-4 flex items-center gap-3 text-sm font-semibold text-neutral-950 hover:bg-neutral-50 cursor-pointer"
                >
                  <BarChart3 className="w-4.5 h-4.5 text-[#20D5EC]" />
                  <span>Données analytiques</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  const target = manageMenuVideo;
                  setManageMenuVideo(null);
                  setEditingVideo(target);
                  setEditVideoDesc(target.description);
                  setEditVideoMusic(target.musicTitle);
                }}
                className="w-full h-12 px-4 flex items-center gap-3 text-sm font-semibold text-neutral-950 hover:bg-neutral-50 cursor-pointer"
              >
                <Edit3 className="w-4.5 h-4.5 text-neutral-700" />
                <span>Modifier la publication</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = manageMenuVideo;
                  setManageMenuVideo(null);
                  setConfirmDeleteVideo(target);
                }}
                className="w-full h-12 px-4 flex items-center gap-3 text-sm font-semibold text-[#FE2C55] hover:bg-rose-50 cursor-pointer"
              >
                <Trash2 className="w-4.5 h-4.5" />
                <span>Supprimer la vidéo</span>
              </button>
            </div>
            <button
              type="button"
              onClick={() => setManageMenuVideo(null)}
              className="w-full h-11 rounded-xl bg-neutral-100 hover:bg-neutral-200 text-sm font-semibold text-neutral-800 cursor-pointer"
            >
              Annuler
            </button>
          </div>
        </div>
      )}

      <LiveEventsModal
        open={liveEventsOpen}
        userHandle={profile.handle}
        onClose={() => setLiveEventsOpen(false)}
      />

      {/* Real Centre des activités Modal */}
      {activityCenterOpen && (() => {
        const myLikedVideos = videos.filter((v) => v.isLiked);
        const mySavedVideos = videos.filter((v) => v.isBookmarked);
        const myPublishedVideos = videos.filter(
          (v) => v.authorHandle.toLowerCase() === profile.handle.toLowerCase()
        );
        const totalCommentsOnMine = myPublishedVideos.reduce(
          (sum, v) => sum + v.commentsCount,
          0
        );
        const myFollowingCount = people.filter((p) => p.isFollowing).length;
        const myFriendsCount = people.filter((p) => p.isFriend).length;

        return (
          <div
            onClick={() => setActivityCenterOpen(false)}
            className="fixed inset-0 z-50 bg-black/55 flex items-end sm:items-center justify-center p-0 sm:p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:max-w-md max-h-[85dvh] rounded-t-3xl sm:rounded-3xl bg-white text-neutral-950 p-5 space-y-4 overflow-y-auto shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <h2 className="font-display font-bold text-lg text-neutral-950 flex items-center gap-2">
                  <Clock className="w-5 h-5 text-[#FE2C55]" />
                  <span>Centre des activités</span>
                </h2>
                <button
                  type="button"
                  onClick={() => setActivityCenterOpen(false)}
                  aria-label="Fermer"
                  className="w-8 h-8 rounded-full bg-neutral-100 hover:bg-neutral-200 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Real activity summary grid */}
              <div className="grid grid-cols-3 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setActivityCenterOpen(false);
                    setSubTab('liked');
                  }}
                  className="p-3 rounded-2xl bg-neutral-50 border border-neutral-200/80 text-left cursor-pointer hover:bg-neutral-100"
                >
                  <Heart className="w-4 h-4 text-[#FE2C55] mb-1" />
                  <div className="font-display font-extrabold text-lg font-mono-num">
                    {myLikedVideos.length}
                  </div>
                  <div className="text-[11px] text-neutral-600">Aimées</div>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActivityCenterOpen(false);
                    setSubTab('saved');
                  }}
                  className="p-3 rounded-2xl bg-neutral-50 border border-neutral-200/80 text-left cursor-pointer hover:bg-neutral-100"
                >
                  <Bookmark className="w-4 h-4 text-yellow-500 mb-1" />
                  <div className="font-display font-extrabold text-lg font-mono-num">
                    {mySavedVideos.length}
                  </div>
                  <div className="text-[11px] text-neutral-600">Favoris</div>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActivityCenterOpen(false);
                    setSubTab('videos');
                  }}
                  className="p-3 rounded-2xl bg-neutral-50 border border-neutral-200/80 text-left cursor-pointer hover:bg-neutral-100"
                >
                  <Grid3X3 className="w-4 h-4 text-[#20D5EC] mb-1" />
                  <div className="font-display font-extrabold text-lg font-mono-num">
                    {myPublishedVideos.length}
                  </div>
                  <div className="text-[11px] text-neutral-600">Vidéos</div>
                </button>
              </div>

              {/* Account activity breakdown rows */}
              <div className="rounded-2xl border border-neutral-200/80 divide-y divide-neutral-100 overflow-hidden">
                <div className="px-4 py-3 flex items-center justify-between text-sm">
                  <span className="text-neutral-700 font-medium">Commentaires reçus</span>
                  <span className="font-mono-num font-bold text-neutral-950">
                    {totalCommentsOnMine}
                  </span>
                </div>
                <div className="px-4 py-3 flex items-center justify-between text-sm">
                  <span className="text-neutral-700 font-medium">Abonnements actifs</span>
                  <span className="font-mono-num font-bold text-neutral-950">
                    {Math.max(profile.followingCount, myFollowingCount)}
                  </span>
                </div>
                <div className="px-4 py-3 flex items-center justify-between text-sm">
                  <span className="text-neutral-700 font-medium">Amis mutuels</span>
                  <span className="font-mono-num font-bold text-neutral-950">
                    {myFriendsCount}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setActivityCenterOpen(false);
                    setSubTab('drafts');
                  }}
                  className="w-full px-4 py-3 flex items-center justify-between text-sm hover:bg-neutral-50 cursor-pointer"
                >
                  <span className="text-neutral-700 font-medium">Brouillons enregistrés</span>
                  <span className="font-mono-num font-bold text-neutral-950 inline-flex items-center gap-1">
                    {drafts.length}
                    <ChevronRight className="w-4 h-4 text-neutral-400" />
                  </span>
                </button>
              </div>

              {/* Recent saved/liked videos preview */}
              {mySavedVideos.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-xs font-bold uppercase tracking-wide text-neutral-500">
                    Enregistrées récemment
                  </h3>
                  <div className="space-y-1.5">
                    {mySavedVideos.slice(0, 4).map((vid) => (
                      <button
                        key={vid.id}
                        type="button"
                        onClick={() => {
                          setActivityCenterOpen(false);
                          onSelectVideo(vid.id);
                        }}
                        className="w-full p-2.5 rounded-xl bg-neutral-50 hover:bg-neutral-100 flex items-center justify-between gap-2 text-left cursor-pointer"
                      >
                        <span className="text-xs font-semibold text-neutral-900 truncate">
                          {vid.title || vid.description || 'Vidéo Nexora'}
                        </span>
                        <ChevronRight className="w-4 h-4 text-neutral-400 shrink-0" />
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  setActivityCenterOpen(false);
                  onOpenStudio();
                }}
                className="w-full h-11 rounded-xl bg-black text-white text-sm font-bold cursor-pointer"
              >
                Ouvrir les statistiques Nexora Studio
              </button>
            </div>
          </div>
        );
      })()}

      {/* Editable Profile Status Note Modal ("Comment ça va ?") */}
      {noteModalOpen && (
        <div
          onClick={() => setNoteModalOpen(false)}
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-sm bg-white text-neutral-950 rounded-t-3xl sm:rounded-3xl p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base">
                Ta note de profil
              </h3>
              <button
                type="button"
                onClick={() => setNoteModalOpen(false)}
                aria-label="Fermer"
                className="w-8 h-8 rounded-full hover:bg-neutral-100 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-neutral-500">
              Partage une courte pensée visible au-dessus de ta photo de profil.
            </p>
            <input
              type="text"
              maxLength={60}
              value={noteDraft}
              onChange={(e) => setNoteDraft(e.target.value)}
              placeholder="Comment ça va ?"
              autoFocus
              className="w-full h-11 px-3.5 rounded-xl bg-neutral-100 border border-neutral-200 text-sm text-neutral-950 placeholder:text-neutral-400 focus:outline-none focus:border-neutral-950"
            />
            <div className="flex items-center justify-between text-[11px] text-neutral-400">
              <button
                type="button"
                onClick={() => {
                  setNoteModalOpen(false);
                  onAddStoryClick();
                }}
                className="font-semibold text-[#FE2C55] hover:underline cursor-pointer"
              >
                Ou publier une Story
              </button>
              <span className="tabular-nums">{noteDraft.length}/60</span>
            </div>
            <div className="flex items-center gap-2">
              {profileNote && (
                <button
                  type="button"
                  onClick={() => saveProfileNote('')}
                  className="h-11 px-4 rounded-xl bg-neutral-100 hover:bg-neutral-200 text-sm font-semibold text-neutral-700 cursor-pointer"
                >
                  Effacer
                </button>
              )}
              <button
                type="button"
                onClick={() => saveProfileNote(noteDraft)}
                className="flex-1 h-11 rounded-xl bg-neutral-950 hover:bg-neutral-800 text-white text-sm font-bold cursor-pointer"
              >
                Enregistrer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Playlists Manager Modal ("Gérer les listes de lecture") */}
      {playlistModalOpen && (() => {
        const editingPl = customPlaylists.find((p) => p.id === activeEditPlaylistId) || null;
        return (
          <div
            onClick={() => setPlaylistModalOpen(false)}
            className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:max-w-md max-h-[82dvh] bg-white text-neutral-950 rounded-t-3xl sm:rounded-3xl p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] flex flex-col gap-4 shadow-2xl overflow-hidden"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-display font-bold text-base inline-flex items-center gap-2">
                  <FolderPlus className="w-4.5 h-4.5 text-[#FE2C55]" />
                  <span>
                    {editingPl ? editingPl.name : 'Listes de lecture'}
                  </span>
                </h3>
                <button
                  type="button"
                  onClick={() => setPlaylistModalOpen(false)}
                  aria-label="Fermer"
                  className="w-8 h-8 rounded-full hover:bg-neutral-100 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {!editingPl ? (
                <>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const clean = newPlaylistName.trim().slice(0, 30);
                      if (!clean) return;
                      const created = {
                        id: `pl_${Date.now()}`,
                        name: clean,
                        videoIds: [],
                      };
                      persistPlaylists([created, ...customPlaylists]);
                      setNewPlaylistName('');
                      setActiveEditPlaylistId(created.id);
                      if (isAuthenticated) {
                        void apiFetch('/api/playlists', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ name: clean, videoIds: [] }),
                        })
                          .then((r) => (r.ok ? r.json() : null))
                          .then((data: { playlists?: Array<{ id: string; name: string; videoIds: string[] }>; playlist?: { id: string } } | null) => {
                            if (data?.playlists) {
                              persistPlaylists(data.playlists);
                              if (data.playlist?.id) setActiveEditPlaylistId(data.playlist.id);
                            }
                          })
                          .catch(() => {});
                      }
                    }}
                    className="flex items-center gap-2"
                  >
                    <input
                      type="text"
                      value={newPlaylistName}
                      onChange={(e) => setNewPlaylistName(e.target.value)}
                      placeholder="Nom de la liste (ex. Football)"
                      maxLength={30}
                      className="flex-1 h-10 px-3 rounded-xl bg-neutral-100 border border-neutral-200 text-sm focus:outline-none focus:border-neutral-950"
                    />
                    <button
                      type="submit"
                      className="h-10 px-4 rounded-xl bg-neutral-950 hover:bg-neutral-800 text-white text-xs font-bold whitespace-nowrap cursor-pointer"
                    >
                      Créer
                    </button>
                  </form>

                  <div className="flex-1 overflow-y-auto space-y-2 pr-0.5">
                    {customPlaylists.length === 0 ? (
                      <p className="text-xs text-neutral-500 text-center py-8">
                        Crée une liste pour regrouper tes vidéos par thème.
                      </p>
                    ) : (
                      customPlaylists.map((pl) => (
                        <div
                          key={pl.id}
                          className="p-3 rounded-xl bg-neutral-50 border border-neutral-200/80 flex items-center justify-between gap-2"
                        >
                          <button
                            type="button"
                            onClick={() => setActiveEditPlaylistId(pl.id)}
                            className="flex-1 min-w-0 text-left cursor-pointer"
                          >
                            <div className="text-sm font-bold text-neutral-950 truncate">
                              {pl.name}
                            </div>
                            <div className="text-[11px] text-neutral-500">
                              {pl.videoIds.length} vidéo{pl.videoIds.length > 1 ? 's' : ''}
                            </div>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              persistPlaylists(customPlaylists.filter((x) => x.id !== pl.id));
                              if (selectedPlaylistKey === `pl:${pl.id}`) {
                                setSelectedPlaylistKey('all');
                              }
                              if (isAuthenticated) {
                                void apiFetch(`/api/playlists/${encodeURIComponent(pl.id)}`, {
                                  method: 'DELETE',
                                }).catch(() => {});
                              }
                            }}
                            aria-label={`Supprimer ${pl.name}`}
                            className="w-8 h-8 rounded-full hover:bg-rose-50 text-neutral-400 hover:text-[#FE2C55] flex items-center justify-center cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => setActiveEditPlaylistId(null)}
                    className="self-start text-xs font-semibold text-neutral-600 hover:text-neutral-950 cursor-pointer"
                  >
                    ← Toutes les listes
                  </button>
                  <p className="text-xs text-neutral-500">
                    Sélectionne les vidéos à inclure dans cette liste :
                  </p>
                  <div className="flex-1 overflow-y-auto space-y-1.5 pr-0.5">
                    {myVideos.length === 0 ? (
                      <p className="text-xs text-neutral-500 text-center py-6">
                        Publie d&apos;abord une vidéo pour l&apos;ajouter ici.
                      </p>
                    ) : (
                      myVideos.map((vid) => {
                        const included = editingPl.videoIds.includes(vid.id);
                        return (
                          <button
                            key={vid.id}
                            type="button"
                            onClick={() => {
                              const nextIds = included
                                ? editingPl.videoIds.filter((id) => id !== vid.id)
                                : [...editingPl.videoIds, vid.id];
                              persistPlaylists(
                                customPlaylists.map((p) =>
                                  p.id === editingPl.id ? { ...p, videoIds: nextIds } : p
                                )
                              );
                              if (isAuthenticated) {
                                void apiFetch(`/api/playlists/${encodeURIComponent(editingPl.id)}`, {
                                  method: 'PATCH',
                                  headers: { 'Content-Type': 'application/json' },
                                  body: JSON.stringify({ videoIds: nextIds }),
                                }).catch(() => {});
                              }
                            }}
                            className={`w-full p-2.5 rounded-xl border flex items-center justify-between gap-2 text-left cursor-pointer transition-colors ${
                              included
                                ? 'bg-neutral-950 border-neutral-950 text-white'
                                : 'bg-white border-neutral-200 text-neutral-900 hover:bg-neutral-50'
                            }`}
                          >
                            <span className="text-xs font-semibold truncate">
                              {vid.title || vid.description || 'Vidéo NEXORA'}
                            </span>
                            {included && <Check className="w-4 h-4 shrink-0" />}
                          </button>
                        );
                      })
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedPlaylistKey(`pl:${editingPl.id}`);
                      setPlaylistModalOpen(false);
                    }}
                    className="w-full h-11 rounded-xl bg-[#FE2C55] hover:bg-[#e8244b] text-white text-sm font-bold cursor-pointer"
                  >
                    Afficher cette liste
                  </button>
                </>
              )}
            </div>
          </div>
        );
      })()}

    </div>
  );
}
