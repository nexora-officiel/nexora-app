import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Ban,
  Bell,
  BellOff,
  Check,
  Copy,
  Flag,
  Link2,
  MessageCircle,
  MoreHorizontal,
  Play,
  Share2,
  X,
} from 'lucide-react';
import { CreatorDirectoryItem, VideoPost } from '../types/nexora';
import { NexoraAvatarCrest, VerifiedBadge } from './NexoraLogo';
import { TTVideosSortIcon } from './TikTokIcons';
import { buildAdaptiveMediaUrl } from '../utils/videoEngine';
import { useBackHandler } from '../utils/backNavigation';
import { SocialConnectionsModal } from './ExplorePages';
import { apiFetch } from '../utils/apiClient';

interface PublicCreatorProfilePageProps {
  creatorHandle: string;
  videos: VideoPost[];
  people: CreatorDirectoryItem[];
  currentUserHandle?: string;
  originVideoId?: string;
  onClose: () => void;
  onSelectVideo: (videoId: string) => void;
  onToggleFollow: (handle: string, followed: boolean, fallbackVideoId?: string) => void;
  onOpenCreatorProfile?: (handle: string) => void;
  onStartChat?: (person: CreatorDirectoryItem) => void;
  onShareVideo?: (video: VideoPost) => void;
  blockedHandles?: string[];
  onBlockHandle?: (handle: string) => void;
}

interface RemoteCreatorProfileResponse {
  profile: CreatorDirectoryItem;
  isSelf: boolean;
  followersCount: number;
  followingCount: number;
  totalLikes: number;
  videosCount: number;
  videos: VideoPost[];
  followersList?: CreatorDirectoryItem[];
  followingList?: CreatorDirectoryItem[];
}

