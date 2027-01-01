import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Hash,
  Heart,
  Music,
  Pause,
  Play,
  Plus,
  Search,
  Share2,
  UserPlus,
  Users,
  Video,
  X,
} from 'lucide-react';
import { CreatorDirectoryItem, SoundTrack, VideoPost } from '../types/nexora';
import { NexoraAvatarCrest, VerifiedBadge } from './NexoraLogo';
import { buildAdaptiveMediaUrl } from '../utils/videoEngine';
import { useBackHandler } from '../utils/backNavigation';

function formatCompact(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace('.', ',')} M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace('.', ',')} K`;
  return String(Math.max(0, Math.round(n)));
}

/* -------------------------------------------------------------------------- */
/*  1. REAL FULL-SCREEN TIKTOK SOUND PAGE                                     */
/* -------------------------------------------------------------------------- */
interface SoundDetailPageProps {
  sourceVideo: VideoPost;
  allVideos: VideoPost[];
  onClose: () => void;
  onSelectVideo: (videoId: string) => void;
  onUseSound?: (sound: SoundTrack) => void;
}

export function SoundDetailPage({
  sourceVideo,
  allVideos,
  onClose,
  onSelectVideo,
  onUseSound,
}: SoundDetailPageProps) {
  useBackHandler(true, onClose);
  const [playing, setPlaying] = useState(false);
  const [copied, setCopied] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const soundTitle =
    sourceVideo.musicTitle || `Son original · ${sourceVideo.authorName}`;
  const audioSrc =
    sourceVideo.soundUrl ||
    (sourceVideo.videoUrl
      ? `/api/sounds/from-video/${encodeURIComponent(sourceVideo.id)}`
      : '');

  const matchingVideos = useMemo(() => {
    const keyTitle = soundTitle.trim().toLowerCase();
    const list = allVideos.filter((v) => {
      if (sourceVideo.soundId && v.soundId && v.soundId === sourceVideo.soundId) return true;
      if (v.id === sourceVideo.id) return true;
      return (v.musicTitle || '').trim().toLowerCase() === keyTitle;
    });
    return list;
  }, [allVideos, sourceVideo.id, sourceVideo.soundId, soundTitle]);

  const totalViews = matchingVideos.reduce((s, v) => s + (v.viewsCount || 0), 0);

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, []);

  const toggleAudio = () => {
    if (!audioSrc) return;
    if (!audioRef.current) {
      const a = new Audio(audioSrc);
      a.loop = true;
      a.onended = () => setPlaying(false);
      a.onerror = () => setPlaying(false);
      audioRef.current = a;
    }
    if (playing) {
      audioRef.current.pause();
      setPlaying(false);
    } else {
      audioRef.current
        .play()
        .then(() => setPlaying(true))
        .catch(() => setPlaying(false));
    }
  };

  const handleShare = async () => {
    const url = `${window.location.origin}/?sound=${encodeURIComponent(sourceVideo.id)}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: `${soundTitle} · NEXORA`, url });
        return;
      }
      await navigator.clipboard.writeText(url);
    } catch {
      // ignore
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div className="fixed inset-0 z-[70] bg-black text-white flex flex-col">
      <header className="shrink-0 h-14 px-3 pt-[env(safe-area-inset-top)] border-b border-white/10 flex items-center justify-between gap-2 bg-black">
        <button
          type="button"
          onClick={onClose}
          aria-label="Retour"
          className="w-10 h-10 rounded-full hover:bg-white/10 flex items-center justify-center cursor-pointer shrink-0"
        >
          <ArrowLeft className="w-6 h-6 text-white" />
        </button>
        <span className="font-display font-bold text-[15px] truncate">Son</span>
        <button
          type="button"
          onClick={() => void handleShare()}
          aria-label="Partager ce son"
          className="w-10 h-10 rounded-full hover:bg-white/10 flex items-center justify-center cursor-pointer shrink-0"
        >
          <Share2 className={`w-5 h-5 ${copied ? 'text-[#25F4EE]' : 'text-white'}`} />
        </button>
      </header>

      <div className="flex-1 overflow-y-auto pb-[max(5.5rem,env(safe-area-inset-bottom))]">
        <div className="max-w-xl mx-auto px-4 pt-5 pb-4 flex items-center gap-4">
          <button
            type="button"
            onClick={toggleAudio}
            disabled={!audioSrc}
            aria-label={playing ? 'Mettre le son en pause' : 'Écouter un extrait'}
            className="relative w-24 h-24 rounded-2xl bg-[#1c1c24] border border-white/15 overflow-hidden shrink-0 flex items-center justify-center cursor-pointer group"
          >
            {sourceVideo.authorAvatar ? (
              <img
                src={sourceVideo.authorAvatar}
                alt={sourceVideo.authorName}
                className="w-full h-full object-cover opacity-85 group-hover:scale-105 transition-transform"
              />
            ) : (
              <Music className="w-9 h-9 text-[#FE2C55]" />
            )}
            {audioSrc && (
              <span className="absolute inset-0 bg-black/40 flex items-center justify-center">
                {playing ? (
                  <Pause className="w-8 h-8 text-white fill-white" />
                ) : (
                  <Play className="w-8 h-8 text-white fill-white ml-0.5" />
                )}
              </span>
            )}
          </button>

          <div className="min-w-0 flex-1 space-y-1.5">
            <h1 className="font-display font-extrabold text-[18px] leading-tight line-clamp-2 text-white">
              {soundTitle}
            </h1>
            <div className="text-[13px] text-neutral-400 truncate inline-flex items-center gap-1 max-w-full">
              <span className="truncate">{sourceVideo.authorName}</span>
              {(sourceVideo.authorVerified || sourceVideo.isOwner) && (
                <VerifiedBadge size={13} />
              )}
            </div>
            <div className="text-[12px] text-neutral-500 tabular-nums">
              {matchingVideos.length} vidéo{matchingVideos.length > 1 ? 's' : ''} ·{' '}
              {formatCompact(totalViews)} vues
            </div>
          </div>
        </div>

        <div className="max-w-xl mx-auto px-4 pb-3 flex items-center justify-between text-xs text-neutral-400">
          <span>Vidéos avec ce son</span>
          {audioSrc && (
            <button
              type="button"
              onClick={toggleAudio}
              className="text-[#25F4EE] font-semibold cursor-pointer inline-flex items-center gap-1"
            >
              {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{playing ? 'Pause' : 'Écouter'}</span>
            </button>
          )}
        </div>

        <div className="max-w-xl mx-auto grid grid-cols-3 gap-[2px] bg-black">
          {matchingVideos.map((cv) => {
            const thumb =
              buildAdaptiveMediaUrl(cv.thumbnailUrl, '240p') ||
              buildAdaptiveMediaUrl(cv.imageUrl, '240p') ||
              buildAdaptiveMediaUrl(cv.videoUrl, '240p', { poster: true });
            return (
              <button
                key={cv.id}
                type="button"
                onClick={() => {
                  onClose();
                  onSelectVideo(cv.id);
                }}
                className="relative aspect-[3/4] overflow-hidden bg-neutral-900 cursor-pointer group"
              >
                {thumb ? (
                  <img
                    src={thumb}
                    alt={cv.description}
                    loading="lazy"
                    className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center p-2 text-[10px] text-white text-center font-semibold">
                    {(cv.title || cv.description).slice(0, 28)}
                  </div>
                )}
                {cv.id === sourceVideo.id && (
                  <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-[#FE2C55] text-white text-[9.5px] font-bold">
                    Original
                  </span>
                )}
                <span className="absolute bottom-1.5 left-1.5 text-[11px] font-bold text-white drop-shadow flex items-center gap-0.5 tabular-nums">
                  <Play className="w-3 h-3 fill-white" />
                  {formatCompact(cv.viewsCount)}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {onUseSound && audioSrc && (
        <div className="fixed bottom-0 inset-x-0 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] bg-gradient-to-t from-black via-black/95 to-transparent flex justify-center">
          <button
            type="button"
            onClick={() => {
              if (audioRef.current) {
                audioRef.current.pause();
              }
              onClose();
              onUseSound({
                id: sourceVideo.soundId || `vsnd-${sourceVideo.id}`,
                title: soundTitle,
                artist: sourceVideo.authorName,
                authorHandle: sourceVideo.authorHandle,
                audioUrl: audioSrc,
                durationSec: Math.max(1, sourceVideo.durationSec || 15),
                source: 'video',
                sourceVideoId: sourceVideo.id,
                license: 'original',
                usageCount: matchingVideos.length,
                createdAt: sourceVideo.createdAt || Date.now(),
              });
            }}
            className="h-12 px-7 rounded-full bg-[#FE2C55] hover:bg-[#e8244b] text-white text-[14px] font-bold inline-flex items-center gap-2 shadow-xl cursor-pointer active:scale-95 transition-transform"
          >
            <Video className="w-4 h-4" />
            <span>Utiliser ce son</span>
          </button>
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  2. REAL FULL-SCREEN TIKTOK HASHTAG PAGE                                   */
/* -------------------------------------------------------------------------- */
interface HashtagDetailPageProps {
  hashtag: string;
  allVideos: VideoPost[];
  onClose: () => void;
  onSelectVideo: (videoId: string) => void;
  onCreateWithHashtag?: (hashtag: string) => void;
}

export function HashtagDetailPage({
  hashtag,
  allVideos,
  onClose,
  onSelectVideo,
  onCreateWithHashtag,
}: HashtagDetailPageProps) {
  useBackHandler(true, onClose);
  const normalized = hashtag.startsWith('#') ? hashtag : `#${hashtag}`;
  const lowerClean = normalized.replace(/^#/, '').toLowerCase();

  const matchingVideos = useMemo(() => {
    return allVideos.filter((v) => {
      const inTags = (v.hashtags || []).some(
        (t) => t.replace(/^#/, '').toLowerCase() === lowerClean
      );
      if (inTags) return true;
      return (
        (v.description || '').toLowerCase().includes(`#${lowerClean}`) ||
        (v.title || '').toLowerCase().includes(`#${lowerClean}`)
      );
    });
  }, [allVideos, lowerClean]);

  const totalViews = matchingVideos.reduce((s, v) => s + (v.viewsCount || 0), 0);

  return (
    <div className="fixed inset-0 z-[70] bg-black text-white flex flex-col">
      <header className="shrink-0 h-14 px-3 pt-[env(safe-area-inset-top)] border-b border-white/10 flex items-center justify-between gap-2 bg-black">
        <button
          type="button"
          onClick={onClose}
          aria-label="Retour"
          className="w-10 h-10 rounded-full hover:bg-white/10 flex items-center justify-center cursor-pointer shrink-0"
        >
          <ArrowLeft className="w-6 h-6 text-white" />
        </button>
        <span className="font-display font-bold text-[15px] truncate">{normalized}</span>
        <div className="w-10" />
      </header>

      <div className="flex-1 overflow-y-auto pb-[max(5.5rem,env(safe-area-inset-bottom))]">
        <div className="max-w-xl mx-auto px-4 pt-5 pb-4 flex items-center gap-4">
          <div className="w-20 h-20 rounded-2xl bg-[#1c1c24] border border-white/15 flex items-center justify-center shrink-0">
            <Hash className="w-9 h-9 text-[#FE2C55]" />
          </div>
          <div className="min-w-0 flex-1 space-y-1">
            <h1 className="font-display font-extrabold text-[20px] leading-tight truncate text-white">
              {normalized}
            </h1>
            <div className="text-[13px] text-neutral-400 tabular-nums">
              {matchingVideos.length} vidéo{matchingVideos.length > 1 ? 's' : ''} ·{' '}
              {formatCompact(totalViews)} vues
            </div>
          </div>
        </div>

        {matchingVideos.length === 0 ? (
          <div className="py-16 px-6 text-center text-sm text-neutral-400">
            Aucune vidéo publique avec {normalized} pour le moment.
          </div>
        ) : (
          <div className="max-w-xl mx-auto grid grid-cols-3 gap-[2px] bg-black">
            {matchingVideos.map((cv) => {
              const thumb =
                buildAdaptiveMediaUrl(cv.thumbnailUrl, '240p') ||
                buildAdaptiveMediaUrl(cv.imageUrl, '240p') ||
                buildAdaptiveMediaUrl(cv.videoUrl, '240p', { poster: true });
              return (
                <button
                  key={cv.id}
                  type="button"
                  onClick={() => {
                    onClose();
                    onSelectVideo(cv.id);
                  }}
                  className="relative aspect-[3/4] overflow-hidden bg-neutral-900 cursor-pointer group"
                >
                  {thumb ? (
                    <img
                      src={thumb}
                      alt={cv.description}
                      loading="lazy"
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center p-2 text-[10px] text-white text-center font-semibold">
                      {(cv.title || cv.description).slice(0, 28)}
                    </div>
                  )}
                  <span className="absolute bottom-1.5 left-1.5 text-[11px] font-bold text-white drop-shadow flex items-center gap-0.5 tabular-nums">
                    <Play className="w-3 h-3 fill-white" />
                    {formatCompact(cv.viewsCount)}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {onCreateWithHashtag && (
        <div className="fixed bottom-0 inset-x-0 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] bg-gradient-to-t from-black via-black/95 to-transparent flex justify-center">
          <button
            type="button"
            onClick={() => {
              onClose();
              onCreateWithHashtag(normalized);
            }}
            className="h-12 px-7 rounded-full bg-[#FE2C55] hover:bg-[#e8244b] text-white text-[14px] font-bold inline-flex items-center gap-2 shadow-xl cursor-pointer active:scale-95 transition-transform"
          >
            <Plus className="w-4 h-4" />
            <span>Filmer avec {normalized}</span>
          </button>
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  3. REAL FOLLOWERS / FOLLOWING / LIKES MODAL                               */
/* -------------------------------------------------------------------------- */
interface SocialConnectionsModalProps {
  initialTab: 'following' | 'followers' | 'likes';
  profileName: string;
  totalLikes: number;
  videosCount: number;
  people: CreatorDirectoryItem[];
  followingListOverride?: CreatorDirectoryItem[];
  followersListOverride?: CreatorDirectoryItem[];
  onClose: () => void;
  onSelectAccount?: (handle: string) => void;
  onToggleFollowHandle?: (handle: string, followed: boolean) => void;
}

export function SocialConnectionsModal({
  initialTab,
  profileName,
  totalLikes,
  videosCount,
  people,
  followingListOverride,
  followersListOverride,
  onClose,
  onSelectAccount,
  onToggleFollowHandle,
}: SocialConnectionsModalProps) {
  useBackHandler(true, onClose);
  const [tab, setTab] = useState<'following' | 'followers' | 'likes'>(initialTab);
  const [query, setQuery] = useState('');

  const followingList = useMemo(
    () => followingListOverride ?? people.filter((p) => p.isFollowing),
    [followingListOverride, people]
  );
  const followersList = useMemo(
    () => followersListOverride ?? people.filter((p) => p.isFollower || p.isFriend),
    [followersListOverride, people]
  );

  const visibleList = useMemo(() => {
    const base = tab === 'following' ? followingList : followersList;
    const q = query.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (p) =>
        p.displayName.toLowerCase().includes(q) ||
        p.handle.toLowerCase().includes(q)
    );
  }, [tab, followingList, followersList, query]);

  if (tab === 'likes') {
    return (
      <div
        className="fixed inset-0 z-[70] bg-black/75 backdrop-blur-xs flex items-center justify-center p-5"
        onClick={onClose}
      >
        <div
          className="w-full max-w-xs rounded-3xl bg-[#121216] border border-white/10 text-white p-6 text-center space-y-4 shadow-2xl"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="w-12 h-12 rounded-full bg-[#FE2C55]/15 text-[#FE2C55] mx-auto flex items-center justify-center">
            <Heart className="w-6 h-6 fill-[#FE2C55]" />
          </div>
          <div className="space-y-1">
            <h3 className="font-display font-bold text-lg">Total des J&apos;aime</h3>
            <p className="text-xs text-neutral-400 leading-relaxed">
              {profileName} a reçu{' '}
              <strong className="text-white tabular-nums">{formatCompact(totalLikes)}</strong>{' '}
              J&apos;aime sur{' '}
              <strong className="text-white tabular-nums">{videosCount}</strong>{' '}
              vidéo{videosCount > 1 ? 's' : ''}.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-full h-11 rounded-xl bg-white/10 hover:bg-white/15 text-white text-sm font-bold cursor-pointer"
          >
            OK
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-[70] bg-black text-white flex flex-col">
      <header className="shrink-0 bg-black border-b border-white/10 pt-[env(safe-area-inset-top)]">
        <div className="h-14 px-3 flex items-center justify-between">
          <button
            type="button"
            onClick={onClose}
            aria-label="Retour"
            className="w-10 h-10 rounded-full hover:bg-white/10 flex items-center justify-center cursor-pointer"
          >
            <ArrowLeft className="w-6 h-6 text-white" />
          </button>
          <span className="font-display font-bold text-[15px] truncate">{profileName}</span>
          <div className="w-10" />
        </div>
        <div className="grid grid-cols-2">
          <button
            type="button"
            onClick={() => setTab('following')}
            className={`relative h-11 text-[13.5px] font-bold cursor-pointer ${
              tab === 'following' ? 'text-white' : 'text-neutral-500'
            }`}
          >
            Abonnements ({followingList.length})
            {tab === 'following' && (
              <span className="absolute bottom-0 left-8 right-8 h-[2px] rounded-full bg-white" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setTab('followers')}
            className={`relative h-11 text-[13.5px] font-bold cursor-pointer ${
              tab === 'followers' ? 'text-white' : 'text-neutral-500'
            }`}
          >
            Abonnés ({followersList.length})
            {tab === 'followers' && (
              <span className="absolute bottom-0 left-8 right-8 h-[2px] rounded-full bg-white" />
            )}
          </button>
        </div>
      </header>

      <div className="px-4 py-3 border-b border-white/10 bg-black">
        <div className="relative max-w-xl mx-auto">
          <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Rechercher un compte..."
            className="w-full h-10 pl-9 pr-9 rounded-xl bg-[#1c1c24] border border-white/10 text-sm text-white placeholder:text-neutral-500 focus:outline-none focus:ring-2 focus:ring-[#FE2C55]"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Effacer"
              className="w-6 h-6 rounded-full bg-white/15 absolute right-2 top-1/2 -translate-y-1/2 flex items-center justify-center cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto max-w-xl w-full mx-auto divide-y divide-white/10">
        {visibleList.length === 0 ? (
          <div className="py-16 px-6 text-center text-sm text-neutral-500 space-y-2">
            <Users className="w-8 h-8 mx-auto text-neutral-600" />
            <p>
              {tab === 'following'
                ? 'Aucun abonnement trouvé.'
                : 'Aucun abonné trouvé pour le moment.'}
            </p>
          </div>
        ) : (
          visibleList.map((acct) => (
            <div
              key={acct.handle}
              className="px-4 py-3 flex items-center justify-between gap-3"
            >
              <button
                type="button"
                onClick={() => {
                  if (onSelectAccount) {
                    onClose();
                    onSelectAccount(acct.handle);
                  }
                }}
                className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
              >
                <div className="w-11 h-11 rounded-full overflow-hidden bg-[#1c1c24] border border-white/10 flex items-center justify-center shrink-0">
                  {acct.avatarUrl ? (
                    <img
                      src={acct.avatarUrl}
                      alt={acct.displayName}
                      className="w-full h-full object-cover"
                    />
                  ) : acct.isOwner ? (
                    <NexoraAvatarCrest size={42} />
                  ) : (
                    <span className="text-xs font-bold text-white">
                      {acct.displayName.slice(0, 2).toUpperCase()}
                    </span>
                  )}
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-bold text-white inline-flex items-center gap-1 truncate max-w-full">
                    <span className="truncate">{acct.displayName}</span>
                    {acct.isVerified && <VerifiedBadge size={13} />}
                  </div>
                  <div className="text-xs text-neutral-400 truncate">
                    {acct.handle} · {formatCompact(acct.followersCount)} abonnés
                  </div>
                </div>
              </button>
              {onToggleFollowHandle && (
                <button
                  type="button"
                  onClick={() => onToggleFollowHandle(acct.handle, !acct.isFollowing)}
                  className={`h-8 px-3 rounded-lg text-xs font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer ${
                    acct.isFollowing
                      ? 'bg-[#1c1c24] border border-white/10 text-white'
                      : 'bg-[#FE2C55] text-white'
                  }`}
                >
                  {!acct.isFollowing && <UserPlus className="w-3.5 h-3.5" />}
                  <span>{acct.isFollowing ? 'Abonné(e)' : 'Suivre'}</span>
                </button>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
