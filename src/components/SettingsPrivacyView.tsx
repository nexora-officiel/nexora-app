import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  AtSign,
  Bell,
  Briefcase,
  Check,
  ChevronRight,
  ChevronsUpDown,
  Clock,
  Columns2,
  Download,
  Eye,
  FileText,
  Filter,
  Globe,
  HardDrive,
  Heart,
  HelpCircle,
  History,
  Lock,
  LogIn,
  LogOut,
  MessageCircle,
  Moon,
  PlayCircle,
  RefreshCw,
  Share2,
  Shield,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Subtitles,
  Trash2,
  User,
  UserCheck,
  UserX,
  Users,
  Wallet,
  Wifi,
  X,
} from 'lucide-react';
import {
  AppSettings,
  EligibleCountryCode,
  NetworkProfileState,
  PreloadStrategy,
  UserProfile,
  VideoQualityMode,
} from '../types/nexora';
import { getCountryByCode } from '../data/countriesAndPayments';
import { VerifiedBadge } from './NexoraLogo';
import { PWAInstallButton } from './PWAInstallButton';
import { CountryPickerSheet } from './CountryPickerSheet';
import {
  clearSmartVideoCache,
  getVideoCacheMetrics,
  type VideoCacheMetrics,
} from '../utils/videoEngine';
import { apiFetch } from '../utils/apiClient';

interface SettingsPrivacyViewProps {
  profile: UserProfile;
  settings: AppSettings;
  networkProfile?: NetworkProfileState;
  isAuthenticated: boolean;
  onBack: () => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onChangeCountry: (code: EligibleCountryCode) => void;
  onOpenEditProfile: () => void;
  onOpenStudio: () => void;
  onOpenEarnings: () => void;
  onOpenConnectPayments?: () => void;
  onSwitchAccount: () => void;
  onLogout: () => void;
  onDeleteAccount?: () => Promise<void> | void;
}

type SettingsSheet =
  | null
  | 'account_info'
  | 'notifications'
  | 'blocked'
  | 'keywords'
  | 'watch_history'
  | 'language'
  | 'screen_time'
  | 'help'
  | 'terms';

function ToggleSwitch({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative w-11 h-6 rounded-full transition-colors shrink-0 cursor-pointer ${
        checked ? 'bg-[#FE2C55]' : 'bg-white/25'
      }`}
    >
      <span
        className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow-sm transition-transform ${
          checked ? 'translate-x-5' : 'translate-x-0'
        }`}
      />
    </button>
  );
}

