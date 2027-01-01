import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Home,
  Loader2,
  MessageCircle,
  Plus,
  Settings,
  Shield,
  Sparkles,
  User,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import {
  AppNotification,
  AppSettings,
  AppTab,
  AuthSessionUser,
  CreateMode,
  CreatorDirectoryItem,
  CreatorEarningsState,
  DraftPost,
  EligibleCountryCode,
  HomeFeedTab,
  IdentityDocType,
  LiveLaunchConfig,
  LiveRoomSummary,
  MessageThread,
  OwnerConfig,
  OwnerLedgerState,
  OwnerRevenueCategory,
  SoundTrack,
  StoryItem,
  UserProfile,
  UserRole,
  VideoPost,
} from './types/nexora';
import {
  DEFAULT_USER_PROFILE,
  INITIAL_DRAFTS,
  INITIAL_MESSAGES,
  INITIAL_VIDEOS,
} from './data/initialFeed';
import { DEFAULT_OWNER_LEDGER } from './data/ownerDefaults';
import { getCountryByCode, isMonetizationEligibleCountry } from './data/countriesAndPayments';
import { RegistrationModal } from './components/RegistrationModal';
import { BottomNavBar } from './components/BottomNavBar';
import { HomeFeedView } from './components/HomeFeedView';
import { PublicCreatorProfilePage } from './components/PublicCreatorProfilePage';
import type { StudioPanel } from './components/StudioView';
import type { BackgroundPublishJob } from './components/CreateView';
import type { ProfileSubTab } from './components/ProfileView';
import type { CheckoutResult } from './components/UserPaymentModal';
import { CoinsWalletModal, type CoinsModalTab } from './components/CoinsWalletModal';
import { NexoraAvatarCrest, NexoraWordmark, VerifiedBadge } from './components/NexoraLogo';
import {
  AndroidDirectInstallBanner,
  PWAInstallButton,
} from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import {
  apiFetch,
  authFetchWithRetry,
  clearAuthTokenIfMatches,
  ensureActiveSession,
  getAuthEpoch,
  getAuthToken,
  onAuthTokenChange,
  readJsonResponse,
  setAuthToken,
  uploadMediaWithProgress,
} from './utils/apiClient';
import { useLiveSocket } from './hooks/useLiveSocket';
import { useNetworkProfile } from './hooks/useNetworkProfile';
import {
  consumeTopBackHandler,
  ensureBackSentinel,
  pushBackHistoryMarker,
} from './utils/backNavigation';

const ProfileView = lazy(() =>
  import('./components/ProfileView').then((m) => ({ default: m.ProfileView }))
);
const StudioView = lazy(() =>
  import('./components/StudioView').then((m) => ({ default: m.StudioView }))
);
const MonetizationView = lazy(() =>
  import('./components/MonetizationView').then((m) => ({
    default: m.MonetizationView,
  }))
);
const CreateView = lazy(() =>
  import('./components/CreateView').then((m) => ({ default: m.CreateView }))
);
const MessagesView = lazy(() =>
  import('./components/MessagesView').then((m) => ({ default: m.MessagesView }))
);
const PaymentsView = lazy(() =>
  import('./components/PaymentsView').then((m) => ({ default: m.PaymentsView }))
);
const OwnerEarningsView = lazy(() =>
  import('./components/OwnerEarningsView').then((m) => ({
    default: m.OwnerEarningsView,
  }))
);
const AdminDashboardView = lazy(() =>
  import('./components/AdminDashboardView').then((m) => ({
    default: m.AdminDashboardView,
  }))
);
const OwnerConnectPaymentsView = lazy(() =>
  import('./components/OwnerConnectPaymentsView').then((m) => ({
    default: m.OwnerConnectPaymentsView,
  }))
);
const CreatorEarningsView = lazy(() =>
  import('./components/CreatorEarningsView').then((m) => ({
    default: m.CreatorEarningsView,
  }))
);
const UserPaymentModal = lazy(() =>
  import('./components/UserPaymentModal').then((m) => ({
    default: m.UserPaymentModal,
  }))
);
const LiveRoomModal = lazy(() =>
  import('./components/LiveRoomModal').then((m) => ({ default: m.LiveRoomModal }))
);
const StoryViewerModal = lazy(() =>
  import('./components/StoryViewerModal').then((m) => ({
    default: m.StoryViewerModal,
  }))
);
const SettingsPrivacyView = lazy(() =>
  import('./components/SettingsPrivacyView').then((m) => ({
    default: m.SettingsPrivacyView,
  }))
);

function LazyViewFallback({ dark = false }: { dark?: boolean }) {
  return (
    <div
      className={`min-h-[60dvh] w-full flex flex-col items-center justify-center gap-2.5 ${
        dark ? 'bg-black text-neutral-300' : 'bg-white text-neutral-600'
      }`}
    >
      <span className="w-6 h-6 rounded-full border-2 border-[#FE2C55] border-t-transparent animate-spin" />
      <span className="text-xs font-semibold">Chargement...</span>
    </div>
  );
}

const STORAGE_KEYS = {
  profile: 'nexora_profile_v4',
  videos: 'nexora_videos_v4',
  drafts: 'nexora_drafts_v4',
  messages: 'nexora_messages_v4',
  ownerLedger: 'nexora_owner_ledger_v4',
  settings: 'nexora_settings_v2',
};

const DEFAULT_APP_SETTINGS: AppSettings = {
  privateAccount: false,
  showActivityStatus: true,
  suggestAccount: true,
  allowVideoDownloads: true,
  commentsAudience: 'everyone',
  messagesAudience: 'everyone',
  duetAudience: 'everyone',
  stitchAudience: 'everyone',
  mentionsAudience: 'everyone',
  likedVideosVisibility: 'everyone',
  followingListVisibility: 'everyone',
  autoPlayVideos: true,
  autoScroll: false,
  showCaptions: false,
  filteredKeywords: [],
  dataSaver: false,
  lowBandwidthMode: false,
  videoQuality: 'auto',
  smartCacheEnabled: true,
  preloadMode: 'smart',
  appLanguage: 'fr',
  darkMode: true,
  screenTimeLimitMin: 0,
  notifications: {
    likes: true,
    comments: true,
    followers: true,
    messages: true,
    live: true,
  },
  blockedHandles: [],
};

