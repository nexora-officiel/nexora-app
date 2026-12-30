import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  BellOff,
  Check,
  Link2,
  MessageCircle,
  Play,
  Share2,
  UserPlus,
  X,
} from 'lucide-react';
import { CreatorDirectoryItem, VideoPost } from '../types/nexora';
import { NexoraAvatarCrest, VerifiedBadge } from './NexoraLogo';
import { TTVideosSortIcon } from './TikTokIcons';
import { buildAdaptiveMediaUrl } from '../utils/videoEngine';
import { useBackHandler } from '../utils/backNavigation';
import { SocialConnectionsModal } from './ExplorePages';

interface PublicCreatorProfilePageProps {
  creatorHandle: string;
  videos: VideoPost[];
  people: CreatorDirectoryItem[];
  originVideoId?: string;
  onClose: () => void;
  onSelectVideo: (videoId: string) => void;
  onToggleFollow: (handle: string, followed: boolean, fallbackVideoId?: string) => void;
  onStartChat?: (person: CreatorDirectoryItem) => void;
  onShareVideo?: (video: VideoPost) => void;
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
  originVideoId,
  onClose,
  onSelectVideo,
  onToggleFollow,
  onStartChat,
  onShareVideo,
}: PublicCreatorProfilePageProps) {
  const handleLower = creatorHandle.toLowerCase();
  const normalizedHandle = creatorHandle.startsWith('@')
    ? creatorHandle
    : `@${creatorHandle}`;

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
  const longPressTimerRef = useRef<number | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useBackHandler(Boolean(previewVideo), () => setPreviewVideo(null));
  useBackHandler(!previewVideo, onClose);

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
    const base = videos.filter(
      (v) =>
        v.authorHandle.toLowerCase() === handleLower &&
        (!v.visibility || v.visibility === 'everyone') &&
        !v.isHiddenByAdmin &&
        Boolean(v.videoUrl || v.imageUrl)
    );
    const sorted = [...base].sort((a, b) => {
      const aPin = a.isPinned || pinnedSet.has(a.id) ? 1 : 0;
      const bPin = b.isPinned || pinnedSet.has(b.id) ? 1 : 0;
      if (aPin !== bPin) return bPin - aPin;
      if (sortMode === 'views') return b.viewsCount - a.viewsCount;
      return (b.createdAt || 0) - (a.createdAt || 0);
    });
    return sorted;
  }, [videos, handleLower, sortMode, pinnedSet]);

  const creatorPerson = useMemo(
    () => people.find((p) => p.handle.toLowerCase() === handleLower),
    [people, handleLower]
  );

  const firstVid = creatorVideos[0];
  const displayName =
    creatorPerson?.displayName || firstVid?.authorName || normalizedHandle;
  const avatar = creatorPerson?.avatarUrl || firstVid?.authorAvatar;
  const bio = creatorPerson?.bio || '';
  const isVerified = Boolean(
    creatorPerson?.isVerified || firstVid?.authorVerified || firstVid?.isOwner
  );
  const isFollowed = Boolean(creatorPerson?.isFollowing ?? firstVid?.isFollowed);
  const totalLikes = creatorVideos.reduce((s, v) => s + v.likesCount, 0);
  const followersCount = creatorPerson?.followersCount ?? 0;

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
              <button
                type="button"
                onClick={() => onToggleFollow(normalizedHandle, !isFollowed, firstVid?.id)}
                className={`h-8 px-4 rounded-full text-xs font-bold shrink-0 cursor-pointer transition-colors ${
                  isFollowed
                    ? 'bg-[#1c1c24] text-white hover:bg-[#2a2a35]'
                    : 'bg-[#FE2C55] text-white hover:bg-[#e8244b]'
                }`}
              >
                {isFollowed ? 'Abonné(e)' : 'Suivre'}
              </button>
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

          {/* Centered 3 stats row: Vidéos | Abonnés | J'aime */}
          <div className="flex items-center justify-center gap-7 pt-1">
            <div className="flex flex-col items-center">
              <span className="font-display font-extrabold text-[18px] text-white tabular-nums">
                {creatorVideos.length}
              </span>
              <span className="text-[12px] text-neutral-400">Vidéos</span>
            </div>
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

          {/* Action Row: Suivre | Message | +👤 */}
          <div className="w-full max-w-xs flex items-center justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => onToggleFollow(normalizedHandle, !isFollowed, firstVid?.id)}
              className={`flex-1 h-10 rounded-xl text-[14px] font-bold cursor-pointer transition-colors ${
                isFollowed
                  ? 'bg-[#1c1c24] text-white hover:bg-[#2a2a35] border border-white/10'
                  : 'bg-[#FE2C55] text-white hover:bg-[#e8244b]'
              }`}
            >
              {isFollowed ? 'Abonné(e)' : 'Suivre'}
            </button>
            {onStartChat && creatorPerson && (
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
              onClick={() => void handleShareProfile()}
              aria-label="Partager ce créateur"
              className="w-10 h-10 rounded-xl bg-[#1c1c24] hover:bg-[#2a2a35] border border-white/10 text-white flex items-center justify-center shrink-0 cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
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
          <div className="py-16 text-center text-sm text-neutral-400">
            Aucune vidéo publique pour le moment.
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
          onClose={() => setSocialModalTab(null)}
          onToggleFollowHandle={(h, f) => onToggleFollow(h, f)}
        />
      )}
    </div>
  );
}
