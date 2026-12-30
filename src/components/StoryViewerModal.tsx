import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  Plus,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { ResolvedVideoQuality, StoryItem, UserRole } from '../types/nexora';
import { NexoraAvatarCrest, VerifiedBadge } from './NexoraLogo';
import { buildAdaptiveMediaUrl } from '../utils/videoEngine';
import { apiFetch } from '../utils/apiClient';

interface StoryViewerModalProps {
  stories: StoryItem[];
  initialIndex?: number;
  currentUserHandle: string;
  currentUserRole: UserRole;
  videoQuality?: ResolvedVideoQuality;
  dataSaver?: boolean;
  onDeleteStory: (storyId: string) => Promise<void> | void;
  onAddStoryClick?: () => void;
  onClose: () => void;
}

function formatRelativeTime(ts: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return "à l'instant";
  const min = Math.floor(diffSec / 60);
  if (min < 60) return `il y a ${min} min`;
  const hrs = Math.floor(min / 60);
  return `il y a ${hrs} h`;
}

export function StoryViewerModal({
  stories,
  initialIndex = 0,
  currentUserHandle,
  currentUserRole,
  videoQuality = '480p',
  dataSaver = false,
  onDeleteStory,
  onAddStoryClick,
  onClose,
}: StoryViewerModalProps) {
  const [index, setIndex] = useState(
    Math.min(Math.max(0, initialIndex), Math.max(0, stories.length - 1))
  );
  const [progress, setProgress] = useState(0);
  const [paused, setPaused] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [replyBusy, setReplyBusy] = useState(false);
  const [storyFeedback, setStoryFeedback] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const showStoryFeedback = (msg: string) => {
    setStoryFeedback(msg);
    window.setTimeout(() => setStoryFeedback(null), 1800);
  };

  const handleReactStory = async (emoji: string) => {
    if (!current) return;
    try {
      const res = await apiFetch(`/api/stories/${encodeURIComponent(current.id)}/react`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ emoji }),
      });
      if (res.ok) {
        showStoryFeedback(`Réaction ${emoji} envoyée`);
      } else {
        showStoryFeedback('Connectez-vous pour réagir');
      }
    } catch {
      showStoryFeedback('Erreur réseau');
    }
  };

  const handleReplyStory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!current || !replyText.trim()) return;
    setReplyBusy(true);
    try {
      const res = await apiFetch(`/api/stories/${encodeURIComponent(current.id)}/reply`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: replyText.trim() }),
      });
      if (res.ok) {
        setReplyText('');
        showStoryFeedback('Réponse envoyée en message privé');
      } else {
        const d = (await res.json().catch(() => null)) as { error?: string } | null;
        showStoryFeedback(d?.error || 'Connectez-vous pour répondre');
      }
    } catch {
      showStoryFeedback('Erreur réseau');
    } finally {
      setReplyBusy(false);
    }
  };

  const safeIndex = Math.min(index, Math.max(0, stories.length - 1));
  const current = stories[safeIndex];

  useEffect(() => {
    if (stories.length === 0) {
      onClose();
    }
  }, [stories.length, onClose]);

  const goNext = () => {
    if (safeIndex < stories.length - 1) {
      setProgress(0);
      setIndex((i) => i + 1);
    } else {
      onClose();
    }
  };

  const goPrev = () => {
    if (safeIndex > 0) {
      setProgress(0);
      setIndex((i) => i - 1);
    } else {
      setProgress(0);
    }
  };

  // Auto-advance timer for image / text stories
  useEffect(() => {
    if (!current || paused || confirmDeleteId) return;
    if (current.mediaType === 'video' && current.videoUrl) return;

    const durationMs = 5000;
    const stepMs = 50;
    const id = window.setInterval(() => {
      setProgress((prev) => {
        const next = prev + (stepMs / durationMs) * 100;
        if (next >= 100) {
          window.clearInterval(id);
          if (safeIndex < stories.length - 1) {
            setIndex((i) => i + 1);
            return 0;
          }
          onClose();
          return 100;
        }
        return next;
      });
    }, stepMs);

    return () => window.clearInterval(id);
  }, [current?.id, current?.mediaType, current?.videoUrl, paused, confirmDeleteId, safeIndex, stories.length, onClose]);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    if (paused || confirmDeleteId) {
      el.pause();
    } else {
      el.play().catch(() => {});
    }
  }, [paused, confirmDeleteId, current?.id]);

  if (!current) return null;

  const canDelete =
    currentUserRole === 'owner' ||
    current.authorHandle.toLowerCase() === currentUserHandle.toLowerCase();

  return (
    <div className="fixed inset-0 z-50 bg-black text-white flex items-center justify-center select-none">
      <div className="relative w-full max-w-[460px] h-full sm:h-[92dvh] sm:rounded-3xl overflow-hidden bg-neutral-950 border border-neutral-800/80 flex flex-col">
        {/* Top segmented progress bars */}
        <div className="absolute top-0 left-0 right-0 z-30 pt-[max(0.75rem,env(safe-area-inset-top))] px-3 bg-gradient-to-b from-black/80 via-black/35 to-transparent pb-6">
          <div className="flex items-center gap-1.5 mb-3">
            {stories.map((s, idx) => {
              const fill =
                idx < safeIndex ? 100 : idx === safeIndex ? progress : 0;
              return (
                <div
                  key={s.id}
                  className="flex-1 h-1 rounded-full bg-white/25 overflow-hidden"
                >
                  <div
                    className="h-full bg-white transition-all duration-75"
                    style={{ width: `${fill}%` }}
                  />
                </div>
              );
            })}
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-full overflow-hidden border border-white/40 bg-black flex items-center justify-center shrink-0">
                {current.authorAvatar ? (
                  <img
                    src={current.authorAvatar}
                    alt={current.authorName}
                    className="w-full h-full object-cover"
                  />
                ) : current.authorHandle === '@nexora' ? (
                  <NexoraAvatarCrest size={36} />
                ) : (
                  <span className="font-display font-bold text-xs text-white">
                    {current.authorName.slice(0, 2).toUpperCase()}
                  </span>
                )}
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold text-white truncate inline-flex items-center gap-1 max-w-full">
                  <span className="truncate">{current.authorName}</span>
                  {(current.authorVerified ||
                    current.authorHandle.toLowerCase() === '@nexora') && (
                    <VerifiedBadge size={13} />
                  )}
                </div>
                <div className="text-[11px] text-white/75 truncate">
                  {current.authorHandle} · {formatRelativeTime(current.createdAt)}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {onAddStoryClick && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onAddStoryClick();
                  }}
                  className="h-8 px-2.5 rounded-full bg-white/15 hover:bg-white/25 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Story</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setPaused((p) => !p)}
                aria-label={paused ? 'Reprendre' : 'Pause'}
                className="w-8 h-8 rounded-full bg-black/50 hover:bg-black/75 flex items-center justify-center cursor-pointer"
              >
                {paused ? (
                  <Play className="w-4 h-4 fill-white" />
                ) : (
                  <Pause className="w-4 h-4" />
                )}
              </button>

              {canDelete && (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteId(current.id)}
                  aria-label="Supprimer cette story"
                  className="w-8 h-8 rounded-full bg-[#FE2C55]/85 hover:bg-[#FE2C55] flex items-center justify-center cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}

              <button
                type="button"
                onClick={onClose}
                aria-label="Fermer la story"
                className="w-8 h-8 rounded-full bg-black/50 hover:bg-black/75 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Media Content (hold anywhere to pause story) */}
        <div
          onPointerDown={() => setPaused(true)}
          onPointerUp={() => setPaused(false)}
          onPointerCancel={() => setPaused(false)}
          onPointerLeave={() => setPaused(false)}
          className="relative flex-1 flex items-center justify-center overflow-hidden touch-none"
        >
          {current.mediaType === 'video' && current.videoUrl ? (
            <video
              key={current.id}
              ref={videoRef}
              src={buildAdaptiveMediaUrl(current.videoUrl, videoQuality) || current.videoUrl}
              poster={buildAdaptiveMediaUrl(current.videoUrl, '240p', { poster: true })}
              autoPlay
              playsInline
              preload={dataSaver ? 'metadata' : 'auto'}
              style={{ filter: current.filterCss }}
              onTimeUpdate={(e) => {
                const el = e.currentTarget;
                if (el.duration > 0) {
                  setProgress(Math.min(100, (el.currentTime / el.duration) * 100));
                }
              }}
              onEnded={goNext}
              className="w-full h-full object-cover"
            />
          ) : current.imageUrl ? (
            <img
              key={current.id}
              src={buildAdaptiveMediaUrl(current.imageUrl, videoQuality) || current.imageUrl}
              alt={current.textOverlay || 'Story NEXORA'}
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              style={{ filter: current.filterCss }}
              className="w-full h-full object-cover"
            />
          ) : (
            <div
              className={`w-full h-full flex items-center justify-center p-8 text-center ${
                current.bgGradient ||
                'bg-gradient-to-br from-neutral-900 via-black to-[#FE2C55]/45'
              }`}
            >
              <p className="font-display font-extrabold text-2xl sm:text-3xl text-white leading-snug">
                {current.textOverlay}
              </p>
            </div>
          )}

          {current.textOverlay && current.mediaType !== 'text' && (
            <div className="absolute bottom-14 left-4 right-4 z-20 flex justify-center pointer-events-none">
              <div className="px-4 py-2.5 rounded-2xl bg-black/70 backdrop-blur-xs border border-white/15 text-sm font-bold text-white text-center shadow-lg">
                {current.textOverlay}
              </div>
            </div>
          )}

          {/* Left / Right Tap Navigation Zones */}
          <button
            type="button"
            onClick={goPrev}
            aria-label="Story précédente"
            className="absolute inset-y-20 left-0 w-1/3 z-20 cursor-pointer flex items-center justify-start pl-2 opacity-0 hover:opacity-100 transition-opacity"
          >
            {safeIndex > 0 && (
              <span className="w-8 h-8 rounded-full bg-black/50 flex items-center justify-center">
                <ChevronLeft className="w-5 h-5" />
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={goNext}
            aria-label="Story suivante"
            className="absolute inset-y-20 right-0 w-2/3 z-20 cursor-pointer flex items-center justify-end pr-2 opacity-0 hover:opacity-100 transition-opacity"
          >
            <span className="w-8 h-8 rounded-full bg-black/50 flex items-center justify-center">
              <ChevronRight className="w-5 h-5" />
            </span>
          </button>
        </div>

        {storyFeedback && (
          <div className="absolute bottom-24 left-1/2 -translate-x-1/2 z-40 px-3.5 py-1.5 rounded-full bg-black/80 text-white text-xs font-semibold shadow-lg whitespace-nowrap">
            {storyFeedback}
          </div>
        )}

        <div className="px-3.5 py-3 pb-[max(0.85rem,env(safe-area-inset-bottom))] bg-black/95 border-t border-neutral-900 space-y-2.5">
          {current.authorHandle.toLowerCase() !== currentUserHandle.toLowerCase() ? (
            <>
              <div className="flex items-center justify-between gap-1">
                {(['❤️', '🔥', '👏', '😂', '😮', '🙌'] as const).map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => void handleReactStory(emoji)}
                    className="flex-1 h-9 rounded-full bg-white/10 hover:bg-white/20 text-base flex items-center justify-center cursor-pointer active:scale-95 transition-transform"
                  >
                    {emoji}
                  </button>
                ))}
              </div>
              <form onSubmit={(e) => void handleReplyStory(e)} className="flex items-center gap-2">
                <input
                  type="text"
                  value={replyText}
                  onFocus={() => setPaused(true)}
                  onBlur={() => setPaused(false)}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder={`Répondre à ${current.authorName}...`}
                  className="flex-1 min-w-0 h-10 px-4 rounded-full bg-white/10 border border-white/20 text-sm text-white placeholder:text-white/60 focus:outline-none focus:border-white/50"
                />
                <button
                  type="submit"
                  disabled={replyBusy || !replyText.trim()}
                  aria-label="Envoyer la réponse"
                  className="w-10 h-10 rounded-full bg-[#FE2C55] disabled:opacity-40 text-white flex items-center justify-center cursor-pointer shrink-0"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </>
          ) : (
            <div className="flex items-center justify-between text-xs text-neutral-400 px-1">
              <span>Story 24h · NEXORA</span>
              <span>
                {safeIndex + 1} / {stories.length}
              </span>
            </div>
          )}
        </div>

        {/* Confirm Delete Story Modal */}
        {confirmDeleteId && (
          <div className="absolute inset-0 z-40 bg-black/80 backdrop-blur-xs flex items-center justify-center p-5">
            <div className="w-full max-w-sm bg-[#1c1c24] border border-white/10 text-white rounded-3xl p-5 space-y-4 shadow-2xl">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-2xl bg-[#FE2C55]/15 text-[#FE2C55] flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-display font-bold text-base text-white">
                    Supprimer cette story ?
                  </h3>
                  <p className="text-xs text-neutral-300 mt-1">
                    Cette story sera retirée immédiatement pour tous les utilisateurs.
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmDeleteId(null)}
                  className="h-11 rounded-xl bg-white/10 hover:bg-white/15 text-white text-sm font-semibold cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={async () => {
                    setDeleting(true);
                    try {
                      await onDeleteStory(confirmDeleteId);
                      setConfirmDeleteId(null);
                    } finally {
                      setDeleting(false);
                    }
                  }}
                  className="h-11 rounded-xl bg-[#FE2C55] hover:bg-[#e8244b] text-white text-sm font-bold cursor-pointer disabled:opacity-50"
                >
                  {deleting ? 'Suppression...' : 'Supprimer'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