function buildDefaultCreatorLedger(
  handle: string,
  name: string,
  countryCode: EligibleCountryCode
): CreatorEarningsState {
  const norm = (handle || '@createur').trim().toLowerCase();
  return {
    creatorHandle: norm,
    creatorName: name || norm,
    countryCode,
    balanceUsd: 0,
    videoRewardsUsd: 0,
    giftsReceivedUsd: 0,
    history: [],
  };
}

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [profile, setProfile] = useState<UserProfile>(() => {
    const loaded = loadJson<UserProfile>(STORAGE_KEYS.profile, DEFAULT_USER_PROFILE);
    return {
      ...DEFAULT_USER_PROFILE,
      ...loaded,
      role: loaded.role === 'owner' ? 'owner' : 'creator',
    };
  });
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() =>
    Boolean(getAuthToken())
  );
  const [videos, setVideos] = useState<VideoPost[]>(() =>
    loadJson<VideoPost[]>(STORAGE_KEYS.videos, INITIAL_VIDEOS)
  );
  const [drafts, setDrafts] = useState<DraftPost[]>(() => {
    const initialHandle = loadJson<UserProfile>(STORAGE_KEYS.profile, DEFAULT_USER_PROFILE).handle;
    return loadJson<DraftPost[]>(
      `nexora_drafts_v4_${(initialHandle || 'guest').trim().toLowerCase()}`,
      INITIAL_DRAFTS
    );
  });
  const [threads, setThreads] = useState<MessageThread[]>(INITIAL_MESSAGES);
  const [backgroundUpload, setBackgroundUpload] = useState<{
    id: string;
    status: 'uploading' | 'processing' | 'done' | 'error';
    progress: number;
    label: string;
  } | null>(null);
  const bgUploadClearTimerRef = useRef<number | null>(null);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [ownerLedger, setOwnerLedger] = useState<OwnerLedgerState>(DEFAULT_OWNER_LEDGER);
  const [creatorLedger, setCreatorLedger] = useState<CreatorEarningsState>(() =>
    loadJson<CreatorEarningsState>(
      `nexora_creator_ledger_v4_${(DEFAULT_USER_PROFILE.handle || '@utilisateur').toLowerCase()}`,
      buildDefaultCreatorLedger(
        DEFAULT_USER_PROFILE.handle,
        DEFAULT_USER_PROFILE.displayName,
        DEFAULT_USER_PROFILE.countryCode
      )
    )
  );

  const [activeTab, setActiveTab] = useState<AppTab>('home');
  const [profileInitialSubTab, setProfileInitialSubTab] = useState<ProfileSubTab | undefined>(
    undefined
  );
  const [studioInitialPanel, setStudioInitialPanel] = useState<StudioPanel>('overview');
  const [studioInitialVideoId, setStudioInitialVideoId] = useState<string | null>(null);
  const [openEditProfileFromSettings, setOpenEditProfileFromSettings] = useState(false);
  const [settings, setSettings] = useState<AppSettings>(() => {
    const loaded = loadJson<Partial<AppSettings>>(STORAGE_KEYS.settings, DEFAULT_APP_SETTINGS);
    return {
      ...DEFAULT_APP_SETTINGS,
      ...loaded,
      notifications: {
        ...DEFAULT_APP_SETTINGS.notifications,
        ...(loaded.notifications || {}),
      },
      blockedHandles: Array.isArray(loaded.blockedHandles) ? loaded.blockedHandles : [],
      filteredKeywords: Array.isArray(loaded.filteredKeywords) ? loaded.filteredKeywords : [],
    };
  });
  const [homeFeedTab, setHomeFeedTab] = useState<HomeFeedTab>('Pour toi');
  const [focusedVideoId, setFocusedVideoId] = useState<string | null>(() => {
    try {
      return new URLSearchParams(window.location.search).get('video');
    } catch {
      return null;
    }
  });
  const [openedFromProfile, setOpenedFromProfile] = useState(false);
  const [stories, setStories] = useState<StoryItem[]>([]);
  const [people, setPeople] = useState<CreatorDirectoryItem[]>([]);
  const [initialThreadId, setInitialThreadId] = useState<string | null>(null);
  const [storyViewerIndex, setStoryViewerIndex] = useState<number | null>(null);
  const [createInitialMode, setCreateInitialMode] = useState<CreateMode>('CAMÉRA');
  const [createInitialSound, setCreateInitialSound] = useState<SoundTrack | null>(null);
  const [createInitialHashtag, setCreateInitialHashtag] = useState<string | null>(null);
  const [activeDraft, setActiveDraft] = useState<DraftPost | null>(null);
  const [duetSource, setDuetSource] = useState<{
    mode: 'duo' | 'collage';
    video: VideoPost;
  } | null>(null);
  const [replyCommentTarget, setReplyCommentTarget] = useState<{
    commentId: string;
    authorHandle: string;
    text: string;
  } | null>(null);
  const [coinsModalState, setCoinsModalState] = useState<{
    open: boolean;
    tab: CoinsModalTab;
    promoteVideoId: string | null;
  }>({ open: false, tab: 'coins', promoteVideoId: null });
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [viewingCreatorHandle, setViewingCreatorHandle] = useState<string | null>(() => {
    try {
      const u = new URLSearchParams(window.location.search).get('u');
      return u && u.trim() ? u.trim() : null;
    } catch {
      return null;
    }
  });
  const openCreatorProfile = (handle: string) => {
    const clean = handle.trim();
    if (!clean) return;
    if (isAuthenticated && clean.toLowerCase() === profile.handle.toLowerCase()) {
      setViewingCreatorHandle(null);
      setOpenedFromProfile(false);
      setActiveTab('profile');
      return;
    }
    setViewingCreatorHandle(clean);
  };
  const [paymentToast, setPaymentToast] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [userPayModal, setUserPayModal] = useState<{
    open: boolean;
    category: OwnerRevenueCategory;
  }>({ open: false, category: 'live_gifts' });

  const [activeLiveSession, setActiveLiveSession] = useState<{
    mode: 'host' | 'viewer';
    roomId: string | null;
    roomSummary?: LiveRoomSummary;
    initialTitle?: string;
    launchConfig?: LiveLaunchConfig;
  } | null>(null);

  const liveSocket = useLiveSocket(true);
  const { networkProfile, reportStall } = useNetworkProfile({
    videoQuality: settings.videoQuality,
    dataSaver: settings.dataSaver,
    lowBandwidthMode: settings.lowBandwidthMode,
    preloadMode: settings.preloadMode,
    countryCode: profile.countryCode,
  });

  // Android Back Button (popstate / history.pushState) navigation stack
  const backStateRef = useRef({
    activeTab,
    storyViewerIndex,
    activeLiveSession,
    userPayOpen: userPayModal.open,
    accountModalOpen,
    profileRegistered: profile.registered,
  });
  backStateRef.current = {
    activeTab,
    storyViewerIndex,
    activeLiveSession,
    userPayOpen: userPayModal.open,
    accountModalOpen,
    profileRegistered: profile.registered,
  };
  const prevDepthRef = useRef(0);
  const handlingPopStateRef = useRef(false);
  const lastBackPressRef = useRef(0);
  const exitHintTimerRef = useRef<number | null>(null);
  const [exitHintVisible, setExitHintVisible] = useState(false);

  useEffect(() => {
    ensureBackSentinel();
    return () => {
      if (exitHintTimerRef.current !== null) {
        window.clearTimeout(exitHintTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const computeDepth = () => {
      let depth = 0;
      if (activeTab === 'payments') depth = 4;
      else if (activeTab === 'monetization' || activeTab === 'owner_connect') depth = 3;
      else if (
        activeTab === 'studio' ||
        activeTab === 'owner_earnings' ||
        activeTab === 'creator_earnings' ||
        activeTab === 'settings'
      ) {
        depth = 2;
      } else if (activeTab !== 'home') {
        depth = 1;
      }

      if (storyViewerIndex !== null) depth += 1;
      if (activeLiveSession !== null) depth += 1;
      if (userPayModal.open) depth += 1;
      if (accountModalOpen) depth += 1;
      return depth;
    };

    const nextDepth = computeDepth();
    if (handlingPopStateRef.current) {
      handlingPopStateRef.current = false;
      prevDepthRef.current = nextDepth;
      return;
    }

    if (nextDepth > prevDepthRef.current) {
      pushBackHistoryMarker(`depth-${nextDepth}`);
    }
    prevDepthRef.current = nextDepth;
  }, [
    activeTab,
    storyViewerIndex,
    activeLiveSession,
    userPayModal.open,
    accountModalOpen,
    profile.registered,
  ]);

  useEffect(() => {
    const onPopState = () => {
      // 1. First close any open inner sheet/drawer/modal registered by child views
      if (consumeTopBackHandler()) {
        return;
      }

      const s = backStateRef.current;
      handlingPopStateRef.current = true;

      if (s.accountModalOpen) {
        setAccountModalOpen(false);
        return;
      }
      if (s.userPayOpen) {
        setUserPayModal((prev) => ({ ...prev, open: false }));
        return;
      }
      if (s.activeLiveSession) {
        setActiveLiveSession(null);
        return;
      }
      if (s.storyViewerIndex !== null) {
        setStoryViewerIndex(null);
        return;
      }
      if (s.activeTab === 'payments') {
        setActiveTab('monetization');
        return;
      }
      if (s.activeTab === 'monetization') {
        setActiveTab('studio');
        return;
      }
      if (s.activeTab === 'owner_connect') {
        setActiveTab('owner_earnings');
        return;
      }
      if (
        s.activeTab === 'studio' ||
        s.activeTab === 'owner_earnings' ||
        s.activeTab === 'creator_earnings' ||
        s.activeTab === 'settings'
      ) {
        setActiveTab('profile');
        return;
      }
      if (s.activeTab !== 'home') {
        setActiveTab('home');
        return;
      }

      // On Home with no modal open: double-back-to-exit guard so single Back never exits abruptly
      handlingPopStateRef.current = false;
      const now = Date.now();
      if (now - lastBackPressRef.current > 2200) {
        lastBackPressRef.current = now;
        setExitHintVisible(true);
        if (exitHintTimerRef.current !== null) {
          window.clearTimeout(exitHintTimerRef.current);
        }
        exitHintTimerRef.current = window.setTimeout(() => {
          setExitHintVisible(false);
        }, 2000);
        pushBackHistoryMarker('home-guard');
      }
    };

    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.profile, JSON.stringify(profile));
    } catch {
      // Ignore quota errors
    }
  }, [profile]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.settings, JSON.stringify(settings));
    } catch {
      // Ignore quota errors
    }
    if (typeof document !== 'undefined') {
      document.documentElement.dataset.theme = settings.darkMode ? 'dark' : 'light';
    }
    if (!isAuthenticated) return;
    const t = window.setTimeout(() => {
      void apiFetch('/api/auth/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ settings }),
      }).catch(() => {});
    }, 600);
    return () => window.clearTimeout(t);
  }, [settings, isAuthenticated]);

  // Pull server-persisted settings when user logs in on a new phone/device
  useEffect(() => {
    if (!isAuthenticated) return;
    let cancelled = false;
    void apiFetch('/api/auth/settings')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { settings?: Partial<AppSettings> | null } | null) => {
        if (cancelled || !data?.settings || typeof data.settings !== 'object') return;
        const srv = data.settings;
        setSettings((prev) => ({
          ...prev,
          ...srv,
          notifications: {
            ...prev.notifications,
            ...(srv.notifications || {}),
          },
          blockedHandles: Array.isArray(srv.blockedHandles)
            ? srv.blockedHandles
            : prev.blockedHandles,
          filteredKeywords: Array.isArray(srv.filteredKeywords)
            ? srv.filteredKeywords
            : prev.filteredKeywords,
        }));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated]);

  // Strip heavy base64 blobs AND private/friends videos from shared localStorage cache
  useEffect(() => {
    try {
      const compactVideos = videos
        .filter(
          (v) =>
            (!v.visibility || v.visibility === 'everyone') &&
            !v.isHiddenByAdmin &&
            Boolean(v.videoUrl || v.imageUrl)
        )
        .map((v) => ({
          ...v,
          videoDataUrl: undefined,
          imageUrl:
            v.imageUrl && v.imageUrl.startsWith('data:') && v.imageUrl.length > 200_000
              ? undefined
              : v.imageUrl,
        }));
      localStorage.setItem(STORAGE_KEYS.videos, JSON.stringify(compactVideos));
    } catch {
      // Ignore quota errors
    }
  }, [videos]);

  useEffect(() => {
    try {
      const draftKey = `nexora_drafts_v4_${(profile.handle || 'guest').trim().toLowerCase()}`;
      localStorage.setItem(draftKey, JSON.stringify(drafts));
      localStorage.removeItem(STORAGE_KEYS.drafts);
    } catch {
      // Ignore quota errors
    }
  }, [drafts, profile.handle]);

  // Never persist private DMs into shared localStorage; clear any legacy cache
  useEffect(() => {
    try {
      localStorage.removeItem(STORAGE_KEYS.messages);
    } catch {
      // Ignore storage errors
    }
  }, []);

  useEffect(() => {
    try {
      if (profile.role === 'owner' && isAuthenticated) {
        localStorage.setItem(STORAGE_KEYS.ownerLedger, JSON.stringify(ownerLedger));
      } else {
        localStorage.removeItem(STORAGE_KEYS.ownerLedger);
      }
    } catch {
      // Ignore quota errors
    }
  }, [ownerLedger, profile.role, isAuthenticated]);

  useEffect(() => {
    try {
      const key = `nexora_creator_ledger_v4_${profile.handle.trim().toLowerCase()}`;
      localStorage.setItem(key, JSON.stringify(creatorLedger));
    } catch {
      // Ignore quota errors
    }
  }, [creatorLedger, profile.handle]);

  // Restore verified persistent session (Bearer token or HttpOnly cookie) and keep it synced
  // across foreground resumes, reconnects, and browser tabs
  useEffect(() => {
    let active = true;
    try {
      localStorage.removeItem('nexora_owner_email_v3');
    } catch {
      // Ignore
    }

    const applySessionUser = (sessionUser: AuthSessionUser, token?: string | null) => {
      if (token) {
        setAuthToken(token, 'set');
        liveSocket.syncAuth(token);
      } else {
        const current = getAuthToken();
        if (current) liveSocket.syncAuth(current);
      }
      setIsAuthenticated(true);
      setProfile((prev) => ({
        ...prev,
        registered: true,
        role: sessionUser.role,
        displayName: sessionUser.displayName,
        handle: sessionUser.handle,
        bio: sessionUser.bio ?? prev.bio,
        avatarUrl: sessionUser.avatarUrl ?? prev.avatarUrl,
        countryCode: sessionUser.countryCode,
        email: sessionUser.email ?? prev.email,
        phone: sessionUser.phone ?? prev.phone,
        is18Plus: sessionUser.is18Plus,
        isProfessional:
          sessionUser.role === 'owner'
            ? true
            : Boolean(sessionUser.isProfessional),
        proCategory:
          sessionUser.proCategory ||
          (sessionUser.role === 'owner'
            ? 'Propriétaire & Fondateur'
            : prev.proCategory || 'Créateur vidéo'),
        isVerified:
          sessionUser.role === 'owner'
            ? true
            : Boolean(sessionUser.isVerified),
        identityVerified:
          sessionUser.identityVerified ?? prev.identityVerified,
        identityDocType:
          sessionUser.identityDocType ?? prev.identityDocType,
        identityVerifiedAt:
          sessionUser.identityVerifiedAt ?? prev.identityVerifiedAt,
        monetizationNotifyEnabled:
          sessionUser.monetizationNotifyEnabled ??
          prev.monetizationNotifyEnabled,
      }));
    };

    const syncSessionFromServer = (force = false) => {
      const startEpoch = getAuthEpoch();
      const startToken = getAuthToken();
      void ensureActiveSession(force)
        .then((result) => {
          if (!active) return;
          if (getAuthEpoch() !== startEpoch && !result.authenticated) return;
          if (result.networkError || result.isProxyRedirect) return;
          if (result.authenticated) {
            if (result.sessionUser && typeof result.sessionUser.handle === 'string') {
              applySessionUser(result.sessionUser as unknown as AuthSessionUser, result.token);
            } else {
              if (result.token) liveSocket.syncAuth(result.token);
              setIsAuthenticated(true);
            }
          } else if (startToken === getAuthToken() || !getAuthToken()) {
            liveSocket.syncAuth(null);
            setIsAuthenticated(false);
          }
        })
        .catch(() => {});
    };

    const unsubscribeAuth = onAuthTokenChange((token, reason) => {
      if (!active) return;
      liveSocket.syncAuth(token);
      setIsAuthenticated(Boolean(token));
      if (reason === 'storage' && token) {
        syncSessionFromServer(true);
      }
    });

    // Initial mount check always hits server once to hydrate/renew cookie + token
    const startEpoch = getAuthEpoch();
    const startToken = getAuthToken();
    apiFetch('/api/auth/status', { cache: 'no-store' })
      .then(async (res) => {
        if (!res.ok) return null;
        const parsed = await readJsonResponse<{
          sessionUser?: AuthSessionUser | null;
          token?: string | null;
        }>(res);
        if (parsed.isProxyRedirect || !parsed.isJson) return null;
        return parsed.data;
      })
      .then((data) => {
        if (!active || !data) return;
        if (getAuthEpoch() !== startEpoch) return;
        if (data.sessionUser) {
          applySessionUser(data.sessionUser, data.token);
        } else if (clearAuthTokenIfMatches(startToken)) {
          liveSocket.syncAuth(null);
          setIsAuthenticated(false);
        }
      })
      .catch(() => {});

    const onVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        syncSessionFromServer(false);
      }
    };
    const onOnline = () => {
      syncSessionFromServer(true);
    };

    document.addEventListener('visibilitychange', onVisibilityOrFocus);
    window.addEventListener('focus', onVisibilityOrFocus);
    window.addEventListener('online', onOnline);

    return () => {
      active = false;
      unsubscribeAuth();
      document.removeEventListener('visibilitychange', onVisibilityOrFocus);
      window.removeEventListener('focus', onVisibilityOrFocus);
      window.removeEventListener('online', onOnline);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Verify returning live payment redirects strictly server-side (never trust URL params alone)
  useEffect(() => {
    let params: URLSearchParams;
    try {
      params = new URLSearchParams(window.location.search);
    } catch {
      return;
    }
    const paymentState = params.get('payment');
    const ref = params.get('ref');
    if (!paymentState) return;

    const cleanUrl = () => {
      try {
        const nextUrl = new URL(window.location.href);
        nextUrl.searchParams.delete('payment');
        nextUrl.searchParams.delete('provider');
        nextUrl.searchParams.delete('ref');
        window.history.replaceState({}, '', nextUrl.pathname + nextUrl.search + nextUrl.hash);
      } catch {
        // Ignore history restrictions
      }
    };

    if (paymentState === 'cancelled') {
      cleanUrl();
      setPaymentToast({ type: 'error', text: 'Paiement annulé.' });
      window.setTimeout(() => setPaymentToast(null), 4000);
      return;
    }

    if (paymentState === 'success' && ref) {
      cleanUrl();
      apiFetch('/api/payments/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ref }),
      })
        .then(async (res) => {
          const parsed = await readJsonResponse<{
            ok?: boolean;
            provider?: string;
            ledger?: OwnerLedgerState;
            error?: string;
          }>(res);
          if (res.ok && parsed.data?.ok) {
            if (parsed.data.ledger) setOwnerLedger(parsed.data.ledger);
            setPaymentToast({
              type: 'success',
              text: `Paiement ${parsed.data.provider || ''} vérifié et confirmé.`,
            });
          } else {
            setPaymentToast({
              type: 'error',
              text: parsed.data?.error || 'Paiement en attente de confirmation.',
            });
          }
        })
        .catch(() => {
          setPaymentToast({
            type: 'error',
            text: 'Impossible de vérifier le paiement pour le moment.',
          });
        })
        .finally(() => {
          window.setTimeout(() => setPaymentToast(null), 5000);
        });
    }
  }, []);

  // Sync owner ledger ONLY when signed in as verified owner
  useEffect(() => {
    if (profile.role !== 'owner' || !isAuthenticated) return;
    let active = true;
    apiFetch('/api/owner/ledger')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: OwnerLedgerState | null) => {
        if (active && data && data.config && typeof data.totalBalanceUsd === 'number') {
          setOwnerLedger(data);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [profile.role, isAuthenticated]);

  // Sync isolated creator ledger for the authenticated user
  useEffect(() => {
    let active = true;
    const normHandle = profile.handle.trim().toLowerCase();
    const fallback = loadJson<CreatorEarningsState>(
      `nexora_creator_ledger_v4_${normHandle}`,
      buildDefaultCreatorLedger(normHandle, profile.displayName, profile.countryCode)
    );
    setCreatorLedger(fallback);

    if (!isAuthenticated) return;
    const params = new URLSearchParams({ handle: normHandle });
    apiFetch(`/api/creator/ledger?${params.toString()}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: CreatorEarningsState | null) => {
        if (active && data && data.creatorHandle === normHandle) {
          setCreatorLedger(data);
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [profile.handle, profile.displayName, profile.countryCode, isAuthenticated]);

  // Sync shared feed, stories & messages from server
  useEffect(() => {
    let active = true;
    apiFetch('/api/feed')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: VideoPost[] | null) => {
        if (active && Array.isArray(data)) {
          setVideos(data);
        }
      })
      .catch(() => {});

    apiFetch('/api/stories')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: StoryItem[] | null) => {
        if (active && Array.isArray(data)) {
          setStories(data);
        }
      })
      .catch(() => {});

    if (isAuthenticated) {
      apiFetch('/api/messages')
        .then((res) => (res.ok ? res.json() : null))
        .then((data: MessageThread[] | null) => {
          if (active && Array.isArray(data)) {
            setThreads(data);
          }
        })
        .catch(() => {});
    } else {
      setThreads([]);
    }

    apiFetch('/api/social/people')
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          data: {
            people?: CreatorDirectoryItem[];
            followingCount?: number;
            followersCount?: number;
          } | null
        ) => {
          if (active && data && Array.isArray(data.people)) {
            setPeople(data.people);
            setProfile((prev) => ({
              ...prev,
              followingCount:
                typeof data.followingCount === 'number'
                  ? data.followingCount
                  : prev.followingCount,
              followersCount:
                typeof data.followersCount === 'number'
                  ? data.followersCount
                  : prev.followersCount,
            }));
          }
        }
      )
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [isAuthenticated]);

  // Load real notifications for authenticated user
  useEffect(() => {
    if (!isAuthenticated) {
      setNotifications([]);
      return;
    }
    let active = true;
    apiFetch('/api/notifications')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: AppNotification[] | null) => {
        if (active && Array.isArray(data)) {
          setNotifications(data);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isAuthenticated, profile.handle]);

  // Real-time global feed sync & instant notifications over WebSocket
  useEffect(() => {
    const meLower = profile.handle.trim().toLowerCase();
    return liveSocket.subscribeAppEvent((ev) => {
      if (ev.type === 'feed:new' && ev.video) {
        const incoming = ev.video as unknown as VideoPost;
        if (incoming?.id) {
          setVideos((prev) =>
            prev.some((v) => v.id === incoming.id) ? prev : [incoming, ...prev]
          );
        }
      } else if (ev.type === 'feed:counts' && ev.id) {
        setVideos((prev) =>
          prev.map((v) => {
            if (v.id !== ev.id) return v;
            return {
              ...v,
              likesCount: typeof ev.likesCount === 'number' ? ev.likesCount : v.likesCount,
              commentsCount: typeof ev.commentsCount === 'number' ? ev.commentsCount : v.commentsCount,
              viewsCount: typeof ev.viewsCount === 'number' ? ev.viewsCount : v.viewsCount,
            };
          })
        );
      } else if (ev.type === 'feed:deleted' && ev.id) {
        setVideos((prev) => prev.filter((v) => v.id !== ev.id));
      } else if (
        ev.type === 'notification:new' &&
        ev.notification &&
        ev.targetHandle &&
        meLower &&
        ev.targetHandle.toLowerCase() === meLower
      ) {
        const incomingNotif = ev.notification as unknown as AppNotification;
        setNotifications((prev) =>
          prev.some((n) => n.id === incomingNotif.id) ? prev : [incomingNotif, ...prev]
        );
      }
    });
  }, [liveSocket.subscribeAppEvent, profile.handle]);

  const handleMarkAllNotificationsRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    apiFetch('/api/notifications/read', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    }).catch(() => {});
  };

  const [friendsLastSeenAt, setFriendsLastSeenAt] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem('nexora_friends_last_seen_at') || '0');
      return Number.isFinite(saved) ? saved : 0;
    } catch {
      return 0;
    }
  });

  const markFriendsSeen = () => {
    const now = Date.now();
    setFriendsLastSeenAt(now);
    try {
      localStorage.setItem('nexora_friends_last_seen_at', String(now));
    } catch {
      // ignore storage errors
    }
    if (notifications.some((n) => !n.read && n.kind === 'new_post')) {
      setNotifications((prev) =>
        prev.map((n) => (n.kind === 'new_post' ? { ...n, read: true } : n))
      );
      apiFetch('/api/notifications/read', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      }).catch(() => {});
    }
  };

  useEffect(() => {
    if (activeTab === 'friends') {
      markFriendsSeen();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab]);

  const selfLowerForFriendsDot = profile.handle.toLowerCase();
  const hasNewFriendActivity =
    activeTab !== 'friends' &&
    (notifications.some((n) => !n.read && n.kind === 'new_post') ||
      videos.some(
        (v) =>
          (v.isFriendPost || v.isFollowed) &&
          v.authorHandle.toLowerCase() !== selfLowerForFriendsDot &&
          (v.createdAt || 0) > friendsLastSeenAt
      ));

  const unreadNotificationsCount = notifications.filter((n) => !n.read).length;
  const unreadMessagesCount =
    threads.reduce((acc, t) => acc + t.unreadCount, 0) + unreadNotificationsCount;
  const activeCountry = getCountryByCode(profile.countryCode);

  const isDarkScreen =
    Boolean(settings.darkMode) ||
    (activeTab === 'home' &&
      homeFeedTab !== 'Paris' &&
      homeFeedTab !== 'Explorer' &&
      homeFeedTab !== 'Communauté') ||
    activeTab === 'friends' ||
    activeTab === 'create';

  const handleCompleteRegistration = (data: {
    role: UserRole;
    displayName: string;
    handle: string;
    bio?: string;
    avatarUrl?: string;
    countryCode: EligibleCountryCode;
    email?: string;
    phone?: string;
    is18Plus: boolean;
    isProfessional?: boolean;
    proCategory?: string;
    isVerified?: boolean;
    identityVerified?: boolean;
    identityDocType?: IdentityDocType;
    identityVerifiedAt?: string;
    monetizationNotifyEnabled?: boolean;
    token?: string;
  }) => {
    const country = getCountryByCode(data.countryCode);
    if (data.token) {
      setAuthToken(data.token);
      liveSocket.syncAuth(data.token);
    }
    const switchedAccount =
      data.handle.trim().toLowerCase() !== profile.handle.trim().toLowerCase();
    if (switchedAccount) {
      setThreads([]);
      setNotifications([]);
      setOwnerLedger(DEFAULT_OWNER_LEDGER);
      setVideos((prev) =>
        prev.filter((v) => !v.visibility || v.visibility === 'everyone')
      );
      setDrafts(
        loadJson<DraftPost[]>(
          `nexora_drafts_v4_${data.handle.trim().toLowerCase()}`,
          []
        )
      );
      try {
        localStorage.removeItem(STORAGE_KEYS.messages);
        localStorage.removeItem(STORAGE_KEYS.drafts);
        localStorage.removeItem(STORAGE_KEYS.ownerLedger);
      } catch {
        // Ignore storage errors
      }
    }
    setIsAuthenticated(Boolean(data.token || getAuthToken()));
    setProfile((prev) => ({
      ...(switchedAccount ? DEFAULT_USER_PROFILE : prev),
      registered: true,
      role: data.role,
      displayName: data.displayName,
      handle: data.handle,
      bio: data.bio ?? (switchedAccount ? '' : prev.bio),
      avatarUrl: data.avatarUrl,
      countryCode: data.countryCode,
      email: data.email,
      phone: data.phone,
      is18Plus: data.is18Plus,
      isProfessional: data.role === 'owner' ? true : Boolean(data.isProfessional),
      proCategory:
        data.proCategory ||
        (data.role === 'owner' ? 'Propriétaire & Fondateur' : 'Créateur vidéo'),
      isVerified: data.role === 'owner' ? true : Boolean(data.isVerified),
      identityVerified: Boolean(data.identityVerified),
      identityDocType: data.identityDocType ?? (switchedAccount ? undefined : prev.identityDocType),
      identityVerifiedAt: data.identityVerifiedAt ?? (switchedAccount ? undefined : prev.identityVerifiedAt),
      monetizationNotifyEnabled: Boolean(data.monetizationNotifyEnabled),
      preferredPaymentMethodId: country.paymentMethods[0].id,
    }));
    setAccountModalOpen(false);
    if (data.role === 'creator' && (activeTab === 'owner_earnings' || activeTab === 'owner_connect' || activeTab === 'admin')) {
      setActiveTab('creator_earnings');
    } else if (data.role === 'owner' && activeTab === 'creator_earnings') {
      setActiveTab('owner_earnings');
    }
  };

  const handleLogout = async () => {
    await apiFetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    setAuthToken(null, 'logout');
    liveSocket.syncAuth(null);
    setIsAuthenticated(false);
    setThreads([]);
    setNotifications([]);
    setDrafts([]);
    setOwnerLedger(DEFAULT_OWNER_LEDGER);
    setCreatorLedger(
      buildDefaultCreatorLedger(
        DEFAULT_USER_PROFILE.handle,
        DEFAULT_USER_PROFILE.displayName,
        DEFAULT_USER_PROFILE.countryCode
      )
    );
    setVideos((prev) =>
      prev.filter((v) => !v.visibility || v.visibility === 'everyone')
    );
    setOpenedFromProfile(false);
    setActiveTab('home');
    try {
      localStorage.removeItem(STORAGE_KEYS.messages);
      localStorage.removeItem(STORAGE_KEYS.drafts);
      localStorage.removeItem(STORAGE_KEYS.ownerLedger);
    } catch {
      // Ignore storage errors
    }
    setProfile(DEFAULT_USER_PROFILE);
    setAccountModalOpen(true);
  };

  const handleDeleteAccount = async () => {
    const res = await authFetchWithRetry('/api/auth/account', {
      method: 'DELETE',
    });
    if (res.res?.ok) {
      await handleLogout();
    }
  };

  const openStudioVideoAnalytics = (videoId: string) => {
    setOpenedFromProfile(false);
    setStudioInitialPanel('content');
    setStudioInitialVideoId(videoId);
    setActiveTab('studio');
  };

  const handleBlockHandle = (handle: string) => {
    const clean = handle.trim();
    if (!clean) return;
    setSettings((prev) => {
      if (prev.blockedHandles.some((h) => h.toLowerCase() === clean.toLowerCase())) {
        return prev;
      }
      return { ...prev, blockedHandles: [...prev.blockedHandles, clean] };
    });
  };

  const handleToggleLike = (videoId: string) => {
    const target = videos.find((v) => v.id === videoId);
    if (!target) return;
    const prevSnapshot = target;
    const nextLikedState = !target.isLiked;
    const delta = nextLikedState ? 1 : -1;
    setVideos((prev) =>
      prev.map((v) =>
        v.id !== videoId
          ? v
          : {
              ...v,
              isLiked: nextLikedState,
              likesCount: Math.max(0, v.likesCount + delta),
            }
      )
    );
    setProfile((prev) => ({
      ...prev,
      likesCount: Math.max(0, prev.likesCount + delta),
    }));
    authFetchWithRetry(`/api/feed/${encodeURIComponent(videoId)}/like`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ liked: nextLikedState }),
    })
      .then(({ res }) => (res && res.ok ? res.json() : null))
      .then((updated: VideoPost | null) => {
        if (updated) {
          setVideos((prev) => prev.map((v) => (v.id === videoId ? updated : v)));
        } else {
          setVideos((prev) => prev.map((v) => (v.id === videoId ? prevSnapshot : v)));
          setProfile((prev) => ({
            ...prev,
            likesCount: Math.max(0, prev.likesCount - delta),
          }));
        }
      })
      .catch(() => {
        setVideos((prev) => prev.map((v) => (v.id === videoId ? prevSnapshot : v)));
        setProfile((prev) => ({
          ...prev,
          likesCount: Math.max(0, prev.likesCount - delta),
        }));
      });
  };

  const handleToggleBookmark = (videoId: string) => {
    const target = videos.find((v) => v.id === videoId);
    if (!target) return;
    const prevSnapshot = target;
    const nextBookmarkedState = !target.isBookmarked;
    const delta = nextBookmarkedState ? 1 : -1;
    setVideos((prev) =>
      prev.map((v) =>
        v.id !== videoId
          ? v
          : {
              ...v,
              isBookmarked: nextBookmarkedState,
              bookmarksCount: Math.max(0, v.bookmarksCount + delta),
            }
      )
    );
    authFetchWithRetry(`/api/feed/${encodeURIComponent(videoId)}/bookmark`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ bookmarked: nextBookmarkedState }),
    })
      .then(({ res }) => (res && res.ok ? res.json() : null))
      .then((updated: VideoPost | null) => {
        if (updated) {
          setVideos((prev) => prev.map((v) => (v.id === videoId ? updated : v)));
        } else {
          setVideos((prev) => prev.map((v) => (v.id === videoId ? prevSnapshot : v)));
        }
      })
      .catch(() => {
        setVideos((prev) => prev.map((v) => (v.id === videoId ? prevSnapshot : v)));
      });
  };

  const handleToggleFollow = (videoId: string) => {
    const targetVideo = videos.find((v) => v.id === videoId);
    if (!targetVideo) return;
    const prevVideos = videos;
    const prevPeople = people;
    const targetHandleLower = targetVideo.authorHandle.toLowerCase();
    const nextFollowState = !targetVideo.isFollowed;
    const delta = nextFollowState ? 1 : -1;
    setVideos((prev) =>
      prev.map((v) =>
        v.id === videoId || v.authorHandle.toLowerCase() === targetHandleLower
          ? { ...v, isFollowed: nextFollowState }
          : v
      )
    );
    setPeople((prev) =>
      prev.map((p) =>
        p.handle.toLowerCase() === targetHandleLower
          ? {
              ...p,
              isFollowing: nextFollowState,
              followersCount: Math.max(0, p.followersCount + delta),
            }
          : p
      )
    );
    setProfile((prev) => ({
      ...prev,
      followingCount: Math.max(0, prev.followingCount + delta),
    }));
    authFetchWithRetry(`/api/feed/${encodeURIComponent(videoId)}/follow`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ followed: nextFollowState }),
    })
      .then(({ res }) => (res && res.ok ? res.json() : null))
      .then((updated: VideoPost | null) => {
        if (updated) {
          setVideos((prev) =>
            prev.map((v) =>
              v.id === videoId
                ? updated
                : v.authorHandle.toLowerCase() === targetHandleLower
                  ? { ...v, isFollowed: updated.isFollowed }
                  : v
            )
          );
        } else {
          setVideos(prevVideos);
          setPeople(prevPeople);
          setProfile((prev) => ({
            ...prev,
            followingCount: Math.max(0, prev.followingCount - delta),
          }));
        }
      })
      .catch(() => {
        setVideos(prevVideos);
        setPeople(prevPeople);
        setProfile((prev) => ({
          ...prev,
          followingCount: Math.max(0, prev.followingCount - delta),
        }));
      });
  };

  const handleToggleFollowHandle = (handle: string, followed: boolean) => {
    const cleanHandle = handle.startsWith('@') ? handle : `@${handle}`;
    const hLower = cleanHandle.toLowerCase();
    const prevVideos = videos;
    const prevPeople = people;
    const prevFollowingCount = profile.followingCount;
    const existingPerson = people.find((p) => p.handle.toLowerCase() === hLower);
    const delta =
      existingPerson !== undefined
        ? followed
          ? existingPerson.isFollowing
            ? 0
            : 1
          : existingPerson.isFollowing
            ? -1
            : 0
        : followed
          ? 1
          : -1;
    setPeople((prev) =>
      prev.some((p) => p.handle.toLowerCase() === hLower)
        ? prev.map((p) =>
            p.handle.toLowerCase() === hLower
              ? {
                  ...p,
                  isFollowing: followed,
                  followersCount: Math.max(0, p.followersCount + delta),
                }
              : p
          )
        : prev
    );
    setVideos((prev) =>
      prev.map((v) =>
        v.authorHandle.toLowerCase() === hLower ? { ...v, isFollowed: followed } : v
      )
    );
    setProfile((prev) => ({
      ...prev,
      followingCount: Math.max(0, prev.followingCount + delta),
    }));
    authFetchWithRetry('/api/social/follow', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ handle: cleanHandle, followed }),
    })
      .then(({ res }) => (res && res.ok ? res.json() : Promise.reject(new Error('follow_failed'))))
      .then(
        (
          data: {
            people?: CreatorDirectoryItem[];
            followingCount?: number;
            targetFollowersCount?: number;
          } | null
        ) => {
          if (data?.people) setPeople(data.people);
          if (typeof data?.followingCount === 'number') {
            setProfile((prev) => ({ ...prev, followingCount: data.followingCount! }));
          }
        }
      )
      .catch(() => {
        setVideos(prevVideos);
        setPeople(prevPeople);
        setProfile((prev) => ({
          ...prev,
          followingCount: prevFollowingCount,
        }));
      });
  };

  const handleToggleFriendHandle = (handle: string, isFriend: boolean) => {
    const hLower = handle.toLowerCase();
    const existingPerson = people.find((p) => p.handle.toLowerCase() === hLower);
    const addedAutoFollow = Boolean(isFriend && existingPerson && !existingPerson.isFollowing);
    setPeople((prev) =>
      prev.map((p) =>
        p.handle.toLowerCase() === hLower
          ? {
              ...p,
              isFriend,
              isFollowing: isFriend ? true : p.isFollowing,
            }
          : p
      )
    );
    setVideos((prev) =>
      prev.map((v) =>
        v.authorHandle.toLowerCase() === hLower
          ? {
              ...v,
              isFriendPost: isFriend,
              isFollowed: isFriend ? true : v.isFollowed,
            }
          : v
      )
    );
    if (addedAutoFollow) {
      setProfile((prev) => ({
        ...prev,
        followingCount: prev.followingCount + 1,
      }));
    }
    authFetchWithRetry('/api/social/friend', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ handle, isFriend }),
    })
      .then(({ res }) => (res && res.ok ? res.json() : null))
      .then(
        (
          data: {
            people?: CreatorDirectoryItem[];
            followingCount?: number;
          } | null
        ) => {
          if (data?.people) setPeople(data.people);
          if (typeof data?.followingCount === 'number') {
            setProfile((prev) => ({ ...prev, followingCount: data.followingCount! }));
          }
        }
      )
      .catch(() => {});
  };

  const handleStartChatWithPerson = async (person: CreatorDirectoryItem) => {
    if (!isAuthenticated && !getAuthToken()) {
      const check = await ensureActiveSession(true);
      if (!check.authenticated) {
        setAccountModalOpen(true);
        return;
      }
      setIsAuthenticated(true);
    }
    try {
      const { res, refreshed } = await authFetchWithRetry('/api/messages/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          handle: person.handle,
          displayName: person.displayName,
        }),
      });
      if (res?.status === 401) {
        if (refreshed && !refreshed.networkError && !refreshed.isProxyRedirect && !refreshed.authenticated) {
          setIsAuthenticated(false);
        }
        setAccountModalOpen(true);
        return;
      }
      if (res?.ok) {
        const { data } = await readJsonResponse<{
          threadId?: string;
          threads?: MessageThread[];
        }>(res);
        if (data && Array.isArray(data.threads)) {
          setThreads(data.threads);
        }
        if (data?.threadId) {
          setInitialThreadId(data.threadId);
        }
        setActiveTab('messages');
      }
    } catch {
      setActiveTab('messages');
    }
  };

  const handleAddComment = async (
    videoId: string,
    text: string,
    parentId?: string,
    replyToHandle?: string
  ) => {
    if (!isAuthenticated && !getAuthToken()) {
      const check = await ensureActiveSession(true);
      if (!check.authenticated) {
        setAccountModalOpen(true);
        return;
      }
      setIsAuthenticated(true);
    }
    try {
      const { res, refreshed } = await authFetchWithRetry(
        `/api/feed/${encodeURIComponent(videoId)}/comment`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text,
            ...(parentId ? { parentId } : {}),
            ...(replyToHandle ? { replyToHandle } : {}),
          }),
        }
      );
      if (res?.status === 401) {
        if (refreshed && !refreshed.networkError && !refreshed.isProxyRedirect && !refreshed.authenticated) {
          setIsAuthenticated(false);
        }
        setAccountModalOpen(true);
        return;
      }
      if (res?.ok) {
        const { data: updated } = await readJsonResponse<VideoPost>(res);
        if (updated?.id) {
          setVideos((prev) => prev.map((v) => (v.id === videoId ? updated : v)));
        }
      }
    } catch {
      // Ignore transient network errors
    }
  };

  const handleDeleteComment = async (videoId: string, commentId: string) => {
    if (!isAuthenticated && !getAuthToken()) {
      const check = await ensureActiveSession(true);
      if (!check.authenticated) {
        setAccountModalOpen(true);
        return;
      }
      setIsAuthenticated(true);
    }
    try {
      const { res } = await authFetchWithRetry(
        `/api/feed/${encodeURIComponent(videoId)}/comment/${encodeURIComponent(commentId)}`,
        { method: 'DELETE' }
      );
      if (res?.ok) {
        const { data: updated } = await readJsonResponse<VideoPost>(res);
        if (updated?.id) {
          setVideos((prev) => prev.map((v) => (v.id === videoId ? updated : v)));
        }
      }
    } catch {
      // Ignore
    }
  };

  const handleEditVideo = async (
    videoId: string,
    description: string,
    musicTitle: string
  ) => {
    if (!isAuthenticated && !getAuthToken()) {
      const check = await ensureActiveSession(true);
      if (!check.authenticated) {
        setAccountModalOpen(true);
        return;
      }
      setIsAuthenticated(true);
    }
    const { res, refreshed } = await authFetchWithRetry(
      `/api/feed/${encodeURIComponent(videoId)}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ description, musicTitle }),
      }
    );
    if (res?.status === 401) {
      if (refreshed && !refreshed.networkError && !refreshed.isProxyRedirect && !refreshed.authenticated) {
        setIsAuthenticated(false);
      }
      setAccountModalOpen(true);
      return;
    }
    if (res?.ok) {
      const { data: updated } = await readJsonResponse<VideoPost>(res);
      if (updated?.id) {
        setVideos((prev) => prev.map((v) => (v.id === videoId ? updated : v)));
      }
    }
  };

  const handleDeleteVideo = async (videoId: string) => {
    if (!isAuthenticated && !getAuthToken()) {
      const check = await ensureActiveSession(true);
      if (!check.authenticated) {
        setAccountModalOpen(true);
        return;
      }
      setIsAuthenticated(true);
    }
    const { res, refreshed } = await authFetchWithRetry(
      `/api/feed/${encodeURIComponent(videoId)}`,
      { method: 'DELETE' }
    );
    if (res?.status === 401) {
      if (refreshed && !refreshed.networkError && !refreshed.isProxyRedirect && !refreshed.authenticated) {
        setIsAuthenticated(false);
      }
      setAccountModalOpen(true);
      return;
    }
    if (res?.ok) {
      setVideos((prev) => prev.filter((v) => v.id !== videoId));
    }
  };

  const handleToggleRepost = (videoId: string) => {
    const target = videos.find((v) => v.id === videoId);
    if (!target) return;
    const prevSnapshot = target;
    const nextReposted = !target.isReposted;
    const delta = nextReposted ? 1 : -1;
    setVideos((prev) =>
      prev.map((v) =>
        v.id !== videoId
          ? v
          : {
              ...v,
              isReposted: nextReposted,
              repostCount: Math.max(0, (v.repostCount ?? 0) + delta),
            }
      )
    );
    authFetchWithRetry(`/api/feed/${encodeURIComponent(videoId)}/repost`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reposted: nextReposted }),
    })
      .then(({ res }) => (res && res.ok ? res.json() : null))
      .then((updated: VideoPost | null) => {
        if (updated) {
          setVideos((prev) => prev.map((v) => (v.id === videoId ? updated : v)));
        } else {
          setVideos((prev) => prev.map((v) => (v.id === videoId ? prevSnapshot : v)));
        }
      })
      .catch(() => {
        setVideos((prev) => prev.map((v) => (v.id === videoId ? prevSnapshot : v)));
      });
  };

  const handleLikeComment = (videoId: string, commentId: string) => {
    setVideos((prev) =>
      prev.map((v) =>
        v.id !== videoId
          ? v
          : {
              ...v,
              comments: v.comments.map((c) => {
                if (c.id !== commentId) return c;
                const willLike = !c.isLiked;
                return {
                  ...c,
                  isLiked: willLike,
                  likes: Math.max(0, (c.likes || 0) + (willLike ? 1 : -1)),
                };
              }),
            }
      )
    );
    authFetchWithRetry(
      `/api/feed/${encodeURIComponent(videoId)}/comment/${encodeURIComponent(commentId)}/like`,
      { method: 'POST' }
    )
      .then(({ res }) => (res && res.ok ? res.json() : null))
      .then((updated: VideoPost | null) => {
        if (updated) {
          setVideos((prev) => prev.map((v) => (v.id === videoId ? updated : v)));
        }
      })
      .catch(() => {});
  };

  const handleSendVideoToFriend = async (
    video: VideoPost,
    person: CreatorDirectoryItem
  ) => {
    if (!isAuthenticated && !getAuthToken()) {
      const check = await ensureActiveSession(true);
      if (!check.authenticated) {
        setAccountModalOpen(true);
        return;
      }
      setIsAuthenticated(true);
    }
    try {
      const { res: startRes } = await authFetchWithRetry('/api/messages/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          handle: person.handle,
          displayName: person.displayName,
        }),
      });
      if (!startRes || !startRes.ok) return;
      const startData = (await startRes.json()) as {
        threadId?: string;
        threads?: MessageThread[];
      };
      if (Array.isArray(startData.threads)) {
        setThreads(startData.threads);
      }
      if (startData.threadId) {
        const shareUrl = `${window.location.origin}/?video=${encodeURIComponent(video.id)}`;
        const msgText = `Regarde cette vidéo de ${video.authorHandle} : ${shareUrl}`;
        handleSendMessage(startData.threadId, msgText);
      }
    } catch {
      // Ignore transient network errors
    }
  };

  const handleStartDuetOrCollab = (
    video: VideoPost,
    kind: 'duo' | 'collage'
  ) => {
    const launch = () => {
      setActiveDraft(null);
      setDuetSource({ mode: kind, video });
      setCreateInitialMode('CAMÉRA');
      setActiveTab('create');
    };
    if (!isAuthenticated && !getAuthToken()) {
      void ensureActiveSession(true).then((check) => {
        if (!check.authenticated) {
          setAccountModalOpen(true);
          return;
        }
        setIsAuthenticated(true);
        launch();
      });
      return;
    }
    launch();
  };

  const handleShareVideo = (videoId: string) => {
    setVideos((prev) =>
      prev.map((v) =>
        v.id === videoId ? { ...v, sharesCount: v.sharesCount + 1 } : v
      )
    );
    apiFetch(`/api/feed/${encodeURIComponent(videoId)}/share`, {
      method: 'POST',
    }).catch(() => {});
  };

  const handleViewVideo = (videoId: string) => {
    const target = videos.find((v) => v.id === videoId);
    if (!target) return;
    // Never count a view when the creator watches their own video
    if (
      isAuthenticated &&
      target.authorHandle.toLowerCase() === profile.handle.toLowerCase()
    ) {
      return;
    }

    apiFetch(`/api/feed/${encodeURIComponent(videoId)}/view`, {
      method: 'POST',
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((updated: VideoPost | null) => {
        if (!updated) return;
        setVideos((prev) =>
          prev.map((v) => (v.id === videoId ? updated : v))
        );
      })
      .catch(() => {});
  };

  const handlePublishPost = async (payload: {
    mode: CreateMode;
    title?: string;
    description: string;
    hashtags?: string[];
    musicTitle: string;
    soundId?: string;
    soundUrl?: string;
    originalVolume?: number;
    musicVolume?: number;
    voiceoverVolume?: number;
    imageUrl?: string;
    videoUrl?: string;
    thumbnailUrl?: string;
    videoWidth?: number;
    videoHeight?: number;
    svgMarkup?: string;
    textOverlay?: string;
    filterCss?: string;
    templateLabel?: string;
    stickers?: string[];
    playbackSpeed?: number;
    visibility?: 'everyone' | 'friends' | 'private';
    allowComments?: boolean;
    allowDuet?: boolean;
    allowStitch?: boolean;
    coverLabel?: string;
    effectLabel?: string;
    duetFromHandle?: string;
    locationLabel?: string;
    externalLink?: string;
    isSponsored?: boolean;
    replyToComment?: {
      commentId: string;
      authorHandle: string;
      text: string;
    };
    autoCaptions?: string;
    poll?: {
      question: string;
      options: string[];
      votes: number[];
    };
    questionSticker?: {
      prompt: string;
    };
    durationSec: number;
  }): Promise<{ ok: boolean; error?: string }> => {
    const hasToken = isAuthenticated || Boolean(getAuthToken());
    if (!hasToken) {
      const sessionCheck = await ensureActiveSession(true);
      if (!sessionCheck.authenticated && !sessionCheck.networkError) {
        setAccountModalOpen(true);
        return { ok: false, error: 'Veuillez vous connecter avant de publier.' };
      }
      if (sessionCheck.authenticated) {
        setIsAuthenticated(true);
      }
    }
    const postPayload = JSON.stringify({
      isLive: payload.mode === 'LIVE',
      liveViewers: payload.mode === 'LIVE' ? 1 : undefined,
      imageUrl: payload.imageUrl,
      videoUrl: payload.videoUrl,
      thumbnailUrl: payload.thumbnailUrl,
      videoWidth: payload.videoWidth,
      videoHeight: payload.videoHeight,
      title: payload.title,
      hashtags: payload.hashtags,
      svgMarkup: payload.svgMarkup,
      textOverlay: payload.textOverlay,
      filterCss: payload.filterCss,
      templateLabel: payload.templateLabel,
      stickers: payload.stickers,
      playbackSpeed: payload.playbackSpeed,
      visibility: payload.visibility,
      allowComments: payload.allowComments,
      allowDuet: payload.allowDuet,
      allowStitch: payload.allowStitch,
      coverLabel: payload.coverLabel,
      effectLabel: payload.effectLabel,
      duetFromHandle: payload.duetFromHandle,
      locationLabel: payload.locationLabel,
      externalLink: payload.externalLink,
      isSponsored: payload.isSponsored,
      replyToComment: payload.replyToComment,
      autoCaptions: payload.autoCaptions,
      poll: payload.poll,
      questionSticker: payload.questionSticker,
      durationSec: payload.durationSec,
      categories:
        payload.mode === 'LIVE'
          ? ['LIVE', 'Pour toi', 'Communauté']
          : ['Pour toi', 'Communauté', 'Suivis'],
      description: payload.description,
      musicTitle: payload.musicTitle,
      soundId: payload.soundId,
      soundUrl: payload.soundUrl,
      originalVolume: payload.originalVolume,
      musicVolume: payload.musicVolume,
      voiceoverVolume: payload.voiceoverVolume,
    });
    const { res, refreshed: publishRefreshed } = await authFetchWithRetry('/api/feed', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: postPayload,
    });

    if (!res) return { ok: false, error: 'Impossible de contacter le serveur.' };
    if (res.status === 401) {
      if (
        publishRefreshed &&
        !publishRefreshed.networkError &&
        !publishRefreshed.isProxyRedirect &&
        !publishRefreshed.authenticated
      ) {
        setIsAuthenticated(false);
        setAccountModalOpen(true);
        return {
          ok: false,
          error: 'Session expirée : reconnectez-vous pour publier (votre montage est conservé).',
        };
      }
      return {
        ok: false,
        error: 'Vérification de session interrompue. Réessayez dans un instant (votre montage est conservé).',
      };
    }
    const parsed = await readJsonResponse<VideoPost & { error?: string }>(res);
    if (parsed.isProxyRedirect) {
      return {
        ok: false,
        error:
          'Publication bloquée par une redirection navigateur (cookie de prévisualisation). Rechargez dans AI Studio ou déployez sur Render.',
      };
    }
    if (!res.ok) {
      return { ok: false, error: parsed.data?.error || 'Publication impossible.' };
    }

    const saved = parsed.data;
    if (!saved?.id) {
      return { ok: false, error: 'Réponse serveur invalide après publication.' };
    }
    setVideos((prev) =>
      prev.some((v) => v.id === saved.id) ? prev : [saved, ...prev]
    );
    setActiveDraft(null);
    setDuetSource(null);
    setCreateInitialMode('CAMÉRA');
    setHomeFeedTab(payload.mode === 'LIVE' ? 'LIVE' : 'Pour toi');
    setFocusedVideoId(saved.id);
    setActiveTab('home');
    return { ok: true };
  };

  const handlePublishStory = async (payload: {
    mediaType: 'image' | 'video' | 'text';
    imageUrl?: string;
    videoUrl?: string;
    textOverlay?: string;
    filterCss?: string;
    bgGradient?: string;
  }): Promise<{ ok: boolean; error?: string }> => {
    const hasToken = isAuthenticated || Boolean(getAuthToken());
    if (!hasToken) {
      const sessionCheck = await ensureActiveSession(true);
      if (!sessionCheck.authenticated && !sessionCheck.networkError) {
        setAccountModalOpen(true);
        return { ok: false, error: 'Veuillez vous connecter pour publier une story.' };
      }
      if (sessionCheck.authenticated) {
        setIsAuthenticated(true);
      }
    }
    const storyBody = JSON.stringify(payload);
    const { res, refreshed: storyRefreshed } = await authFetchWithRetry('/api/stories', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: storyBody,
    });

    if (!res) return { ok: false, error: 'Impossible de contacter le serveur.' };
    if (res.status === 401) {
      if (
        storyRefreshed &&
        !storyRefreshed.networkError &&
        !storyRefreshed.isProxyRedirect &&
        !storyRefreshed.authenticated
      ) {
        setIsAuthenticated(false);
        setAccountModalOpen(true);
        return { ok: false, error: 'Session expirée : reconnectez-vous.' };
      }
      return { ok: false, error: 'Vérification de session interrompue. Réessayez.' };
    }
    const parsed = await readJsonResponse<StoryItem & { error?: string }>(res);
    if (parsed.isProxyRedirect) {
      return {
        ok: false,
        error:
          'Publication bloquée par une redirection navigateur (cookie de prévisualisation). Rechargez dans AI Studio ou déployez sur Render.',
      };
    }
    if (!res.ok) {
      return { ok: false, error: parsed.data?.error || 'Publication de story impossible.' };
    }

    const saved = parsed.data;
    if (!saved?.id) {
      return { ok: false, error: 'Réponse serveur invalide après publication.' };
    }
    setStories((prev) => [saved, ...prev]);
    setCreateInitialMode('CAMÉRA');
    setActiveTab('friends');
    setStoryViewerIndex(0);
    return { ok: true };
  };

  const handleDeleteStory = async (storyId: string) => {
    if (!isAuthenticated && !getAuthToken()) {
      const check = await ensureActiveSession(true);
      if (!check.authenticated) {
        setAccountModalOpen(true);
        return;
      }
      setIsAuthenticated(true);
    }
    const { res, refreshed } = await authFetchWithRetry(
      `/api/stories/${encodeURIComponent(storyId)}`,
      { method: 'DELETE' }
    );
    if (res?.status === 401) {
      if (refreshed && !refreshed.networkError && !refreshed.isProxyRedirect && !refreshed.authenticated) {
        setIsAuthenticated(false);
      }
      setAccountModalOpen(true);
      return;
    }
    if (res?.ok) {
      setStories((prev) => prev.filter((s) => s.id !== storyId));
    }
  };

  const openStoryById = (storyId: string) => {
    const idx = stories.findIndex((s) => s.id === storyId);
    if (idx >= 0) {
      setStoryViewerIndex(idx);
    }
  };

  const openAddStory = () => {
    setActiveDraft(null);
    setCreateInitialMode('STORY');
    setActiveTab('create');
  };

  const handleSaveDraft = (draft: Omit<DraftPost, 'id' | 'savedAt'>) => {
    const nextDraft: DraftPost = {
      ...draft,
      id: `draft-${Date.now()}`,
      savedAt: "À l'instant",
    };
    setDrafts((prev) => [nextDraft, ...prev]);
  };

  const handleDeleteDraft = (draftId: string) => {
    setDrafts((prev) => prev.filter((d) => d.id !== draftId));
  };

  const handleQueueBackgroundPublish = (job: BackgroundPublishJob) => {
    const jobId = `bg-${Date.now()}`;
    if (bgUploadClearTimerRef.current !== null) {
      window.clearTimeout(bgUploadClearTimerRef.current);
      bgUploadClearTimerRef.current = null;
    }

    // 1. Return immediately to Accueil — zero blocking!
    setActiveDraft(null);
    setDuetSource(null);
    setCreateInitialSound(null);
    setCreateInitialHashtag(null);
    setCreateInitialMode('CAMÉRA');
    setHomeFeedTab('Pour toi');
    setActiveTab('home');

    setBackgroundUpload({
      id: jobId,
      status: 'uploading',
      progress: Math.max(5, Math.min(95, job.initialProgress ?? 8)),
      label: 'Publication en cours...',
    });

    const saveAsDraftOnFailure = (
      resolvedVideoUrl?: string,
      resolvedImageUrl?: string
    ) => {
      handleSaveDraft({
        mode: job.mode,
        description: job.description,
        musicTitle: job.musicTitle,
        textOverlay: job.textOverlay,
        filterCss: job.filterCss,
        videoUrl: resolvedVideoUrl,
        imageUrl: resolvedImageUrl,
        stickers: job.stickers,
        visibility: job.visibility,
        allowComments: job.allowComments,
        allowDuet: job.allowDuet,
        allowStitch: job.allowStitch,
        durationSec: job.durationSec,
      });
      setBackgroundUpload({
        id: jobId,
        status: 'error',
        progress: 0,
        label: 'Connexion coupée · Enregistrée dans Brouillons',
      });
      bgUploadClearTimerRef.current = window.setTimeout(() => {
        setBackgroundUpload((cur) => (cur?.id === jobId ? null : cur));
      }, 6000);
    };

    void (async () => {
      let finalVideoUrl = job.videoUrl;
      let finalImageUrl = job.imageUrl;
      let finalThumbnailUrl = job.thumbnailUrl;
      let finalWidth = job.videoWidth;
      let finalHeight = job.videoHeight;
      let finalDuration = job.durationSec;

      try {
        // Subscribe to real-time upload ticks even after CreateView unmounts
        job.attachProgressListener?.((pct) => {
          setBackgroundUpload((cur) =>
            cur && cur.id === jobId && cur.status === 'uploading'
              ? { ...cur, progress: Math.max(cur.progress, Math.min(94, pct)) }
              : cur
          );
        });

        // Await already-running upload from CreateView if still in flight
        if (!finalVideoUrl && !finalImageUrl && job.activeUploadPromise) {
          const res = await job.activeUploadPromise;
          if (!res?.ok || !res.url) {
            saveAsDraftOnFailure(finalVideoUrl, finalImageUrl);
            return;
          }
          if (res.mediaType === 'video') {
            finalVideoUrl = res.url;
          } else {
            finalImageUrl = res.url;
          }
          if (res.thumbnailUrl) finalThumbnailUrl = res.thumbnailUrl;
          if (res.width) finalWidth = res.width;
          if (res.height) finalHeight = res.height;
          if (res.durationSec && res.durationSec > 0) finalDuration = res.durationSec;
        } else if (!finalVideoUrl && !finalImageUrl && job.rawBlob && job.rawContentType) {
          // Fallback: start upload right here in the background if not started yet
          const isVideo = job.rawContentType.startsWith('video/');
          const uploadRes = await uploadMediaWithProgress(
            job.rawBlob,
            job.rawContentType,
            (pct) => {
              setBackgroundUpload((cur) =>
                cur && cur.id === jobId && cur.status === 'uploading'
                  ? { ...cur, progress: Math.max(cur.progress, Math.min(94, pct)) }
                  : cur
              );
            },
            { bucket: isVideo ? 'videos' : 'thumbnails' }
          );
          if (!uploadRes.ok || !uploadRes.data?.url) {
            saveAsDraftOnFailure(finalVideoUrl, finalImageUrl);
            return;
          }
          if (uploadRes.data.mediaType === 'video') {
            finalVideoUrl = uploadRes.data.url;
          } else {
            finalImageUrl = uploadRes.data.url;
          }
          if (uploadRes.data.thumbnailUrl) finalThumbnailUrl = uploadRes.data.thumbnailUrl;
          if (uploadRes.data.width) finalWidth = uploadRes.data.width;
          if (uploadRes.data.height) finalHeight = uploadRes.data.height;
          if (uploadRes.data.durationSec && uploadRes.data.durationSec > 0) {
            finalDuration = uploadRes.data.durationSec;
          }
        }

        // Optional server FFmpeg processing (trim, music mix, voiceover, Duo/Collage, speed)
        if (finalVideoUrl && job.studioProcessPayload) {
          setBackgroundUpload({
            id: jobId,
            status: 'processing',
            progress: 94,
            label: 'Publication en cours...',
          });
          const p = job.studioProcessPayload;
          const procRes = await apiFetch('/api/studio/process', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              clips: [
                {
                  url: finalVideoUrl,
                  trimStart: p.isTrimmed ? p.trimStart : 0,
                  trimEnd: p.isTrimmed ? p.trimEnd : undefined,
                },
                ...p.extraClips,
              ],
              speed: p.speed,
              originalVolume: p.originalVolume,
              musicUrl: p.musicUrl,
              musicVolume: p.musicVolume,
              voiceoverUrl: p.voiceoverUrl,
              voiceoverVolume: p.voiceoverVolume,
              duetMode: p.duetMode,
              duetVideoUrl: p.duetVideoUrl,
            }),
          });
          const procData = (await procRes.json().catch(() => ({}))) as {
            url?: string;
            thumbnailUrl?: string;
            durationSec?: number;
            width?: number;
            height?: number;
          };
          if (!procRes.ok || !procData.url) {
            saveAsDraftOnFailure(finalVideoUrl, finalImageUrl);
            return;
          }
          finalVideoUrl = procData.url;
          if (procData.thumbnailUrl) finalThumbnailUrl = procData.thumbnailUrl;
          if (procData.durationSec && procData.durationSec > 0) finalDuration = procData.durationSec;
          if (procData.width && procData.width > 0) finalWidth = procData.width;
          if (procData.height && procData.height > 0) finalHeight = procData.height;
        }

        setBackgroundUpload({
          id: jobId,
          status: 'processing',
          progress: 98,
          label: 'Publication en cours...',
        });

        const result = await handlePublishPost({
          mode: job.mode,
          title: job.title,
          description: job.description,
          hashtags: job.hashtags,
          musicTitle: job.musicTitle,
          soundId: job.soundId,
          soundUrl: job.soundUrl,
          originalVolume: job.originalVolume,
          musicVolume: job.musicVolume,
          voiceoverVolume: job.voiceoverVolume,
          imageUrl: finalImageUrl,
          videoUrl: finalVideoUrl,
          thumbnailUrl: finalThumbnailUrl,
          videoWidth: finalWidth,
          videoHeight: finalHeight,
          svgMarkup: job.svgMarkup,
          textOverlay: job.textOverlay,
          filterCss: job.filterCss,
          templateLabel: job.templateLabel,
          stickers: job.stickers,
          playbackSpeed: job.playbackSpeed,
          visibility: job.visibility,
          allowComments: job.allowComments,
          allowDuet: job.allowDuet,
          allowStitch: job.allowStitch,
          coverLabel: job.coverLabel,
          effectLabel: job.effectLabel,
          duetFromHandle: job.duetFromHandle,
          locationLabel: job.locationLabel,
          externalLink: job.externalLink,
          isSponsored: job.isSponsored,
          replyToComment: job.replyToComment,
          autoCaptions: job.autoCaptions,
          poll: job.poll,
          questionSticker: job.questionSticker,
          durationSec: finalDuration,
        });

        if (!result.ok) {
          saveAsDraftOnFailure(finalVideoUrl, finalImageUrl);
          return;
        }

        setBackgroundUpload({
          id: jobId,
          status: 'done',
          progress: 100,
          label: 'Vidéo publiée',
        });
        bgUploadClearTimerRef.current = window.setTimeout(() => {
          setBackgroundUpload((cur) => (cur?.id === jobId ? null : cur));
        }, 3500);
      } catch {
        saveAsDraftOnFailure(finalVideoUrl, finalImageUrl);
      }
    })();
  };

  const handleSendMessage = (
    threadId: string,
    text: string,
    replyTo?: { id: string; text: string }
  ) => {
    const sendNow = () => {
      const now = new Date();
      const timeLabel = `${String(now.getHours()).padStart(2, '0')}:${String(
        now.getMinutes()
      ).padStart(2, '0')}`;
      setThreads((prev) =>
        prev.map((t) =>
          t.id === threadId
            ? {
                ...t,
                lastMessage: text,
                timeAgo: 'à l’instant',
                messages: [
                  ...t.messages,
                  {
                    id: `m-${Date.now()}`,
                    sender: 'me',
                    text,
                    time: timeLabel,
                    ...(replyTo ? { replyToId: replyTo.id, replyToText: replyTo.text } : {}),
                  },
                ],
              }
            : t
        )
      );
      void authFetchWithRetry(`/api/messages/${encodeURIComponent(threadId)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text,
          ...(replyTo ? { replyToId: replyTo.id, replyToText: replyTo.text } : {}),
        }),
      }).then(async ({ res, refreshed }) => {
        if (res?.ok) {
          const updated = (await res.json().catch(() => null)) as MessageThread[] | null;
          if (Array.isArray(updated)) setThreads(updated);
        } else if (res?.status === 401) {
          if (refreshed && !refreshed.networkError && !refreshed.isProxyRedirect && !refreshed.authenticated) {
            setIsAuthenticated(false);
          }
          setAccountModalOpen(true);
        }
      });
    };
    if (!isAuthenticated && !getAuthToken()) {
      void ensureActiveSession(true).then((check) => {
        if (!check.authenticated) {
          setAccountModalOpen(true);
          return;
        }
        setIsAuthenticated(true);
        sendNow();
      });
      return;
    }
    sendNow();
  };

  const handleMarkThreadRead = (threadId: string) => {
    setThreads((prev) =>
      prev.map((t) => (t.id === threadId ? { ...t, unreadCount: 0 } : t))
    );
    apiFetch(`/api/messages/${encodeURIComponent(threadId)}/read`, {
      method: 'POST',
    }).catch(() => {});
  };

  const handleChangeCountry = (code: EligibleCountryCode) => {
    const nextCountry = getCountryByCode(code);
    setProfile((prev) => ({
      ...prev,
      countryCode: code,
      preferredPaymentMethodId: nextCountry.paymentMethods[0].id,
    }));
    if (isAuthenticated) {
      apiFetch('/api/auth/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ countryCode: code }),
      }).catch(() => {});
    }
  };

  const handleUpdateProfile = async (patch: Partial<UserProfile>) => {
    const isOwnerRole = profile.role === 'owner';
    const normalizedPro = isOwnerRole
      ? true
      : typeof patch.isProfessional === 'boolean'
        ? patch.isProfessional
        : Boolean(profile.isProfessional);
    const normalizedVerified = isOwnerRole
      ? true
      : normalizedPro
        ? typeof patch.isVerified === 'boolean'
          ? patch.isVerified
          : Boolean(profile.isVerified)
        : false;

    const cleanedPatch: Partial<UserProfile> = {
      ...patch,
      avatarUrl: patch.avatarUrl === '' ? undefined : patch.avatarUrl,
      isProfessional: normalizedPro,
      isVerified: normalizedVerified,
    };
    setProfile((prev) => ({ ...prev, ...cleanedPatch }));
    if (isAuthenticated) {
      const res = await apiFetch('/api/auth/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          displayName: patch.displayName,
          bio: patch.bio,
          avatarUrl: patch.avatarUrl === undefined ? undefined : patch.avatarUrl || null,
          countryCode: patch.countryCode,
          isProfessional: patch.isProfessional,
          proCategory: patch.proCategory,
          isVerified: patch.isVerified,
          identityVerified: patch.identityVerified,
          identityDocType: patch.identityDocType,
          identityVerifiedAt: patch.identityVerifiedAt,
          monetizationNotifyEnabled: patch.monetizationNotifyEnabled,
        }),
      }).catch(() => null);

      if (res && res.ok) {
        const data = (await res.json().catch(() => null)) as {
          user?: AuthSessionUser;
          token?: string;
        } | null;
        if (data?.token) {
          setAuthToken(data.token);
          liveSocket.syncAuth(data.token);
        }
        if (data?.user) {
          const updatedUser = data.user;
          setProfile((prev) => ({
            ...prev,
            displayName: updatedUser.displayName,
            bio: updatedUser.bio ?? prev.bio,
            avatarUrl: updatedUser.avatarUrl,
            isProfessional:
              updatedUser.role === 'owner' ? true : Boolean(updatedUser.isProfessional),
            proCategory: updatedUser.proCategory ?? prev.proCategory,
            isVerified:
              updatedUser.role === 'owner' ? true : Boolean(updatedUser.isVerified),
          }));
          const hLower = updatedUser.handle.toLowerCase();
          setVideos((prev) =>
            prev.map((v) =>
              v.authorHandle.toLowerCase() === hLower ||
              (updatedUser.role === 'owner' && v.isOwner)
                ? {
                    ...v,
                    authorName: updatedUser.displayName,
                    authorAvatar: updatedUser.avatarUrl,
                    authorVerified: Boolean(updatedUser.isVerified),
                    authorIsPro: Boolean(updatedUser.isProfessional),
                  }
                : v
            )
          );
          setStories((prev) =>
            prev.map((s) =>
              s.authorHandle.toLowerCase() === hLower
                ? {
                    ...s,
                    authorName: updatedUser.displayName,
                    authorAvatar: updatedUser.avatarUrl,
                    authorVerified: Boolean(updatedUser.isVerified),
                    authorIsPro: Boolean(updatedUser.isProfessional),
                  }
                : s
            )
          );
        }
      }
    }
  };

  const handleSavePaymentAccount = (key: string, accountValue: string) => {
    const methodId = key.split('_').slice(1).join('_');
    setProfile((prev) => ({
      ...prev,
      preferredPaymentMethodId: methodId,
      linkedPaymentAccounts: {
        ...prev.linkedPaymentAccounts,
        [key]: accountValue,
      },
    }));
  };

  const handleSaveOwnerConfig = async (nextConfig: OwnerConfig) => {
    if (profile.role !== 'owner' || !isAuthenticated) return;
    try {
      const res = await apiFetch('/api/owner/connect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(nextConfig),
      });
      if (res.ok) {
        const { data: updated } = await readJsonResponse<OwnerLedgerState>(res);
        if (updated) {
          setOwnerLedger(updated);
          return;
        }
      }
    } catch {
      // Fallback
    }
    setOwnerLedger((prev) => ({
      ...prev,
      config: nextConfig,
    }));
  };

  const handlePayToOwner = async (payload: {
    payerName: string;
    payerAccount?: string;
    countryCode: EligibleCountryCode;
    category: OwnerRevenueCategory;
    paymentMethodName: string;
    amountUsd: number;
    originalAmount: number;
    originalCurrencySymbol: string;
  }): Promise<CheckoutResult> => {
    if (!isAuthenticated) {
      setAccountModalOpen(true);
      throw new Error('Veuillez vous connecter avant d’effectuer un paiement.');
    }
    const res = await apiFetch('/api/payments/checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }).catch(() => null);

    if (!res) {
      throw new Error('Impossible de joindre le serveur de paiement. Vérifiez votre connexion.');
    }

    if (res.status === 401) {
      setIsAuthenticated(false);
      setAccountModalOpen(true);
      throw new Error('Session expirée : veuillez vous reconnecter pour payer.');
    }

    const { data, isProxyRedirect } = await readJsonResponse<{
      ok?: boolean;
      mode?: 'live' | 'unconfigured' | 'error';
      provider?: string;
      checkoutUrl?: string;
      transactionId?: string;
      error?: string;
    }>(res);

    if (isProxyRedirect || !data) {
      throw new Error('Réponse paiement bloquée par le navigateur.');
    }

    if (res.ok && data.mode === 'live' && data.checkoutUrl) {
      return {
        mode: 'live',
        provider: data.provider,
        checkoutUrl: data.checkoutUrl,
        transactionId: data.transactionId,
      };
    }

    return {
      mode: data.mode === 'unconfigured' ? 'unconfigured' : 'error',
      error: data.error || 'Paiement réel indisponible pour le moment.',
    };
  };

  const handleOwnerWithdraw = async (payload: {
    methodId: string;
    methodName: string;
    destinationAccount: string;
    amountUsd: number;
    originalAmount: number;
    originalCurrencySymbol: string;
  }) => {
    if (profile.role !== 'owner' || !isAuthenticated) {
      throw new Error('Accès réservé au propriétaire.');
    }
    const res = await apiFetch('/api/owner/withdraw', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    if (res.ok) {
      const { data: updated } = await readJsonResponse<OwnerLedgerState>(res);
      if (updated) {
        setOwnerLedger(updated);
        return;
      }
    }

    const { data: errJson } = await readJsonResponse<{
      error?: string;
    }>(res);
    throw new Error(errJson?.error || 'Erreur lors du retrait.');
  };

  const handleCreatorWithdraw = async (payload: {
    paymentMethodName: string;
    destinationAccount: string;
    amountUsd: number;
  }) => {
    if (!isAuthenticated) {
      setAccountModalOpen(true);
      throw new Error('Veuillez vous connecter pour retirer vos gains.');
    }
    const res = await apiFetch('/api/creator/withdraw', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        paymentMethodName: payload.paymentMethodName,
        destinationAccount: payload.destinationAccount,
        amountUsd: payload.amountUsd,
      }),
    });

    if (res.ok) {
      const { data: updated } = await readJsonResponse<CreatorEarningsState>(res);
      if (updated) {
        setCreatorLedger(updated);
        return;
      }
    }

    const { data: errJson } = await readJsonResponse<{
      error?: string;
    }>(res);
    throw new Error(errJson?.error || 'Erreur lors du retrait.');
  };

  const handleStartLive = (titleOrConfig: string | LiveLaunchConfig) => {
    if (!isAuthenticated) {
      setAccountModalOpen(true);
      return;
    }
    if (typeof titleOrConfig === 'string') {
      setActiveLiveSession({
        mode: 'host',
        roomId: null,
        initialTitle: titleOrConfig,
        launchConfig: { title: titleOrConfig, liveMode: 'cam' },
      });
      return;
    }
    setActiveLiveSession({
      mode: 'host',
      roomId: null,
      initialTitle: titleOrConfig.title,
      launchConfig: titleOrConfig,
    });
  };

  return (
    <div
      className={`min-h-dvh flex ${
        isDarkScreen ? 'bg-black text-white' : 'bg-white text-neutral-950'
      }`}
    >
      {/* Desktop Left Navigation Sidebar */}
      <aside
        className={`hidden lg:flex flex-col w-60 shrink-0 border-r h-dvh sticky top-0 p-4 justify-between ${
          isDarkScreen
            ? 'bg-black border-neutral-800 text-white'
            : 'bg-white border-neutral-200 text-neutral-950'
        }`}
      >
        <div className="space-y-6">
          <div className="px-2 pt-1 flex items-center justify-between">
            <NexoraWordmark dark={isDarkScreen} />
          </div>

          <nav className="space-y-1">
            {[
              { id: 'home' as AppTab, label: 'Accueil', icon: Home },
              { id: 'friends' as AppTab, label: 'Amis', icon: Users },
              { id: 'create' as AppTab, label: 'Créer', icon: Plus },
              {
                id: 'messages' as AppTab,
                label: 'Messages',
                icon: MessageCircle,
                badge:
                  unreadMessagesCount > 0
                    ? unreadMessagesCount > 99
                      ? '99+'
                      : String(unreadMessagesCount)
                    : undefined,
              },
              { id: 'profile' as AppTab, label: 'Profil', icon: User },
              { id: 'studio' as AppTab, label: 'NEXORA Studio', icon: Sparkles },
              profile.role === 'owner'
                ? {
                    id: 'owner_earnings' as AppTab,
                    label: 'Mes Gains - Propriétaire',
                    icon: Wallet,
                  }
                : {
                    id: 'creator_earnings' as AppTab,
                    label: 'Mes Gains - Créateur',
                    icon: Wallet,
                  },
              ...(profile.role === 'owner'
                ? [
                    {
                      id: 'admin' as AppTab,
                      label: 'Administration NEXORA',
                      icon: Shield,
                    },
                  ]
                : []),
              { id: 'settings' as AppTab, label: 'Paramètres', icon: Settings },
            ].map((item) => {
              const Icon = item.icon;
              const isActive =
                activeTab === item.id ||
                (item.id === 'studio' &&
                  (activeTab === 'monetization' || activeTab === 'payments')) ||
                (item.id === 'owner_earnings' && activeTab === 'owner_connect');
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (item.id === 'create') {
                      setActiveDraft(null);
                      setDuetSource(null);
                      setCreateInitialMode('CAMÉRA');
                    }
                    setActiveTab(item.id);
                  }}
                  className={`w-full h-11 px-3 rounded-xl flex items-center justify-between text-[14px] transition-colors cursor-pointer ${
                    isActive
                      ? isDarkScreen
                        ? 'bg-white/12 text-white font-semibold'
                        : 'bg-neutral-100 text-neutral-950 font-semibold'
                      : isDarkScreen
                        ? 'text-neutral-400 hover:text-white hover:bg-white/[0.06] font-medium'
                        : 'text-neutral-600 hover:text-neutral-950 hover:bg-neutral-50 font-medium'
                  }`}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <Icon
                      className={`w-[19px] h-[19px] shrink-0 ${
                        isActive ? 'text-[#FE2C55]' : ''
                      }`}
                      strokeWidth={isActive ? 2.4 : 1.9}
                    />
                    <span className="truncate whitespace-nowrap">{item.label}</span>
                  </span>
                  {item.badge ? (
                    <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-[#FE2C55] text-white text-[10px] font-bold flex items-center justify-center tabular-nums shrink-0">
                      {item.badge}
                    </span>
                  ) : item.id === 'friends' && hasNewFriendActivity ? (
                    <span
                      aria-label="Nouvelles vidéos d'amis"
                      className="w-2.5 h-2.5 rounded-full bg-[#FE2C55] shrink-0"
                    />
                  ) : null}
                </button>
              );
            })}
          </nav>
        </div>

        {/* PWA Install + Active Account Card */}
        <div className="space-y-2.5">
          <PWAInstallButton dark={isDarkScreen} />
          <button
            type="button"
            onClick={() => setActiveTab('profile')}
            className={`w-full p-3 rounded-2xl border text-left flex items-center gap-2.5 transition-colors cursor-pointer ${
              isDarkScreen
                ? 'bg-neutral-950 border-neutral-800 hover:border-neutral-700'
                : 'bg-neutral-50 border-neutral-200 hover:bg-neutral-100'
            }`}
          >
            <div className="w-8 h-8 rounded-full overflow-hidden bg-black shrink-0 flex items-center justify-center">
              {profile.avatarUrl ? (
                <img
                  src={profile.avatarUrl}
                  alt={profile.displayName}
                  className="w-full h-full object-cover"
                />
              ) : (
                <NexoraAvatarCrest size={30} />
              )}
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold truncate inline-flex items-center gap-1 max-w-full">
                <span className="truncate">{profile.displayName}</span>
                {(profile.isVerified || profile.role === 'owner') && (
                  <VerifiedBadge size={13} />
                )}
              </div>
              <div
                className={`text-[11px] truncate ${
                  isDarkScreen ? 'text-neutral-400' : 'text-neutral-500'
                }`}
              >
                {profile.role === 'owner'
                  ? 'Propriétaire · Certifié'
                  : profile.isProfessional
                    ? `Pro · ${profile.handle}`
                    : `Créateur · ${profile.handle}`}
              </div>
            </div>
          </button>
        </div>
      </aside>

      {/* Sleek non-blocking TikTok-style background publish bar at the top of Accueil */}
      {backgroundUpload && (
        <div className="fixed top-[calc(max(0.5rem,env(safe-area-inset-top))+44px)] left-1/2 -translate-x-1/2 z-[60] w-[calc(100%-1.5rem)] max-w-md pointer-events-none">
          <div className="pointer-events-auto relative overflow-hidden rounded-xl bg-black/90 backdrop-blur-md border border-white/15 px-3.5 py-2.5 shadow-xl">
            <div className="flex items-center justify-between gap-2 text-xs font-semibold text-white">
              <span className="inline-flex items-center gap-2 min-w-0 truncate">
                {backgroundUpload.status === 'done' ? (
                  <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                ) : backgroundUpload.status === 'error' ? (
                  <AlertCircle className="w-4 h-4 text-[#FE2C55] shrink-0" />
                ) : (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#FE2C55] shrink-0" />
                )}
                <span className="truncate">{backgroundUpload.label}</span>
              </span>
              {backgroundUpload.status === 'error' ? (
                <button
                  type="button"
                  onClick={() => setBackgroundUpload(null)}
                  aria-label="Fermer"
                  className="w-5 h-5 rounded-full hover:bg-white/15 flex items-center justify-center text-neutral-300 shrink-0 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              ) : (
                <span
                  className={`tabular-nums shrink-0 ${
                    backgroundUpload.status === 'done' ? 'text-emerald-400' : 'text-[#FE2C55]'
                  }`}
                >
                  {backgroundUpload.progress} %
                </span>
              )}
            </div>
            {backgroundUpload.status !== 'error' && (
              <div className="mt-1.5 h-1 rounded-full bg-white/15 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-200 ${
                    backgroundUpload.status === 'done' ? 'bg-emerald-400' : 'bg-[#FE2C55]'
                  }`}
                  style={{ width: `${Math.max(4, backgroundUpload.progress)}%` }}
                />
              </div>
            )}
          </div>
        </div>
      )}

      {/* Main Content Stage */}
      <main className="flex-1 min-w-0">
        {(activeTab === 'home' || activeTab === 'friends') && (
          <HomeFeedView
            videos={videos}
            liveRooms={liveSocket.rooms}
            stories={stories}
            people={people}
            mode={activeTab === 'friends' ? 'friends' : 'home'}
            activeFeedTab={homeFeedTab}
            currentUserHandle={profile.handle}
            currentUserRole={profile.role}
            currentUserAvatar={profile.avatarUrl}
            isAuthenticated={isAuthenticated}
            focusedVideoId={focusedVideoId}
            onConsumeFocusedVideo={() => setFocusedVideoId(null)}
            openedFromProfile={openedFromProfile}
            onBackToProfile={() => {
              setOpenedFromProfile(false);
              setActiveTab('profile');
            }}
            onChangeFeedTab={setHomeFeedTab}
            onToggleLike={handleToggleLike}
            onToggleBookmark={handleToggleBookmark}
            onToggleRepost={handleToggleRepost}
            onToggleFollow={handleToggleFollow}
            onToggleFollowHandle={handleToggleFollowHandle}
            onToggleFriendHandle={handleToggleFriendHandle}
            onStartChatWithPerson={handleStartChatWithPerson}
            onSendVideoToFriend={handleSendVideoToFriend}
            onStartDuetOrCollab={handleStartDuetOrCollab}
            onAddComment={handleAddComment}
            onDeleteComment={handleDeleteComment}
            onLikeComment={handleLikeComment}
            onEditVideo={handleEditVideo}
            onDeleteVideo={handleDeleteVideo}
            onShareVideo={handleShareVideo}
            onOpenProfile={() => {
              setOpenedFromProfile(false);
              setActiveTab('profile');
            }}
            onOpenCreatorProfile={openCreatorProfile}
            onOpenFavorites={() => {
              setOpenedFromProfile(false);
              setProfileInitialSubTab('saved');
              setActiveTab('profile');
            }}
            onOpenStory={openStoryById}
            onAddStoryClick={openAddStory}
            onOpenLiveGift={() =>
              setUserPayModal({ open: true, category: 'live_gifts' })
            }
            onJoinLiveRoom={(room) =>
              setActiveLiveSession({
                mode: 'viewer',
                roomId: room.roomId,
                roomSummary: room,
              })
            }
            onStartLiveClick={() => {
              setOpenedFromProfile(false);
              setCreateInitialMode('LIVE');
              setActiveTab('create');
            }}
            onRequireAuth={() => setAccountModalOpen(true)}
            onViewVideo={handleViewVideo}
            onOpenVideoAnalytics={openStudioVideoAnalytics}
            onReplyCommentWithVideo={(comment) => {
              if (!isAuthenticated) {
                setAccountModalOpen(true);
                return;
              }
              setReplyCommentTarget(comment);
              setCreateInitialMode('CAMÉRA');
              setActiveTab('create');
            }}
            onPromoteVideo={(videoId) => {
              setCoinsModalState({ open: true, tab: 'promote', promoteVideoId: videoId });
            }}
            onVideoUpdated={(updated) => {
              setVideos((prev) => prev.map((v) => (v.id === updated.id ? updated : v)));
            }}
            blockedHandles={settings.blockedHandles}
            onBlockHandle={handleBlockHandle}
            autoPlayVideos={settings.autoPlayVideos}
            autoScroll={settings.autoScroll}
            showCaptions={settings.showCaptions}
            filteredKeywords={settings.filteredKeywords}
            dataSaver={settings.dataSaver}
            lowBandwidthMode={settings.lowBandwidthMode}
            videoQuality={settings.videoQuality}
            smartCacheEnabled={settings.smartCacheEnabled}
            networkProfile={networkProfile}
            onChangeVideoQuality={(q) =>
              setSettings((prev) => ({ ...prev, videoQuality: q }))
            }
            onToggleDataSaver={(enabled) =>
              setSettings((prev) => ({ ...prev, dataSaver: enabled }))
            }
            onToggleLowBandwidth={(enabled) =>
              setSettings((prev) => ({ ...prev, lowBandwidthMode: enabled }))
            }
            onToggleAutoScroll={(enabled) =>
              setSettings((prev) => ({ ...prev, autoScroll: enabled }))
            }
            onToggleCaptions={(enabled) =>
              setSettings((prev) => ({ ...prev, showCaptions: enabled }))
            }
            onReportStall={reportStall}
            onOpenCreate={() => {
              setOpenedFromProfile(false);
              setActiveDraft(null);
              setDuetSource(null);
              setCreateInitialSound(null);
              setCreateInitialHashtag(null);
              setCreateInitialMode('CAMÉRA');
              setActiveTab('create');
            }}
            onUseSound={(sound) => {
              setOpenedFromProfile(false);
              setActiveDraft(null);
              setDuetSource(null);
              setCreateInitialHashtag(null);
              setCreateInitialSound(sound);
              setCreateInitialMode('CAMÉRA');
              setActiveTab('create');
            }}
            onCreateWithHashtag={(tag) => {
              setOpenedFromProfile(false);
              setActiveDraft(null);
              setDuetSource(null);
              setCreateInitialSound(null);
              setCreateInitialHashtag(tag);
              setCreateInitialMode('CAMÉRA');
              setActiveTab('create');
            }}
          />
        )}

        <Suspense fallback={<LazyViewFallback dark={isDarkScreen} />}>
          {activeTab === 'profile' && (
            <ProfileView
              profile={profile}
              videos={videos}
              drafts={drafts}
              userStories={stories.filter(
                (s) => s.authorHandle.toLowerCase() === profile.handle.toLowerCase()
              )}
              people={people}
              ownerLedger={ownerLedger}
              isAuthenticated={isAuthenticated}
              unreadNotificationsCount={unreadNotificationsCount}
              onOpenStudio={() => {
                setStudioInitialPanel('overview');
                setStudioInitialVideoId(null);
                setActiveTab('studio');
              }}
              onOpenVideoAnalytics={openStudioVideoAnalytics}
              onOpenRewards={() => setActiveTab('monetization')}
              onOpenOwnerEarnings={() => setActiveTab('owner_earnings')}
              onOpenOwnerConnect={() => setActiveTab('owner_connect')}
              onOpenAdmin={() => setActiveTab('admin')}
              onOpenCreatorEarnings={() => setActiveTab('creator_earnings')}
              onOpenSettings={() => setActiveTab('settings')}
              onOpenCoinsModal={(tab) =>
                setCoinsModalState({ open: true, tab, promoteVideoId: null })
              }
              initialSubTab={profileInitialSubTab}
              onConsumeInitialSubTab={() => setProfileInitialSubTab(undefined)}
              initialEditOpen={openEditProfileFromSettings}
              onConsumeInitialEditOpen={() => setOpenEditProfileFromSettings(false)}
              onSwitchAccount={() => setAccountModalOpen(true)}
              onLogout={() => void handleLogout()}
              onAddStoryClick={openAddStory}
              onOpenStory={openStoryById}
              onSelectVideo={(videoId) => {
                setOpenedFromProfile(true);
                setFocusedVideoId(videoId);
                setHomeFeedTab('Pour toi');
                setActiveTab('home');
              }}
              onEditVideo={handleEditVideo}
              onDeleteVideo={handleDeleteVideo}
              onLoadDraft={(draftId) => {
                const found = drafts.find((d) => d.id === draftId) ?? null;
                setActiveDraft(found);
                setCreateInitialMode(found?.mode ?? 'CAMÉRA');
                setActiveTab('create');
              }}
              onDeleteDraft={handleDeleteDraft}
              onUpdateProfile={handleUpdateProfile}
              onToggleFollowHandle={handleToggleFollowHandle}
              onToggleFriendHandle={handleToggleFriendHandle}
              onStartChatWithPerson={handleStartChatWithPerson}
              onOpenCreatorProfile={openCreatorProfile}
            />
          )}

          {activeTab === 'studio' && (
            <StudioView
              profile={profile}
              videos={videos}
              people={people}
              liveRooms={liveSocket.rooms}
              creatorLedger={creatorLedger}
              ownerLedger={ownerLedger}
              isAuthenticated={isAuthenticated}
              initialPanel={studioInitialPanel}
              initialVideoId={studioInitialVideoId}
              onConsumeInitialRoute={() => {
                setStudioInitialVideoId(null);
                setStudioInitialPanel('overview');
              }}
              onRequireAuth={() => setAccountModalOpen(true)}
              onBack={() => setActiveTab('profile')}
              onOpenRewards={() => setActiveTab('monetization')}
              onOpenOwnerEarnings={() => setActiveTab('owner_earnings')}
              onOpenOwnerConnect={() => setActiveTab('owner_connect')}
              onOpenCreatorEarnings={() => setActiveTab('creator_earnings')}
              onOpenSettings={() => setActiveTab('settings')}
              onOpenCreate={() => setActiveTab('create')}
              onOpenUserPayModal={(category) =>
                setUserPayModal({ open: true, category })
              }
              onUpdateProfile={handleUpdateProfile}
              onSelectVideo={(videoId) => {
                setFocusedVideoId(videoId);
                setHomeFeedTab('Pour toi');
                setActiveTab('home');
              }}
              onToggleFollowHandle={handleToggleFollowHandle}
              onToggleFriendHandle={handleToggleFriendHandle}
              onStartChatWithPerson={handleStartChatWithPerson}
            />
          )}

          {activeTab === 'monetization' && (
            <MonetizationView
              profile={profile}
              videos={videos}
              creatorLedger={creatorLedger}
              creatorBalanceUsd={creatorLedger.balanceUsd}
              onBack={() => setActiveTab('studio')}
              onToggleNotify={() => {
                const nextNotify = !profile.monetizationNotifyEnabled;
                void handleUpdateProfile({ monetizationNotifyEnabled: nextNotify });
              }}
              onVerifyIdentity={(docType, photoDataUrl) => {
                void handleUpdateProfile({
                  identityVerified: true,
                  identityDocType: docType,
                  identityPhotoDataUrl: photoDataUrl,
                  identityVerifiedAt: "Aujourd'hui",
                });
                if (
                  creatorLedger.videoRewardsUsd === 0 &&
                  profile.monthlyViewsCount > 0 &&
                  isAuthenticated &&
                  (profile.role === 'owner' || isMonetizationEligibleCountry(profile.countryCode))
                ) {
                  const earnedUsd =
                    Math.round((profile.monthlyViewsCount / 1000) * 0.85 * 100) /
                    100;
                  if (earnedUsd > 0) {
                    apiFetch('/api/creator/earn', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        amountUsd: earnedUsd,
                        sourceType: 'video_reward',
                        sourceLabel: `Récompense ${profile.monthlyViewsCount.toLocaleString('fr-FR')} vues`,
                      }),
                    })
                      .then((res) => (res.ok ? res.json() : null))
                      .then((updated: CreatorEarningsState | null) => {
                        if (updated) {
                          setCreatorLedger(updated);
                        }
                      })
                      .catch(() => {});
                  }
                }
              }}
              onOpenWithdraw={() => setActiveTab('creator_earnings')}
              onStartLive={() => {
                setCreateInitialMode('LIVE');
                setActiveTab('create');
              }}
            />
          )}

          {activeTab === 'create' && (
            <CreateView
              drafts={drafts}
              initialDraft={activeDraft}
              initialMode={createInitialMode}
              initialSound={createInitialSound}
              onClearInitialSound={() => setCreateInitialSound(null)}
              initialHashtag={createInitialHashtag}
              onClearInitialHashtag={() => setCreateInitialHashtag(null)}
              duetSource={duetSource}
              onClearDuetSource={() => setDuetSource(null)}
              initialReplyComment={replyCommentTarget}
              onClearInitialReplyComment={() => setReplyCommentTarget(null)}
              currentUserAvatar={profile.avatarUrl}
              currentUserName={profile.displayName}
              currentUserHandle={profile.handle}
              currentUserVerified={profile.isVerified}
              currentUserFollowers={profile.followersCount}
              currentUserIsOwner={profile.role === 'owner'}
              suggestedHandles={people.map((p) => p.handle)}
              isAuthenticated={isAuthenticated}
              onRequireAuth={() => setAccountModalOpen(true)}
              onSessionExpired={() => setIsAuthenticated(false)}
              onStartLive={handleStartLive}
              onPublish={handlePublishPost}
              onQueueBackgroundPublish={handleQueueBackgroundPublish}
              onPublishStory={handlePublishStory}
              onSaveDraft={handleSaveDraft}
              onLoadDraft={(d) => setActiveDraft(d)}
              onClose={() => {
                setDuetSource(null);
                setReplyCommentTarget(null);
                setCreateInitialSound(null);
                setCreateInitialHashtag(null);
                setCreateInitialMode('CAMÉRA');
                setActiveTab('home');
              }}
            />
          )}

          {activeTab === 'messages' && (
            <MessagesView
              threads={threads}
              unreadTotal={unreadMessagesCount}
              stories={stories}
              people={people}
              currentUserHandle={profile.handle}
              currentUserAvatar={profile.avatarUrl}
              initialThreadId={initialThreadId}
              onConsumeInitialThread={() => setInitialThreadId(null)}
              onOpenStory={openStoryById}
              onAddStoryClick={openAddStory}
              onSendMessage={handleSendMessage}
              onReactMessage={(threadId, msgId, emoji) => {
                void authFetchWithRetry(
                  `/api/messages/${encodeURIComponent(threadId)}/${encodeURIComponent(msgId)}/react`,
                  {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ emoji }),
                  }
                ).then(async ({ res }) => {
                  if (res?.ok) {
                    const updated = (await res.json().catch(() => null)) as MessageThread[] | null;
                    if (Array.isArray(updated)) setThreads(updated);
                  }
                });
              }}
              onMarkThreadRead={handleMarkThreadRead}
              onToggleFollowHandle={handleToggleFollowHandle}
              onToggleFriendHandle={handleToggleFriendHandle}
              onStartChatWithPerson={handleStartChatWithPerson}
              onOpenCreatorProfile={openCreatorProfile}
              notifications={notifications}
              onMarkAllNotificationsRead={handleMarkAllNotificationsRead}
              onOpenNotificationVideo={(videoId) => {
                setFocusedVideoId(videoId);
                setActiveTab('home');
              }}
            />
          )}

          {activeTab === 'payments' && (
            <PaymentsView
              profile={profile}
              creatorLedger={creatorLedger}
              onBack={() => setActiveTab('monetization')}
              onChangeCountry={handleChangeCountry}
              onSavePaymentAccount={handleSavePaymentAccount}
              onWithdraw={handleCreatorWithdraw}
              onOpenRecharge={() => setUserPayModal({ open: true, category: 'live_gifts' })}
            />
          )}

          {activeTab === 'owner_earnings' && profile.role === 'owner' && (
            <OwnerEarningsView
              ledger={ownerLedger}
              onBack={() => setActiveTab('profile')}
              onOpenConnectPayments={() => setActiveTab('owner_connect')}
              onOpenUserPayModal={(category = 'live_gifts') =>
                setUserPayModal({ open: true, category })
              }
              onWithdraw={handleOwnerWithdraw}
            />
          )}

          {activeTab === 'owner_connect' && profile.role === 'owner' && (
            <OwnerConnectPaymentsView
              config={ownerLedger.config}
              onBack={() => setActiveTab('owner_earnings')}
              onSave={handleSaveOwnerConfig}
            />
          )}

          {activeTab === 'admin' && profile.role === 'owner' && (
            <AdminDashboardView
              onBack={() => setActiveTab('profile')}
              onOpenOwnerEarnings={() => setActiveTab('owner_earnings')}
            />
          )}

          {(activeTab === 'creator_earnings' ||
            ((activeTab === 'owner_earnings' ||
              activeTab === 'owner_connect' ||
              activeTab === 'admin') &&
              profile.role !== 'owner')) && (
            <CreatorEarningsView
              profile={profile}
              creatorLedger={creatorLedger}
              onBack={() => setActiveTab('profile')}
              onOpenRewards={() => setActiveTab('monetization')}
              onStartLive={() => {
                setCreateInitialMode('LIVE');
                setActiveTab('create');
              }}
              onWithdrawCreator={handleCreatorWithdraw}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsPrivacyView
              profile={profile}
              settings={settings}
              networkProfile={networkProfile}
              isAuthenticated={isAuthenticated}
              onBack={() => setActiveTab('profile')}
              onUpdateSettings={(patch) =>
                setSettings((prev) => ({ ...prev, ...patch }))
              }
              onChangeCountry={handleChangeCountry}
              onOpenEditProfile={() => {
                setOpenEditProfileFromSettings(true);
                setActiveTab('profile');
              }}
              onOpenStudio={() => setActiveTab('studio')}
              onOpenEarnings={() =>
                setActiveTab(
                  profile.role === 'owner' ? 'owner_earnings' : 'creator_earnings'
                )
              }
              onOpenConnectPayments={
                profile.role === 'owner'
                  ? () => setActiveTab('owner_connect')
                  : undefined
              }
              onSwitchAccount={() => setAccountModalOpen(true)}
              onLogout={() => void handleLogout()}
              onDeleteAccount={handleDeleteAccount}
            />
          )}
        </Suspense>
      </main>

      {/* Android Double-Back-To-Exit Toast */}
      {exitHintVisible && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 left-1/2 -translate-x-1/2 z-[120] px-4 py-2 rounded-full bg-neutral-900/95 border border-white/15 text-white text-xs font-semibold shadow-xl pointer-events-none whitespace-nowrap"
        >
          Appuyez encore une fois pour quitter
        </div>
      )}

      {/* Android Direct 1-Tap Install Banner */}
      <AndroidDirectInstallBanner />

      {/* Offline Connectivity Indicator */}
      <OfflineIndicator />

      {/* Bottom Navigation Bar (hidden on full-screen Camera/Create & Profile-opened video player) */}
      {activeTab !== 'create' && !(activeTab === 'home' && openedFromProfile) && (
        <BottomNavBar
          activeTab={activeTab}
          onSelectTab={(tab) => {
            setOpenedFromProfile(false);
            if (tab === 'create') {
              setActiveDraft(null);
              setDuetSource(null);
              setCreateInitialMode('CAMÉRA');
            } else if (tab === 'friends') {
              markFriendsSeen();
            }
            setActiveTab(tab);
          }}
          unreadMessagesCount={unreadMessagesCount}
          hasNewFriendActivity={hasNewFriendActivity}
          isDarkTheme={isDarkScreen}
          isOwner={false}
        />
      )}

      {/* Fullscreen 24h Story Viewer Modal */}
      {storyViewerIndex !== null && stories.length > 0 && (
        <Suspense fallback={<LazyViewFallback dark />}>
          <StoryViewerModal
            stories={stories}
            initialIndex={storyViewerIndex}
            currentUserHandle={profile.handle}
            currentUserRole={profile.role}
            videoQuality={networkProfile.resolvedQuality}
            dataSaver={settings.dataSaver || settings.lowBandwidthMode}
            onDeleteStory={handleDeleteStory}
            onAddStoryClick={openAddStory}
            onClose={() => setStoryViewerIndex(null)}
          />
        </Suspense>
      )}

      {/* Real-time WebRTC + WebSocket LIVE Room Modal */}
      {activeLiveSession && (
        <Suspense fallback={<LazyViewFallback dark />}>
          <LiveRoomModal
            mode={activeLiveSession.mode}
            roomId={activeLiveSession.roomId}
            roomSummary={activeLiveSession.roomSummary}
            initialTitle={activeLiveSession.initialTitle}
            initialLiveMode={activeLiveSession.launchConfig?.liveMode}
            initialGameCategory={activeLiveSession.launchConfig?.gameCategory}
            initialGoalUsd={activeLiveSession.launchConfig?.goalUsd}
            initialGoalLabel={activeLiveSession.launchConfig?.goalLabel}
            initialQuality={activeLiveSession.launchConfig?.quality}
            networkQuality={networkProfile.resolvedQuality}
            dataSaver={settings.dataSaver || settings.lowBandwidthMode}
            currentUserHandle={profile.handle}
            currentUserName={profile.displayName}
            currentUserAvatar={profile.avatarUrl}
            currentUserCountryCode={profile.countryCode}
            currentUserVerified={Boolean(profile.isVerified || profile.role === 'owner')}
            isAuthenticated={isAuthenticated}
            isFollowingHost={Boolean(
              activeLiveSession.roomSummary &&
                people.some(
                  (p) =>
                    p.handle.toLowerCase() ===
                      activeLiveSession.roomSummary!.hostHandle.toLowerCase() &&
                    p.isFollowing
                )
            )}
            liveSocket={liveSocket}
            onRequireAuth={() => setAccountModalOpen(true)}
            onToggleFollowHost={handleToggleFollowHandle}
            onOpenHostProfile={(h) => {
              setActiveLiveSession(null);
              openCreatorProfile(h);
            }}
            onGiftCompleted={() => {
              const normHandle = profile.handle.trim().toLowerCase();
              apiFetch(`/api/creator/ledger?handle=${encodeURIComponent(normHandle)}`)
                .then((res) => (res.ok ? res.json() : null))
                .then((data: CreatorEarningsState | null) => {
                  if (data && data.creatorHandle === normHandle) {
                    setCreatorLedger(data);
                  }
                })
                .catch(() => {});
              if (profile.role === 'owner') {
                apiFetch('/api/owner/ledger')
                  .then((res) => (res.ok ? res.json() : null))
                  .then((data: OwnerLedgerState | null) => {
                    if (data && data.config && typeof data.totalBalanceUsd === 'number') {
                      setOwnerLedger(data);
                    }
                  })
                  .catch(() => {});
              }
            }}
            onOpenGift={() =>
              setUserPayModal({ open: true, category: 'live_gifts' })
            }
            onClose={() => {
              setActiveLiveSession(null);
              if (isAuthenticated) {
                const normHandle = profile.handle.trim().toLowerCase();
                apiFetch(`/api/creator/ledger?handle=${encodeURIComponent(normHandle)}`)
                  .then((res) => (res.ok ? res.json() : null))
                  .then((data: CreatorEarningsState | null) => {
                    if (data && data.creatorHandle === normHandle) {
                      setCreatorLedger(data);
                    }
                  })
                  .catch(() => {});
              }
            }}
          />
        </Suspense>
      )}

      {/* User Payment Checkout Modal */}
      {userPayModal.open && (
        <Suspense fallback={<LazyViewFallback dark />}>
          <UserPaymentModal
            key={`${userPayModal.open}-${userPayModal.category}`}
            isOpen={userPayModal.open}
            defaultCountryCode={profile.countryCode}
            defaultPayerName={profile.displayName}
            defaultCategory={userPayModal.category}
            ownerName="NEXORA"
            onClose={() => setUserPayModal((prev) => ({ ...prev, open: false }))}
            onPayToOwner={handlePayToOwner}
          />
        </Suspense>
      )}

      {/* Coins, Recharge, Promote & Shop Modal */}
      <CoinsWalletModal
        open={coinsModalState.open}
        initialTab={coinsModalState.tab}
        initialPromoteVideoId={coinsModalState.promoteVideoId}
        onClose={() => setCoinsModalState((prev) => ({ ...prev, open: false }))}
        isAuthenticated={isAuthenticated}
        currentUserHandle={profile.handle}
        isOwner={profile.role === 'owner'}
        myVideos={videos.filter(
          (v) =>
            v.authorHandle.toLowerCase() === profile.handle.toLowerCase() ||
            profile.role === 'owner'
        )}
        onRequireAuth={() => setAccountModalOpen(true)}
        onOpenSubscriptions={() =>
          setUserPayModal({ open: true, category: 'subscriptions' })
        }
        onVideoPromoted={(videoId) => {
          setVideos((prev) =>
            prev.map((v) =>
              v.id === videoId ? { ...v, isPromoted: true, isSponsored: true } : v
            )
          );
        }}
      />

      {/* Global Full-Screen Public Creator Profile Page — open anyone's profile from anywhere */}
      {viewingCreatorHandle && (
        <PublicCreatorProfilePage
          creatorHandle={viewingCreatorHandle}
          videos={videos}
          people={people}
          currentUserHandle={profile.handle}
          originVideoId={focusedVideoId ?? undefined}
          onClose={() => setViewingCreatorHandle(null)}
          onSelectVideo={(vidId) => {
            setViewingCreatorHandle(null);
            setFocusedVideoId(vidId);
            setHomeFeedTab('Pour toi');
            setActiveTab('home');
          }}
          onToggleFollow={(handle, followed, fallbackVideoId) => {
            if (handle) {
              handleToggleFollowHandle(handle, followed);
            } else if (fallbackVideoId) {
              handleToggleFollow(fallbackVideoId);
            }
          }}
          onOpenCreatorProfile={openCreatorProfile}
          onStartChat={(person) => {
            setViewingCreatorHandle(null);
            handleStartChatWithPerson(person);
          }}
          blockedHandles={settings.blockedHandles}
          onBlockHandle={handleBlockHandle}
        />
      )}

      {/* Optional Account Registration / Login Modal — never blocks watching videos on launch */}
      {accountModalOpen && (
        <RegistrationModal
          initialDisplayName={profile.displayName}
          initialHandle={profile.handle}
          initialCountry={profile.countryCode}
          allowClose={true}
          onClose={() => setAccountModalOpen(false)}
          onComplete={handleCompleteRegistration}
        />
      )}

      {/* Payment return verification toast */}
      {paymentToast && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-[120] max-w-sm w-[calc(100%-32px)]">
          <div
            className={`px-4 py-3 rounded-2xl text-xs font-semibold shadow-xl border text-center ${
              paymentToast.type === 'error'
                ? 'bg-neutral-950 text-white border-[#FE2C55]'
                : 'bg-neutral-950 text-white border-emerald-500'
            }`}
          >
            {paymentToast.text}
          </div>
        </div>
      )}
    </div>
  );
}