export function SettingsPrivacyView({
  profile,
  settings,
  networkProfile,
  isAuthenticated,
  onBack,
  onUpdateSettings,
  onChangeCountry,
  onOpenEditProfile,
  onOpenStudio,
  onOpenEarnings,
  onOpenConnectPayments,
  onSwitchAccount,
  onLogout,
  onDeleteAccount,
}: SettingsPrivacyViewProps) {
  const [activeSheet, setActiveSheet] = useState<SettingsSheet>(null);
  const [cacheStatus, setCacheStatus] = useState<string>('Calcul...');
  const [videoCacheMetrics, setVideoCacheMetrics] = useState<VideoCacheMetrics>({
    cachedEntries: 0,
    imageEntries: 0,
    cacheSizeBytes: 0,
    bytesDownloadedSession: 0,
    bytesSavedEstimate: 0,
    cacheHits: 0,
  });
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [confirmDeleteAccount, setConfirmDeleteAccount] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [countryPickerOpen, setCountryPickerOpen] = useState(false);
  const [newOwnerPwd, setNewOwnerPwd] = useState('');
  const [ownerPwdBusy, setOwnerPwdBusy] = useState(false);
  const [keywordInput, setKeywordInput] = useState('');
  const [watchHistory, setWatchHistory] = useState<
    Array<{
      id: string;
      title: string;
      authorHandle: string;
      thumbnailUrl?: string;
      watchedAt: number;
    }>
  >([]);

  const isOwner = profile.role === 'owner';
  const activeCountry = getCountryByCode(profile.countryCode);

  useEffect(() => {
    if (activeSheet !== 'watch_history') return;
    try {
      const raw = window.localStorage.getItem(
        `nexora_watch_history_${profile.handle.toLowerCase()}`
      );
      const parsed = raw ? JSON.parse(raw) : [];
      setWatchHistory(Array.isArray(parsed) ? parsed : []);
    } catch {
      setWatchHistory([]);
    }
  }, [activeSheet, profile.handle]);

  const handleDownloadMyData = () => {
    try {
      const payload = {
        exportedAt: new Date().toISOString(),
        account: {
          displayName: profile.displayName,
          handle: profile.handle,
          bio: profile.bio || '',
          countryCode: profile.countryCode,
          isProfessional: Boolean(profile.isProfessional),
          isVerified: Boolean(profile.isVerified),
        },
        preferences: settings,
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `nexora-donnees-${profile.handle.replace(/^@/, '')}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast('Copie de vos données téléchargée.');
    } catch {
      showToast('Export indisponible sur cet appareil.');
    }
  };

  useEffect(() => {
    let mounted = true;
    const estimateCache = async () => {
      try {
        let approxBytes = 0;
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (k) {
            approxBytes += (localStorage.getItem(k)?.length || 0) * 2;
          }
        }
        const vidStats = await getVideoCacheMetrics();
        if ('storage' in navigator && navigator.storage?.estimate) {
          const est = await navigator.storage.estimate();
          if (typeof est.usage === 'number' && est.usage > approxBytes) {
            approxBytes = est.usage;
          }
        }
        approxBytes = Math.max(approxBytes, vidStats.cacheSizeBytes);
        if (!mounted) return;
        setVideoCacheMetrics(vidStats);
        const mb = (approxBytes / (1024 * 1024)).toFixed(1).replace('.', ',');
        setCacheStatus(`${mb} Mo`);
      } catch {
        if (mounted) setCacheStatus('0,4 Mo');
      }
    };
    void estimateCache();
    return () => {
      mounted = false;
    };
  }, []);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg(null), 2400);
  };

  const handleSaveOwnerPassword = async () => {
    const trimmed = newOwnerPwd.trim();
    if (trimmed.length < 6) {
      showToast('Minimum 6 caractères requis.');
      return;
    }
    setOwnerPwdBusy(true);
    try {
      const res = await apiFetch('/api/auth/owner-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ newPassword: trimmed }),
      });
      const data = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (!res.ok || !data?.ok) {
        showToast(data?.error || 'Impossible de modifier le mot de passe.');
        return;
      }
      setNewOwnerPwd('');
      showToast('Mot de passe propriétaire mis à jour.');
    } catch {
      showToast('Erreur réseau.');
    } finally {
      setOwnerPwdBusy(false);
    }
  };

  const handleClearCache = async () => {
    try {
      await clearSmartVideoCache();
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
      setVideoCacheMetrics({
        cachedEntries: 0,
        imageEntries: 0,
        cacheSizeBytes: 0,
        bytesDownloadedSession: 0,
        bytesSavedEstimate: 0,
        cacheHits: 0,
      });
      setCacheStatus('0,0 Mo');
      showToast('Cache vidéo et données temporaires vidés.');
    } catch {
      setCacheStatus('0,0 Mo');
      showToast('Cache nettoyé.');
    }
  };

  const handleShareProfile = async () => {
    const url = `${window.location.origin}/`;
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `${profile.displayName} (${profile.handle}) · NEXORA`,
          url,
        });
        return;
      } catch {
        // Fallback to clipboard
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      showToast(`Lien du profil ${profile.handle} copié !`);
    } catch {
      showToast('Lien prêt à être partagé.');
    }
  };

  const languageLabel =
    settings.appLanguage === 'en'
      ? 'English'
      : settings.appLanguage === 'es'
        ? 'Español'
        : 'Français';

  return (
    <div className="min-h-[calc(100dvh-64px)] bg-neutral-50 text-neutral-950 pb-28">
      {/* Header */}
      <header className="sticky top-0 z-20 bg-white border-b border-neutral-200 pt-[env(safe-area-inset-top)]">
        <div className="max-w-2xl mx-auto h-14 px-4 flex items-center justify-between">
          <button
            type="button"
            onClick={onBack}
            aria-label="Retour au profil"
            className="min-w-[40px] min-h-[40px] -ml-2 flex items-center justify-center rounded-full hover:bg-neutral-100 cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h1 className="font-display font-bold text-base">
            Paramètres et confidentialité
          </h1>
          <div className="w-9" aria-hidden="true" />
        </div>
      </header>

      {toastMsg && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-xl bg-neutral-950 text-white text-xs font-semibold shadow-lg">
          {toastMsg}
        </div>
      )}

      <div className="max-w-2xl mx-auto px-4 pt-5 space-y-5">
        {/* 1. COMPTE */}
        <section className="space-y-1.5">
          <h2 className="px-1 text-xs font-bold uppercase tracking-wider text-neutral-500">
            Compte
          </h2>
          <div className="bg-white rounded-2xl border border-neutral-200 divide-y divide-neutral-100 overflow-hidden">
            <button
              type="button"
              onClick={() => setActiveSheet('account_info')}
              className="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-neutral-50 text-left cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <User className="w-4 h-4 text-neutral-700 shrink-0" />
                <div className="min-w-0">
                  <div className="text-sm font-semibold flex items-center gap-1.5">
                    <span>Informations du compte</span>
                    {(profile.isVerified || isOwner) && <VerifiedBadge size={14} />}
                  </div>
                  <div className="text-xs text-neutral-500 truncate">
                    {profile.handle} · {activeCountry.flag} {activeCountry.name}
                  </div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-neutral-400 shrink-0" />
            </button>

            <button
              type="button"
              onClick={onOpenEditProfile}
              className="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-neutral-50 text-left cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <Briefcase className="w-4 h-4 text-[#20D5EC] shrink-0" />
                <div className="min-w-0">
                  <div className="text-sm font-semibold">
                    Compte Professionnel &amp; Certification
                  </div>
                  <div className="text-xs text-neutral-500 truncate">
                    {isOwner
                      ? 'Propriétaire · Compte Pro & Badge certifié actifs'
                      : profile.isVerified
                        ? `Certifié · ${profile.proCategory || 'Créateur vidéo'}`
                        : profile.isProfessional
                          ? `Mode Pro actif · ${profile.proCategory || 'Créateur vidéo'}`
                          : 'Passer en compte professionnel et certifier le profil'}
                  </div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-neutral-400 shrink-0" />
            </button>

            <button
              type="button"
              onClick={onOpenEarnings}
              className="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-neutral-50 text-left cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <Wallet className="w-4 h-4 text-neutral-700 shrink-0" />
                <div className="min-w-0">
                  <div className="text-sm font-semibold">
                    {isOwner ? 'Solde & Paiements Propriétaire' : 'Solde & Moyens de paiement'}
                  </div>
                  <div className="text-xs text-neutral-500 truncate">
                    {isOwner
                      ? 'Revenus Publicités, Abonnements, Cadeaux LIVE & Boutique'
                      : 'Retraits, gains et comptes connectés'}
                  </div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-neutral-400 shrink-0" />
            </button>

            {isOwner && onOpenConnectPayments && (
              <button
                type="button"
                onClick={onOpenConnectPayments}
                className="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-neutral-50 text-left cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <ShieldCheck className="w-4 h-4 text-neutral-700 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-sm font-semibold">
                      Connecter mes paiements
                    </div>
                    <div className="text-xs text-neutral-500 truncate">
                      Orange Money, Wave, MTN MoMo, Stripe, Paystack
                    </div>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-neutral-400 shrink-0" />
              </button>
            )}

            <button
              type="button"
              onClick={onOpenStudio}
              className="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-neutral-50 text-left cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <Sparkles className="w-4 h-4 text-[#FE2C55] shrink-0" />
                <div className="min-w-0">
                  <div className="text-sm font-semibold">NEXORA Studio</div>
                  <div className="text-xs text-neutral-500 truncate">
                    {isOwner
                      ? 'Gestion des paiements et boutique'
                      : 'Analytique, Programme de récompenses & Shop'}
                  </div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-neutral-400 shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => void handleShareProfile()}
              className="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-neutral-50 text-left cursor-pointer"
            >
              <div className="flex items-center gap-3">
                <Share2 className="w-4 h-4 text-neutral-700 shrink-0" />
                <span className="text-sm font-semibold">Partager le profil</span>
              </div>
              <ChevronRight className="w-4 h-4 text-neutral-400 shrink-0" />
            </button>

            <button
              type="button"
              onClick={handleDownloadMyData}
              className="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-neutral-50 text-left cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <Download className="w-4 h-4 text-neutral-700 shrink-0" />
                <div className="min-w-0">
                  <div className="text-sm font-semibold">Télécharger vos données</div>
                  <div className="text-xs text-neutral-500">
                    Obtenir une copie JSON de votre profil et préférences
                  </div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-neutral-400 shrink-0" />
            </button>
          </div>
        </section>

        {/* 2. CONFIDENTIALITÉ & SÉCURITÉ */}
        <section className="space-y-1.5">
          <h2 className="px-1 text-xs font-bold uppercase tracking-wider text-neutral-500">
            Confidentialité
          </h2>
          <div className="bg-white rounded-2xl border border-neutral-200 divide-y divide-neutral-100 overflow-hidden">
            <div className="px-4 py-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <Lock className="w-4 h-4 text-neutral-700 shrink-0" />
                <div className="min-w-0">
                  <div className="text-sm font-semibold">Compte privé</div>
                  <div className="text-xs text-neutral-500">
                    Seuls les comptes que vous approuvez peuvent suivre vos activités
                  </div>
                </div>
              </div>
              <ToggleSwitch
                checked={settings.privateAccount}
                onChange={(v) => onUpdateSettings({ privateAccount: v })}
                label="Compte privé"
              />
            </div>

            <div className="px-4 py-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <UserCheck className="w-4 h-4 text-neutral-700 shrink-0" />
                <div className="min-w-0">
                  <div className="text-sm font-semibold">Statut d&apos;activité</div>
                  <div className="text-xs text-neutral-500">
                    Vos amis voient quand vous êtes en ligne dans Messages
                  </div>
                </div>
              </div>
              <ToggleSwitch
                checked={settings.showActivityStatus}
                onChange={(v) => onUpdateSettings({ showActivityStatus: v })}
                label="Statut d'activité"
              />
            </div>

            <div className="px-4 py-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <Users className="w-4 h-4 text-neutral-700 shrink-0" />
                <div className="min-w-0">
                  <div className="text-sm font-semibold">
                    Suggérer votre compte aux autres
                  </div>
                  <div className="text-xs text-neutral-500">
                    Apparaître dans les recommandations Amis &amp; Découvrir
                  </div>
                </div>
              </div>
              <ToggleSwitch
                checked={settings.suggestAccount}
                onChange={(v) => onUpdateSettings({ suggestAccount: v })}
                label="Suggérer votre compte"
              />
            </div>

            <div className="px-4 py-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <Download className="w-4 h-4 text-neutral-700 shrink-0" />
                <div className="min-w-0">
                  <div className="text-sm font-semibold">
                    Téléchargements de vidéos
                  </div>
                  <div className="text-xs text-neutral-500">
                    Autoriser les autres utilisateurs à télécharger vos vidéos
                  </div>
                </div>
              </div>
              <ToggleSwitch
                checked={settings.allowVideoDownloads}
                onChange={(v) => onUpdateSettings({ allowVideoDownloads: v })}
                label="Téléchargements de vidéos"
              />
            </div>

            <div className="px-4 py-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <MessageCircle className="w-4 h-4 text-neutral-700 shrink-0" />
                <div className="min-w-0">
                  <div className="text-sm font-semibold">Commentaires</div>
                  <div className="text-xs text-neutral-500">
                    Qui peut commenter vos publications
                  </div>
                </div>
              </div>
              <select
                value={settings.commentsAudience}
                onChange={(e) =>
                  onUpdateSettings({
                    commentsAudience: e.target.value as AppSettings['commentsAudience'],
                  })
                }
                aria-label="Qui peut commenter"
                className="h-9 px-2.5 rounded-xl bg-neutral-100 border border-neutral-200 text-xs font-semibold text-neutral-900 cursor-pointer"
              >
                <option value="everyone">Tout le monde</option>
                <option value="friends">Amis</option>
                <option value="off">Désactivé</option>
              </select>
            </div>

            <div className="px-4 py-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <MessageCircle className="w-4 h-4 text-neutral-700 shrink-0" />
                <div className="min-w-0">
                  <div className="text-sm font-semibold">Messages privés</div>
                  <div className="text-xs text-neutral-500">
                    Qui peut vous envoyer un message direct
                  </div>
                </div>
              </div>
              <select
                value={settings.messagesAudience}
                onChange={(e) =>
                  onUpdateSettings({
                    messagesAudience: e.target.value as AppSettings['messagesAudience'],
                  })
                }
                aria-label="Qui peut envoyer des messages"
                className="h-9 px-2.5 rounded-xl bg-neutral-100 border border-neutral-200 text-xs font-semibold text-neutral-900 cursor-pointer"
              >
                <option value="everyone">Tout le monde</option>
                <option value="friends">Amis</option>
                <option value="off">Personne</option>
              </select>
            </div>

            <div className="px-4 py-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <Columns2 className="w-4 h-4 text-neutral-700 shrink-0" />
                <div className="min-w-0">
                  <div className="text-sm font-semibold">Duo</div>
                  <div className="text-xs text-neutral-500">
                    Qui peut créer un Duo avec vos vidéos
                  </div>
                </div>
              </div>
              <select
                value={settings.duetAudience ?? 'everyone'}
                onChange={(e) =>
                  onUpdateSettings({
                    duetAudience: e.target.value as AppSettings['duetAudience'],
                  })
                }
                aria-label="Qui peut faire un Duo"
                className="h-9 px-2.5 rounded-xl bg-neutral-100 border border-neutral-200 text-xs font-semibold text-neutral-900 cursor-pointer"
              >
                <option value="everyone">Tout le monde</option>
                <option value="friends">Amis</option>
                <option value="off">Personne</option>
              </select>
            </div>

            <div className="px-4 py-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <Sparkles className="w-4 h-4 text-neutral-700 shrink-0" />
                <div className="min-w-0">
                  <div className="text-sm font-semibold">Collage</div>
                  <div className="text-xs text-neutral-500">
                    Qui peut réutiliser des extraits de vos vidéos
                  </div>
                </div>
              </div>
              <select
                value={settings.stitchAudience ?? 'everyone'}
                onChange={(e) =>
                  onUpdateSettings({
                    stitchAudience: e.target.value as AppSettings['stitchAudience'],
                  })
                }
                aria-label="Qui peut faire un Collage"
                className="h-9 px-2.5 rounded-xl bg-neutral-100 border border-neutral-200 text-xs font-semibold text-neutral-900 cursor-pointer"
              >
                <option value="everyone">Tout le monde</option>
                <option value="friends">Amis</option>
                <option value="off">Personne</option>
              </select>
            </div>

            <div className="px-4 py-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <AtSign className="w-4 h-4 text-neutral-700 shrink-0" />
                <div className="min-w-0">
                  <div className="text-sm font-semibold">Mentions et identifications</div>
                  <div className="text-xs text-neutral-500">
                    Qui peut vous mentionner avec @
                  </div>
                </div>
              </div>
              <select
                value={settings.mentionsAudience ?? 'everyone'}
                onChange={(e) =>
                  onUpdateSettings({
                    mentionsAudience: e.target.value as AppSettings['mentionsAudience'],
                  })
                }
                aria-label="Qui peut vous mentionner"
                className="h-9 px-2.5 rounded-xl bg-neutral-100 border border-neutral-200 text-xs font-semibold text-neutral-900 cursor-pointer"
              >
                <option value="everyone">Tout le monde</option>
                <option value="friends">Amis</option>
                <option value="off">Personne</option>
              </select>
            </div>

            <div className="px-4 py-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <Heart className="w-4 h-4 text-neutral-700 shrink-0" />
                <div className="min-w-0">
                  <div className="text-sm font-semibold">Vidéos aimées</div>
                  <div className="text-xs text-neutral-500">
                    Qui peut voir la liste de vos j&apos;aime
                  </div>
                </div>
              </div>
              <select
                value={settings.likedVideosVisibility ?? 'everyone'}
                onChange={(e) =>
                  onUpdateSettings({
                    likedVideosVisibility: e.target.value as AppSettings['likedVideosVisibility'],
                  })
                }
                aria-label="Qui peut voir vos vidéos aimées"
                className="h-9 px-2.5 rounded-xl bg-neutral-100 border border-neutral-200 text-xs font-semibold text-neutral-900 cursor-pointer"
              >
                <option value="everyone">Tout le monde</option>
                <option value="only_me">Moi uniquement</option>
              </select>
            </div>

            <div className="px-4 py-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <Users className="w-4 h-4 text-neutral-700 shrink-0" />
                <div className="min-w-0">
                  <div className="text-sm font-semibold">Liste d&apos;abonnements</div>
                  <div className="text-xs text-neutral-500">
                    Qui peut voir les comptes que vous suivez
                  </div>
                </div>
              </div>
              <select
                value={settings.followingListVisibility ?? 'everyone'}
                onChange={(e) =>
                  onUpdateSettings({
                    followingListVisibility: e.target.value as AppSettings['followingListVisibility'],
                  })
                }
                aria-label="Qui peut voir vos abonnements"
                className="h-9 px-2.5 rounded-xl bg-neutral-100 border border-neutral-200 text-xs font-semibold text-neutral-900 cursor-pointer"
              >
                <option value="everyone">Tout le monde</option>
                <option value="only_me">Moi uniquement</option>
              </select>
            </div>

            <button
              type="button"
              onClick={() => setActiveSheet('blocked')}
              className="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-neutral-50 text-left cursor-pointer"
            >
              <div className="flex items-center gap-3">
                <UserX className="w-4 h-4 text-neutral-700 shrink-0" />
                <span className="text-sm font-semibold">Comptes bloqués</span>
              </div>
              <div className="flex items-center gap-1.5 text-xs text-neutral-500">
                <span>{settings.blockedHandles.length}</span>
                <ChevronRight className="w-4 h-4 text-neutral-400" />
              </div>
            </button>
          </div>
        </section>

        {/* 3. CONTENU & AFFICHAGE */}
        <section className="space-y-1.5">
          <h2 className="px-1 text-xs font-bold uppercase tracking-wider text-neutral-500">
            Contenu et affichage
          </h2>
          <div className="bg-white rounded-2xl border border-neutral-200 divide-y divide-neutral-100 overflow-hidden">
            <button
              type="button"
              onClick={() => setActiveSheet('notifications')}
              className="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-neutral-50 text-left cursor-pointer"
            >
              <div className="flex items-center gap-3">
                <Bell className="w-4 h-4 text-neutral-700 shrink-0" />
                <span className="text-sm font-semibold">Notifications</span>
              </div>
              <ChevronRight className="w-4 h-4 text-neutral-400" />
            </button>

            <div className="px-4 py-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <PlayCircle className="w-4 h-4 text-neutral-700 shrink-0" />
                <div className="min-w-0">
                  <div className="text-sm font-semibold">Lecture automatique</div>
                  <div className="text-xs text-neutral-500">
                    Démarrer la vidéo visible et stopper automatiquement hors écran
                  </div>
                </div>
              </div>
              <ToggleSwitch
                checked={settings.autoPlayVideos}
                onChange={(v) => onUpdateSettings({ autoPlayVideos: v })}
                label="Lecture automatique"
              />
            </div>

            <div className="px-4 py-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <ChevronsUpDown className="w-4 h-4 text-neutral-700 shrink-0" />
                <div className="min-w-0">
                  <div className="text-sm font-semibold">Défilement automatique</div>
                  <div className="text-xs text-neutral-500">
                    Passer automatiquement à la vidéo suivante à la fin de la lecture
                  </div>
                </div>
              </div>
              <ToggleSwitch
                checked={Boolean(settings.autoScroll)}
                onChange={(v) => onUpdateSettings({ autoScroll: v })}
                label="Défilement automatique"
              />
            </div>

            <div className="px-4 py-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <Moon className="w-4 h-4 text-neutral-700 shrink-0" />
                <div className="min-w-0">
                  <div className="text-sm font-semibold">Mode sombre</div>
                  <div className="text-xs text-neutral-500">
                    Affichage sombre reposant pour les yeux
                  </div>
                </div>
              </div>
              <ToggleSwitch
                checked={Boolean(settings.darkMode)}
                onChange={(v) => {
                  onUpdateSettings({ darkMode: v });
                  showToast(v ? 'Mode sombre activé.' : 'Mode clair activé.');
                }}
                label="Mode sombre"
              />
            </div>

            <div className="px-4 py-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <Subtitles className="w-4 h-4 text-neutral-700 shrink-0" />
                <div className="min-w-0">
                  <div className="text-sm font-semibold">Sous-titres (CC)</div>
                  <div className="text-xs text-neutral-500">
                    Afficher les légendes accessibles par-dessus les vidéos
                  </div>
                </div>
              </div>
              <ToggleSwitch
                checked={Boolean(settings.showCaptions)}
                onChange={(v) => onUpdateSettings({ showCaptions: v })}
                label="Sous-titres"
              />
            </div>

            <button
              type="button"
              onClick={() => setActiveSheet('keywords')}
              className="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-neutral-50 text-left cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <Filter className="w-4 h-4 text-neutral-700 shrink-0" />
                <div className="min-w-0">
                  <div className="text-sm font-semibold">Filtrer les mots-clés</div>
                  <div className="text-xs text-neutral-500">
                    Masquer les vidéos contenant certains mots dans votre fil
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1.5 text-xs text-neutral-500 shrink-0">
                <span>{(settings.filteredKeywords || []).length}</span>
                <ChevronRight className="w-4 h-4 text-neutral-400" />
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                window.dispatchEvent(new Event('nexora:reset-feed-prefs'));
                showToast('Fil Pour toi actualisé.');
              }}
              className="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-neutral-50 text-left cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <RefreshCw className="w-4 h-4 text-neutral-700 shrink-0" />
                <div className="min-w-0">
                  <div className="text-sm font-semibold">Actualiser ton fil Pour toi</div>
                  <div className="text-xs text-neutral-500">
                    Réafficher les vidéos masquées et repartir à zéro
                  </div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-neutral-400 shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => setActiveSheet('watch_history')}
              className="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-neutral-50 text-left cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <History className="w-4 h-4 text-neutral-700 shrink-0" />
                <div className="min-w-0">
                  <div className="text-sm font-semibold">Historique de visionnage</div>
                  <div className="text-xs text-neutral-500">
                    Retrouver les dernières vidéos regardées sur cet appareil
                  </div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-neutral-400 shrink-0" />
            </button>

            <div className="px-4 py-3.5 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <Wifi className="w-4 h-4 text-neutral-700 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-sm font-semibold">Qualité vidéo et données</div>
                    <div className="text-xs text-neutral-500">
                      Actuelle :{' '}
                      <span className="font-semibold text-neutral-900">
                        {networkProfile?.resolvedQuality || '480p'}
                      </span>
                      {networkProfile?.effectiveType && networkProfile.effectiveType !== 'unknown'
                        ? ` · Réseau ${networkProfile.effectiveType.toUpperCase()}`
                        : ''}
                      {networkProfile?.rttMs !== null && networkProfile?.rttMs !== undefined
                        ? ` · ${networkProfile.rttMs} ms`
                        : ''}
                    </div>
                  </div>
                </div>
                {networkProfile?.cdnEnabled && (
                  <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10.5px] font-bold shrink-0">
                    CDN actif
                  </span>
                )}
              </div>

              {/* 4 modes principaux : Automatique, Basse, Moyenne, Élevée */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {(
                  [
                    { id: 'auto', label: 'Qualité automatique', sub: 'Adaptée au réseau' },
                    { id: 'low', label: 'Qualité basse', sub: '144p–240p · Éco' },
                    { id: 'medium', label: 'Qualité moyenne', sub: '480p · Équilibrée' },
                    { id: 'high', label: 'Qualité élevée', sub: '720p–1080p · HD' },
                  ] as const
                ).map((preset) => {
                  const isActive = settings.videoQuality === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => {
                        onUpdateSettings({ videoQuality: preset.id as VideoQualityMode });
                        showToast(`${preset.label} activée.`);
                      }}
                      className={`px-2.5 py-2 rounded-xl border text-left transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-neutral-950 border-neutral-950 text-white'
                          : 'bg-neutral-50 border-neutral-200 text-neutral-900 hover:bg-neutral-100'
                      }`}
                    >
                      <div className="text-[11.5px] font-bold leading-tight">{preset.label}</div>
                      <div className={`text-[10px] mt-0.5 ${isActive ? 'text-neutral-300' : 'text-neutral-500'}`}>
                        {preset.sub}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Sélection précise des 6 paliers : 144p, 240p, 360p, 480p, 720p, 1080p */}
              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold text-neutral-500">
                  Résolution manuelle précise
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                  {(
                    [
                      { id: '144p', mb: '0,7 Mo/m' },
                      { id: '240p', mb: '1,3 Mo/m' },
                      { id: '360p', mb: '2,4 Mo/m' },
                      { id: '480p', mb: '4,2 Mo/m' },
                      { id: '720p', mb: '8,7 Mo/m' },
                      { id: '1080p', mb: '16,8 Mo/m' },
                    ] as const
                  ).map((tier) => {
                    const isExact = settings.videoQuality === tier.id;
                    const isResolved = networkProfile?.resolvedQuality === tier.id;
                    return (
                      <button
                        key={tier.id}
                        type="button"
                        onClick={() => {
                          onUpdateSettings({ videoQuality: tier.id });
                          showToast(`Résolution fixée à ${tier.id}.`);
                        }}
                        className={`py-1.5 px-1 rounded-xl border text-center cursor-pointer transition-colors ${
                          isExact
                            ? 'bg-[#FE2C55] border-[#FE2C55] text-white'
                            : isResolved
                              ? 'bg-[#25F4EE]/15 border-[#25F4EE] text-neutral-950'
                              : 'bg-white border-neutral-200 text-neutral-800 hover:bg-neutral-50'
                        }`}
                      >
                        <div className="text-xs font-bold font-mono-num">{tier.id}</div>
                        <div className={`text-[9.5px] tabular-nums ${isExact ? 'text-white/90' : 'text-neutral-500'}`}>
                          {tier.mb}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="px-4 py-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <Wifi className="w-4 h-4 text-neutral-700 shrink-0" />
                <div className="min-w-0">
                  <div className="text-sm font-semibold">Économiseur de données mobiles</div>
                  <div className="text-xs text-neutral-500">
                    Réduit fortement la consommation Internet sur 3G/4G
                  </div>
                </div>
              </div>
              <ToggleSwitch
                checked={settings.dataSaver}
                onChange={(v) => {
                  onUpdateSettings({ dataSaver: v });
                  showToast(
                    v
                      ? 'Économiseur de données activé.'
                      : 'Économiseur de données désactivé.'
                  );
                }}
                label="Économiseur de données"
              />
            </div>

            <div className="px-4 py-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <Globe className="w-4 h-4 text-[#FE2C55] shrink-0" />
                <div className="min-w-0">
                  <div className="text-sm font-semibold">
                    Mode connexions lentes (2G/3G)
                  </div>
                  <div className="text-xs text-neutral-500">
                    Disponible partout dans le monde : flux léger et démarrage rapide
                  </div>
                </div>
              </div>
              <ToggleSwitch
                checked={settings.lowBandwidthMode}
                onChange={(v) => {
                  onUpdateSettings({ lowBandwidthMode: v });
                  showToast(
                    v
                      ? 'Mode connexions lentes activé.'
                      : 'Mode connexions lentes désactivé.'
                  );
                }}
                label="Mode connexions lentes"
              />
            </div>

            <div className="px-4 py-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <Sparkles className="w-4 h-4 text-neutral-700 shrink-0" />
                <div className="min-w-0">
                  <div className="text-sm font-semibold">Préchargement vidéo suivante</div>
                  <div className="text-xs text-neutral-500">
                    Prépare la vidéo suivante sans ralentir la lecture en cours
                  </div>
                </div>
              </div>
              <select
                value={settings.preloadMode}
                onChange={(e) => {
                  onUpdateSettings({
                    preloadMode: e.target.value as PreloadStrategy,
                  });
                  showToast('Stratégie de préchargement mise à jour.');
                }}
                aria-label="Préchargement vidéo suivante"
                className="h-9 px-2.5 rounded-xl bg-neutral-100 border border-neutral-200 text-xs font-semibold text-neutral-900 cursor-pointer shrink-0"
              >
                <option value="smart">Intelligent</option>
                <option value="wifi_only">Wi-Fi uniquement</option>
                <option value="off">Désactivé</option>
              </select>
            </div>

            <button
              type="button"
              onClick={() => setActiveSheet('language')}
              className="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-neutral-50 text-left cursor-pointer"
            >
              <div className="flex items-center gap-3">
                <Globe className="w-4 h-4 text-neutral-700 shrink-0" />
                <span className="text-sm font-semibold">Langue de l&apos;application</span>
              </div>
              <div className="flex items-center gap-1.5 text-xs text-neutral-500">
                <span>{languageLabel}</span>
                <ChevronRight className="w-4 h-4 text-neutral-400" />
              </div>
            </button>

            <button
              type="button"
              onClick={() => setActiveSheet('screen_time')}
              className="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-neutral-50 text-left cursor-pointer"
            >
              <div className="flex items-center gap-3">
                <Clock className="w-4 h-4 text-neutral-700 shrink-0" />
                <span className="text-sm font-semibold">Bien-être numérique</span>
              </div>
              <div className="flex items-center gap-1.5 text-xs text-neutral-500">
                <span>
                  {settings.screenTimeLimitMin > 0
                    ? `${settings.screenTimeLimitMin} min/jour`
                    : 'Désactivé'}
                </span>
                <ChevronRight className="w-4 h-4 text-neutral-400" />
              </div>
            </button>
          </div>
        </section>

        {/* 4. CACHE & DONNÉES MOBILES */}
        <section className="space-y-1.5">
          <h2 className="px-1 text-xs font-bold uppercase tracking-wider text-neutral-500">
            Cache et données mobiles
          </h2>
          <div className="bg-white rounded-2xl border border-neutral-200 divide-y divide-neutral-100 overflow-hidden">
            <div className="px-4 py-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <HardDrive className="w-4 h-4 text-neutral-700 shrink-0" />
                <div className="min-w-0">
                  <div className="text-sm font-semibold">Mise en cache vidéo intelligente</div>
                  <div className="text-xs text-neutral-500 tabular-nums">
                    {videoCacheMetrics.cachedEntries} vidéo(s) ·{' '}
                    {videoCacheMetrics.imageEntries} image(s) en cache ·{' '}
                    {(videoCacheMetrics.bytesDownloadedSession / (1024 * 1024))
                      .toFixed(1)
                      .replace('.', ',')}{' '}
                    Mo utilisés ·{' '}
                    {(videoCacheMetrics.bytesSavedEstimate / (1024 * 1024))
                      .toFixed(1)
                      .replace('.', ',')}{' '}
                    Mo économisés
                  </div>
                </div>
              </div>
              <ToggleSwitch
                checked={settings.smartCacheEnabled}
                onChange={(v) => onUpdateSettings({ smartCacheEnabled: v })}
                label="Mise en cache vidéo intelligente"
              />
            </div>

            <button
              type="button"
              onClick={() => void handleClearCache()}
              className="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-neutral-50 text-left cursor-pointer"
            >
              <div className="flex items-center gap-3">
                <HardDrive className="w-4 h-4 text-neutral-700 shrink-0" />
                <div>
                  <div className="text-sm font-semibold">Libérer de l&apos;espace</div>
                  <div className="text-xs text-neutral-500">
                    Vider le cache vidéo temporaire sans supprimer vos publications
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-xs font-mono-num text-neutral-500">
                  {cacheStatus}
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-neutral-100 text-xs font-bold text-neutral-900 inline-flex items-center gap-1">
                  <Trash2 className="w-3 h-3" /> Vider
                </span>
              </div>
            </button>

            <div className="px-4 py-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <Smartphone className="w-4 h-4 text-neutral-700 shrink-0" />
                <div className="min-w-0">
                  <div className="text-sm font-semibold">Application Android (PWA)</div>
                  <div className="text-xs text-neutral-500">
                    Installer ou mettre à jour NEXORA sur l&apos;écran d&apos;accueil
                  </div>
                </div>
              </div>
              <div className="shrink-0">
                <PWAInstallButton compact label="Installer" />
              </div>
            </div>
          </div>
        </section>

        {/* 5. ASSISTANCE & À PROPOS */}
        <section className="space-y-1.5">
          <h2 className="px-1 text-xs font-bold uppercase tracking-wider text-neutral-500">
            Assistance et à propos
          </h2>
          <div className="bg-white rounded-2xl border border-neutral-200 divide-y divide-neutral-100 overflow-hidden">
            <button
              type="button"
              onClick={() => setActiveSheet('help')}
              className="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-neutral-50 text-left cursor-pointer"
            >
              <div className="flex items-center gap-3">
                <HelpCircle className="w-4 h-4 text-neutral-700 shrink-0" />
                <span className="text-sm font-semibold">
                  Signaler un problème &amp; Centre d&apos;aide
                </span>
              </div>
              <ChevronRight className="w-4 h-4 text-neutral-400" />
            </button>

            <button
              type="button"
              onClick={() => setActiveSheet('terms')}
              className="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-neutral-50 text-left cursor-pointer"
            >
              <div className="flex items-center gap-3">
                <FileText className="w-4 h-4 text-neutral-700 shrink-0" />
                <span className="text-sm font-semibold">
                  Conditions d&apos;utilisation &amp; Règles NEXORA
                </span>
              </div>
              <ChevronRight className="w-4 h-4 text-neutral-400" />
            </button>
          </div>
        </section>

        {/* 6. CONNEXION */}
        <section className="space-y-1.5">
          <h2 className="px-1 text-xs font-bold uppercase tracking-wider text-neutral-500">
            Connexion
          </h2>
          <div className="bg-white rounded-2xl border border-neutral-200 divide-y divide-neutral-100 overflow-hidden">
            <button
              type="button"
              onClick={onSwitchAccount}
              className="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-neutral-50 text-left cursor-pointer"
            >
              <div className="flex items-center gap-3">
                <LogIn className="w-4 h-4 text-neutral-700 shrink-0" />
                <span className="text-sm font-semibold">
                  {isAuthenticated ? 'Changer de compte' : 'Se connecter / Créer un compte'}
                </span>
              </div>
              <ChevronRight className="w-4 h-4 text-neutral-400" />
            </button>

            {isAuthenticated && (
              <button
                type="button"
                onClick={() => setConfirmLogout(true)}
                className="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-red-50/60 text-left text-[#FE2C55] cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <LogOut className="w-4 h-4 shrink-0" />
                  <span className="text-sm font-bold">Se déconnecter</span>
                </div>
                <span className="text-xs text-neutral-400">{profile.handle}</span>
              </button>
            )}

            {isAuthenticated && !isOwner && onDeleteAccount && (
              <button
                type="button"
                onClick={() => setConfirmDeleteAccount(true)}
                className="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-red-50/60 text-left text-red-600 cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <Trash2 className="w-4 h-4 shrink-0" />
                  <div>
                    <div className="text-sm font-bold">Supprimer mon compte</div>
                    <div className="text-xs text-neutral-500">
                      Action définitive : efface votre profil, vos vidéos et vos stories
                    </div>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-neutral-400 shrink-0" />
              </button>
            )}
          </div>
        </section>

        <div className="text-center text-[11px] text-neutral-400 pt-2">
          NEXORA · Version Web &amp; PWA Android
        </div>
      </div>

      {/* Sub-sheets */}
      {activeSheet === 'account_info' && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-3xl p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-lg">
                Informations du compte
              </h3>
              <button
                type="button"
                onClick={() => setActiveSheet(null)}
                className="w-9 h-9 rounded-full hover:bg-neutral-100 flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-3 text-sm">
              <div className="p-3 rounded-xl bg-neutral-50 border border-neutral-200 flex items-center justify-between">
                <span className="text-neutral-500">Nom</span>
                <span className="font-bold inline-flex items-center gap-1">
                  {profile.displayName}
                  {(profile.isVerified || isOwner) && <VerifiedBadge size={14} />}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-neutral-50 border border-neutral-200 flex items-center justify-between">
                <span className="text-neutral-500">Identifiant</span>
                <span className="font-bold">{profile.handle}</span>
              </div>
              {profile.phone && (
                <div className="p-3 rounded-xl bg-neutral-50 border border-neutral-200 flex items-center justify-between">
                  <span className="text-neutral-500">Téléphone</span>
                  <span className="font-bold">{profile.phone}</span>
                </div>
              )}
              {profile.email && (
                <div className="p-3 rounded-xl bg-neutral-50 border border-neutral-200 flex items-center justify-between gap-2">
                  <span className="text-neutral-500 shrink-0">Gmail</span>
                  <span className="font-bold truncate">{profile.email}</span>
                </div>
              )}
              <div className="p-3 rounded-xl bg-neutral-50 border border-neutral-200 flex items-center justify-between">
                <span className="text-neutral-500">Statut</span>
                <span className="font-bold">
                  {isOwner
                    ? 'Propriétaire certifié (Paiements)'
                    : profile.isProfessional
                      ? `Créateur Pro (${profile.proCategory || 'Créateur vidéo'})`
                      : 'Compte Créateur'}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-neutral-50 border border-neutral-200 space-y-1.5">
                <span className="block text-xs font-semibold text-neutral-500">
                  Pays / Région du compte
                </span>
                <button
                  type="button"
                  onClick={() => setCountryPickerOpen(true)}
                  className="w-full h-11 px-3.5 rounded-xl border border-neutral-300 bg-white text-sm font-semibold flex items-center justify-between cursor-pointer hover:bg-neutral-50"
                >
                  <span>
                    {activeCountry.flag} {activeCountry.name} ({activeCountry.currency})
                  </span>
                  <ChevronRight className="w-4 h-4 text-neutral-400" />
                </button>
              </div>
              {isOwner && (
                <div className="p-3 rounded-xl bg-neutral-50 border border-neutral-200 space-y-2">
                  <span className="block text-xs font-semibold text-neutral-600">
                    Nouveau mot de passe propriétaire
                  </span>
                  <div className="flex items-center gap-2">
                    <input
                      type="password"
                      value={newOwnerPwd}
                      onChange={(e) => setNewOwnerPwd(e.target.value)}
                      placeholder="Min. 6 caractères"
                      className="flex-1 min-w-0 h-10 px-3 rounded-xl border border-neutral-300 bg-white text-sm"
                    />
                    <button
                      type="button"
                      disabled={ownerPwdBusy}
                      onClick={() => void handleSaveOwnerPassword()}
                      className="h-10 px-3.5 rounded-xl bg-black text-white text-xs font-bold shrink-0 cursor-pointer disabled:opacity-50"
                    >
                      {ownerPwdBusy ? '...' : 'Enregistrer'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <CountryPickerSheet
        open={countryPickerOpen}
        selectedCode={profile.countryCode}
        onSelect={(code) => {
          onChangeCountry(code);
          showToast('Région du compte mise à jour.');
        }}
        onClose={() => setCountryPickerOpen(false)}
      />

      {activeSheet === 'notifications' && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-3xl p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-lg">Notifications</h3>
              <button
                type="button"
                onClick={() => setActiveSheet(null)}
                className="w-9 h-9 rounded-full hover:bg-neutral-100 flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="divide-y divide-neutral-100">
              {(
                [
                  { key: 'likes', label: 'J’aime sur vos vidéos' },
                  { key: 'comments', label: 'Commentaires et réponses' },
                  { key: 'followers', label: 'Nouveaux abonnés & Amis' },
                  { key: 'messages', label: 'Messages privés' },
                  { key: 'live', label: 'Diffusions LIVE en direct' },
                ] as const
              ).map((item) => (
                <div
                  key={item.key}
                  className="py-3 flex items-center justify-between gap-3"
                >
                  <span className="text-sm font-medium">{item.label}</span>
                  <ToggleSwitch
                    checked={settings.notifications[item.key]}
                    onChange={(v) =>
                      onUpdateSettings({
                        notifications: {
                          ...settings.notifications,
                          [item.key]: v,
                        },
                      })
                    }
                    label={item.label}
                  />
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {activeSheet === 'blocked' && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-3xl p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-lg">Comptes bloqués</h3>
              <button
                type="button"
                onClick={() => setActiveSheet(null)}
                className="w-9 h-9 rounded-full hover:bg-neutral-100 flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {settings.blockedHandles.length === 0 ? (
              <p className="text-sm text-neutral-500 py-6 text-center">
                Aucun compte bloqué pour le moment.
              </p>
            ) : (
              <div className="space-y-2">
                {settings.blockedHandles.map((h) => (
                  <div
                    key={h}
                    className="p-3 rounded-xl border border-neutral-200 flex items-center justify-between"
                  >
                    <span className="text-sm font-semibold">{h}</span>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateSettings({
                          blockedHandles: settings.blockedHandles.filter(
                            (item) => item !== h
                          ),
                        })
                      }
                      className="px-3 py-1 rounded-lg bg-neutral-100 text-xs font-bold cursor-pointer"
                    >
                      Débloquer
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {activeSheet === 'keywords' && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-3xl p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-lg">
                Filtrer les mots-clés
              </h3>
              <button
                type="button"
                onClick={() => setActiveSheet(null)}
                className="w-9 h-9 rounded-full hover:bg-neutral-100 flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-neutral-500">
              Les vidéos contenant ces mots ou hashtags dans leur titre ou description seront masquées de votre fil Pour toi.
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const kw = keywordInput.trim().toLowerCase();
                if (!kw) return;
                const current = settings.filteredKeywords || [];
                if (current.includes(kw)) {
                  setKeywordInput('');
                  return;
                }
                onUpdateSettings({ filteredKeywords: [kw, ...current].slice(0, 30) });
                setKeywordInput('');
                showToast(`Mot-clé « ${kw} » filtré.`);
              }}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                value={keywordInput}
                onChange={(e) => setKeywordInput(e.target.value)}
                placeholder="Ex: spoiler, promo..."
                className="flex-1 min-w-0 h-10 px-3 rounded-xl border border-neutral-300 text-sm"
              />
              <button
                type="submit"
                className="h-10 px-4 rounded-xl bg-[#FE2C55] text-white text-xs font-bold cursor-pointer shrink-0"
              >
                Ajouter
              </button>
            </form>
            {(settings.filteredKeywords || []).length === 0 ? (
              <p className="text-sm text-neutral-400 py-4 text-center">
                Aucun mot-clé filtré.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2 max-h-48 overflow-y-auto">
                {(settings.filteredKeywords || []).map((kw) => (
                  <span
                    key={kw}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-neutral-100 text-xs font-semibold text-neutral-900"
                  >
                    <span>{kw}</span>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateSettings({
                          filteredKeywords: (settings.filteredKeywords || []).filter(
                            (item) => item !== kw
                          ),
                        })
                      }
                      aria-label={`Retirer ${kw}`}
                      className="text-neutral-500 hover:text-[#FE2C55] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {activeSheet === 'watch_history' && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-3xl p-5 space-y-4 shadow-2xl max-h-[80dvh] flex flex-col">
            <div className="flex items-center justify-between shrink-0">
              <h3 className="font-display font-bold text-lg">
                Historique de visionnage
              </h3>
              <button
                type="button"
                onClick={() => setActiveSheet(null)}
                className="w-9 h-9 rounded-full hover:bg-neutral-100 flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {watchHistory.length === 0 ? (
              <p className="text-sm text-neutral-500 py-8 text-center">
                Aucune vidéo dans votre historique pour le moment.
              </p>
            ) : (
              <>
                <div className="flex-1 overflow-y-auto divide-y divide-neutral-100">
                  {watchHistory.map((item) => (
                    <div
                      key={`${item.id}-${item.watchedAt}`}
                      className="py-2.5 flex items-center gap-3"
                    >
                      <div className="w-12 h-16 rounded-lg bg-neutral-200 overflow-hidden shrink-0">
                        {item.thumbnailUrl ? (
                          <img
                            src={item.thumbnailUrl}
                            alt=""
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full bg-neutral-900" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-semibold text-neutral-950 truncate">
                          {item.title}
                        </div>
                        <div className="text-xs text-neutral-500 truncate">
                          {item.authorHandle}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    try {
                      window.localStorage.removeItem(
                        `nexora_watch_history_${profile.handle.toLowerCase()}`
                      );
                    } catch {
                      // ignore
                    }
                    setWatchHistory([]);
                    showToast('Historique de visionnage effacé.');
                  }}
                  className="h-10 rounded-xl bg-neutral-100 hover:bg-neutral-200 text-xs font-bold text-[#FE2C55] cursor-pointer shrink-0"
                >
                  Effacer l&apos;historique
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {activeSheet === 'language' && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white rounded-3xl p-5 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-lg">
                Langue de l&apos;application
              </h3>
              <button
                type="button"
                onClick={() => setActiveSheet(null)}
                className="w-9 h-9 rounded-full hover:bg-neutral-100 flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {(
              [
                { code: 'fr', label: 'Français' },
                { code: 'en', label: 'English' },
                { code: 'es', label: 'Español' },
              ] as const
            ).map((lang) => (
              <button
                key={lang.code}
                type="button"
                onClick={() => {
                  onUpdateSettings({ appLanguage: lang.code });
                  setActiveSheet(null);
                  showToast(`Langue sélectionnée : ${lang.label}`);
                }}
                className="w-full px-4 py-3 rounded-xl border border-neutral-200 hover:bg-neutral-50 flex items-center justify-between text-sm font-semibold cursor-pointer"
              >
                <span>{lang.label}</span>
                {settings.appLanguage === lang.code && (
                  <Check className="w-4 h-4 text-[#FE2C55]" />
                )}
              </button>
            ))}
          </div>
        </div>
      )}

      {activeSheet === 'screen_time' && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white rounded-3xl p-5 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-lg">
                Bien-être numérique
              </h3>
              <button
                type="button"
                onClick={() => setActiveSheet(null)}
                className="w-9 h-9 rounded-full hover:bg-neutral-100 flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-neutral-500">
              Recevez un rappel pour faire une pause après votre temps d&apos;écran quotidien.
            </p>
            {([0, 40, 60, 90] as const).map((mins) => (
              <button
                key={mins}
                type="button"
                onClick={() => {
                  onUpdateSettings({ screenTimeLimitMin: mins });
                  setActiveSheet(null);
                  showToast(
                    mins === 0
                      ? 'Rappel de temps d’écran désactivé.'
                      : `Rappel fixé à ${mins} minutes/jour.`
                  );
                }}
                className="w-full px-4 py-3 rounded-xl border border-neutral-200 hover:bg-neutral-50 flex items-center justify-between text-sm font-semibold cursor-pointer"
              >
                <span>{mins === 0 ? 'Désactivé' : `${mins} minutes par jour`}</span>
                {settings.screenTimeLimitMin === mins && (
                  <Check className="w-4 h-4 text-[#FE2C55]" />
                )}
              </button>
            ))}
          </div>
        </div>
      )}

      {activeSheet === 'help' && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-3xl p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-lg">
                Centre d&apos;aide &amp; Assistance
              </h3>
              <button
                type="button"
                onClick={() => setActiveSheet(null)}
                className="w-9 h-9 rounded-full hover:bg-neutral-100 flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-3 text-xs text-neutral-600 leading-relaxed">
              <div className="p-3 rounded-xl bg-neutral-50 border border-neutral-200">
                <div className="font-bold text-neutral-950 mb-1">
                  Vidéos, LIVE &amp; Téléchargements
                </div>
                Appuyez une fois pour lire/mettre en pause, 2 fois pour aimer une vidéo, glissez vers la gauche pour ouvrir le profil du créateur, maintenez le bord droit pour accélérer en x2, et utilisez Télécharger pour enregistrer les vidéos autorisées.
              </div>
              <div className="p-3 rounded-xl bg-neutral-50 border border-neutral-200">
                <div className="font-bold text-neutral-950 mb-1">
                  Compte Pro &amp; Certification
                </div>
                Activez le Mode Professionnel dans Modifier le profil ou NEXORA Studio pour accéder à la certification du compte.
              </div>
              <div className="p-3 rounded-xl bg-neutral-50 border border-neutral-200">
                <div className="font-bold text-neutral-950 mb-1">
                  Mises à jour Android
                </div>
                En cas d&apos;affichage ancien, cliquez sur « Vider » dans Libérer de l&apos;espace puis fermez et rouvrez l&apos;application.
              </div>
            </div>
          </div>
        </div>
      )}

      {activeSheet === 'terms' && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-[#121216] border border-white/10 text-white rounded-3xl p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-lg flex items-center gap-2 text-white">
                <Shield className="w-5 h-5 text-[#FE2C55]" />
                <span>Règles &amp; Confidentialité</span>
              </h3>
              <button
                type="button"
                onClick={() => setActiveSheet(null)}
                className="w-9 h-9 rounded-full hover:bg-white/10 text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-2.5 text-xs text-neutral-300 leading-relaxed">
              <p>
                <strong>1. Âge minimum :</strong> Les comptes NEXORA sont réservés aux personnes âgées de 18 ans et plus pour les créateurs et la monétisation.
              </p>
              <p>
                <strong>2. Respect de la communauté :</strong> Les contenus violents, frauduleux ou portant atteinte aux droits d&apos;autrui sont interdits.
              </p>
              <p>
                <strong>3. Sécurité des comptes :</strong> Vos sessions sont protégées par cookies sécurisés et vos paramètres de confidentialité sont appliqués immédiatement.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Logout */}
      {confirmLogout && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-[#121216] border border-white/10 text-white rounded-3xl p-5 space-y-4 shadow-2xl">
            <h3 className="font-display font-bold text-base text-white">
              Se déconnecter de {profile.handle} ?
            </h3>
            <p className="text-xs text-neutral-300">
              Vous pourrez vous reconnecter à tout moment avec votre identifiant et votre mot de passe.
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setConfirmLogout(false)}
                className="h-11 rounded-xl bg-white/10 hover:bg-white/15 text-white text-sm font-semibold cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmLogout(false);
                  onLogout();
                }}
                className="h-11 rounded-xl bg-[#FE2C55] text-white text-sm font-bold cursor-pointer"
              >
                Se déconnecter
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Permanent Account Deletion */}
      {confirmDeleteAccount && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-[#121216] border border-white/10 text-white rounded-3xl p-5 space-y-4 shadow-2xl">
            <h3 className="font-display font-bold text-base text-[#FE2C55]">
              Supprimer définitivement {profile.handle} ?
            </h3>
            <p className="text-xs text-neutral-300 leading-relaxed">
              Votre compte, vos vidéos publiées, vos stories et vos messages seront supprimés définitivement du serveur. Cette action est irréversible.
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteAccount(false)}
                className="h-11 rounded-xl bg-white/10 hover:bg-white/15 text-white text-sm font-semibold cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={deletingAccount}
                onClick={async () => {
                  setDeletingAccount(true);
                  try {
                    await onDeleteAccount?.();
                    setConfirmDeleteAccount(false);
                  } finally {
                    setDeletingAccount(false);
                  }
                }}
                className="h-11 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-sm font-bold cursor-pointer"
              >
                {deletingAccount ? 'Suppression...' : 'Supprimer'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
