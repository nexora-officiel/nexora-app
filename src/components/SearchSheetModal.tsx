import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Hash,
  Loader2,
  Music,
  Play,
  Search,
  TrendingUp,
  UserPlus,
  X,
} from 'lucide-react';
import { CreatorDirectoryItem, VideoPost } from '../types/nexora';
import { apiFetch } from '../utils/apiClient';
import { NexoraAvatarCrest, VerifiedBadge } from './NexoraLogo';

interface SearchHashtagItem {
  tag: string;
  videosCount: number;
  viewsCount: number;
}

interface SearchSoundItem {
  title: string;
  videosCount: number;
  sampleThumb?: string;
  sampleVideoId: string;
}

interface SearchResponse {
  accounts: CreatorDirectoryItem[];
  videos: VideoPost[];
  hashtags: SearchHashtagItem[];
  sounds: SearchSoundItem[];
  trends: SearchHashtagItem[];
}

type SearchTab = 'all' | 'accounts' | 'videos' | 'hashtags' | 'sounds' | 'trends';

interface SearchSheetModalProps {
  open: boolean;
  initialQuery?: string;
  onClose: () => void;
  onSelectVideo: (videoId: string) => void;
  onSelectAccount: (handle: string) => void;
  onToggleFollowHandle?: (handle: string, followed: boolean) => void;
}