function formatCompact(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace('.', ',')} M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace('.', ',')} K`;
  return String(Math.max(0, Math.round(n)));
}

export function PublicCreatorProfilePage({
  creatorHandle,
  videos,
  people,
  currentUserHandle,
  originVideoId,
  onClose,
  onSelectVideo,
  onToggleFollow,
  onOpenCreatorProfile,
  onStartChat,
  onShareVideo,
  blockedHandles = [],
  onBlockHandle,
}: PublicCreatorProfilePageProps) {
  const normalizedHandle = creatorHandle.startsWith('@')
    ? creatorHandle
    : `@${creatorHandle}`;
  const handleLower = normalizedHandle.toLowerCase();

  const [sortMode, setSortMode] = useState<'recent' | 'views'>('recent');
  const [sortBarOpen, setSortBarOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);
  const [notifyEnabled, setNotifyEnabled] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(`nexora_creator_bell_${handleLower}`) === '1';
    } catch {
      return false;
    }
  });
  const [previewVideo, setPreviewVideo] = useState<VideoPost | null>(null);
  const [socialModalTab, setSocialModalTab] = useState<'following' | 'followers' | 'likes' | null>(null);
  const [optionsMenuOpen, setOptionsMenuOpen] = useState(false);
  const [profileToast, setProfileToast] = useState<string | null>(null);
  const [remoteData, setRemoteData] = useState<RemoteCreatorProfileResponse | null>(null);
  const [loadingRemote, setLoadingRemote] = useState(false);
  const [remoteNotFound, setRemoteNotFound] = useState(false);
  const [followOverride, setFollowOverride] = useState<{
    handleLower: string;
    isFollowing: boolean;
    delta: number;
  } | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const isBlocked = blockedHandles.some((h) => h.toLowerCase() === handleLower);

  const showProfileToast = (msg: string) => {
    setProfileToast(msg);
    window.setTimeout(() => setProfileToast(null), 2400);
  };

  useBackHandler(optionsMenuOpen, () => setOptionsMenuOpen(false));
  useBackHandler(Boolean(previewVideo), () => setPreviewVideo(null));
  useBackHandler(!previewVideo && !optionsMenuOpen, onClose);

  useEffect(() => {
    let active = true;
    setRemoteData(null);
    setRemoteNotFound(false);
    setFollowOverride(null);
    setLoadingRemote(true);
    try {
      setNotifyEnabled(
        window.localStorage.getItem(`nexora_creator_bell_${handleLower}`) === '1'
      );
    } catch {
      setNotifyEnabled(false);
    }
    scrollRef.current?.scrollTo({ top: 0 });
    setScrolled(false);

    apiFetch(`/api/creators/${encodeURIComponent(normalizedHandle)}`, {
      cache: 'no-store',
    })
      .then(async (res) => {
        if (!active) return;
        if (res.status === 404) {
          setRemoteNotFound(true);
          return;
        }
        if (!res.ok) return;
        const ct = res.headers.get('content-type') || '';
        if (!ct.includes('application/json')) return;
        const json = (await res.json()) as RemoteCreatorProfileResponse;
        if (active && json?.profile) {
          setRemoteData(json);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingRemote(false);
      });

    return () => {
      active = false;
    };
  }, [normalizedHandle, handleLower]);

  const pinnedSet = useMemo(() => {
    try {
      const raw = window.localStorage.getItem(`nexora_pinned_videos_${handleLower}`);
      const arr = raw ? (JSON.parse(raw) as string[]) : [];
      return new Set(Array.isArray(arr) ? arr : []);
    } catch {
      return new Set<string>();
    }
  }, [handleLower]);

  const creatorVideos = useMemo(() => {
    const localBase = videos.filter(
      (v) =>
        v.authorHandle.toLowerCase() === handleLower &&
        (!v.visibility || v.visibility === 'everyone') &&
        !v.isHiddenByAdmin &&
        Boolean(v.videoUrl || v.imageUrl)
    );
    const mergedMap = new Map<string, VideoPost>();
    for (const v of remoteData?.videos || []) {
      if (v.videoUrl || v.imageUrl) mergedMap.set(v.id, v);
    }
    for (const v of localBase) {
      mergedMap.set(v.id, v);
    }
    const base = Array.from(mergedMap.values());
    const sorted = [...base].sort((a, b) => {
      const aPin = a.isPinned || pinnedSet.has(a.id) ? 1 : 0;
      const bPin = b.isPinned || pinnedSet.has(b.id) ? 1 : 0;
      if (aPin !== bPin) return bPin - aPin;
      if (sortMode === 'views') return b.viewsCount - a.viewsCount;
      return (b.createdAt || 0) - (a.createdAt || 0);
    });
    return sorted;
  }, [videos, remoteData, handleLower, sortMode, pinnedSet]);

  const localPerson = useMemo(
    () => people.find((p) => p.handle.toLowerCase() === handleLower),
    [people, handleLower]
  );
  const creatorPerson = remoteData?.profile ?? localPerson;

  const firstVid = creatorVideos[0];
  const displayName =
    creatorPerson?.displayName || firstVid?.authorName || normalizedHandle;
  const avatar = creatorPerson?.avatarUrl || firstVid?.authorAvatar;
  const bio = creatorPerson?.bio || '';
  const isVerified = Boolean(
    creatorPerson?.isVerified || firstVid?.authorVerified || firstVid?.isOwner
  );
  const isSelf = Boolean(
    remoteData?.isSelf ||
      (currentUserHandle && currentUserHandle.toLowerCase() === handleLower)
  );
  const baseIsFollowed = Boolean(
    localPerson?.isFollowing ?? remoteData?.profile?.isFollowing ?? firstVid?.isFollowed
  );
  const activeOverride =
    followOverride && followOverride.handleLower === handleLower
      ? followOverride
      : null;
  const isFollowed = activeOverride ? activeOverride.isFollowing : baseIsFollowed;
  const baseFollowers =
    localPerson?.followersCount !== undefined && !remoteData
      ? localPerson.followersCount
      : (remoteData?.followersCount ?? localPerson?.followersCount ?? 0);
  const followersCount = Math.max(
    0,
    baseFollowers + (activeOverride ? activeOverride.delta : 0)
  );
  const followingCount = remoteData?.followingCount ?? 0;
  const totalLikes =
    creatorVideos.length > 0
      ? creatorVideos.reduce((s, v) => s + v.likesCount, 0)
      : (remoteData?.totalLikes ?? 0);

  const handleFollowPress = () => {
    const next = !isFollowed;
    const baseDelta = next ? (baseIsFollowed ? 0 : 1) : baseIsFollowed ? -1 : 0;
    setFollowOverride({ handleLower, isFollowing: next, delta: baseDelta });
    onToggleFollow(normalizedHandle, next, firstVid?.id);
  };

  const savedProfileLink = useMemo(() => {
    try {
      const val = window.localStorage.getItem(`nexora_profile_link_${handleLower}`);
      return val && /^https?:\/\//i.test(val) ? val : '';
    } catch {
      return '';
    }
  }, [handleLower]);

  useEffect(() => {
    return () => {
      if (longPressTimerRef.current !== null) {
        window.clearTimeout(longPressTimerRef.current);
      }
    };
  }, []);

  const toggleBell = () => {
    const next = !notifyEnabled;
    setNotifyEnabled(next);
    try {
      window.localStorage.setItem(`nexora_creator_bell_${handleLower}`, next ? '1' : '0');
    } catch {
      // ignore storage errors
    }
  };

  const handleShareProfile = async () => {
    const url = `${window.location.origin}/?u=${encodeURIComponent(normalizedHandle)}`;
    try {
      if (navigator.share) {
        await navigator.share({
          title: `${displayName} (${normalizedHandle}) · NEXORA`,
          text: `Découvre le profil de ${displayName} sur NEXORA`,
          url,
        });
        return;
      }
    } catch {
      // fallback to clipboard
    }
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // ignore clipboard errors
    }
    setCopiedShare(true);
    window.setTimeout(() => setCopiedShare(false), 1800);
  };

  const startLongPress = (v: VideoPost) => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
    }
    longPressTimerRef.current = window.setTimeout(() => {
      setPreviewVideo(v);
    }, 420);
  };

  const cancelLongPress = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black text-white flex flex-col">
      {/* Sticky top bar: [←] [compact avatar + name + Suivre on scroll] [🔔] [↷] */}
      <header
        className={`shrink-0 h-14 px-3 pt-[env(safe-area-inset-top)] flex items-center justify-between gap-2 transition-colors border-b ${
          scrolled ? 'bg-black/95 backdrop-blur-md border-white/10' : 'bg-black border-transparent'
        }`}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Retour"
          className="w-10 h-10 rounded-full hover:bg-white/10 flex items-center justify-center shrink-0 cursor-pointer"
        >
          <ArrowLeft className="w-6 h-6 text-white" />
        </button>

        <div className="flex-1 min-w-0 flex items-center justify-center gap-2">
          {scrolled && (
            <>
              <div className="w-7 h-7 rounded-full overflow-hidden bg-[#1c1c24] shrink-0 flex items-center justify-center">
                {avatar ? (
                  <img src={avatar} alt="" className="w-full h-full object-cover" />
                ) : (
                  <NexoraAvatarCrest size={26} />
                )}
              </div>
              {!isSelf && (
                <button
                  type="button"
                  onClick={handleFollowPress}
                  className={`h-8 px-4 rounded-full text-xs font-bold shrink-0 cursor-pointer transition-colors ${
                    isFollowed
                      ? 'bg-[#1c1c24] text-white hover:bg-[#2a2a35]'
                      : 'bg-[#FE2C55] text-white hover:bg-[#e8244b]'
                  }`}
                >
                  {isFollowed ? 'Abonné(e)' : 'Suivre'}
                </button>
              )}
            </>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={toggleBell}
            aria-label={notifyEnabled ? 'Désactiver les notifications' : 'Activer les notifications'}
            title={notifyEnabled ? 'Alertes activées' : 'Être averti des nouvelles vidéos'}
            className="w-9 h-9 rounded-full hover:bg-white/10 flex items-center justify-center cursor-pointer"
          >
            {notifyEnabled ? (
              <Bell className="w-5 h-5 text-[#FE2C55] fill-[#FE2C55]" />
            ) : (
              <BellOff className="w-5 h-5 text-white/80" />
            )}
          </button>
          <button
            type="button"
            onClick={() => void handleShareProfile()}
            aria-label="Partager le profil"
            className="w-9 h-9 rounded-full hover:bg-white/10 flex items-center justify-center cursor-pointer"
          >
            {copiedShare ? (
              <Check className="w-5 h-5 text-emerald-400" />
            ) : (
              <Share2 className="w-5 h-5 text-white/80" />
            )}
          </button>
        </div>
      </header>

      {/* Scrollable full-screen creator profile body */}
      <div
        ref={scrollRef}
        onScroll={(e) => setScrolled(e.currentTarget.scrollTop > 130)}
        className="flex-1 overflow-y-auto pb-[max(2rem,env(safe-area-inset-bottom))]"
      >
        <div className="max-w-xl mx-auto px-5 pt-3 pb-4 flex flex-col items-center text-center space-y-3">
          {/* Centered 92px circular avatar */}
          <div className="w-[92px] h-[92px] rounded-full overflow-hidden bg-[#1c1c24] border border-white/15 flex items-center justify-center shadow-sm">
            {avatar ? (
              <img src={avatar} alt={displayName} className="w-full h-full object-cover" />
            ) : creatorPerson?.isOwner ? (
              <NexoraAvatarCrest size={88} />
            ) : (
              <span className="font-display font-extrabold text-2xl text-white">
                {displayName.slice(0, 2).toUpperCase()}
              </span>
            )}
          </div>

          {/* Bold Name + @handle */}
          <div className="space-y-0.5">
            <h2 className="font-display font-extrabold text-[22px] leading-tight text-white inline-flex items-center gap-1.5">
              <span>{displayName}</span>
              {isVerified && <VerifiedBadge size={17} />}
            </h2>
            <p className="text-[13px] font-medium text-neutral-400">{normalizedHandle}</p>
          </div>

          {/* Centered 3 stats row: Abonnements | Abonnés | J'aime (TikTok layout) */}
          <div className="flex items-center justify-center gap-7 pt-1">
            <button
              type="button"
              onClick={() => setSocialModalTab('following')}
              className="flex flex-col items-center cursor-pointer active:opacity-70"
            >
              <span className="font-display font-extrabold text-[18px] text-white tabular-nums">
                {formatCompact(followingCount)}
              </span>
              <span className="text-[12px] text-neutral-400">Abonnements</span>
            </button>
            <button
              type="button"
              onClick={() => setSocialModalTab('followers')}
              className="flex flex-col items-center cursor-pointer active:opacity-70"
            >
              <span className="font-display font-extrabold text-[18px] text-white tabular-nums">
                {formatCompact(followersCount)}
              </span>
              <span className="text-[12px] text-neutral-400">Abonnés</span>
            </button>
            <button
              type="button"
              onClick={() => setSocialModalTab('likes')}
              className="flex flex-col items-center cursor-pointer active:opacity-70"
            >
              <span className="font-display font-extrabold text-[18px] text-white tabular-nums">
                {formatCompact(totalLikes)}
              </span>
              <span className="text-[12px] text-neutral-400">J&apos;aime</span>
            </button>
          </div>

          {/* Action Row: Suivre | Message | Partager */}
          <div className="w-full max-w-xs flex items-center justify-center gap-2 pt-1">
            {!isSelf ? (
              <button
                type="button"
                onClick={handleFollowPress}
                className={`flex-1 h-10 rounded-xl text-[14px] font-bold cursor-pointer transition-colors ${
                  isFollowed
                    ? 'bg-[#1c1c24] text-white hover:bg-[#2a2a35] border border-white/10'
                    : 'bg-[#FE2C55] text-white hover:bg-[#e8244b]'
                }`}
              >
                {isFollowed ? 'Abonné(e)' : 'Suivre'}
              </button>
            ) : (
              <button
                type="button"
                onClick={onClose}
                className="flex-1 h-10 rounded-xl bg-[#1c1c24] text-white border border-white/10 text-[14px] font-bold cursor-pointer"
              >
                Mon profil
              </button>
            )}
            {!isSelf && onStartChat && creatorPerson && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onStartChat(creatorPerson);
                }}
                className="flex-1 h-10 rounded-xl bg-[#1c1c24] hover:bg-[#2a2a35] border border-white/10 text-white text-[14px] font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <MessageCircle className="w-4 h-4" />
                <span>Message</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setOptionsMenuOpen(true)}
              aria-label="Plus d'options"
              className="w-10 h-10 rounded-xl bg-[#1c1c24] hover:bg-[#2a2a35] border border-white/10 text-white flex items-center justify-center shrink-0 cursor-pointer"
            >
              <MoreHorizontal className="w-4 h-4" />
            </button>
          </div>

          {/* Bio + optional clickable link */}
          {(bio || savedProfileLink) && (
            <div className="space-y-1 pt-0.5 max-w-sm">
              {bio && (
                <p className="text-[13.5px] text-neutral-200 whitespace-pre-line leading-relaxed">
                  {bio}
                </p>
              )}
              {savedProfileLink && (
                <a
                  href={savedProfileLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[13px] font-semibold text-[#25F4EE] hover:underline max-w-full truncate"
                >
                  <Link2 className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{savedProfileLink.replace(/^https?:\/\//i, '')}</span>
                </a>
              )}
            </div>
          )}
        </div>

        {/* Videos Sort Tab Header */}
        <div className="border-y border-white/10 flex flex-col items-center">
          <button
            type="button"
            onClick={() => setSortBarOpen((v) => !v)}
            className="h-11 px-8 border-b-2 border-white flex items-center gap-1.5 text-white cursor-pointer"
          >
            <TTVideosSortIcon className="w-5 h-5" />
          </button>
          {sortBarOpen && (
            <div className="w-full px-4 py-2 bg-[#121216] border-t border-white/10 flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setSortMode('recent');
                  setSortBarOpen(false);
                }}
                className={`h-8 px-3.5 rounded-full text-xs font-bold cursor-pointer ${
                  sortMode === 'recent'
                    ? 'bg-white text-black'
                    : 'bg-[#1c1c24] border border-white/10 text-neutral-300'
                }`}
              >
                Plus récentes
              </button>
              <button
                type="button"
                onClick={() => {
                  setSortMode('views');
                  setSortBarOpen(false);
                }}
                className={`h-8 px-3.5 rounded-full text-xs font-bold cursor-pointer ${
                  sortMode === 'views'
                    ? 'bg-white text-black'
                    : 'bg-[#1c1c24] border border-white/10 text-neutral-300'
                }`}
              >
                Plus vues
              </button>
            </div>
          )}
        </div>

        {/* Tight 3-column 3:4 Video Grid */}
        {creatorVideos.length === 0 ? (
          <div className="py-16 px-6 text-center text-sm text-neutral-400">
            {loadingRemote
              ? 'Chargement du profil...'
              : remoteNotFound && !localPerson
                ? 'Ce compte est introuvable ou a été supprimé.'
                : 'Aucune vidéo publique pour le moment.'}
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-[2px] bg-black pt-[2px]">
            {creatorVideos.map((cv) => {
              const thumb =
                buildAdaptiveMediaUrl(cv.thumbnailUrl, '240p') ||
                buildAdaptiveMediaUrl(cv.imageUrl, '240p') ||
                buildAdaptiveMediaUrl(cv.videoUrl, '240p', { poster: true });
              const isPinned = Boolean(cv.isPinned || pinnedSet.has(cv.id));
              const isJustWatched = Boolean(originVideoId && cv.id === originVideoId);
              return (
                <button
                  key={cv.id}
                  type="button"
                  onClick={() => {
                    onClose();
                    onSelectVideo(cv.id);
                  }}
                  onTouchStart={() => startLongPress(cv)}
                  onTouchEnd={cancelLongPress}
                  onTouchMove={cancelLongPress}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    setPreviewVideo(cv);
                  }}
                  className="relative aspect-[3/4] overflow-hidden bg-neutral-900 cursor-pointer group"
                >
                  {thumb ? (
                    <img
                      src={thumb}
                      alt={cv.description}
                      loading="lazy"
                      className="w-full h-full object-cover object-center group-hover:scale-[1.03] transition-transform duration-300"
                    />
                  ) : (
                    <div className="w-full h-full bg-gradient-to-br from-neutral-800 to-neutral-950 flex items-center justify-center p-2 text-[10px] text-white text-center font-semibold">
                      {(cv.title || cv.description).slice(0, 32)}
                    </div>
                  )}

                  {/* Top-left pink Épinglé badge */}
                  {isPinned && (
                    <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-[#FE2C55] text-white text-[10px] font-bold shadow">
                      Épinglé
                    </span>
                  )}

                  {/* Center Vient d'être vue indicator */}
                  {isJustWatched && (
                    <span className="absolute inset-0 bg-black/35 flex items-center justify-center px-1.5">
                      <span className="px-2 py-1 rounded-full bg-black/75 text-white text-[10px] font-semibold inline-flex items-center gap-1 whitespace-nowrap">
                        <Play className="w-2.5 h-2.5 fill-white" />
                        <span>Vient d&apos;être vue</span>
                      </span>
                    </span>
                  )}

                  {/* Bottom-left view count */}
                  <span className="absolute bottom-1.5 left-1.5 text-[11px] font-bold text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)] flex items-center gap-0.5 tabular-nums">
                    <Play className="w-3 h-3 fill-white" />
                    {formatCompact(cv.viewsCount)}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Long-Press Floating Preview Card */}
      {previewVideo && (
        <div
          onClick={() => setPreviewVideo(null)}
          className="fixed inset-0 z-[60] bg-black/75 backdrop-blur-sm flex flex-col items-center justify-center p-5 gap-3"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[300px] rounded-3xl overflow-hidden bg-[#121216] shadow-2xl border border-white/15"
          >
            <div className="relative aspect-[9/14] bg-black">
              {previewVideo.videoUrl ? (
                <video
                  src={previewVideo.videoUrl}
                  autoPlay
                  loop
                  playsInline
                  className="w-full h-full object-cover"
                />
              ) : previewVideo.imageUrl ? (
                <img
                  src={previewVideo.imageUrl}
                  alt={previewVideo.description}
                  className="w-full h-full object-cover"
                />
              ) : null}
              <button
                type="button"
                onClick={() => setPreviewVideo(null)}
                aria-label="Fermer l'aperçu"
                className="absolute top-3 right-3 w-8 h-8 rounded-full bg-black/60 text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="px-4 py-2.5 bg-[#121216] text-white flex items-center justify-between gap-2">
              <span className="text-xs font-bold truncate">{normalizedHandle}</span>
              <button
                type="button"
                onClick={() => {
                  const vid = previewVideo;
                  setPreviewVideo(null);
                  onClose();
                  onSelectVideo(vid.id);
                }}
                className="text-xs font-bold text-[#25F4EE] cursor-pointer shrink-0"
              >
                Regarder
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              const vid = previewVideo;
              setPreviewVideo(null);
              if (onShareVideo) {
                onClose();
                onShareVideo(vid);
              }
            }}
            className="w-full max-w-[300px] h-12 rounded-2xl bg-[#1c1c24] border border-white/10 text-white px-4 flex items-center justify-between font-bold text-sm shadow-xl cursor-pointer"
          >
            <span className="inline-flex items-center gap-2">
              <Share2 className="w-4 h-4" />
              <span>Partager</span>
            </span>
            <Play className="w-4 h-4 text-neutral-400" />
          </button>
        </div>
      )}

      {socialModalTab && (
        <SocialConnectionsModal
          initialTab={socialModalTab}
          profileName={displayName}
          totalLikes={totalLikes}
          videosCount={creatorVideos.length}
          people={people}
          followingListOverride={remoteData?.followingList}
          followersListOverride={remoteData?.followersList}
          onClose={() => setSocialModalTab(null)}
          onSelectAccount={(h) => {
            setSocialModalTab(null);
            if (onOpenCreatorProfile) {
              onOpenCreatorProfile(h);
            }
          }}
          onToggleFollowHandle={(h, f) => onToggleFollow(h, f)}
        />
      )}
      {optionsMenuOpen && (
        <div
          onClick={() => setOptionsMenuOpen(false)}
          className="fixed inset-0 z-[75] bg-black/70 backdrop-blur-[2px] flex items-end justify-center p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-[#121216] border-t sm:border border-white/10 text-white rounded-t-3xl sm:rounded-3xl p-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-3 shadow-2xl animate-sheet-up"
          >
            <div className="sm:hidden w-10 h-1 rounded-full bg-white/20 mx-auto" />
            <div className="px-1 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="font-display font-bold text-sm text-white truncate">
                  {displayName}
                </p>
                <p className="text-[11px] text-neutral-400 truncate">{normalizedHandle}</p>
              </div>
              <button
                type="button"
                onClick={() => setOptionsMenuOpen(false)}
                aria-label="Fermer"
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/15 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="rounded-2xl bg-[#1c1c24] border border-white/10 overflow-hidden divide-y divide-white/10">
              <button
                type="button"
                onClick={() => {
                  setOptionsMenuOpen(false);
                  void handleShareProfile();
                }}
                className="w-full h-12 px-4 flex items-center gap-3 text-left text-[14px] font-semibold text-white hover:bg-white/5 cursor-pointer"
              >
                <Share2 className="w-4 h-4 text-neutral-200" />
                <span>Partager le profil</span>
              </button>
              <button
                type="button"
                onClick={async () => {
                  setOptionsMenuOpen(false);
                  const url = `${window.location.origin}/?u=${encodeURIComponent(normalizedHandle)}`;
                  try {
                    await navigator.clipboard.writeText(url);
                    showProfileToast('Lien du profil copié !');
                  } catch {
                    showProfileToast('Copie impossible sur cet appareil.');
                  }
                }}
                className="w-full h-12 px-4 flex items-center gap-3 text-left text-[14px] font-semibold text-white hover:bg-white/5 cursor-pointer"
              >
                <Copy className="w-4 h-4 text-neutral-200" />
                <span>Copier le lien</span>
              </button>
              {!isSelf && onBlockHandle && (
                <button
                  type="button"
                  onClick={() => {
                    setOptionsMenuOpen(false);
                    onBlockHandle(normalizedHandle);
                    showProfileToast(
                      isBlocked ? `${normalizedHandle} débloqué` : `${normalizedHandle} bloqué`
                    );
                  }}
                  className="w-full h-12 px-4 flex items-center gap-3 text-left text-[14px] font-semibold text-white hover:bg-white/5 cursor-pointer"
                >
                  <Ban className="w-4 h-4 text-amber-400" />
                  <span>{isBlocked ? 'Débloquer ce compte' : 'Bloquer ce compte'}</span>
                </button>
              )}
              {!isSelf && (
                <button
                  type="button"
                  onClick={async () => {
                    setOptionsMenuOpen(false);
                    try {
                      const res = await apiFetch('/api/reports', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                          targetType: 'user',
                          targetId: normalizedHandle,
                          targetHandle: normalizedHandle,
                          targetPreview: bio || displayName,
                          reason: 'Compte signalé depuis le profil public',
                        }),
                      });
                      if (res.ok) {
                        showProfileToast('Compte signalé à la modération.');
                      } else {
                        showProfileToast('Signalement impossible pour le moment.');
                      }
                    } catch {
                      showProfileToast('Erreur réseau lors du signalement.');
                    }
                  }}
                  className="w-full h-12 px-4 flex items-center gap-3 text-left text-[14px] font-semibold text-[#FE2C55] hover:bg-[#FE2C55]/10 cursor-pointer"
                >
                  <Flag className="w-4 h-4" />
                  <span>Signaler ce compte</span>
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => setOptionsMenuOpen(false)}
              className="w-full h-11 rounded-2xl bg-white/10 hover:bg-white/15 text-sm font-bold text-white cursor-pointer"
            >
              Annuler
            </button>
          </div>
        </div>
      )}

      {profileToast && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[80] px-4 py-2.5 rounded-full bg-neutral-900 border border-white/15 text-white text-xs font-semibold shadow-2xl whitespace-nowrap">
          {profileToast}
        </div>
      )}
    </div>
  );
}