function formatCompact(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace('.', ',')}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace('.', ',')}k`;
  return String(Math.max(0, Math.round(n || 0)));
}

export function SearchSheetModal({
  open,
  initialQuery = '',
  onClose,
  onSelectVideo,
  onSelectAccount,
  onToggleFollowHandle,
}: SearchSheetModalProps) {
  const [query, setQuery] = useState(initialQuery);
  const [tab, setTab] = useState<SearchTab>('all');
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<SearchResponse>({
    accounts: [],
    videos: [],
    hashtags: [],
    sounds: [],
    trends: [],
  });

  useEffect(() => {
    if (open) setQuery(initialQuery);
  }, [open, initialQuery]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      setLoading(true);
      void apiFetch(`/api/search?q=${encodeURIComponent(query.trim())}`)
        .then((res) => (res.ok ? res.json() : null))
        .then((data: SearchResponse | null) => {
          if (cancelled || !data) return;
          setResults({
            accounts: Array.isArray(data.accounts) ? data.accounts : [],
            videos: Array.isArray(data.videos) ? data.videos : [],
            hashtags: Array.isArray(data.hashtags) ? data.hashtags : [],
            sounds: Array.isArray(data.sounds) ? data.sounds : [],
            trends: Array.isArray(data.trends) ? data.trends : [],
          });
        })
        .catch(() => {})
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, 180);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, query]);

  if (!open) return null;

  const tabs: Array<{ id: SearchTab; label: string }> = [
    { id: 'all', label: 'Tout' },
    { id: 'accounts', label: 'Comptes' },
    { id: 'videos', label: 'Vidéos' },
    { id: 'hashtags', label: 'Hashtags' },
    { id: 'sounds', label: 'Sons' },
    { id: 'trends', label: 'Tendances' },
  ];

  return (
    <div className="fixed inset-0 z-50 bg-black text-white flex flex-col">
      {/* Top Search Header */}
      <header className="sticky top-0 z-10 bg-black border-b border-white/10 pt-[env(safe-area-inset-top)]">
        <div className="px-3 py-2.5 flex items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer la recherche"
            className="w-9 h-9 rounded-full hover:bg-white/10 flex items-center justify-center shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5 text-white" />
          </button>
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Rechercher comptes, vidéos, #hashtags, sons..."
              className="w-full h-10 pl-9 pr-9 rounded-xl bg-[#1c1c24] border border-white/10 text-sm text-white placeholder:text-neutral-500 focus:outline-none focus:ring-2 focus:ring-[#FE2C55]"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Effacer"
                className="w-6 h-6 rounded-full bg-white/15 text-white absolute right-2 top-1/2 -translate-y-1/2 flex items-center justify-center cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Category Tabs */}
        <div className="px-3 flex items-center gap-4 overflow-x-auto no-scrollbar border-t border-white/10">
          {tabs.map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`relative py-2.5 text-[13px] font-bold whitespace-nowrap cursor-pointer transition-colors ${
                  active ? 'text-white' : 'text-neutral-500 hover:text-neutral-200'
                }`}
              >
                {t.label}
                {active && (
                  <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-white rounded-full" />
                )}
              </button>
            );
          })}
        </div>
      </header>

      {/* Results */}
      <div className="flex-1 overflow-y-auto px-4 py-4 pb-[max(2rem,env(safe-area-inset-bottom))] space-y-6 max-w-2xl w-full mx-auto">
        {loading && (
          <div className="flex items-center justify-center py-6 text-neutral-400">
            <Loader2 className="w-5 h-5 animate-spin" />
          </div>
        )}

        {/* Trends */}
        {(tab === 'trends' || (tab === 'all' && !query.trim() && results.trends.length > 0)) && (
          <section className="space-y-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wide text-neutral-400 inline-flex items-center gap-1.5">
              <TrendingUp className="w-3.5 h-3.5 text-[#FE2C55]" />
              <span>Tendances</span>
            </h3>
            {results.trends.length === 0 ? (
              <p className="text-sm text-neutral-500">Aucune tendance disponible.</p>
            ) : (
              <div className="divide-y divide-white/10">
                {results.trends.map((item, idx) => (
                  <button
                    key={item.tag}
                    type="button"
                    onClick={() => {
                      setQuery(item.tag);
                      setTab('videos');
                    }}
                    className="w-full py-3 flex items-center justify-between gap-3 hover:bg-white/5 text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-5 text-xs font-bold text-[#FE2C55] tabular-nums">
                        {idx + 1}
                      </span>
                      <span className="text-sm font-bold text-white truncate">{item.tag}</span>
                    </div>
                    <span className="text-xs text-neutral-400 shrink-0 tabular-nums">
                      {formatCompact(item.viewsCount)} vues
                    </span>
                  </button>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Accounts */}
        {(tab === 'accounts' || (tab === 'all' && results.accounts.length > 0)) && (
          <section className="space-y-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wide text-neutral-400">
              Comptes
            </h3>
            {results.accounts.length === 0 ? (
              <p className="text-sm text-neutral-500">Aucun compte trouvé.</p>
            ) : (
              <div className="space-y-2.5">
                {(tab === 'all' ? results.accounts.slice(0, 4) : results.accounts).map((acct) => (
                  <div
                    key={acct.handle}
                    className="flex items-center justify-between gap-3"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onSelectAccount(acct.handle);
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
                ))}
              </div>
            )}
          </section>
        )}

        {/* Hashtags */}
        {tab === 'hashtags' && (
          <section className="space-y-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wide text-neutral-400">
              Hashtags
            </h3>
            {results.hashtags.length === 0 ? (
              <p className="text-sm text-neutral-500">Aucun hashtag trouvé.</p>
            ) : (
              <div className="divide-y divide-white/10">
                {results.hashtags.map((h) => (
                  <button
                    key={h.tag}
                    type="button"
                    onClick={() => {
                      setQuery(h.tag);
                      setTab('videos');
                    }}
                    className="w-full py-3 flex items-center justify-between gap-3 text-left cursor-pointer hover:bg-white/5"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-9 h-9 rounded-full bg-[#1c1c24] border border-white/10 flex items-center justify-center shrink-0">
                        <Hash className="w-4 h-4 text-white" />
                      </span>
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-white truncate">{h.tag}</div>
                        <div className="text-xs text-neutral-400">
                          {h.videosCount} vidéo(s)
                        </div>
                      </div>
                    </div>
                    <span className="text-xs text-neutral-400 shrink-0 tabular-nums">
                      {formatCompact(h.viewsCount)} vues
                    </span>
                  </button>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Sounds */}
        {(tab === 'sounds' || (tab === 'all' && results.sounds.length > 0 && query.trim().length > 0)) && (
          <section className="space-y-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wide text-neutral-400">
              Sons
            </h3>
            {results.sounds.length === 0 ? (
              <p className="text-sm text-neutral-500">Aucun son trouvé.</p>
            ) : (
              <div className="divide-y divide-white/10">
                {(tab === 'all' ? results.sounds.slice(0, 4) : results.sounds).map((s) => (
                  <button
                    key={s.title}
                    type="button"
                    onClick={() => {
                      onClose();
                      onSelectVideo(s.sampleVideoId);
                    }}
                    className="w-full py-3 flex items-center justify-between gap-3 text-left cursor-pointer hover:bg-white/5"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-[#1c1c24] border border-white/10 overflow-hidden flex items-center justify-center shrink-0">
                        {s.sampleThumb ? (
                          <img
                            src={s.sampleThumb}
                            alt=""
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <Music className="w-4 h-4 text-white" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-white truncate">{s.title}</div>
                        <div className="text-xs text-neutral-400">
                          {s.videosCount} vidéo(s)
                        </div>
                      </div>
                    </div>
                    <Play className="w-4 h-4 text-neutral-400 shrink-0" />
                  </button>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Videos */}
        {(tab === 'videos' || tab === 'all') && (
          <section className="space-y-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wide text-neutral-400">
              Vidéos
            </h3>
            {results.videos.length === 0 ? (
              <p className="text-sm text-neutral-500">Aucune vidéo trouvée.</p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {results.videos.map((v) => {
                  const thumb = v.thumbnailUrl || v.imageUrl;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => {
                        onClose();
                        onSelectVideo(v.id);
                      }}
                      className="group relative aspect-[3/4] rounded-xl overflow-hidden bg-neutral-900 text-left cursor-pointer"
                    >
                      {thumb ? (
                        <img
                          src={thumb}
                          alt={v.description}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                        />
                      ) : (
                        <div className="w-full h-full bg-neutral-900 flex items-center justify-center">
                          <Play className="w-6 h-6 text-white/60" />
                        </div>
                      )}
                      <div className="absolute inset-x-0 bottom-0 p-2 bg-gradient-to-t from-black/85 via-black/40 to-transparent text-white">
                        <p className="text-[11px] font-medium line-clamp-2 leading-tight">
                          {v.description || v.title || 'Vidéo'}
                        </p>
                        <div className="mt-1 flex items-center justify-between text-[10px] text-white/80">
                          <span className="truncate">{v.authorHandle}</span>
                          <span className="shrink-0 tabular-nums">
                            {formatCompact(v.viewsCount)}
                          </span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
