import 'dotenv/config';
import { execFile } from 'child_process';
import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import zlib from 'zlib';
import { WebSocket, WebSocketServer } from 'ws';
import { GoogleGenAI } from '@google/genai';
import { DEFAULT_OWNER_LEDGER } from './src/data/ownerDefaults.ts';
import {
  WORLD_COUNTRY_META_MAP,
  isValidWorldCountryCode,
} from './src/data/worldCountries.ts';
import { LIVE_GIFT_HOST_SHARE, findLiveGiftById } from './src/data/liveGifts.ts';
import type {
  AppNotification,
  AuthSessionUser,
  CreatorDirectoryItem,
  CreatorEarningsState,
  EligibleCountryCode,
  IdentityDocType,
  LiveChatMessage,
  LiveGoalState,
  LiveLeaderboardEntry,
  LiveMiniGameState,
  LiveMode,
  LivePollState,
  LiveRoomSummary,
  MessageThread,
  OwnerLedgerState,
  OwnerRevenueCategory,
  StoryItem,
  UserRole,
  VideoPost,
} from './src/types/nexora.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = process.env.DATA_DIR?.trim()
  ? path.resolve(process.env.DATA_DIR.trim())
  : __dirname;
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}
const LEDGER_FILE_PATH = path.resolve(DATA_DIR, '.nexora-owner-ledger.json');
const CREATOR_LEDGERS_PATH = path.resolve(DATA_DIR, '.nexora-creator-ledgers.json');
const FEED_FILE_PATH = path.resolve(DATA_DIR, '.nexora-feed.json');
const STORIES_FILE_PATH = path.resolve(DATA_DIR, '.nexora-stories.json');
const INTERACTIONS_FILE_PATH = path.resolve(DATA_DIR, '.nexora-interactions.json');
const MESSAGES_FILE_PATH = path.resolve(DATA_DIR, '.nexora-messages.json');
const USERS_FILE_PATH = path.resolve(DATA_DIR, '.nexora-users.json');
const NOTIFICATIONS_FILE_PATH = path.resolve(DATA_DIR, '.nexora-notifications.json');
const PAYMENT_ORDERS_PATH = path.resolve(DATA_DIR, '.nexora-payment-orders.json');
const REPORTS_FILE_PATH = path.resolve(DATA_DIR, '.nexora-reports.json');
const PLATFORM_RULES_PATH = path.resolve(DATA_DIR, '.nexora-platform-rules.json');
const SOUNDS_FILE_PATH = path.resolve(DATA_DIR, '.nexora-sounds.json');
const PLAYLISTS_FILE_PATH = path.resolve(DATA_DIR, '.nexora-playlists.json');
const COINS_FILE_PATH = path.resolve(DATA_DIR, '.nexora-coins.json');
const SHOP_FILE_PATH = path.resolve(DATA_DIR, '.nexora-shop.json');
const VIDEO_PAYOUTS_FILE_PATH = path.resolve(DATA_DIR, '.nexora-video-payouts.json');
const UPLOADS_DIR = path.resolve(DATA_DIR, '.nexora-uploads');
const MEDIA_BUCKETS = new Set(['videos', 'thumbnails', 'avatars', 'sounds']);
const VIDEOS_BUCKET_DIR = path.resolve(UPLOADS_DIR, 'videos');
const THUMBNAILS_BUCKET_DIR = path.resolve(UPLOADS_DIR, 'thumbnails');
const AVATARS_BUCKET_DIR = path.resolve(UPLOADS_DIR, 'avatars');
const SOUNDS_BUCKET_DIR = path.resolve(UPLOADS_DIR, 'sounds');

for (const dir of [UPLOADS_DIR, VIDEOS_BUCKET_DIR, THUMBNAILS_BUCKET_DIR, AVATARS_BUCKET_DIR, SOUNDS_BUCKET_DIR]) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

const SESSION_SECRET_FILE_PATH = path.resolve(DATA_DIR, '.nexora-session-secret');

function loadOrCreateSessionSecret(): string {
  const fromEnv = process.env.SESSION_SECRET?.trim();
  if (fromEnv && fromEnv.length >= 16) return fromEnv;
  try {
    if (fs.existsSync(SESSION_SECRET_FILE_PATH)) {
      const existing = fs.readFileSync(SESSION_SECRET_FILE_PATH, 'utf-8').trim();
      if (existing.length >= 32) return existing;
    }
  } catch {
    // Regenerate below if unreadable
  }
  const generated = crypto.randomBytes(32).toString('hex');
  try {
    fs.writeFileSync(SESSION_SECRET_FILE_PATH, generated, { mode: 0o600, encoding: 'utf-8' });
  } catch {
    // Best-effort persistence
  }
  return generated;
}

const SESSION_SECRET = loadOrCreateSessionSecret();
const SESSION_TTL_SEC = 365 * 24 * 60 * 60;
const SESSION_TTL_MS = SESSION_TTL_SEC * 1000;

const CATEGORY_LABELS: Record<OwnerRevenueCategory, string> = {
  ads: 'Publicités',
  subscriptions: 'Abonnements',
  live_gifts: 'Cadeaux LIVE',
  shop: 'Boutique',
};

function normalizeCountryCode(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const upper = raw.trim().toUpperCase();
  return isValidWorldCountryCode(upper) ? upper : undefined;
}

function getCountryCurrency(code: string): string {
  return WORLD_COUNTRY_META_MAP[code]?.currency || 'USD';
}

function getCountryDialCode(code?: string): string {
  if (!code) return '';
  return WORLD_COUNTRY_META_MAP[code]?.dialCode || '';
}

interface StoredUserAccount {
  handle: string;
  displayName: string;
  email?: string;
  phone?: string;
  birthDate?: string;
  bio?: string;
  avatarUrl?: string;
  countryCode: EligibleCountryCode;
  is18Plus: boolean;
  isProfessional?: boolean;
  proCategory?: string;
  isVerified?: boolean;
  identityVerified?: boolean;
  identityDocType?: IdentityDocType;
  identityVerifiedAt?: string;
  monetizationNotifyEnabled?: boolean;
  monetizationEnabled?: boolean;
  isSuspended?: boolean;
  isAdmin?: boolean;
  settings?: Record<string, unknown>;
  authProvider?: 'local' | 'google';
  googleSub?: string;
  passwordSalt?: string;
  passwordHash?: string;
  createdAt: number;
}

interface StoredConversation {
  id: string;
  participants: [string, string];
  participantNames: Record<string, string>;
  messages: Array<{
    id: string;
    senderHandle: string;
    text: string;
    time: string;
    createdAt: number;
    replyToId?: string;
    replyToText?: string;
    reactions?: Record<string, string[]>;
  }>;
  lastMessage: string;
  updatedAt: number;
  readAtBy: Record<string, number>;
}

interface StoredOwnerAccount {
  email: string;
  displayName: string;
  birthDate?: string;
  bio?: string;
  avatarUrl?: string;
  countryCode: EligibleCountryCode;
  isProfessional?: boolean;
  proCategory?: string;
  isVerified?: boolean;
  passwordSalt: string;
  passwordHash: string;
  claimedAt: number;
}

interface UsersStore {
  creators: Record<string, StoredUserAccount>;
  ownerAccount: StoredOwnerAccount | null;
}

interface InteractionsStore {
  likedBy: Record<string, string[]>;
  bookmarkedBy: Record<string, string[]>;
  followedBy: Record<string, string[]>;
  repostedBy?: Record<string, string[]>;
  commentLikesBy?: Record<string, string[]>;
  userFollows?: Record<string, string[]>;
  userUnfollows?: Record<string, string[]>;
  userFriends?: Record<string, string[]>;
  viewedBy?: Record<string, string[]>;
  pinnedByUser?: Record<string, string[]>;
  pinnedCommentByVideo?: Record<string, string>;
  pollVotesByVideo?: Record<string, Record<string, number>>;
  notInterestedBy?: Record<string, string[]>;
}

interface LivePollInternal extends Omit<LivePollState, 'userChoiceId'> {
  votedBy: Map<string, string>;
}

interface LiveGameInternal {
  id: string;
  kind: 'quiz' | 'tap_challenge';
  title: string;
  category?: string;
  question?: string;
  options?: string[];
  correctIndex?: number;
  targetTaps?: number;
  currentTaps: number;
  startedAt: number;
  endsAt: number;
  status: 'active' | 'ended';
  answeredBy: Set<string>;
  timer?: NodeJS.Timeout;
}

interface LiveRoomInternal {
  roomId: string;
  hostClientId: string;
  hostWs: WebSocket;
  hostHandle: string;
  hostName: string;
  hostAvatar?: string;
  hostVerified?: boolean;
  title: string;
  countryCode: EligibleCountryCode;
  liveMode: LiveMode;
  gameCategory?: string;
  goal?: LiveGoalState;
  poll?: LivePollInternal;
  activeGame?: LiveGameInternal;
  gameScores: Map<string, { handle: string; name: string; score: number }>;
  startedAt: number;
  previewFrame?: string;
  likesCount: number;
  totalGiftUsd: number;
  totalViewEarningsUsd: number;
  uniqueViewerIds: Set<string>;
  peakViewers: number;
  viewers: Map<string, WebSocket>;
  chatHistory: LiveChatMessage[];
}

function loadJsonFromDisk<T>(filePath: string, fallback: T): T {
  try {
    if (fs.existsSync(filePath)) {
      const raw = fs.readFileSync(filePath, 'utf-8');
      return JSON.parse(raw) as T;
    }
  } catch {
    // Fallback to default
  }
  return fallback;
}

function saveJsonToDisk(filePath: string, data: unknown): void {
  try {
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8');
  } catch {
    // Keep cached in memory if disk is read-only
  }
}

let cachedLedger: OwnerLedgerState = loadJsonFromDisk(
  LEDGER_FILE_PATH,
  structuredClone(DEFAULT_OWNER_LEDGER)
);
let cachedCreatorLedgers: Record<string, CreatorEarningsState> = loadJsonFromDisk(
  CREATOR_LEDGERS_PATH,
  {}
);
let cachedFeed: VideoPost[] = loadJsonFromDisk(FEED_FILE_PATH, []);
let cachedStories: StoryItem[] = loadJsonFromDisk(STORIES_FILE_PATH, []);
const rawLoadedMessages = loadJsonFromDisk<unknown[]>(MESSAGES_FILE_PATH, []);
let cachedConversations: StoredConversation[] = Array.isArray(rawLoadedMessages)
  ? rawLoadedMessages.filter(
      (item): item is StoredConversation =>
        Boolean(
          item &&
            typeof item === 'object' &&
            Array.isArray((item as StoredConversation).participants) &&
            (item as StoredConversation).participants.length === 2
        )
    )
  : [];
let cachedUsers: UsersStore = loadJsonFromDisk(USERS_FILE_PATH, {
  creators: {},
  ownerAccount: null,
});
let cachedInteractions: InteractionsStore = loadJsonFromDisk(
  INTERACTIONS_FILE_PATH,
  {
    likedBy: {},
    bookmarkedBy: {},
    followedBy: {},
    repostedBy: {},
    commentLikesBy: {},
    userFollows: {},
    userUnfollows: {},
    userFriends: {},
    viewedBy: {},
    pinnedByUser: {},
    notInterestedBy: {},
  }
);
if (!cachedInteractions.viewedBy) cachedInteractions.viewedBy = {};
if (!cachedInteractions.repostedBy) cachedInteractions.repostedBy = {};
if (!cachedInteractions.commentLikesBy) cachedInteractions.commentLikesBy = {};
if (!cachedInteractions.userFollows) cachedInteractions.userFollows = {};
if (!cachedInteractions.userUnfollows) cachedInteractions.userUnfollows = {};
if (!cachedInteractions.userFriends) cachedInteractions.userFriends = {};
if (!cachedInteractions.pinnedByUser) cachedInteractions.pinnedByUser = {};
if (!cachedInteractions.notInterestedBy) cachedInteractions.notInterestedBy = {};

interface StoredContentReport {
  id: string;
  targetType: 'video' | 'comment' | 'user';
  targetId: string;
  targetHandle: string;
  targetPreview?: string;
  reporterHandle: string;
  reason: string;
  details?: string;
  status: 'open' | 'reviewed' | 'resolved' | 'dismissed';
  actionTaken?: string;
  createdAt: number;
  resolvedAt?: number;
}

interface StoredPlatformRules {
  communityRules: string;
  allowRegistrations: boolean;
  allowLiveStreaming: boolean;
  autoHideReportThreshold: number;
  maxVideoDurationSec: number;
  maxUploadMb: number;
  monetizationMinFollowers: number;
  monetizationMinViews: number;
  minFollowersForLive: number;
  creatorRevenueSharePct: number;
  minVideoDurationForPayoutSec: number;
  rpmUsdPer1000QualifiedViews: number;
  liveRpmUsdPer1000Viewers: number;
  qualifiedViewRatio: number;
  minWithdrawUsd: number;
  payoutDayOfMonth: number;
  autoPayoutEnabled: boolean;
  updatedAt: number;
}

const DEFAULT_PLATFORM_RULES: StoredPlatformRules = {
  communityRules:
    '1. Respectez les autres membres : aucun harcèlement ni discours haineux.\n2. Publiez uniquement des contenus que vous avez le droit de partager.\n3. Aucun contenu dangereux, violent ou frauduleux n’est autorisé.\n4. Les créateurs éligibles doivent respecter l’âge minimum et les règles de monétisation NEXORA.',
  allowRegistrations: true,
  allowLiveStreaming: true,
  autoHideReportThreshold: 5,
  maxVideoDurationSec: 180,
  maxUploadMb: 50,
  monetizationMinFollowers: 10000,
  monetizationMinViews: 100000,
  minFollowersForLive: 1000,
  creatorRevenueSharePct: 60,
  minVideoDurationForPayoutSec: 60,
  rpmUsdPer1000QualifiedViews: 0.85,
  liveRpmUsdPer1000Viewers: 1.2,
  qualifiedViewRatio: 0.68,
  minWithdrawUsd: 10,
  payoutDayOfMonth: 15,
  autoPayoutEnabled: true,
  updatedAt: Date.now(),
};

let cachedReports: StoredContentReport[] = loadJsonFromDisk(REPORTS_FILE_PATH, []);
if (!Array.isArray(cachedReports)) cachedReports = [];

let cachedPlatformRules: StoredPlatformRules = {
  ...DEFAULT_PLATFORM_RULES,
  ...loadJsonFromDisk<Partial<StoredPlatformRules>>(PLATFORM_RULES_PATH, {}),
};

function saveReportsToDisk(next: StoredContentReport[]): void {
  cachedReports = next.slice(0, 500);
  saveJsonToDisk(REPORTS_FILE_PATH, cachedReports);
}

function savePlatformRulesToDisk(next: StoredPlatformRules): void {
  cachedPlatformRules = next;
  saveJsonToDisk(PLATFORM_RULES_PATH, cachedPlatformRules);
}

interface VideoPayoutRecord {
  videoId: string;
  creatorHandle: string;
  lastCreditedQualifiedViews: number;
  totalEarnedUsd: number;
  lastCreditedAt: number;
}

let cachedVideoPayouts: Record<string, VideoPayoutRecord> = loadJsonFromDisk<
  Record<string, VideoPayoutRecord>
>(VIDEO_PAYOUTS_FILE_PATH, {});

function saveVideoPayoutsToDisk(next: Record<string, VideoPayoutRecord>): void {
  cachedVideoPayouts = next;
  saveJsonToDisk(VIDEO_PAYOUTS_FILE_PATH, next);
}

function csvSafeCell(value: unknown): string {
  let str = String(value ?? '').replace(/\r?\n/g, ' ').trim();
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

function getCreatorRealFollowers(handle: string): number {
  const target = handle.toLowerCase();
  const followerSet = new Set<string>();
  const map = cachedInteractions.userFollows || {};
  for (const [actor, followedList] of Object.entries(map)) {
    if (Array.isArray(followedList) && followedList.includes(target)) {
      followerSet.add(actor);
    }
  }
  return followerSet.size;
}

function getCreatorTotalViews(handle: string): number {
  const target = handle.toLowerCase();
  return cachedFeed
    .filter((v) => v.authorHandle.toLowerCase() === target)
    .reduce((sum, v) => sum + Math.max(0, v.viewsCount || 0), 0);
}

function evaluateCreatorEligibility(handle: string, isOwnerFlag?: boolean) {
  const followers = getCreatorRealFollowers(handle);
  const views = getCreatorTotalViews(handle);
  const minFollowers = cachedPlatformRules.monetizationMinFollowers ?? 10000;
  const minViews = cachedPlatformRules.monetizationMinViews ?? 100000;
  const minDurationSec = cachedPlatformRules.minVideoDurationForPayoutSec ?? 60;
  const isOwnerAccount =
    Boolean(isOwnerFlag) ||
    handle.toLowerCase() === '@nexora' ||
    Boolean(
      cachedUsers.ownerAccount &&
        cachedUsers.ownerAccount.displayName.toLowerCase() === handle.replace(/^@/, '').toLowerCase()
    );
  const followersMet = isOwnerAccount || followers >= minFollowers;
  const viewsMet = isOwnerAccount || views >= minViews;
  const eligible = Boolean(
    cachedPlatformRules.autoPayoutEnabled &&
      !isCreatorSuspended(handle) &&
      (isOwnerAccount || (followersMet && viewsMet))
  );
  return {
    eligible,
    isOwner: Boolean(isOwnerAccount),
    followers,
    minFollowers,
    followersMet,
    views,
    minViews,
    viewsMet,
    minDurationSec,
    rpmUsd: cachedPlatformRules.rpmUsdPer1000QualifiedViews ?? 0.85,
    qualifiedViewRatio: cachedPlatformRules.qualifiedViewRatio ?? 0.68,
    minWithdrawUsd: cachedPlatformRules.minWithdrawUsd ?? 10,
    payoutDayOfMonth: cachedPlatformRules.payoutDayOfMonth ?? 15,
    autoPayoutEnabled: Boolean(cachedPlatformRules.autoPayoutEnabled),
  };
}

function syncAutoPayoutForVideo(video: VideoPost): {
  creditedUsd: number;
  qualifiedViews: number;
  totalEarnedUsd: number;
  status: 'eligible' | 'pending_60s' | 'pending_threshold' | 'paused';
} {
  const minDuration = cachedPlatformRules.minVideoDurationForPayoutSec ?? 60;
  const ratio = Math.min(1, Math.max(0.1, cachedPlatformRules.qualifiedViewRatio ?? 0.68));
  const rpm = Math.max(0, cachedPlatformRules.rpmUsdPer1000QualifiedViews ?? 0.85);
  const qualifiedViews = Math.floor(Math.max(0, video.viewsCount || 0) * ratio);
  const existing = cachedVideoPayouts[video.id] || {
    videoId: video.id,
    creatorHandle: video.authorHandle,
    lastCreditedQualifiedViews: 0,
    totalEarnedUsd: 0,
    lastCreditedAt: 0,
  };

  if (!cachedPlatformRules.autoPayoutEnabled) {
    return {
      creditedUsd: 0,
      qualifiedViews,
      totalEarnedUsd: existing.totalEarnedUsd,
      status: 'paused',
    };
  }
  if ((video.durationSec || 0) < minDuration) {
    return {
      creditedUsd: 0,
      qualifiedViews,
      totalEarnedUsd: existing.totalEarnedUsd,
      status: 'pending_60s',
    };
  }

  const elig = evaluateCreatorEligibility(video.authorHandle, video.isOwner);
  if (!elig.eligible) {
    return {
      creditedUsd: 0,
      qualifiedViews,
      totalEarnedUsd: existing.totalEarnedUsd,
      status: 'pending_threshold',
    };
  }

  const deltaQualified = Math.max(0, qualifiedViews - existing.lastCreditedQualifiedViews);
  if (deltaQualified <= 0 || rpm <= 0) {
    return {
      creditedUsd: 0,
      qualifiedViews,
      totalEarnedUsd: existing.totalEarnedUsd,
      status: 'eligible',
    };
  }

  const rawDeltaUsd = (deltaQualified / 1000) * rpm;
  const deltaUsd = Math.round(rawDeltaUsd * 10000) / 10000;
  if (deltaUsd <= 0) {
    return {
      creditedUsd: 0,
      qualifiedViews,
      totalEarnedUsd: existing.totalEarnedUsd,
      status: 'eligible',
    };
  }

  const updatedRecord: VideoPayoutRecord = {
    videoId: video.id,
    creatorHandle: video.authorHandle,
    lastCreditedQualifiedViews: qualifiedViews,
    totalEarnedUsd: Math.round((existing.totalEarnedUsd + deltaUsd) * 10000) / 10000,
    lastCreditedAt: Date.now(),
  };
  cachedVideoPayouts[video.id] = updatedRecord;
  saveVideoPayoutsToDisk(cachedVideoPayouts);

  const normalizedHandle = normalizeCreatorHandle(video.authorHandle);
  const currentLedger = getCreatorLedgerReadOnly(
    normalizedHandle,
    video.authorName || normalizedHandle,
    video.countryCode || 'CI'
  );
  const shortTitle = (video.title || video.description || 'Vidéo').slice(0, 40);
  const rowId = `auto-${video.id}`;
  const existingRowIdx = currentLedger.history.findIndex((h) => h.id === rowId);
  const newRow = {
    id: rowId,
    date: formatNowFr(),
    sourceLabel: `Paiement auto · ${shortTitle} (${qualifiedViews} vues qual.)`,
    amountUsd: Math.round(updatedRecord.totalEarnedUsd * 100) / 100,
    paymentMethodName: 'Paiement automatique',
    kind: 'earning' as const,
    status: 'Confirmé' as const,
  };
  const nextHistory =
    existingRowIdx >= 0
      ? currentLedger.history.map((h, i) => (i === existingRowIdx ? newRow : h))
      : [newRow, ...currentLedger.history].slice(0, 150);

  const nextLedger: CreatorEarningsState = {
    ...currentLedger,
    balanceUsd: Math.round((currentLedger.balanceUsd + deltaUsd) * 10000) / 10000,
    videoRewardsUsd: Math.round((currentLedger.videoRewardsUsd + deltaUsd) * 10000) / 10000,
    history: nextHistory,
  };
  cachedCreatorLedgers[normalizedHandle] = nextLedger;
  saveCreatorLedgersToDisk(cachedCreatorLedgers);

  return {
    creditedUsd: deltaUsd,
    qualifiedViews,
    totalEarnedUsd: updatedRecord.totalEarnedUsd,
    status: 'eligible',
  };
}

function buildVideoPayoutRowsForHandle(handle?: string) {
  const minDuration = cachedPlatformRules.minVideoDurationForPayoutSec ?? 60;
  const ratio = Math.min(1, Math.max(0.1, cachedPlatformRules.qualifiedViewRatio ?? 0.68));
  const rpm = Math.max(0, cachedPlatformRules.rpmUsdPer1000QualifiedViews ?? 0.85);
  const list = handle
    ? cachedFeed.filter((v) => v.authorHandle.toLowerCase() === handle.toLowerCase())
    : cachedFeed;

  return list.map((v) => {
    const rec = cachedVideoPayouts[v.id];
    const qualifiedViews = Math.floor(Math.max(0, v.viewsCount || 0) * ratio);
    const elig = evaluateCreatorEligibility(v.authorHandle, v.isOwner);
    let status: 'eligible' | 'pending_60s' | 'pending_threshold' | 'paused' = 'eligible';
    if (!cachedPlatformRules.autoPayoutEnabled) {
      status = 'paused';
    } else if ((v.durationSec || 0) < minDuration) {
      status = 'pending_60s';
    } else if (!elig.eligible) {
      status = 'pending_threshold';
    }
    const estimatedUsd =
      status === 'eligible' ? Math.round(((qualifiedViews / 1000) * rpm) * 10000) / 10000 : 0;
    const earnedUsd = rec ? rec.totalEarnedUsd : 0;
    return {
      videoId: v.id,
      creatorHandle: v.authorHandle,
      creatorName: v.authorName,
      title: (v.title || v.description || 'Vidéo NEXORA').slice(0, 80),
      thumbnailUrl: v.thumbnailUrl || v.imageUrl,
      durationSec: v.durationSec || 0,
      viewsCount: v.viewsCount || 0,
      qualifiedViews,
      rpmUsd: rpm,
      earnedUsd: Math.round(earnedUsd * 100) / 100,
      estimatedUsd: Math.round(estimatedUsd * 100) / 100,
      lastCreditedAt: rec?.lastCreditedAt || null,
      status,
      downloadUrl: `/api/feed/${encodeURIComponent(v.id)}/download`,
    };
  });
}

function isCreatorSuspended(handle?: string): boolean {
  if (!handle) return false;
  const hLower = handle.trim().toLowerCase();
  const acct = Object.values(cachedUsers.creators).find(
    (c) => c.handle.toLowerCase() === hLower
  );
  return Boolean(acct?.isSuspended);
}

interface StoredPaymentOrder {
  id: string;
  provider: 'CinetPay' | 'Paystack' | 'Stripe';
  providerRef: string;
  payerHandle: string;
  payerName: string;
  payerAccountMasked?: string;
  countryCode: EligibleCountryCode;
  category: OwnerRevenueCategory;
  paymentMethodName: string;
  amountUsd: number;
  originalAmount: number;
  originalCurrencySymbol: string;
  currencyCode: string;
  status: 'pending' | 'paid' | 'failed';
  createdAt: number;
  paidAt?: number;
}

let cachedPaymentOrders: Record<string, StoredPaymentOrder> = loadJsonFromDisk(
  PAYMENT_ORDERS_PATH,
  {}
);

function savePaymentOrdersToDisk(orders: Record<string, StoredPaymentOrder>): void {
  cachedPaymentOrders = orders;
  saveJsonToDisk(PAYMENT_ORDERS_PATH, orders);
}

function creditVerifiedPaymentOrder(order: StoredPaymentOrder): OwnerLedgerState | null {
  if (order.status === 'paid') return null;
  const paidAt = Date.now();
  const updatedOrder: StoredPaymentOrder = {
    ...order,
    status: 'paid',
    paidAt,
  };
  savePaymentOrdersToDisk({
    ...cachedPaymentOrders,
    [order.id]: updatedOrder,
  });

  const roundedUsd = Math.round(order.amountUsd * 100) / 100;
  const payerLabel = order.payerAccountMasked
    ? `${order.payerName} (${order.payerAccountMasked})`
    : order.payerName;

  const updatedLedger: OwnerLedgerState = {
    ...cachedLedger,
    totalBalanceUsd: Math.round((cachedLedger.totalBalanceUsd + roundedUsd) * 100) / 100,
    breakdownUsd: {
      ...cachedLedger.breakdownUsd,
      [order.category]:
        Math.round((cachedLedger.breakdownUsd[order.category] + roundedUsd) * 100) / 100,
    },
    history: [
      {
        id: `pay-${order.id}`,
        date: formatNowFr(),
        payerName: payerLabel,
        category: order.category,
        categoryLabel: CATEGORY_LABELS[order.category],
        amountUsd: roundedUsd,
        originalAmount: order.originalAmount,
        originalCurrencySymbol: order.originalCurrencySymbol,
        paymentMethodName: `${order.paymentMethodName} · ${order.provider}`,
        countryCode: order.countryCode,
        kind: 'incoming',
        status: 'Confirmé',
      },
      ...cachedLedger.history,
    ],
  };
  saveLedgerToDisk(updatedLedger);
  return updatedLedger;
}

function saveLedgerToDisk(ledger: OwnerLedgerState): void {
  cachedLedger = ledger;
  saveJsonToDisk(LEDGER_FILE_PATH, ledger);
}

function saveCreatorLedgersToDisk(map: Record<string, CreatorEarningsState>): void {
  cachedCreatorLedgers = map;
  saveJsonToDisk(CREATOR_LEDGERS_PATH, map);
}

function saveFeedToDisk(feed: VideoPost[]): void {
  cachedFeed = feed;
  saveJsonToDisk(FEED_FILE_PATH, feed);
}

function saveStoriesToDisk(stories: StoryItem[]): void {
  cachedStories = stories;
  saveJsonToDisk(STORIES_FILE_PATH, stories);
}

function saveConversationsToDisk(conversations: StoredConversation[]): void {
  cachedConversations = conversations;
  saveJsonToDisk(MESSAGES_FILE_PATH, conversations);
}

let lastUsersMtimeMs: number | null = (() => {
  try {
    return fs.existsSync(USERS_FILE_PATH) ? fs.statSync(USERS_FILE_PATH).mtimeMs : null;
  } catch {
    return null;
  }
})();

function syncUsersFromDisk(): void {
  try {
    if (!fs.existsSync(USERS_FILE_PATH)) {
      if (lastUsersMtimeMs !== null) {
        cachedUsers = { creators: {}, ownerAccount: null };
        lastUsersMtimeMs = null;
      }
      return;
    }
    const stat = fs.statSync(USERS_FILE_PATH);
    if (stat.mtimeMs !== lastUsersMtimeMs) {
      cachedUsers = loadJsonFromDisk(USERS_FILE_PATH, {
        creators: {},
        ownerAccount: null,
      });
      lastUsersMtimeMs = stat.mtimeMs;
    }
  } catch {
    // Keep cached users if filesystem stat fails
  }
}

function saveUsersToDisk(users: UsersStore): void {
  cachedUsers = users;
  saveJsonToDisk(USERS_FILE_PATH, users);
  try {
    if (fs.existsSync(USERS_FILE_PATH)) {
      lastUsersMtimeMs = fs.statSync(USERS_FILE_PATH).mtimeMs;
    }
  } catch {
    // Ignore stat errors on read-only disks
  }
}

function saveInteractionsToDisk(interactions: InteractionsStore): void {
  cachedInteractions = interactions;
  saveJsonToDisk(INTERACTIONS_FILE_PATH, interactions);
}

function hashPassword(password: string, salt?: string): { salt: string; hash: string } {
  const actualSalt = salt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, actualSalt, 64).toString('hex');
  return { salt: actualSalt, hash: derived };
}

function verifyPassword(password: string, salt: string, expectedHash: string): boolean {
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expectedBuf = Buffer.from(expectedHash, 'hex');
    if (derived.length !== expectedBuf.length) return false;
    return crypto.timingSafeEqual(derived, expectedBuf);
  } catch {
    return false;
  }
}

function safeEqualStrings(a: string, b: string): boolean {
  const hA = crypto.createHash('sha256').update(a).digest();
  const hB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hA, hB);
}

function signSessionToken(user: AuthSessionUser): string {
  const exp = Date.now() + SESSION_TTL_MS;
  // Keep cookie/Bearer token compact by excluding potentially large avatar data URLs
  const compact: AuthSessionUser & { exp: number } = {
    role: user.role,
    displayName: user.displayName,
    handle: user.handle,
    countryCode: user.countryCode,
    is18Plus: user.is18Plus,
    exp,
  };
  const payload = Buffer.from(JSON.stringify(compact), 'utf-8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

const DEFAULT_OWNER_EMAIL = 'koney5307@gmail.com';

function sanitizeEmailInput(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[\u200B-\u200D\uFEFF\u00A0]/g, '')
    .trim()
    .toLowerCase();
}

function getAllowedOwnerEmail(): string {
  return sanitizeEmailInput(process.env.OWNER_EMAIL) || DEFAULT_OWNER_EMAIL;
}

function verifyOwnerCredential(password: string, allowedOwnerEmail: string): boolean {
  if (!password) return false;
  const trimmedPwd = password.trim();
  const envOwnerPasscode = process.env.OWNER_PASSCODE?.trim();
  if (envOwnerPasscode) {
    if (safeEqualStrings(password, envOwnerPasscode)) return true;
    if (trimmedPwd && safeEqualStrings(trimmedPwd, envOwnerPasscode)) return true;
  }
  const ownerAcct = cachedUsers.ownerAccount;
  if (
    ownerAcct &&
    safeEqualStrings(ownerAcct.email.trim().toLowerCase(), allowedOwnerEmail) &&
    ownerAcct.passwordSalt &&
    ownerAcct.passwordHash
  ) {
    if (verifyPassword(password, ownerAcct.passwordSalt, ownerAcct.passwordHash)) return true;
    if (trimmedPwd && trimmedPwd !== password) {
      if (verifyPassword(trimmedPwd, ownerAcct.passwordSalt, ownerAcct.passwordHash)) return true;
    }
  }
  return false;
}

function enrichSessionUser(user: AuthSessionUser): AuthSessionUser {
  if (user.role === 'owner') {
    const ownerAcct = cachedUsers.ownerAccount;
    return {
      ...user,
      email: getAllowedOwnerEmail(),
      displayName: ownerAcct?.displayName || user.displayName,
      birthDate: ownerAcct?.birthDate,
      bio: ownerAcct?.bio,
      avatarUrl: ownerAcct?.avatarUrl,
      countryCode: ownerAcct?.countryCode || user.countryCode,
      isProfessional: true,
      proCategory: ownerAcct?.proCategory || 'Propriétaire & Fondateur',
      isVerified: true,
    };
  }
  const stored = cachedUsers.creators[user.handle];
  if (stored) {
    return {
      ...user,
      displayName: stored.displayName || user.displayName,
      birthDate: stored.birthDate,
      bio: stored.bio,
      avatarUrl: stored.avatarUrl,
      countryCode: stored.countryCode || user.countryCode,
      email: stored.email,
      phone: stored.phone,
      isProfessional: Boolean(stored.isProfessional),
      proCategory: stored.proCategory || 'Créateur vidéo',
      isVerified: Boolean(stored.isVerified),
      identityVerified: Boolean(stored.identityVerified),
      identityDocType: stored.identityDocType,
      identityVerifiedAt: stored.identityVerifiedAt,
      monetizationNotifyEnabled: Boolean(stored.monetizationNotifyEnabled),
    };
  }
  return user;
}

function verifySessionToken(token?: string | null): AuthSessionUser | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  if (!payload || !sig) return null;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  if (!safeEqualStrings(sig, expectedSig)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8')) as AuthSessionUser & {
      exp?: number;
    };
    if (!parsed || typeof parsed.exp !== 'number' || parsed.exp < Date.now()) {
      return null;
    }
    if (parsed.role !== 'owner' && parsed.role !== 'creator') return null;
    return {
      role: parsed.role,
      displayName: String(parsed.displayName || 'NEXORA').slice(0, 80),
      handle: normalizeCreatorHandle(parsed.handle),
      countryCode: normalizeCountryCode(parsed.countryCode) || 'CI',
      is18Plus: Boolean(parsed.is18Plus),
    };
  } catch {
    return null;
  }
}

function safeDecodeCookieValue(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

function parseCookies(req: express.Request): Record<string, string> {
  const header = req.header('cookie') || '';
  const out: Record<string, string> = {};
  for (const part of header.split(';')) {
    const eqIdx = part.indexOf('=');
    if (eqIdx > 0) {
      const k = part.slice(0, eqIdx).trim();
      const v = part.slice(eqIdx + 1).trim();
      out[k] = safeDecodeCookieValue(v);
    }
  }
  return out;
}

function isSameOriginOrCustomHeader(req: express.Request): boolean {
  if (req.header('x-requested-with')?.toUpperCase() === 'NEXORA') return true;
  if (req.header('sec-fetch-site') === 'same-origin') return true;
  const origin = req.header('origin');
  if (!origin) return false;
  const envUrls = [
    process.env['APP_URL']?.trim().replace(/\/+$/, ''),
    process.env['RENDER_EXTERNAL_URL']?.trim().replace(/\/+$/, ''),
  ];
  for (const envUrl of envUrls) {
    if (envUrl && envUrl !== 'MY_APP_URL') {
      try {
        if (origin === new URL(envUrl).origin) return true;
      } catch {
        // Ignore malformed URL
      }
    }
  }
  const host = req.header('x-forwarded-host') || req.header('host');
  if (host) {
    try {
      return new URL(origin).host === host;
    } catch {
      return false;
    }
  }
  return false;
}

function isHttpsRequest(req: express.Request): boolean {
  const fwdProto = (req.header('x-forwarded-proto') || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  return req.secure || req.protocol === 'https' || fwdProto === 'https';
}

function getAuthUser(req: express.Request): AuthSessionUser | null {
  const authHeader = (req.header('authorization') || '').trim();
  const bearerMatch = /^bearer\s+(.+)$/i.exec(authHeader);
  if (bearerMatch?.[1]) {
    const token = bearerMatch[1].trim();
    const user = verifySessionToken(token);
    if (user) return user;
  }
  const cookies = parseCookies(req);
  if (cookies.nexora_session) {
    const isMutating = !['GET', 'HEAD', 'OPTIONS'].includes(req.method.toUpperCase());
    if (isMutating && !isSameOriginOrCustomHeader(req)) {
      return null;
    }
    return verifySessionToken(cookies.nexora_session);
  }
  return null;
}

function setSessionCookie(req: express.Request, res: express.Response, token: string): void {
  const isHttps = isHttpsRequest(req);
  const maxAge = SESSION_TTL_SEC;
  const parts = [
    `nexora_session=${encodeURIComponent(token)}`,
    'Path=/',
    `Max-Age=${maxAge}`,
    'HttpOnly',
    isHttps ? 'SameSite=None' : 'SameSite=Lax',
  ];
  if (isHttps) {
    // Unpartitioned so OAuth popup callback and preview iframe share the session cookie
    parts.push('Secure');
  }
  res.append('Set-Cookie', parts.join('; '));
}

function clearSessionCookie(req: express.Request, res: express.Response): void {
  const isHttps = isHttpsRequest(req);
  const parts = [
    'nexora_session=',
    'Path=/',
    'Max-Age=0',
    'HttpOnly',
    isHttps ? 'SameSite=None' : 'SameSite=Lax',
  ];
  if (isHttps) {
    parts.push('Secure');
  }
  res.append('Set-Cookie', parts.join('; '));
}

function normalizeCreatorHandle(raw?: string): string {
  const base = (raw || '@createur').trim().toLowerCase().replace(/[^a-z0-9._@]/g, '');
  const withAt = base.startsWith('@') ? base : `@${base}`;
  return withAt.length >= 2 ? withAt.slice(0, 32) : '@createur';
}

function normalizeEmail(raw?: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const clean = raw.trim().toLowerCase().slice(0, 160);
  if (!clean) return undefined;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(clean)) return undefined;
  return clean;
}

function normalizePhone(raw?: unknown, countryCode?: EligibleCountryCode): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  const hasPlus = trimmed.startsWith('+');
  let digits = trimmed.replace(/\D/g, '');
  if (!digits) return undefined;
  const countryDial = getCountryDialCode(countryCode);
  if (!hasPlus && countryDial) {
    const dialDigits = countryDial.replace(/\D/g, '');
    if (digits.startsWith('00') && digits.length > 8) {
      digits = digits.slice(2);
    } else if (!digits.startsWith(dialDigits)) {
      digits = `${dialDigits}${digits}`;
    }
  }
  if (digits.length < 7 || digits.length > 15) return undefined;
  return `+${digits}`;
}

function isAtLeast18FromBirthDate(birthDateStr?: unknown): { valid: boolean; clean?: string; isAdult: boolean } {
  if (typeof birthDateStr !== 'string' || !birthDateStr.trim()) {
    return { valid: false, isAdult: false };
  }
  const clean = birthDateStr.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(clean);
  if (!match) return { valid: false, isAdult: false };
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (
    dt.getUTCFullYear() !== year ||
    dt.getUTCMonth() !== month - 1 ||
    dt.getUTCDate() !== day
  ) {
    return { valid: false, isAdult: false };
  }
  const now = new Date();
  let age = now.getUTCFullYear() - year;
  const mDiff = now.getUTCMonth() + 1 - month;
  if (mDiff < 0 || (mDiff === 0 && now.getUTCDate() < day)) {
    age -= 1;
  }
  return { valid: true, clean, isAdult: age >= 18 && age <= 120 };
}

function generateUniqueCreatorHandle(seedText: string): string {
  const cleaned = seedText
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9._]/g, '');
  const baseSlug = cleaned.length >= 2 ? cleaned.slice(0, 20) : 'createur';
  let candidate = `@${baseSlug}`;
  if (candidate === '@nexora') candidate = '@createur';
  let counter = 1;
  while (cachedUsers.creators[candidate] || candidate === '@nexora') {
    const suffix = String(counter);
    candidate = `@${baseSlug.slice(0, 28 - suffix.length)}${suffix}`;
    counter += 1;
  }
  return candidate;
}

function findCreatorAccountByIdentifier(
  rawIdentifier: string,
  countryCode?: EligibleCountryCode
): StoredUserAccount | undefined {
  const trimmed = rawIdentifier.trim();
  if (!trimmed) return undefined;

  // 1. Direct email match
  const email = normalizeEmail(trimmed);
  if (email) {
    return Object.values(cachedUsers.creators).find(
      (acct) => acct.email && acct.email.toLowerCase() === email
    );
  }

  // 2. Direct @handle match
  if (trimmed.startsWith('@')) {
    const h = normalizeCreatorHandle(trimmed);
    if (cachedUsers.creators[h]) return cachedUsers.creators[h];
  }

  // 3. Phone number match (handles spaces, +, 00, country code, and optional local leading 0)
  const phoneCharsOnly = /^[+\d\s().-]+$/.test(trimmed);
  if (phoneCharsOnly) {
    const normalizedWithCountry = normalizePhone(trimmed, countryCode);
    const rawDigits = trimmed.replace(/\D/g, '');
    const dialDigits = getCountryDialCode(countryCode).replace(/\D/g, '');
    const strippedLocal = rawDigits.replace(/^0+/, '');
    const match = Object.values(cachedUsers.creators).find((acct) => {
      if (!acct.phone) return false;
      if (normalizedWithCountry && acct.phone === normalizedWithCountry) return true;
      const acctDigits = acct.phone.replace(/\D/g, '');
      if (rawDigits.length >= 7 && acctDigits === rawDigits) return true;
      if (dialDigits && strippedLocal.length >= 7) {
        const acctWithoutDial = acctDigits.startsWith(dialDigits)
          ? acctDigits.slice(dialDigits.length).replace(/^0+/, '')
          : acctDigits.replace(/^0+/, '');
        if (acctWithoutDial && acctWithoutDial === strippedLocal) return true;
        if (acctDigits === `${dialDigits}${strippedLocal}`) return true;
      }
      return false;
    });
    if (match) return match;
  }

  // 4. Fallback handle match without leading @
  const fallbackHandle = normalizeCreatorHandle(trimmed);
  return cachedUsers.creators[fallbackHandle];
}

function getActorKey(req: express.Request, authUser: AuthSessionUser | null): string {
  if (authUser) return authUser.handle.toLowerCase();
  const rawClient = (req.header('x-nexora-client-id') || '').trim();
  if (/^[a-zA-Z0-9_-]{8,48}$/.test(rawClient)) {
    return `guest:${rawClient}`;
  }
  return 'guest:anonymous';
}

function projectVideoForActor(video: VideoPost, actorKey: string): VideoPost {
  const likedList = cachedInteractions.likedBy[video.id] || [];
  const bookmarkedList = cachedInteractions.bookmarkedBy[video.id] || [];
  const followedList = cachedInteractions.followedBy[video.id] || [];
  const repostedList = cachedInteractions.repostedBy?.[video.id] || [];
  const authorLower = video.authorHandle.toLowerCase();
  const isSelfAuthor = authorLower === actorKey;
  const userFollows = cachedInteractions.userFollows?.[actorKey] || [];
  const userUnfollows = cachedInteractions.userUnfollows?.[actorKey] || [];
  const userFriends = cachedInteractions.userFriends?.[actorKey] || [];
  const isUnfollowed = userUnfollows.includes(authorLower);
  const isFollowed = isUnfollowed
    ? false
    : followedList.includes(actorKey) ||
      userFollows.includes(authorLower) ||
      video.isFollowed;
  const isFriendPost = userFriends.includes(authorLower) || Boolean(video.isFriendPost);
  const pinnedList = cachedInteractions.pinnedByUser?.[authorLower] || [];
  const isPinned = pinnedList.includes(video.id);
  const pinnedCommentId = cachedInteractions.pinnedCommentByVideo?.[video.id];
  const projectedComments = (video.comments || []).map((c) => {
    const cLikes = cachedInteractions.commentLikesBy?.[`${video.id}:${c.id}`] || [];
    return {
      ...c,
      isLiked: cLikes.includes(actorKey),
      isPinned: Boolean(pinnedCommentId && c.id === pinnedCommentId),
    };
  });
  let projectedPoll = video.poll;
  if (video.poll && Array.isArray(video.poll.options) && video.poll.options.length >= 2) {
    const voteMap = cachedInteractions.pollVotesByVideo?.[video.id] || {};
    const counts = video.poll.options.map(() => 0);
    for (const idx of Object.values(voteMap)) {
      if (typeof idx === 'number' && idx >= 0 && idx < counts.length) {
        counts[idx] += 1;
      }
    }
    const myVote = Object.prototype.hasOwnProperty.call(voteMap, actorKey)
      ? voteMap[actorKey]
      : null;
    projectedPoll = {
      ...video.poll,
      votes: counts,
      myVoteIndex: myVote,
    };
  }
  const baseProjected: VideoPost = {
    ...video,
    authorVerified: video.isOwner ? true : video.authorVerified,
    authorIsPro: video.isOwner ? true : video.authorIsPro,
    isLiked: likedList.includes(actorKey),
    isBookmarked: bookmarkedList.includes(actorKey),
    isReposted: repostedList.includes(actorKey),
    isPinned,
    repostCount: video.repostCount ?? 0,
    isFollowed,
    isFriendPost,
    poll: projectedPoll,
    comments: projectedComments,
  };
  if (isSelfAuthor) {
    return baseProjected;
  }
  const {
    isHiddenByAdmin: _hidden,
    isSponsored: _sponsored,
    externalLink: _extLink,
    coverLabel: _cover,
    ...publicFields
  } = baseProjected;
  return {
    ...publicFields,
    visibility: video.visibility === 'friends' ? 'friends' : 'everyone',
  };
}

function canActorAccessVideo(
  video: VideoPost,
  actorKey: string,
  authUser: AuthSessionUser | null
): boolean {
  const authorLower = video.authorHandle.toLowerCase();
  if (authorLower === actorKey) return true;
  if (video.visibility === 'private') {
    return false;
  }
  if (video.isHiddenByAdmin && authUser?.role !== 'owner') {
    return false;
  }
  if (video.visibility === 'friends') {
    const actorFriends = new Set(
      (cachedInteractions.userFriends?.[actorKey] || []).map((h) => h.toLowerCase())
    );
    const authorFriends = new Set(
      (cachedInteractions.userFriends?.[authorLower] || []).map((h) => h.toLowerCase())
    );
    return actorFriends.has(authorLower) || authorFriends.has(actorKey);
  }
  return true;
}

function checkPrivateMediaAccess(
  filename: string,
  bucket: string | undefined,
  req: express.Request
): { allowed: boolean; isPrivateMedia: boolean } {
  const candidateUrls = new Set<string>([`/api/media/${filename}`]);
  if (bucket) {
    candidateUrls.add(`/api/media/${bucket}/${filename}`);
  }
  // Check if publicly referenced by an active public video or active story
  const now = Date.now();
  const isPublicStory = cachedStories.some(
    (s) =>
      s.expiresAt > now &&
      ((s.videoUrl && candidateUrls.has(s.videoUrl.split('?')[0])) ||
        (s.imageUrl && candidateUrls.has(s.imageUrl.split('?')[0])))
  );
  if (isPublicStory) return { allowed: true, isPrivateMedia: false };

  const matchingVideos = cachedFeed.filter((v) => {
    const urls = [v.videoUrl, v.imageUrl, v.thumbnailUrl].filter(Boolean) as string[];
    return urls.some((u) => candidateUrls.has(u.split('?')[0]));
  });
  if (matchingVideos.length === 0) return { allowed: true, isPrivateMedia: false };
  const hasPublicVideo = matchingVideos.some(
    (v) => (!v.visibility || v.visibility === 'everyone') && !v.isHiddenByAdmin
  );
  if (hasPublicVideo) return { allowed: true, isPrivateMedia: false };

  const authUser = getAuthUser(req);
  const actorKey = getActorKey(req, authUser);
  const allowed = matchingVideos.some((v) => canActorAccessVideo(v, actorKey, authUser));
  return { allowed, isPrivateMedia: true };
}

function buildCreatorDirectory(
  actorKey: string,
  selfHandle?: string
): {
  people: CreatorDirectoryItem[];
  followingCount: number;
  friendsCount: number;
  followersCount: number;
} {
  const selfLower = selfHandle?.toLowerCase();
  const followsSet = new Set(
    (cachedInteractions.userFollows?.[actorKey] || []).map((h) => h.toLowerCase())
  );
  const unfollowsSet = new Set(
    (cachedInteractions.userUnfollows?.[actorKey] || []).map((h) => h.toLowerCase())
  );
  const friendsSet = new Set(
    (cachedInteractions.userFriends?.[actorKey] || []).map((h) => h.toLowerCase())
  );

  // Count how many actors follow each handle + track who follows selfLower
  const followerCounts = new Map<string, number>();
  const whoFollowsMe = new Set<string>();
  for (const [followerKey, list] of Object.entries(cachedInteractions.userFollows || {})) {
    const fLower = followerKey.toLowerCase();
    for (const h of list) {
      const hl = h.toLowerCase();
      followerCounts.set(hl, (followerCounts.get(hl) || 0) + 1);
      if (selfLower && hl === selfLower) {
        whoFollowsMe.add(fLower);
      }
    }
  }
  const checkIsFollower = (hLower: string) => whoFollowsMe.has(hLower);

  const map = new Map<string, CreatorDirectoryItem>();

  // 1. Active public feed authors (never derive directory info from private/hidden posts)
  for (const vid of cachedFeed) {
    if (vid.visibility === 'private' || vid.visibility === 'friends' || vid.isHiddenByAdmin) {
      continue;
    }
    const hLower = vid.authorHandle.toLowerCase();
    if (hLower === selfLower) continue;
    const defaultFollowed = vid.isFollowed && !unfollowsSet.has(hLower);
    const isFollowing = followsSet.has(hLower) || defaultFollowed;
    if (isFollowing) followsSet.add(hLower);
    const existing = map.get(hLower);
    if (!existing) {
      map.set(hLower, {
        handle: vid.authorHandle,
        displayName: vid.authorName,
        bio: vid.isOwner ? 'Compte officiel NEXORA' : '',
        avatarUrl: vid.authorAvatar,
        isVerified: Boolean(vid.authorVerified || vid.isOwner),
        isProfessional: Boolean(vid.authorIsPro || vid.isOwner),
        proCategory: vid.isOwner ? 'Propriétaire & Fondateur' : 'Créateur vidéo',
        isOwner: Boolean(vid.isOwner),
        followersCount: followerCounts.get(hLower) || 0,
        isFollowing,
        isFollower: checkIsFollower(hLower),
        isFriend: friendsSet.has(hLower),
      });
    }
  }

  // 2. Owner account if claimed
  if (cachedUsers.ownerAccount && selfLower !== '@nexora') {
    const hLower = '@nexora';
    map.set(hLower, {
      handle: '@nexora',
      displayName: cachedUsers.ownerAccount.displayName || 'NEXORA',
      bio: cachedUsers.ownerAccount.bio || 'Compte officiel NEXORA',
      avatarUrl: cachedUsers.ownerAccount.avatarUrl,
      isVerified: true,
      isProfessional: true,
      proCategory: cachedUsers.ownerAccount.proCategory || 'Propriétaire & Fondateur',
      isOwner: true,
      followersCount: followerCounts.get(hLower) || 0,
      isFollowing: followsSet.has(hLower),
      isFollower: checkIsFollower(hLower),
      isFriend: friendsSet.has(hLower),
    });
  }

  // 3. Registered real creators
  for (const acct of Object.values(cachedUsers.creators)) {
    const hLower = acct.handle.toLowerCase();
    if (hLower === selfLower) continue;
    const isFollowing = followsSet.has(hLower);
    map.set(hLower, {
      handle: acct.handle,
      displayName: acct.displayName,
      bio: acct.bio || '',
      avatarUrl: acct.avatarUrl,
      isVerified: Boolean(acct.isVerified),
      isProfessional: Boolean(acct.isProfessional),
      proCategory: acct.proCategory || 'Créateur vidéo',
      isOwner: false,
      followersCount: followerCounts.get(hLower) || 0,
      isFollowing,
      isFollower: checkIsFollower(hLower),
      isFriend: friendsSet.has(hLower),
    });
  }

  const people = Array.from(map.values()).sort((a, b) => {
    if (a.isFriend !== b.isFriend) return a.isFriend ? -1 : 1;
    if (Boolean(a.isFollower) !== Boolean(b.isFollower)) return a.isFollower ? -1 : 1;
    if (a.isFollowing !== b.isFollowing) return a.isFollowing ? -1 : 1;
    if (Boolean(a.isVerified) !== Boolean(b.isVerified)) return a.isVerified ? -1 : 1;
    return b.followersCount - a.followersCount;
  });

  const myFollowersCount = selfLower ? followerCounts.get(selfLower) || 0 : 0;

  return {
    people,
    followingCount: followsSet.size,
    friendsCount: friendsSet.size,
    followersCount: myFollowersCount,
  };
}

function sanitizeSvgMarkup(raw?: string): string | undefined {
  if (typeof raw !== 'string' || !raw.trim()) return undefined;
  let cleaned = raw
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/<foreignObject[\s\S]*?>[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/<iframe[\s\S]*?>[\s\S]*?<\/iframe>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/javascript:/gi, '');
  if (!cleaned.includes('<svg')) return undefined;
  return cleaned.slice(0, 60000);
}

function sanitizeMediaUrl(raw?: string): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (trimmed.startsWith('/api/media/')) {
    return trimmed.slice(0, 300);
  }
  if (trimmed.startsWith('https://')) {
    return trimmed.slice(0, 500);
  }
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(trimmed)) {
    return trimmed.length <= 5_000_000 ? trimmed : undefined;
  }
  return undefined;
}

function sanitizeExternalLink(raw?: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  try {
    const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return undefined;
    return parsed.toString().slice(0, 400);
  } catch {
    return undefined;
  }
}

function detectMimeExtension(buf: Buffer, contentType: string): { ext: string; mime: string; kind: 'video' | 'image' } | null {
  if (buf.length < 12) return null;
  const ct = contentType.split(';')[0].trim().toLowerCase();

  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { ext: 'jpg', mime: 'image/jpeg', kind: 'image' };
  }
  // PNG: 89 50 4E 47
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return { ext: 'png', mime: 'image/png', kind: 'image' };
  }
  // GIF: GIF87a / GIF89a
  if (buf.subarray(0, 3).toString('ascii') === 'GIF') {
    return { ext: 'gif', mime: 'image/gif', kind: 'image' };
  }
  // WEBP: RIFF....WEBP
  if (buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP') {
    return { ext: 'webp', mime: 'image/webp', kind: 'image' };
  }
  // WebM / Matroska: 1A 45 DF A3
  if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) {
    return { ext: 'webm', mime: 'video/webm', kind: 'video' };
  }
  // MP4 / MOV: 'ftyp' at offset 4
  if (buf.subarray(4, 8).toString('ascii') === 'ftyp') {
    if (ct === 'video/quicktime') {
      return { ext: 'mov', mime: 'video/quicktime', kind: 'video' };
    }
    return { ext: 'mp4', mime: 'video/mp4', kind: 'video' };
  }

  return null;
}

const transcodingInFlight = new Set<string>();
const watermarkInFlight = new Map<string, Promise<string | null>>();
const WATERMARK_DIR = path.resolve(UPLOADS_DIR, 'watermarked');
const NEXORA_LOGO_FILENAME = 'file_000000007c2481f48df8e536afc7f08b_9d5634d2.png';
const WATERMARK_FONT_BOLD = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf';
const WATERMARK_FONT_REGULAR = '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf';
const WATERMARK_VERSION = 'v1';

function resolveNexoraLogoPath(): string | null {
  const candidates = [
    path.resolve(process.cwd(), 'public/assets/aistudio', NEXORA_LOGO_FILENAME),
    path.resolve(process.cwd(), 'dist/assets/aistudio', NEXORA_LOGO_FILENAME),
    path.resolve(process.cwd(), 'assets/aistudio', NEXORA_LOGO_FILENAME),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

function escapeFfmpegPath(p: string): string {
  return p.replace(/\\/g, '/').replace(/:/g, '\\:');
}

async function ensureRoundedWatermarkIcon(iconSize: number): Promise<string | null> {
  const logoPath = resolveNexoraLogoPath();
  if (!logoPath) return null;
  try {
    fs.mkdirSync(WATERMARK_DIR, { recursive: true });
  } catch {
    return null;
  }
  const roundedPath = path.resolve(
    WATERMARK_DIR,
    `nexora-icon-${iconSize}-${WATERMARK_VERSION}.png`
  );
  if (fs.existsSync(roundedPath)) return roundedPath;
  const radius = Math.max(4, Math.round(iconSize * 0.24));
  const half = Math.round(iconSize / 2);
  const edge = Math.max(1, half - radius);
  const filter =
    `scale=${iconSize}:${iconSize}:force_original_aspect_ratio=increase,` +
    `crop=${iconSize}:${iconSize},` +
    `format=rgba,` +
    `geq=r='r(X,Y)':g='g(X,Y)':b='b(X,Y)':` +
    `a='if(gt(abs(X-${half}),${edge})*gt(abs(Y-${half}),${edge}),` +
    `if(lte(hypot(abs(X-${half})-${edge},abs(Y-${half})-${edge}),${radius}),238,0),238)'`;
  const tmpPath = `${roundedPath}.${crypto.randomUUID()}.tmp.png`;
  const ok = await runFfmpeg(
    ['-y', '-i', logoPath, '-vf', filter, '-frames:v', '1', tmpPath],
    20_000
  );
  if (!ok || !fs.existsSync(tmpPath)) {
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {}
    return null;
  }
  try {
    fs.renameSync(tmpPath, roundedPath);
  } catch {
    if (!fs.existsSync(roundedPath)) return tmpPath;
    try {
      fs.unlinkSync(tmpPath);
    } catch {}
  }
  return roundedPath;
}

async function generateWatermarkedVideo(
  inputPath: string,
  authorHandle: string,
  cacheKey: string
): Promise<string | null> {
  try {
    fs.mkdirSync(WATERMARK_DIR, { recursive: true });
  } catch {
    return null;
  }
  const outputPath = path.resolve(WATERMARK_DIR, `${cacheKey}.mp4`);
  if (fs.existsSync(outputPath)) {
    try {
      if (fs.statSync(outputPath).size > 1024) return outputPath;
    } catch {}
  }
  const existingJob = watermarkInFlight.get(cacheKey);
  if (existingJob) return existingJob;

  const job = (async (): Promise<string | null> => {
    const cleanHandleRaw = String(authorHandle || '@nexora')
      .replace(/[\r\n\t]+/g, ' ')
      .trim()
      .slice(0, 32);
    const displayHandle = cleanHandleRaw
      ? cleanHandleRaw.startsWith('@')
        ? cleanHandleRaw
        : `@${cleanHandleRaw}`
      : '@nexora';

    const meta = await probeVideoMeta(inputPath);
    const vw = meta?.width && meta.width > 0 ? meta.width : 720;
    const vh = meta?.height && meta.height > 0 ? meta.height : 1280;
    const minDim = Math.min(vw, vh);
    const iconSize = Math.max(34, Math.min(74, Math.round(minDim * 0.088)));
    const margin = Math.max(14, Math.round(minDim * 0.036));
    const gap = Math.max(7, Math.round(iconSize * 0.19));
    const brandFontSize = Math.max(15, Math.min(34, Math.round(iconSize * 0.43)));
    const handleFontSize = Math.max(12, Math.min(25, Math.round(iconSize * 0.30)));
    const textTopPad = Math.max(1, Math.round((iconSize - (brandFontSize + handleFontSize + 4)) / 2));
    const handleOffsetY = textTopPad + brandFontSize + 4;
    const estimatedTextW = Math.round(
      Math.max(
        6 * brandFontSize * 0.68,
        displayHandle.length * handleFontSize * 0.58
      )
    );
    const maxBadgeW = Math.max(iconSize + 40, vw - margin * 2);
    const badgeW = Math.min(maxBadgeW, iconSize + gap + estimatedTextW);

    const iconPath = await ensureRoundedWatermarkIcon(iconSize);
    if (!iconPath) return null;

    const hasBoldFont = fs.existsSync(WATERMARK_FONT_BOLD);
    const hasRegFont = fs.existsSync(WATERMARK_FONT_REGULAR);
    const boldFontOpt = hasBoldFont ? `fontfile=${escapeFfmpegPath(WATERMARK_FONT_BOLD)}:` : '';
    const regFontOpt = hasRegFont
      ? `fontfile=${escapeFfmpegPath(WATERMARK_FONT_REGULAR)}:`
      : boldFontOpt;

    const uid = crypto.randomUUID().replace(/-/g, '').slice(0, 12);
    const handleFilePath = path.resolve(WATERMARK_DIR, `handle-${uid}.txt`);
    const brandFilePath = path.resolve(WATERMARK_DIR, `brand-${uid}.txt`);
    const tmpOutPath = path.resolve(WATERMARK_DIR, `${cacheKey}.${uid}.tmp.mp4`);

    try {
      fs.writeFileSync(handleFilePath, displayHandle, 'utf8');
      fs.writeFileSync(brandFilePath, 'NEXORA', 'utf8');

      // Classic TikTok-style alternating corner watermark every 3 seconds:
      // 0-3s, 6-9s, ... -> top-left | 3-6s, 9-12s, ... -> bottom-right
      const xBase = `if(lt(mod(t\\,6)\\,3)\\,${margin}\\,W-${badgeW}-${margin})`;
      const yBase = `if(lt(mod(t\\,6)\\,3)\\,${margin}\\,H-${iconSize}-${margin})`;
      const xText = `if(lt(mod(t\\,6)\\,3)\\,${margin + iconSize + gap}\\,W-${badgeW}-${margin}+${iconSize + gap})`;
      const yBrand = `if(lt(mod(t\\,6)\\,3)\\,${margin + textTopPad}\\,H-${iconSize}-${margin}+${textTopPad})`;
      const yHandle = `if(lt(mod(t\\,6)\\,3)\\,${margin + handleOffsetY}\\,H-${iconSize}-${margin}+${handleOffsetY})`;

      const filterComplex = [
        `[0:v][1:v]overlay=x='${xBase}':y='${yBase}':format=auto[v1]`,
        `[v1]drawtext=${boldFontOpt}textfile=${escapeFfmpegPath(brandFilePath)}:expansion=none:` +
          `fontcolor=white@0.95:fontsize=${brandFontSize}:shadowcolor=black@0.8:shadowx=2:shadowy=2:` +
          `x='${xText}':y='${yBrand}'[v2]`,
        `[v2]drawtext=${regFontOpt}textfile=${escapeFfmpegPath(handleFilePath)}:expansion=none:` +
          `fontcolor=white@0.92:fontsize=${handleFontSize}:shadowcolor=black@0.8:shadowx=1:shadowy=1:` +
          `x='${xText}':y='${yHandle}'[vout]`,
      ].join(';');

      const baseVideoArgs = [
        '-y',
        '-i', inputPath,
        '-i', iconPath,
        '-filter_complex', filterComplex,
        '-map', '[vout]',
        '-map', '0:a?',
        '-c:v', 'libx264',
        '-preset', 'veryfast',
        '-crf', '23',
        '-pix_fmt', 'yuv420p',
        '-movflags', '+faststart',
      ];

      // Attempt fast stream-copy audio first, then fallback to AAC re-encode (e.g. WebM Opus -> MP4)
      let ok = await runFfmpeg([...baseVideoArgs, '-c:a', 'copy', tmpOutPath], 120_000);
      if (!ok || !fs.existsSync(tmpOutPath) || fs.statSync(tmpOutPath).size < 1024) {
        try {
          if (fs.existsSync(tmpOutPath)) fs.unlinkSync(tmpOutPath);
        } catch {}
        ok = await runFfmpeg(
          [...baseVideoArgs, '-c:a', 'aac', '-b:a', '128k', tmpOutPath],
          120_000
        );
      }

      if (!ok || !fs.existsSync(tmpOutPath) || fs.statSync(tmpOutPath).size < 1024) {
        try {
          if (fs.existsSync(tmpOutPath)) fs.unlinkSync(tmpOutPath);
        } catch {}
        return null;
      }

      fs.renameSync(tmpOutPath, outputPath);
      return outputPath;
    } catch {
      try {
        if (fs.existsSync(tmpOutPath)) fs.unlinkSync(tmpOutPath);
      } catch {}
      return null;
    } finally {
      try {
        if (fs.existsSync(handleFilePath)) fs.unlinkSync(handleFilePath);
      } catch {}
      try {
        if (fs.existsSync(brandFilePath)) fs.unlinkSync(brandFilePath);
      } catch {}
    }
  })();

  watermarkInFlight.set(cacheKey, job);
  try {
    return await job;
  } finally {
    watermarkInFlight.delete(cacheKey);
  }
}

async function generateWatermarkedImage(
  inputPath: string,
  authorHandle: string,
  cacheKey: string,
  outExt: 'jpg' | 'png' | 'webp'
): Promise<string | null> {
  try {
    fs.mkdirSync(WATERMARK_DIR, { recursive: true });
  } catch {
    return null;
  }
  const outputPath = path.resolve(WATERMARK_DIR, `${cacheKey}.${outExt}`);
  if (fs.existsSync(outputPath)) {
    try {
      if (fs.statSync(outputPath).size > 512) return outputPath;
    } catch {}
  }
  const cleanHandleRaw = String(authorHandle || '@nexora')
    .replace(/[\r\n\t]+/g, ' ')
    .trim()
    .slice(0, 32);
  const displayHandle = cleanHandleRaw
    ? cleanHandleRaw.startsWith('@')
      ? cleanHandleRaw
      : `@${cleanHandleRaw}`
    : '@nexora';

  const meta = await probeVideoMeta(inputPath);
  const iw = meta?.width && meta.width > 0 ? meta.width : 1080;
  const ih = meta?.height && meta.height > 0 ? meta.height : 1080;
  const minDim = Math.min(iw, ih);
  const iconSize = Math.max(36, Math.min(78, Math.round(minDim * 0.08)));
  const margin = Math.max(14, Math.round(minDim * 0.036));
  const gap = Math.max(7, Math.round(iconSize * 0.19));
  const brandFontSize = Math.max(15, Math.min(34, Math.round(iconSize * 0.43)));
  const handleFontSize = Math.max(12, Math.min(25, Math.round(iconSize * 0.30)));
  const textTopPad = Math.max(1, Math.round((iconSize - (brandFontSize + handleFontSize + 4)) / 2));
  const handleOffsetY = textTopPad + brandFontSize + 4;
  const estimatedTextW = Math.round(
    Math.max(
      6 * brandFontSize * 0.68,
      displayHandle.length * handleFontSize * 0.58
    )
  );
  const badgeW = Math.min(Math.max(iconSize + 40, iw - margin * 2), iconSize + gap + estimatedTextW);

  const iconPath = await ensureRoundedWatermarkIcon(iconSize);
  if (!iconPath) return null;

  const hasBoldFont = fs.existsSync(WATERMARK_FONT_BOLD);
  const hasRegFont = fs.existsSync(WATERMARK_FONT_REGULAR);
  const boldFontOpt = hasBoldFont ? `fontfile=${escapeFfmpegPath(WATERMARK_FONT_BOLD)}:` : '';
  const regFontOpt = hasRegFont ? `fontfile=${escapeFfmpegPath(WATERMARK_FONT_REGULAR)}:` : boldFontOpt;

  const uid = crypto.randomUUID().replace(/-/g, '').slice(0, 12);
  const handleFilePath = path.resolve(WATERMARK_DIR, `ihandle-${uid}.txt`);
  const brandFilePath = path.resolve(WATERMARK_DIR, `ibrand-${uid}.txt`);
  const tmpOutPath = path.resolve(WATERMARK_DIR, `${cacheKey}.${uid}.tmp.${outExt}`);

  try {
    fs.writeFileSync(handleFilePath, displayHandle, 'utf8');
    fs.writeFileSync(brandFilePath, 'NEXORA', 'utf8');

    const xBase = `W-${badgeW}-${margin}`;
    const yBase = `H-${iconSize}-${margin}`;
    const xText = `W-${badgeW}-${margin}+${iconSize + gap}`;
    const yBrand = `H-${iconSize}-${margin}+${textTopPad}`;
    const yHandle = `H-${iconSize}-${margin}+${handleOffsetY}`;

    const filterComplex = [
      `[0:v][1:v]overlay=x='${xBase}':y='${yBase}':format=auto[v1]`,
      `[v1]drawtext=${boldFontOpt}textfile=${escapeFfmpegPath(brandFilePath)}:expansion=none:` +
        `fontcolor=white@0.95:fontsize=${brandFontSize}:shadowcolor=black@0.8:shadowx=2:shadowy=2:` +
        `x='${xText}':y='${yBrand}'[v2]`,
      `[v2]drawtext=${regFontOpt}textfile=${escapeFfmpegPath(handleFilePath)}:expansion=none:` +
        `fontcolor=white@0.92:fontsize=${handleFontSize}:shadowcolor=black@0.8:shadowx=1:shadowy=1:` +
        `x='${xText}':y='${yHandle}'[vout]`,
    ].join(';');

    const ok = await runFfmpeg(
      ['-y', '-i', inputPath, '-i', iconPath, '-filter_complex', filterComplex, '-map', '[vout]', '-frames:v', '1', tmpOutPath],
      30_000
    );
    if (!ok || !fs.existsSync(tmpOutPath) || fs.statSync(tmpOutPath).size < 512) {
      try {
        if (fs.existsSync(tmpOutPath)) fs.unlinkSync(tmpOutPath);
      } catch {}
      return null;
    }
    fs.renameSync(tmpOutPath, outputPath);
    return outputPath;
  } catch {
    try {
      if (fs.existsSync(tmpOutPath)) fs.unlinkSync(tmpOutPath);
    } catch {}
    return null;
  } finally {
    try {
      if (fs.existsSync(handleFilePath)) fs.unlinkSync(handleFilePath);
    } catch {}
    try {
      if (fs.existsSync(brandFilePath)) fs.unlinkSync(brandFilePath);
    } catch {}
  }
}

function runFfmpeg(args: string[], timeoutMs = 120_000): Promise<boolean> {
  return new Promise((resolve) => {
    execFile('ffmpeg', args, { timeout: timeoutMs }, (err) => {
      resolve(!err);
    });
  });
}

function probeVideoMeta(filePath: string): Promise<{ durationSec: number; width: number; height: number } | null> {
  return new Promise((resolve) => {
    execFile(
      'ffprobe',
      [
        '-v', 'error',
        '-select_streams', 'v:0',
        '-show_streams',
        '-show_format',
        '-of', 'json',
        filePath,
      ],
      { timeout: 10_000 },
      (err, stdout) => {
        if (err || !stdout) {
          resolve(null);
          return;
        }
        try {
          const parsed = JSON.parse(stdout) as {
            streams?: Array<{
              width?: number;
              height?: number;
              tags?: { rotate?: string | number };
              side_data_list?: Array<{ rotation?: string | number }>;
            }>;
            format?: { duration?: string };
          };
          const stream = parsed.streams?.[0];
          const dur = Number(parsed.format?.duration);
          let w = Number(stream?.width) || 0;
          let h = Number(stream?.height) || 0;
          const rawRotate =
            stream?.tags?.rotate ??
            stream?.side_data_list?.find((sd) => sd.rotation !== undefined)?.rotation;
          const rotateDeg = rawRotate !== undefined ? Math.abs(Math.round(Number(rawRotate))) % 360 : 0;
          if ((rotateDeg === 90 || rotateDeg === 270) && w > 0 && h > 0) {
            const tmp = w;
            w = h;
            h = tmp;
          }
          resolve({
            durationSec: Number.isFinite(dur) && dur > 0 ? Math.round(dur) : 0,
            width: w,
            height: h,
          });
        } catch {
          resolve(null);
        }
      }
    );
  });
}

async function generateThumbnailInBucket(originalVideoPath: string): Promise<string | undefined> {
  const thumbFilename = `${crypto.randomUUID()}.jpg`;
  const thumbPath = path.resolve(THUMBNAILS_BUCKET_DIR, thumbFilename);
  const tmpPath = `${thumbPath}.tmp.jpg`;
  const ok = await runFfmpeg(
    [
      '-y', '-ss', '0.25', '-i', originalVideoPath,
      '-vframes', '1', '-vf', "scale='min(720,iw)':-2", '-q:v', '4',
      tmpPath,
    ],
    15_000
  );
  if (ok && fs.existsSync(tmpPath) && fs.statSync(tmpPath).size > 0) {
    fs.renameSync(tmpPath, thumbPath);
    return `/api/media/thumbnails/${thumbFilename}`;
  }
  if (fs.existsSync(tmpPath)) {
    try { fs.unlinkSync(tmpPath); } catch {}
  }
  // Fallback at frame 0 for ultra-short videos
  const okFallback = await runFfmpeg(
    [
      '-y', '-ss', '0', '-i', originalVideoPath,
      '-vframes', '1', '-vf', "scale='min(720,iw)':-2", '-q:v', '4',
      tmpPath,
    ],
    15_000
  );
  if (okFallback && fs.existsSync(tmpPath) && fs.statSync(tmpPath).size > 0) {
    fs.renameSync(tmpPath, thumbPath);
    return `/api/media/thumbnails/${thumbFilename}`;
  }
  if (fs.existsSync(tmpPath)) {
    try { fs.unlinkSync(tmpPath); } catch {}
  }
  return undefined;
}

function getBucketDir(bucket?: string): string {
  if (bucket === 'videos') return VIDEOS_BUCKET_DIR;
  if (bucket === 'thumbnails') return THUMBNAILS_BUCKET_DIR;
  if (bucket === 'avatars') return AVATARS_BUCKET_DIR;
  if (bucket === 'sounds') return SOUNDS_BUCKET_DIR;
  return UPLOADS_DIR;
}

type MediaQualityTier = '144p' | '240p' | '360p' | '480p' | '720p' | '1080p';

const QUALITY_TIERS: readonly MediaQualityTier[] = ['144p', '240p', '360p', '480p', '720p', '1080p'];

const VIDEO_TIER_PROFILES: Record<
  MediaQualityTier,
  { maxDim: number; fps: number; crf: string; maxrate: string; bufsize: string; audioBitrate: string; audioChannels: string; burstBytes: number; profile: string }
> = {
  '144p': { maxDim: 144, fps: 20, crf: '34', maxrate: '90k', bufsize: '180k', audioBitrate: '24k', audioChannels: '1', burstBytes: 64 * 1024, profile: 'baseline' },
  '240p': { maxDim: 240, fps: 24, crf: '32', maxrate: '160k', bufsize: '320k', audioBitrate: '32k', audioChannels: '1', burstBytes: 96 * 1024, profile: 'baseline' },
  '360p': { maxDim: 360, fps: 24, crf: '30', maxrate: '280k', bufsize: '560k', audioBitrate: '48k', audioChannels: '1', burstBytes: 160 * 1024, profile: 'baseline' },
  '480p': { maxDim: 480, fps: 24, crf: '27', maxrate: '520k', bufsize: '1040k', audioBitrate: '64k', audioChannels: '2', burstBytes: 320 * 1024, profile: 'main' },
  '720p': { maxDim: 720, fps: 30, crf: '24', maxrate: '1100k', bufsize: '2200k', audioBitrate: '96k', audioChannels: '2', burstBytes: 640 * 1024, profile: 'main' },
  '1080p': { maxDim: 1080, fps: 30, crf: '23', maxrate: '2200k', bufsize: '4400k', audioBitrate: '128k', audioChannels: '2', burstBytes: 1280 * 1024, profile: 'high' },
};

const IMAGE_TIER_PROFILES: Record<MediaQualityTier, { maxDim: number; webpQ: string; jpegQ: string }> = {
  '144p': { maxDim: 160, webpQ: '55', jpegQ: '10' },
  '240p': { maxDim: 240, webpQ: '60', jpegQ: '9' },
  '360p': { maxDim: 360, webpQ: '66', jpegQ: '8' },
  '480p': { maxDim: 480, webpQ: '70', jpegQ: '7' },
  '720p': { maxDim: 720, webpQ: '76', jpegQ: '6' },
  '1080p': { maxDim: 1080, webpQ: '80', jpegQ: '5' },
};

function normalizeMediaQualityTier(raw: string, saveDataHeader: boolean): MediaQualityTier {
  const clean = raw.trim().toLowerCase();
  if (clean === '144p' || clean === '240p' || clean === '360p' || clean === '480p' || clean === '720p' || clean === '1080p') {
    if (saveDataHeader && (clean === '1080p' || clean === '720p')) return '360p';
    return clean;
  }
  if (clean === 'low') return '240p';
  if (clean === 'medium') return saveDataHeader ? '240p' : '480p';
  if (clean === 'high') return saveDataHeader ? '360p' : '720p';
  return saveDataHeader ? '240p' : '720p';
}

function getSafeCdnBaseUrl(): string {
  const raw = (process.env.MEDIA_CDN_BASE_URL || '').trim();
  if (!raw) return '';
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return '';
    return raw.replace(/\/+$/, '');
  } catch {
    return '';
  }
}

function getMediaVariantPaths(filename: string, bucket?: string) {
  const dir = getBucketDir(bucket);
  const dotIdx = filename.lastIndexOf('.');
  const base = dotIdx > 0 ? filename.slice(0, dotIdx) : filename;
  const videoTiers: Record<MediaQualityTier, string> = {
    '144p': path.resolve(dir, `${base}_144p.mp4`),
    '240p': path.resolve(dir, `${base}_240p.mp4`),
    '360p': path.resolve(dir, `${base}_360p.mp4`),
    '480p': path.resolve(dir, `${base}_480p.mp4`),
    '720p': path.resolve(dir, `${base}_720p.mp4`),
    '1080p': path.resolve(dir, `${base}_1080p.mp4`),
  };
  const imageWebpTiers: Record<MediaQualityTier, string> = {
    '144p': path.resolve(dir, `${base}_144p.webp`),
    '240p': path.resolve(dir, `${base}_240p.webp`),
    '360p': path.resolve(dir, `${base}_360p.webp`),
    '480p': path.resolve(dir, `${base}_480p.webp`),
    '720p': path.resolve(dir, `${base}_720p.webp`),
    '1080p': path.resolve(dir, `${base}_1080p.webp`),
  };
  return {
    base,
    videoTiers,
    imageWebpTiers,
    lowVideo: path.resolve(dir, `${base}_low.mp4`),
    medVideo: path.resolve(dir, `${base}_med.mp4`),
    poster: path.resolve(dir, `${base}_poster.jpg`),
    posterWebp: path.resolve(dir, `${base}_poster.webp`),
    lowImage: path.resolve(dir, `${base}_low.jpg`),
    medImage: path.resolve(dir, `${base}_med.jpg`),
  };
}

async function compressLargeVideoIfNeeded(originalPath: string, filename: string, bucket?: string): Promise<void> {
  try {
    const stat = fs.statSync(originalPath);
    // Automatically compress videos > 4 MB to fast, mobile-friendly max 720x1280 without cropping
    if (stat.size <= 4 * 1024 * 1024) return;
    const dir = getBucketDir(bucket);
    const tmpCompressed = path.resolve(dir, `${filename}.opt.mp4`);
    const ok = await runFfmpeg(
      [
        '-y', '-i', originalPath,
        '-map', '0:v:0', '-map', '0:a:0?',
        '-vf', "scale='min(720,iw)':'min(1280,ih)':force_original_aspect_ratio=decrease,scale=trunc(iw/2)*2:trunc(ih/2)*2",
        '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '24',
        '-maxrate', '1600k', '-bufsize', '3200k',
        '-pix_fmt', 'yuv420p', '-movflags', '+faststart',
        '-c:a', 'aac', '-b:a', '96k',
        tmpCompressed,
      ],
      180_000
    );
    if (ok && fs.existsSync(tmpCompressed)) {
      const optStat = fs.statSync(tmpCompressed);
      if (optStat.size > 0 && optStat.size < stat.size) {
        fs.renameSync(tmpCompressed, originalPath);
      } else {
        fs.unlinkSync(tmpCompressed);
      }
    } else if (fs.existsSync(tmpCompressed)) {
      fs.unlinkSync(tmpCompressed);
    }
  } catch {
    // Non-fatal: keep original playable file
  }
}

function extractHashtags(...sources: Array<string | undefined>): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const src of sources) {
    if (!src) continue;
    const matches = src.match(/#[\p{L}\p{N}_]{2,40}/gu);
    if (!matches) continue;
    for (const raw of matches) {
      const tag = raw.toLowerCase();
      if (!seen.has(tag)) {
        seen.add(tag);
        out.push(raw.slice(0, 41));
        if (out.length >= 12) return out;
      }
    }
  }
  return out;
}

function computeFeedEngagementScore(v: VideoPost, nowMs: number): number {
  const baseEngagement =
    (v.likesCount || 0) * 3 +
    (v.commentsCount || 0) * 4 +
    (v.sharesCount || 0) * 5 +
    (v.bookmarksCount || 0) * 4 +
    (v.viewsCount || 0) * 1;
  const ageHours = v.createdAt ? Math.max(0, (nowMs - v.createdAt) / 3_600_000) : 72;
  // Strong freshness boost so new daily videos appear prominently for everyone immediately
  const freshnessBoost =
    ageHours <= 6 ? 120 : ageHours <= 24 ? 60 : ageHours <= 72 ? 25 : 0;
  return baseEngagement + freshnessBoost;
}

function computePersonalizedFeedScore(
  v: VideoPost,
  actorKey: string,
  nowMs: number,
  affinity: {
    followed: Set<string>;
    friends: Set<string>;
    preferredTags: Map<string, number>;
    preferredCats: Map<string, number>;
    likedAuthors: Map<string, number>;
  }
): number {
  let score = computeFeedEngagementScore(v, nowMs);
  const authorLower = v.authorHandle.toLowerCase();
  if (affinity.friends.has(authorLower)) score += 90;
  else if (affinity.followed.has(authorLower)) score += 55;
  score += Math.min(80, (affinity.likedAuthors.get(authorLower) || 0) * 20);
  const tags = Array.isArray(v.hashtags) ? v.hashtags : extractHashtags(v.description);
  for (const tag of tags) {
    const key = tag.toLowerCase();
    score += Math.min(45, (affinity.preferredTags.get(key) || 0) * 15);
  }
  for (const cat of v.categories || []) {
    score += Math.min(35, (affinity.preferredCats.get(cat) || 0) * 10);
  }
  // Gently de-prioritize videos already liked/viewed by this actor so fresh videos rise
  const viewedList = cachedInteractions.viewedBy?.[v.id] || [];
  if (viewedList.includes(actorKey)) score -= 35;
  return score;
}

function buildActorAffinity(actorKey: string) {
  const followed = new Set(
    (cachedInteractions.userFollows?.[actorKey] || []).map((h) => h.toLowerCase())
  );
  const friends = new Set(
    (cachedInteractions.userFriends?.[actorKey] || []).map((h) => h.toLowerCase())
  );
  const preferredTags = new Map<string, number>();
  const preferredCats = new Map<string, number>();
  const likedAuthors = new Map<string, number>();
  for (const vid of cachedFeed) {
    const liked = (cachedInteractions.likedBy[vid.id] || []).includes(actorKey);
    const saved = (cachedInteractions.bookmarkedBy[vid.id] || []).includes(actorKey);
    if (!liked && !saved) continue;
    const weight = liked && saved ? 2 : 1;
    const aKey = vid.authorHandle.toLowerCase();
    likedAuthors.set(aKey, (likedAuthors.get(aKey) || 0) + weight);
    const tags = Array.isArray(vid.hashtags) ? vid.hashtags : extractHashtags(vid.description);
    for (const tag of tags) {
      const k = tag.toLowerCase();
      preferredTags.set(k, (preferredTags.get(k) || 0) + weight);
    }
    for (const cat of vid.categories || []) {
      preferredCats.set(cat, (preferredCats.get(cat) || 0) + weight);
    }
  }
  return { followed, friends, preferredTags, preferredCats, likedAuthors };
}

function loadNotificationsFromDisk(): AppNotification[] {
  try {
    if (!fs.existsSync(NOTIFICATIONS_FILE_PATH)) return [];
    const parsed = JSON.parse(fs.readFileSync(NOTIFICATIONS_FILE_PATH, 'utf-8'));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

let cachedNotifications: AppNotification[] = loadNotificationsFromDisk();

function saveNotificationsToDisk(next: AppNotification[]): void {
  const trimmed = next.slice(0, 400);
  cachedNotifications = trimmed;
  try {
    const tmp = `${NOTIFICATIONS_FILE_PATH}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(trimmed), 'utf-8');
    fs.renameSync(tmp, NOTIFICATIONS_FILE_PATH);
  } catch {
    // Best-effort
  }
}

async function encodeVideoTier(originalPath: string, outPath: string, tier: MediaQualityTier): Promise<boolean> {
  if (fs.existsSync(outPath)) return true;
  const spec = VIDEO_TIER_PROFILES[tier];
  const tmpPath = `${outPath}.tmp.mp4`;
  // Scale keeping vertical/horizontal orientation intact (min dimension limited, never upscaling)
  const scaleExpr = `scale='if(gte(iw,ih),-2,min(${spec.maxDim},iw))':'if(gte(iw,ih),min(${spec.maxDim},ih),-2)'`;
  const args = [
    '-y', '-i', originalPath,
    '-map', '0:v:0', '-map', '0:a:0?',
    '-vf', scaleExpr,
    '-c:v', 'libx264', '-preset', 'veryfast',
    '-profile:v', spec.profile,
    ...(spec.profile === 'baseline' ? ['-level', '3.0'] : []),
    '-crf', spec.crf, '-maxrate', spec.maxrate, '-bufsize', spec.bufsize,
    '-r', String(spec.fps),
    '-g', String(spec.fps * 2), '-keyint_min', String(spec.fps), '-sc_threshold', '0',
    '-pix_fmt', 'yuv420p', '-movflags', '+faststart',
    '-c:a', 'aac', '-b:a', spec.audioBitrate, '-ac', spec.audioChannels,
    tmpPath,
  ];
  const ok = await runFfmpeg(args, 150_000);
  if (ok && fs.existsSync(tmpPath) && fs.statSync(tmpPath).size > 0) {
    fs.renameSync(tmpPath, outPath);
    return true;
  }
  if (fs.existsSync(tmpPath)) {
    try { fs.unlinkSync(tmpPath); } catch {}
  }
  return false;
}

async function transcodeVideoVariants(
  originalPath: string,
  filename: string,
  bucket?: string,
  priorityTier?: MediaQualityTier
): Promise<void> {
  const variants = getMediaVariantPaths(filename, bucket);
  const lockKey = `video:${bucket || 'root'}:${variants.base}:${priorityTier || 'all'}`;
  if (transcodingInFlight.has(lockKey) || !fs.existsSync(originalPath)) return;
  transcodingInFlight.add(lockKey);
  try {
    await compressLargeVideoIfNeeded(originalPath, filename, bucket);
    // 1. Lightweight faststart poster thumbnails (JPEG + ultra-compact WebP)
    if (!fs.existsSync(variants.poster)) {
      const tmpPoster = `${variants.poster}.tmp.jpg`;
      const ok = await runFfmpeg([
        '-y', '-ss', '0.1', '-i', originalPath,
        '-vframes', '1', '-vf', "scale='min(480,iw)':-2", '-q:v', '6',
        tmpPoster,
      ]);
      if (ok && fs.existsSync(tmpPoster)) fs.renameSync(tmpPoster, variants.poster);
      else if (fs.existsSync(tmpPoster)) fs.unlinkSync(tmpPoster);
    }
    if (!fs.existsSync(variants.posterWebp)) {
      const tmpPosterWebp = `${variants.posterWebp}.tmp.webp`;
      const ok = await runFfmpeg([
        '-y', '-ss', '0.1', '-i', originalPath,
        '-vframes', '1', '-vf', "scale='min(480,iw)':-2", '-c:v', 'libwebp', '-q:v', '62',
        tmpPosterWebp,
      ]);
      if (ok && fs.existsSync(tmpPosterWebp)) fs.renameSync(tmpPosterWebp, variants.posterWebp);
      else if (fs.existsSync(tmpPosterWebp)) fs.unlinkSync(tmpPosterWebp);
    }

    // If a viewer specifically requested one missing tier, encode ONLY that tier first for instant adaptation
    if (priorityTier) {
      await encodeVideoTier(originalPath, variants.videoTiers[priorityTier], priorityTier);
      return;
    }

    // Probe dimensions to avoid wasteful upscaling
    const meta = await probeVideoMeta(originalPath);
    const shortSide = meta && meta.width > 0 && meta.height > 0 ? Math.min(meta.width, meta.height) : 720;

    // Encode from smallest mobile-saving tiers upward so 2G/3G users benefit immediately
    const order: MediaQualityTier[] = ['240p', '360p', '144p', '480p', '720p', '1080p'];
    for (const tier of order) {
      const targetDim = VIDEO_TIER_PROFILES[tier].maxDim;
      if (tier === '1080p' && shortSide < 900) continue;
      if (tier === '720p' && shortSide < 600) continue;
      if (targetDim > shortSide && tier !== '240p' && tier !== '360p') continue;
      await encodeVideoTier(originalPath, variants.videoTiers[tier], tier);
    }
  } finally {
    transcodingInFlight.delete(lockKey);
  }
}

async function encodeImageWebpTier(originalPath: string, outPath: string, tier: MediaQualityTier): Promise<boolean> {
  if (fs.existsSync(outPath)) return true;
  const spec = IMAGE_TIER_PROFILES[tier];
  const tmpPath = `${outPath}.tmp.webp`;
  const ok = await runFfmpeg([
    '-y', '-i', originalPath,
    '-vf', `scale='min(${spec.maxDim},iw)':-2`,
    '-c:v', 'libwebp', '-q:v', spec.webpQ, '-compression_level', '5',
    tmpPath,
  ], 30_000);
  if (ok && fs.existsSync(tmpPath) && fs.statSync(tmpPath).size > 0) {
    fs.renameSync(tmpPath, outPath);
    return true;
  }
  if (fs.existsSync(tmpPath)) {
    try { fs.unlinkSync(tmpPath); } catch {}
  }
  return false;
}

async function transcodeImageVariants(
  originalPath: string,
  filename: string,
  bucket?: string,
  priorityTier?: MediaQualityTier
): Promise<void> {
  const variants = getMediaVariantPaths(filename, bucket);
  const lockKey = `image:${bucket || 'root'}:${variants.base}:${priorityTier || 'all'}`;
  if (transcodingInFlight.has(lockKey) || !fs.existsSync(originalPath)) return;
  transcodingInFlight.add(lockKey);
  try {
    if (priorityTier) {
      await encodeImageWebpTier(originalPath, variants.imageWebpTiers[priorityTier], priorityTier);
      return;
    }
    const order: MediaQualityTier[] = ['240p', '360p', '480p', '720p', '1080p', '144p'];
    for (const tier of order) {
      await encodeImageWebpTier(originalPath, variants.imageWebpTiers[tier], tier);
    }
    if (!fs.existsSync(variants.lowImage)) {
      const tmpLow = `${variants.lowImage}.tmp.jpg`;
      const ok = await runFfmpeg([
        '-y', '-i', originalPath, '-vf', "scale='min(480,iw)':-2", '-q:v', '8', tmpLow,
      ]);
      if (ok && fs.existsSync(tmpLow)) fs.renameSync(tmpLow, variants.lowImage);
      else if (fs.existsSync(tmpLow)) fs.unlinkSync(tmpLow);
    }
    if (!fs.existsSync(variants.medImage)) {
      const tmpMed = `${variants.medImage}.tmp.jpg`;
      const ok = await runFfmpeg([
        '-y', '-i', originalPath, '-vf', "scale='min(720,iw)':-2", '-q:v', '6', tmpMed,
      ]);
      if (ok && fs.existsSync(tmpMed)) fs.renameSync(tmpMed, variants.medImage);
      else if (fs.existsSync(tmpMed)) fs.unlinkSync(tmpMed);
    }
  } finally {
    transcodingInFlight.delete(lockKey);
  }
}

function formatRelativeTimeShort(ts: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return "à l'instant";
  const min = Math.floor(diffSec / 60);
  if (min < 60) return `${min} min`;
  const hrs = Math.floor(min / 60);
  if (hrs < 24) return `${hrs} h`;
  return new Date(ts).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' });
}

function findAccountDisplay(handleLower: string): { displayName?: string } | null {
  if (handleLower === '@nexora' && cachedUsers.ownerAccount) {
    return { displayName: cachedUsers.ownerAccount.displayName || 'NEXORA' };
  }
  const creator = Object.values(cachedUsers.creators).find(
    (c) => c.handle.toLowerCase() === handleLower
  );
  if (creator) return { displayName: creator.displayName };
  return null;
}

function projectThreadsForUser(selfHandle: string): MessageThread[] {
  const selfLower = selfHandle.toLowerCase();
  return cachedConversations
    .filter((conv) => conv.participants.includes(selfLower))
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .map((conv) => {
      const otherLower =
        conv.participants[0] === selfLower ? conv.participants[1] : conv.participants[0];
      const acct = findAccountDisplay(otherLower);
      const otherDisplay =
        acct?.displayName || conv.participantNames?.[otherLower] || otherLower;
      const lastRead = conv.readAtBy?.[selfLower] || 0;
      const unreadCount = conv.messages.filter(
        (m) => m.senderHandle !== selfLower && m.createdAt > lastRead
      ).length;
      return {
        id: conv.id,
        name: otherDisplay,
        handle: otherLower,
        lastMessage: conv.lastMessage || 'Nouvelle discussion',
        timeAgo: formatRelativeTimeShort(conv.updatedAt),
        unreadCount,
        category: 'message' as const,
        messages: conv.messages.map((m) => ({
          id: m.id,
          sender: m.senderHandle === selfLower ? ('me' as const) : ('them' as const),
          text: m.text,
          time: m.time,
          ...(m.replyToId ? { replyToId: m.replyToId } : {}),
          ...(m.replyToText ? { replyToText: m.replyToText } : {}),
          ...(m.reactions ? { reactions: m.reactions } : {}),
        })),
      };
    });
}

function isTrustedRequestHost(host: string, envUrls: string[]): boolean {
  const cleanHost = host.trim().toLowerCase();
  if (!cleanHost) return false;
  if (/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(cleanHost)) return true;
  for (const envUrl of envUrls) {
    if (envUrl && envUrl !== 'MY_APP_URL' && /^https?:\/\//i.test(envUrl)) {
      try {
        const envHost = new URL(envUrl).host.toLowerCase();
        if (cleanHost === envHost) return true;
        const envBase = envHost.replace(/^ais-(dev|pre)-/, '');
        if (
          envBase !== envHost &&
          envBase.endsWith('.run.app') &&
          (cleanHost === `ais-dev-${envBase}` || cleanHost === `ais-pre-${envBase}`)
        ) {
          return true;
        }
      } catch {
        // Ignore malformed URL
      }
    }
  }
  return (
    /^ais-(dev|pre)-[a-z0-9-]+\.[a-z0-9-]+\.run\.app$/.test(cleanHost) ||
    /^[a-z0-9-]+\.onrender\.com$/.test(cleanHost)
  );
}

function getAppUrl(req: express.Request): string {
  const candidateEnvUrls = [
    process.env['APP_URL']?.trim().replace(/\/+$/, '') || '',
    process.env['RENDER_EXTERNAL_URL']?.trim().replace(/\/+$/, '') || '',
  ].filter(Boolean);
  const rawProto = (req.header('x-forwarded-proto') || req.protocol || 'http').split(',')[0].trim();
  const proto = rawProto === 'https' || rawProto === 'http' ? rawProto : 'https';
  const rawHost = (req.header('x-forwarded-host') || req.header('host') || '').split(',')[0].trim();
  const isLocalHost = /^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(rawHost);

  if (rawHost && !isLocalHost && isTrustedRequestHost(rawHost, candidateEnvUrls)) {
    return `${proto}://${rawHost}`;
  }
  for (const envUrl of candidateEnvUrls) {
    if (envUrl !== 'MY_APP_URL' && /^https?:\/\//i.test(envUrl)) {
      return envUrl;
    }
  }
  if (rawHost && isTrustedRequestHost(rawHost, candidateEnvUrls)) {
    return `${proto}://${rawHost}`;
  }
  return `${proto}://${rawHost || `localhost:${PORT}`}`;
}

function getGoogleOAuthConfig() {
  const clientId = process.env['GOOGLE_CLIENT_ID']?.trim() || '';
  const clientSecret = process.env['GOOGLE_CLIENT_SECRET']?.trim() || '';
  return {
    clientId,
    clientSecret,
    configured: Boolean(clientId && clientSecret),
  };
}

const MAX_OAUTH_STATES = 1000;
const MAX_OAUTH_EXCHANGE_CODES = 500;

interface OAuthStateEntry {
  nonceHash: string;
  codeVerifier: string;
  countryCode: EligibleCountryCode;
  redirectUri: string;
  expiresAt: number;
}

interface OAuthExchangeEntry {
  token: string;
  user: AuthSessionUser;
  expiresAt: number;
}

const oauthGlobalStore = globalThis as typeof globalThis & {
  __nexoraOAuthStates?: Map<string, OAuthStateEntry>;
  __nexoraOAuthExchangeCodes?: Map<string, OAuthExchangeEntry>;
};

const oauthStates = (oauthGlobalStore.__nexoraOAuthStates ??= new Map<string, OAuthStateEntry>());
const oauthExchangeCodes = (oauthGlobalStore.__nexoraOAuthExchangeCodes ??= new Map<
  string,
  OAuthExchangeEntry
>());

function pruneOAuthMaps(): void {
  const now = Date.now();
  for (const [k, v] of oauthStates.entries()) {
    if (v.expiresAt < now) oauthStates.delete(k);
  }
  while (oauthStates.size > MAX_OAUTH_STATES) {
    const oldest = oauthStates.keys().next().value;
    if (!oldest) break;
    oauthStates.delete(oldest);
  }
  for (const [k, v] of oauthExchangeCodes.entries()) {
    if (v.expiresAt < now) oauthExchangeCodes.delete(k);
  }
  while (oauthExchangeCodes.size > MAX_OAUTH_EXCHANGE_CODES) {
    const oldest = oauthExchangeCodes.keys().next().value;
    if (!oldest) break;
    oauthExchangeCodes.delete(oldest);
  }
}

function setOAuthNonceCookie(req: express.Request, res: express.Response, nonce: string): void {
  const isHttps =
    req.secure ||
    req.protocol === 'https' ||
    req.header('x-forwarded-proto') === 'https';
  const parts = [
    `oauth_state_nonce=${encodeURIComponent(nonce)}`,
    'Path=/auth/callback',
    'Max-Age=600',
    'HttpOnly',
    isHttps ? 'SameSite=None' : 'SameSite=Lax',
  ];
  if (isHttps) parts.push('Secure');
  res.append('Set-Cookie', parts.join('; '));
}

function clearOAuthNonceCookie(req: express.Request, res: express.Response): void {
  const isHttps =
    req.secure ||
    req.protocol === 'https' ||
    req.header('x-forwarded-proto') === 'https';
  const parts = [
    'oauth_state_nonce=',
    'Path=/auth/callback',
    'Max-Age=0',
    'HttpOnly',
    isHttps ? 'SameSite=None' : 'SameSite=Lax',
  ];
  if (isHttps) parts.push('Secure');
  res.append('Set-Cookie', parts.join('; '));
}

function renderOAuthCallbackHtml(
  ok: boolean,
  errorMessage?: string,
  exchangeCode?: string
): string {
  const payload = JSON.stringify(
    ok
      ? { type: 'OAUTH_AUTH_SUCCESS', exchangeCode }
      : { type: 'OAUTH_AUTH_ERROR', error: errorMessage || 'Connexion Google annulée.' }
  ).replace(/</g, '\\u003c');
  const safeText = ok
    ? 'Connexion Google réussie ! Retour à NEXORA...'
    : (errorMessage || 'Connexion Google impossible.')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
  return `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Connexion Google · NEXORA</title>
  <style>
    body { margin: 0; font-family: system-ui, -apple-system, sans-serif; background: #000; color: #fff; display: flex; min-height: 100vh; align-items: center; justify-content: center; padding: 24px; text-align: center; }
    .card { max-width: 360px; width: 100%; background: #111; border: 1px solid #262626; border-radius: 20px; padding: 24px; }
    h1 { font-size: 18px; margin: 0 0 8px; }
    p { font-size: 13px; color: #a3a3a3; margin: 0; }
  </style>
</head>
<body>
  <div class="card">
    <h1>NEXORA</h1>
    <p>${safeText}</p>
  </div>
  <script>
    (function () {
      var data = ${payload};
      try {
        if (window.opener && !window.opener.closed) {
          window.opener.postMessage(data, window.location.origin);
          window.close();
          return;
        }
      } catch (e) {}
      if (data && data.type === 'OAUTH_AUTH_SUCCESS') {
        setTimeout(function () { window.location.replace('/'); }, 450);
        return;
      }
      setTimeout(function () { window.close(); }, 600);
    })();
  </script>
</body>
</html>`;
}

function resolveLocalMediaPath(url?: string): { bucket?: string; filename: string; fullPath: string } | null {
  if (!url || !url.startsWith('/api/media/')) return null;
  const rel = url.slice('/api/media/'.length).split('?')[0];
  const parts = rel.split('/');
  let bucket: string | undefined;
  let filename = '';
  if (parts.length === 2 && MEDIA_BUCKETS.has(parts[0])) {
    bucket = parts[0];
    filename = parts[1];
  } else if (parts.length === 1) {
    filename = parts[0];
  } else {
    return null;
  }
  if (!/^[a-f0-9-]+\.(mp4|webm|mov|jpg|png|webp|gif)$/.test(filename)) return null;
  const dir = getBucketDir(bucket);
  const fullPath = path.resolve(dir, filename);
  if (!fullPath.startsWith(UPLOADS_DIR + path.sep)) return null;
  return { bucket, filename, fullPath };
}

function removeUploadedMediaFile(url?: string): void {
  const target = resolveLocalMediaPath(url);
  if (!target) return;
  const { bucket, filename, fullPath: resolved } = target;
  const variants = getMediaVariantPaths(filename, bucket);
  const candidates = [
    resolved,
    variants.lowVideo,
    variants.medVideo,
    variants.poster,
    variants.posterWebp,
    variants.lowImage,
    variants.medImage,
    ...Object.values(variants.videoTiers),
    ...Object.values(variants.imageWebpTiers),
  ];
  for (const file of candidates) {
    try {
      if (file.startsWith(UPLOADS_DIR + path.sep) && fs.existsSync(file)) {
        fs.unlinkSync(file);
      }
    } catch {
      // Ignore file cleanup errors
    }
  }
}

function buildDefaultCreatorLedger(
  rawHandle: string,
  creatorName?: string,
  countryCode: EligibleCountryCode = 'CI'
): CreatorEarningsState {
  const key = normalizeCreatorHandle(rawHandle);
  return {
    creatorHandle: key,
    creatorName: creatorName || key,
    countryCode,
    balanceUsd: 0,
    videoRewardsUsd: 0,
    giftsReceivedUsd: 0,
    history: [],
  };
}

function getCreatorLedgerReadOnly(
  rawHandle: string,
  creatorName?: string,
  countryCode: EligibleCountryCode = 'CI'
): CreatorEarningsState {
  const key = normalizeCreatorHandle(rawHandle);
  if (cachedCreatorLedgers[key]) {
    return cachedCreatorLedgers[key];
  }
  return buildDefaultCreatorLedger(key, creatorName, countryCode);
}

function maskAccountString(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length >= 4) {
    return `**** ${digits.slice(-4)}`;
  }
  const trimmed = raw.trim();
  if (trimmed.length > 4) {
    return `**** ${trimmed.slice(-4)}`;
  }
  return '****';
}

function formatNowFr(): string {
  const now = new Date();
  const datePart = now.toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
  const timePart = now.toLocaleTimeString('fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
  });
  return `${datePart} · ${timePart}`;
}

function formatTimeShort(): string {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(
    now.getMinutes()
  ).padStart(2, '0')}`;
}

function getConfiguredProviders() {
  const hasCinetPay = Boolean(
    process.env.CINETPAY_API_KEY?.trim() && process.env.CINETPAY_SITE_ID?.trim()
  );
  const hasPaystack = Boolean(process.env.PAYSTACK_SECRET_KEY?.trim());
  const hasStripe = Boolean(process.env.STRIPE_SECRET_KEY?.trim());
  return {
    cinetpay: hasCinetPay,
    paystack: hasPaystack,
    stripe: hasStripe,
    hasAnyLiveGateway: hasCinetPay || hasPaystack || hasStripe,
    payoutsConfigured: false,
  };
}

// Live Rooms Registry (server-authoritative real-time state)
const liveRooms = new Map<string, LiveRoomInternal>();

function serializePoll(poll?: LivePollInternal): LivePollState | undefined {
  if (!poll) return undefined;
  return {
    id: poll.id,
    question: poll.question,
    options: poll.options.map((o) => ({ id: o.id, label: o.label, votes: o.votes })),
    totalVotes: poll.totalVotes,
    closed: poll.closed,
    createdAt: poll.createdAt,
  };
}

function getRoomLeaderboard(room: LiveRoomInternal): LiveLeaderboardEntry[] {
  return Array.from(room.gameScores.values())
    .sort((a, b) => b.score - a.score)
    .slice(0, 6);
}

function serializeGame(room: LiveRoomInternal): LiveMiniGameState | undefined {
  const g = room.activeGame;
  if (!g) return undefined;
  return {
    id: g.id,
    kind: g.kind,
    title: g.title,
    category: g.category,
    question: g.question,
    options: g.options,
    correctIndex: g.status === 'ended' ? g.correctIndex : undefined,
    targetTaps: g.targetTaps,
    currentTaps: g.currentTaps,
    endsAt: g.endsAt,
    startedAt: g.startedAt,
    status: g.status,
    totalAnswers: g.answeredBy.size,
    leaderboard: getRoomLeaderboard(room),
  };
}


function getPublicLiveRooms(): LiveRoomSummary[] {
  return Array.from(liveRooms.values()).map((r) => ({
    roomId: r.roomId,
    hostHandle: r.hostHandle,
    hostName: r.hostName,
    hostAvatar: r.hostAvatar,
    hostVerified: r.hostVerified,
    title: r.title,
    countryCode: r.countryCode,
    liveMode: r.liveMode,
    gameCategory: r.gameCategory,
    goal: r.goal,
    hasActiveGame: Boolean(r.activeGame && r.activeGame.status === 'active'),
    hasActivePoll: Boolean(r.poll && !r.poll.closed),
    viewerCount: r.viewers.size,
    likesCount: r.likesCount,
    totalGiftUsd: r.totalGiftUsd,
    startedAt: r.startedAt,
    previewFrame: r.previewFrame,
  }));
}

async function createServer() {
  const app = express();
  app.set('trust proxy', 1);

  // Baseline security headers (keep iframe compatibility for AI Studio preview)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Never cache auth, payment, or ledger API responses (prevents stale sessionUser: null on mobile proxies)
  app.use(['/api/auth', '/api/payments', '/api/owner', '/api/creator', '/api/media/upload'], (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('Pragma', 'no-cache');
    next();
  });

  // Lightweight gzip compression for JSON API payloads (saves 75%+ mobile data on slow 2G/3G networks)
  app.use('/api', (req, res, next) => {
    if (req.path.startsWith('/media/')) return next();
    const acceptEnc = (req.header('accept-encoding') || '').toLowerCase();
    if (!acceptEnc.includes('gzip')) return next();

    const originalJson = res.json.bind(res);
    res.json = ((body: unknown) => {
      if (res.headersSent) return originalJson(body);
      let raw: string | undefined;
      try {
        raw = JSON.stringify(body);
      } catch {
        return originalJson(body);
      }
      if (!raw || raw.length < 1024) {
        return originalJson(body);
      }
      zlib.gzip(Buffer.from(raw, 'utf-8'), { level: 6 }, (err, compressed) => {
        if (err || res.headersSent) {
          return originalJson(body);
        }
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Content-Encoding', 'gzip');
        res.setHeader('Vary', 'Accept-Encoding');
        res.setHeader('Content-Length', String(compressed.length));
        return res.end(compressed);
      });
      return res;
    }) as typeof res.json;

    next();
  });

  // Real-time event broadcast hook assigned when WebSocket server initializes below
  let wsBroadcastAll: (payload: Record<string, unknown>) => void = () => {};

  function pushRealNotification(params: {
    targetHandle: string;
    actor: AuthSessionUser;
    kind: AppNotification['kind'];
    videoId?: string;
    message: string;
  }) {
    const targetLower = params.targetHandle.toLowerCase();
    const actorLower = params.actor.handle.toLowerCase();
    if (!targetLower || targetLower === actorLower) return;
    const enrichedActor = enrichSessionUser(params.actor);
    const notif: AppNotification = {
      id: `notif-${crypto.randomUUID().slice(0, 12)}`,
      targetHandle: params.targetHandle,
      actorHandle: enrichedActor.handle,
      actorName: enrichedActor.displayName,
      actorAvatar: enrichedActor.avatarUrl,
      kind: params.kind,
      videoId: params.videoId,
      message: params.message,
      createdAt: Date.now(),
      read: false,
    };
    saveNotificationsToDisk([notif, ...cachedNotifications]);
    wsBroadcastAll({ type: 'notification:new', targetHandle: targetLower, notification: notif });
  }

  // Disk-streamed binary media upload endpoint (buckets: videos | thumbnails | avatars; up to 250 MB for videos)
  app.post('/api/media/upload', (req, res) => {
    const authUser = getAuthUser(req);
    if (!authUser) {
      return res.status(401).json({
        error: 'Veuillez vous connecter pour importer une vidéo ou photo.',
      });
    }

    const rawCt = (req.header('content-type') || '').split(';')[0].trim().toLowerCase();
    const allowedMime =
      rawCt.startsWith('video/') ||
      rawCt.startsWith('image/') ||
      rawCt === 'application/octet-stream';
    if (!allowedMime) {
      return res.status(400).json({
        error: rawCt
          ? `Format non pris en charge (${rawCt}). Utilisez MP4, WebM, MOV, JPG, PNG ou WebP.`
          : 'Type de fichier manquant ou non pris en charge (MP4, WebM, MOV, JPG, PNG, WebP).',
      });
    }

    const requestedBucketRaw = typeof req.query.bucket === 'string' ? req.query.bucket.trim().toLowerCase() : '';
    const requestedBucket = MEDIA_BUCKETS.has(requestedBucketRaw) ? requestedBucketRaw : '';
    const isLikelyVideo = rawCt.startsWith('video/') || requestedBucket === 'videos';
    const maxBytes = isLikelyVideo ? 250 * 1024 * 1024 : 15 * 1024 * 1024;
    const tmpPath = path.resolve(UPLOADS_DIR, `tmp-${crypto.randomUUID()}.upload`);

    let totalBytes = 0;
    let aborted = false;
    const outStream = fs.createWriteStream(tmpPath);

    const cleanupTmp = () => {
      try {
        if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
      } catch {
        // Ignore cleanup errors
      }
    };

    req.on('data', (chunk: Buffer) => {
      if (aborted) return;
      totalBytes += chunk.length;
      if (totalBytes > maxBytes) {
        aborted = true;
        outStream.destroy();
        cleanupTmp();
        req.pause();
        if (!res.headersSent) {
          res.status(413).json({
            error: isLikelyVideo
              ? 'Fichier vidéo trop volumineux (maximum 250 Mo).'
              : 'Image trop volumineuse (maximum 15 Mo).',
          });
        }
        return;
      }
      if (!outStream.write(chunk)) {
        req.pause();
        outStream.once('drain', () => req.resume());
      }
    });

    req.on('error', () => {
      if (aborted) return;
      aborted = true;
      outStream.destroy();
      cleanupTmp();
      if (!res.headersSent) {
        res.status(400).json({ error: 'Erreur de transfert du fichier.' });
      }
    });

    req.on('end', () => {
      if (aborted) return;
      outStream.end(async () => {
        if (totalBytes === 0) {
          cleanupTmp();
          return res.status(400).json({ error: 'Fichier média vide ou invalide.' });
        }

        // Read magic bytes from first 32 bytes without loading whole file into memory
        let headerBuf = Buffer.alloc(0);
        try {
          const fd = fs.openSync(tmpPath, 'r');
          const buf = Buffer.alloc(32);
          const bytesRead = fs.readSync(fd, buf, 0, 32, 0);
          fs.closeSync(fd);
          headerBuf = buf.subarray(0, bytesRead);
        } catch {
          cleanupTmp();
          return res.status(500).json({ error: 'Impossible de lire le fichier importé.' });
        }

        const detected = detectMimeExtension(headerBuf, req.header('content-type') || '');
        if (!detected) {
          cleanupTmp();
          return res.status(400).json({
            error: 'Format non pris en charge (MP4, WebM, MOV, JPG, PNG, WebP).',
          });
        }

        // Resolve final storage bucket: videos | thumbnails | avatars
        const bucket =
          requestedBucket && (detected.kind === 'video' ? requestedBucket === 'videos' : true)
            ? requestedBucket
            : detected.kind === 'video'
              ? 'videos'
              : 'thumbnails';
        const bucketDir = getBucketDir(bucket);
        const filename = `${crypto.randomUUID()}.${detected.ext}`;
        const targetPath = path.resolve(bucketDir, filename);
        if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
          cleanupTmp();
          return res.status(400).json({ error: 'Chemin invalide.' });
        }

        try {
          fs.renameSync(tmpPath, targetPath);
        } catch {
          try {
            fs.copyFileSync(tmpPath, targetPath);
            cleanupTmp();
          } catch {
            cleanupTmp();
            return res.status(500).json({ error: 'Impossible de sauvegarder le média.' });
          }
        }

        const publicUrl = `/api/media/${bucket}/${filename}`;
        let thumbnailUrl: string | undefined;
        let durationSec = 0;
        let width = 0;
        let height = 0;

        if (detected.kind === 'video') {
          const [meta, generatedThumb] = await Promise.all([
            probeVideoMeta(targetPath),
            generateThumbnailInBucket(targetPath),
          ]);
          if (meta) {
            durationSec = meta.durationSec;
            width = meta.width;
            height = meta.height;
          }
          thumbnailUrl = generatedThumb;
          // Run automatic compression (>10 MB) & adaptive 360p/480p transcoding in background
          void transcodeVideoVariants(targetPath, filename, bucket);
        } else if (detected.kind === 'image' && detected.ext !== 'gif') {
          void transcodeImageVariants(targetPath, filename, bucket);
        }

        return res.json({
          ok: true,
          url: publicUrl,
          bucket,
          thumbnailUrl,
          mediaType: detected.kind,
          durationSec: durationSec || undefined,
          width: width || undefined,
          height: height || undefined,
          size: totalBytes,
        });
      });
    });
  });

  function serveMediaFile(
    req: express.Request,
    res: express.Response,
    filename: string,
    bucket?: string
  ) {
    if (!/^[a-f0-9-]+\.(mp4|webm|mov|jpg|png|webp|gif)$/.test(filename)) {
      return res.status(400).json({ error: 'Nom de fichier invalide.' });
    }
    const dir = getBucketDir(bucket);
    const originalPath = path.resolve(dir, filename);
    if (!originalPath.startsWith(UPLOADS_DIR + path.sep)) {
      return res.status(403).json({ error: 'Accès interdit.' });
    }
    if (!fs.existsSync(originalPath)) {
      return res.status(404).json({ error: 'Média introuvable.' });
    }

    const mediaAccess = checkPrivateMediaAccess(filename, bucket, req);
    if (!mediaAccess.allowed) {
      return res.status(403).json({ error: 'Accès refusé : média personnel protégé.' });
    }

    const ext = filename.split('.').pop() || 'mp4';
    const isVideo = ext === 'mp4' || ext === 'webm' || ext === 'mov';
    const isStaticImg = ext === 'jpg' || ext === 'png' || ext === 'webp';
    const saveDataHeader = (req.header('save-data') || '').toLowerCase() === 'on';
    const acceptsWebp = (req.header('accept') || '').toLowerCase().includes('image/webp');
    const rawQuality = typeof req.query.quality === 'string' ? req.query.quality : '';
    const requestedTier = normalizeMediaQualityTier(rawQuality, saveDataHeader);

    const variants = getMediaVariantPaths(filename, bucket);
    let servePath = originalPath;
    let serveExt = ext;
    let variantTag = 'orig';

    if (req.query.poster === '1' && isVideo) {
      if (acceptsWebp && fs.existsSync(variants.posterWebp)) {
        servePath = variants.posterWebp;
        serveExt = 'webp';
        variantTag = 'poster-webp';
      } else if (fs.existsSync(variants.poster)) {
        servePath = variants.poster;
        serveExt = 'jpg';
        variantTag = 'poster';
      } else {
        void transcodeVideoVariants(originalPath, filename, bucket);
        return res.status(404).end();
      }
    } else if (isVideo && req.query.download !== '1') {
      const exactPath = variants.videoTiers[requestedTier];
      if (fs.existsSync(exactPath)) {
        servePath = exactPath;
        serveExt = 'mp4';
        variantTag = requestedTier;
      } else {
        // Trigger fast priority encode of the requested tier while serving the best closest lighter variant
        void transcodeVideoVariants(originalPath, filename, bucket, requestedTier);
        const tierIdx = QUALITY_TIERS.indexOf(requestedTier);
        const fallbackCandidates: Array<{ path: string; tag: string }> = [];
        // Prefer lower tiers first so slow connections never fall back to a huge original
        for (let i = tierIdx - 1; i >= 0; i--) {
          const t = QUALITY_TIERS[i];
          fallbackCandidates.push({ path: variants.videoTiers[t], tag: t });
        }
        // Backwards compatibility with legacy _low/_med files
        if (tierIdx <= 2) fallbackCandidates.push({ path: variants.lowVideo, tag: '360p' });
        if (tierIdx <= 3) fallbackCandidates.push({ path: variants.medVideo, tag: '480p' });
        // Otherwise accept closest higher transcoded tier before resorting to raw original
        for (let i = tierIdx + 1; i < QUALITY_TIERS.length; i++) {
          const t = QUALITY_TIERS[i];
          fallbackCandidates.push({ path: variants.videoTiers[t], tag: t });
        }
        const hit = fallbackCandidates.find((c) => fs.existsSync(c.path));
        if (hit) {
          servePath = hit.path;
          serveExt = 'mp4';
          variantTag = hit.tag;
        }
      }
    } else if (isStaticImg && req.query.download !== '1') {
      const tierIdx = QUALITY_TIERS.indexOf(requestedTier);
      const exactWebp = variants.imageWebpTiers[requestedTier];
      if (acceptsWebp && fs.existsSync(exactWebp)) {
        servePath = exactWebp;
        serveExt = 'webp';
        variantTag = `${requestedTier}-webp`;
      } else if (acceptsWebp) {
        void transcodeImageVariants(originalPath, filename, bucket, requestedTier);
        const webpFallback = QUALITY_TIERS.slice(0, tierIdx + 2)
          .reverse()
          .map((t) => ({ path: variants.imageWebpTiers[t], tag: `${t}-webp` }))
          .find((c) => fs.existsSync(c.path));
        if (webpFallback) {
          servePath = webpFallback.path;
          serveExt = 'webp';
          variantTag = webpFallback.tag;
        } else if (tierIdx <= 2 && fs.existsSync(variants.lowImage)) {
          servePath = variants.lowImage;
          serveExt = 'jpg';
          variantTag = '480p';
        } else if (tierIdx <= 4 && fs.existsSync(variants.medImage)) {
          servePath = variants.medImage;
          serveExt = 'jpg';
          variantTag = '720p';
        }
      } else {
        if (tierIdx <= 2 && fs.existsSync(variants.lowImage)) {
          servePath = variants.lowImage;
          serveExt = 'jpg';
          variantTag = '480p';
        } else if (tierIdx <= 4 && fs.existsSync(variants.medImage)) {
          servePath = variants.medImage;
          serveExt = 'jpg';
          variantTag = '720p';
        } else {
          void transcodeImageVariants(originalPath, filename, bucket, requestedTier);
        }
      }
    }

    const mimeMap: Record<string, string> = {
      mp4: 'video/mp4',
      webm: 'video/webm',
      mov: 'video/quicktime',
      jpg: 'image/jpeg',
      png: 'image/png',
      webp: 'image/webp',
      gif: 'image/gif',
      mp3: 'audio/mpeg',
      m4a: 'audio/mp4',
      aac: 'audio/aac',
      wav: 'audio/wav',
      ogg: 'audio/ogg',
      opus: 'audio/opus',
    };
    const contentType = mimeMap[serveExt] || 'application/octet-stream';
    let stat: fs.Stats;
    try {
      stat = fs.statSync(servePath);
    } catch {
      return res.status(404).json({ error: 'Média introuvable.' });
    }
    const total = stat.size;
    const etag = `W/"${total}-${Math.floor(stat.mtimeMs)}-${variantTag}"`;
    const cdnBase = getSafeCdnBaseUrl();

    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Content-Type', contentType);
    res.setHeader('ETag', etag);
    res.setHeader('Vary', 'Save-Data, Range, Accept');
    res.setHeader('X-Nexora-Quality', variantTag);
    res.setHeader('X-Nexora-Bytes-Total', String(total));
    if (cdnBase) {
      res.setHeader('X-Nexora-CDN-Ready', '1');
    }
    res.setHeader(
      'Cache-Control',
      mediaAccess.isPrivateMedia
        ? 'private, no-store'
        : 'public, max-age=31536000, immutable'
    );
    if (req.query.download === '1') {
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="nexora-${filename}"`
      );
    }

    const rangeHeader = req.header('range');
    if (!rangeHeader && req.header('if-none-match') === etag) {
      return res.status(304).end();
    }

    const maxBurstBytes = VIDEO_TIER_PROFILES[requestedTier].burstBytes;

    if (rangeHeader) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader);
      if (!match) {
        res.setHeader('Content-Range', `bytes */${total}`);
        return res.status(416).end();
      }
      const start = match[1] ? Number(match[1]) : 0;
      const requestedEnd = match[2] ? Math.min(Number(match[2]), total - 1) : total - 1;
      const end = match[2]
        ? Math.min(requestedEnd, start + maxBurstBytes - 1, total - 1)
        : Math.min(start + maxBurstBytes - 1, total - 1);
      if (start >= total || start > end) {
        res.setHeader('Content-Range', `bytes */${total}`);
        return res.status(416).end();
      }
      res.status(206);
      res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
      res.setHeader('Content-Length', String(end - start + 1));
      const stream = fs.createReadStream(servePath, { start, end });
      stream.on('error', () => {
        if (!res.headersSent) res.status(500).end();
        else res.end();
      });
      stream.pipe(res);
      return;
    }

    res.setHeader('Content-Length', String(total));
    if (req.method === 'HEAD') {
      return res.status(200).end();
    }
    const fullStream = fs.createReadStream(servePath);
    fullStream.on('error', () => {
      if (!res.headersSent) res.status(500).end();
      else res.end();
    });
    fullStream.pipe(res);
  }

  // Aggregate media optimization stats (owner-only; must be registered BEFORE /api/media/:filename)
  app.get('/api/media/stats', (req, res) => {
    const authUser = getAuthUser(req);
    if (!authUser || authUser.role !== 'owner') {
      return res.status(403).json({ error: 'Accès réservé au propriétaire.' });
    }
    let originalBytes = 0;
    let optimizedBytes = 0;
    let originalCount = 0;
    let variantCount = 0;
    const tierBytes: Record<string, number> = {};
    const buckets = [VIDEOS_BUCKET_DIR, THUMBNAILS_BUCKET_DIR, AVATARS_BUCKET_DIR, UPLOADS_DIR];
    const seenFiles = new Set<string>();
    for (const dir of buckets) {
      if (!fs.existsSync(dir)) continue;
      let entries: string[] = [];
      try {
        entries = fs.readdirSync(dir);
      } catch {
        continue;
      }
      for (const name of entries) {
        const full = path.join(dir, name);
        if (seenFiles.has(full)) continue;
        seenFiles.add(full);
        let st: fs.Stats;
        try {
          st = fs.statSync(full);
          if (!st.isFile()) continue;
        } catch {
          continue;
        }
        const m = /_(144p|240p|360p|480p|720p|1080p|low|med|poster)\.(mp4|webp|jpg)$/.exec(name);
        if (m) {
          variantCount += 1;
          optimizedBytes += st.size;
          const key = `${m[1]}.${m[2]}`;
          tierBytes[key] = (tierBytes[key] || 0) + st.size;
        } else if (/\.(mp4|webm|mov|jpg|png|webp|gif)$/.test(name)) {
          originalCount += 1;
          originalBytes += st.size;
        }
      }
    }
    res.setHeader('Cache-Control', 'public, max-age=30');
    return res.json({
      ok: true,
      originalCount,
      variantCount,
      originalBytes,
      optimizedBytes,
      tierBytes,
      transcodingActive: transcodingInFlight.size,
      cdnEnabled: Boolean(getSafeCdnBaseUrl()),
      supportedQualities: QUALITY_TIERS,
    });
  });

  // Bucketed HTTP 206 Range Streaming endpoint (videos | thumbnails | avatars)
  app.get('/api/media/:bucket/:filename', (req, res) => {
    const bucket = req.params.bucket;
    if (!MEDIA_BUCKETS.has(bucket)) {
      return res.status(400).json({ error: 'Bucket média invalide.' });
    }
    return serveMediaFile(req, res, req.params.filename, bucket);
  });

  // Backwards-compatible legacy HTTP 206 Range Streaming endpoint
  app.get('/api/media/:filename', (req, res) => {
    return serveMediaFile(req, res, req.params.filename);
  });

  app.use(express.json({ limit: '15mb' }));

  // Health check (+ CDN & adaptive video capability metadata)
  app.get('/api/health', (_req, res) => {
    const cdnBaseUrl = getSafeCdnBaseUrl();
    res.json({
      ok: true,
      app: 'NEXORA',
      gateways: getConfiguredProviders(),
      liveRoomsCount: liveRooms.size,
      cdnEnabled: Boolean(cdnBaseUrl),
      cdnBaseUrl: cdnBaseUrl || undefined,
      supportedQualities: QUALITY_TIERS,
      webpEnabled: true,
    });
  });

  // Check whether the published public URL is live (200) or unpublished (404)
  app.get('/api/install-target', async (req, res) => {
    const host = (req.get('host') || '').toLowerCase();
    const isDevHost = /^ais-dev-[a-z0-9.-]+\.run\.app$/.test(host);
    if (!isDevHost) {
      return res.json({ published: true, isDevHost: false });
    }
    const publicHost = host.replace(/^ais-dev-/, 'ais-pre-');
    try {
      const probe = await fetch(`https://${publicHost}/`, {
        method: 'HEAD',
        signal: AbortSignal.timeout(2000),
      });
      return res.json({
        published: probe.ok,
        isDevHost: true,
        publicOrigin: `https://${publicHost}`,
      });
    } catch {
      return res.json({
        published: false,
        isDevHost: true,
        publicOrigin: `https://${publicHost}`,
      });
    }
  });

  // Auth status & session restoration (silently renews persistent session cookie & token)
  app.get('/api/auth/status', (req, res) => {
    syncUsersFromDisk();
    const rawUser = getAuthUser(req);
    const sessionUser = rawUser ? enrichSessionUser(rawUser) : null;
    const freshToken = sessionUser ? signSessionToken(sessionUser) : null;
    if (freshToken) {
      setSessionCookie(req, res, freshToken);
    }
    const ownerClaimed =
      Boolean(cachedUsers.ownerAccount) ||
      Boolean(process.env.OWNER_PASSCODE?.trim());
    res.json({
      ownerClaimed,
      authenticated: Boolean(sessionUser),
      sessionUser,
      token: freshToken,
    });
  });

  // Creator registration (always assigns least-privilege role: 'creator')
  app.post('/api/auth/register', (req, res) => {
    syncUsersFromDisk();
    if (!cachedPlatformRules.allowRegistrations) {
      return res.status(403).json({
        error: 'Les nouvelles inscriptions sont temporairement suspendues par l’administration NEXORA.',
      });
    }
    const rawDisplayName =
      typeof req.body?.displayName === 'string' && req.body.displayName.trim()
        ? req.body.displayName.trim().slice(0, 80)
        : '';
    const rawHandle = typeof req.body?.handle === 'string' ? req.body.handle.trim() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const countryCode: EligibleCountryCode = normalizeCountryCode(req.body?.countryCode) || 'CI';
    const authMethod =
      req.body?.authMethod === 'email'
        ? 'email'
        : req.body?.authMethod === 'phone'
          ? 'phone'
          : undefined;
    const email = normalizeEmail(req.body?.email);
    const phone = normalizePhone(req.body?.phone, countryCode);
    const birthCheck = isAtLeast18FromBirthDate(req.body?.birthDate);
    const is18Plus = birthCheck.valid ? birthCheck.isAdult : Boolean(req.body?.is18Plus);
    const allowedOwnerEmail = getAllowedOwnerEmail();

    if (email && safeEqualStrings(email, allowedOwnerEmail)) {
      const envOwnerPasscode = process.env.OWNER_PASSCODE?.trim();
      const ownerAlreadyClaimed =
        Boolean(envOwnerPasscode) ||
        Boolean(
          cachedUsers.ownerAccount &&
            safeEqualStrings(cachedUsers.ownerAccount.email.toLowerCase(), allowedOwnerEmail)
        );
      if (!ownerAlreadyClaimed) {
        if (password.length < 6) {
          return res.status(400).json({
            error:
              'Choisissez un mot de passe d’au moins 6 caractères pour activer votre compte Propriétaire & Créateur.',
          });
        }
        if (!is18Plus) {
          return res.status(400).json({
            error: 'Vous devez avoir au moins 18 ans pour créer un compte sur NEXORA.',
          });
        }
        const { salt, hash } = hashPassword(password);
        const ownerDisplayName =
          rawDisplayName || cachedLedger.config.ownerName || 'NEXORA';
        cachedUsers.ownerAccount = {
          email: allowedOwnerEmail,
          displayName: ownerDisplayName,
          countryCode: countryCode || cachedLedger.config.ownerCountryCode || 'CI',
          isProfessional: true,
          proCategory: 'Propriétaire & Fondateur',
          isVerified: true,
          passwordSalt: salt,
          passwordHash: hash,
          claimedAt: Date.now(),
        };
        saveUsersToDisk(cachedUsers);
        if (ownerDisplayName !== cachedLedger.config.ownerName) {
          saveLedgerToDisk({
            ...cachedLedger,
            config: {
              ...cachedLedger.config,
              ownerName: ownerDisplayName,
              ownerCountryCode: countryCode || cachedLedger.config.ownerCountryCode || 'CI',
            },
          });
        }
        const ownerSessionUser = enrichSessionUser({
          role: 'owner',
          email: allowedOwnerEmail,
          displayName: ownerDisplayName,
          handle: '@nexora',
          countryCode: countryCode || cachedLedger.config.ownerCountryCode || 'CI',
          is18Plus: true,
        });
        const token = signSessionToken(ownerSessionUser);
        setSessionCookie(req, res, token);
        return res.json({ ok: true, user: ownerSessionUser, token });
      }

      return res.status(409).json({
        ownerReserved: true,
        error:
          'Votre compte Propriétaire NEXORA est déjà activé. Connectez-vous avec votre mot de passe : il inclut déjà toutes les fonctionnalités Créateur (publier vidéos, stories, LIVE et Studio).',
      });
    }

    if (authMethod === 'email' && !email) {
      return res.status(400).json({
        error: 'Veuillez saisir une adresse Gmail valide (ex: nom@gmail.com).',
      });
    }
    if (authMethod === 'phone' && !phone) {
      return res.status(400).json({
        error: 'Veuillez saisir un numéro de téléphone valide pour ce pays.',
      });
    }
    if (req.body?.email && !email) {
      return res.status(400).json({
        error: 'Adresse Gmail invalide (ex: nom@gmail.com).',
      });
    }
    if (req.body?.phone && !phone) {
      return res.status(400).json({
        error: 'Numéro de téléphone invalide (7 à 15 chiffres requis).',
      });
    }

    const displayName =
      rawDisplayName ||
      (email ? email.split('@')[0].slice(0, 40) : phone ? `Membre ${phone.slice(-4)}` : '');

    if (!displayName) {
      return res.status(400).json({ error: 'Veuillez saisir votre nom affiché.' });
    }

    let handle = '';
    if (rawHandle) {
      handle = normalizeCreatorHandle(rawHandle);
      if (handle === '@nexora') {
        return res.status(400).json({
          error: 'L’identifiant @nexora est réservé au compte officiel du Propriétaire.',
        });
      }
      if (handle.length < 3) {
        return res.status(400).json({
          error: 'Identifiant invalide (minimum 3 caractères, ex: @moncompte).',
        });
      }
    } else if (email || phone) {
      const seed =
        displayName ||
        (email ? email.split('@')[0] : '') ||
        (phone ? `user${phone.slice(-4)}` : 'createur');
      handle = generateUniqueCreatorHandle(seed);
    } else {
      return res.status(400).json({
        error: 'Renseignez un e-mail, un numéro de téléphone ou un identifiant @.',
      });
    }

    if (password.length < 6) {
      return res.status(400).json({
        error: 'Choisissez un mot de passe d’au moins 6 caractères pour protéger votre compte.',
      });
    }
    if (!is18Plus) {
      return res.status(400).json({
        error: 'Vous devez avoir au moins 18 ans pour créer un compte sur NEXORA.',
      });
    }

    if (cachedUsers.creators[handle]) {
      return res.status(409).json({
        error:
          'Cet identifiant est déjà enregistré. Utilisez « Se connecter » avec votre mot de passe.',
      });
    }
    if (
      email &&
      Object.values(cachedUsers.creators).some(
        (acct) => acct.email && acct.email.toLowerCase() === email
      )
    ) {
      return res.status(409).json({
        error:
          'Cette adresse Gmail est déjà utilisée. Connectez-vous avec votre mot de passe.',
      });
    }
    if (
      phone &&
      Object.values(cachedUsers.creators).some(
        (acct) => acct.phone && acct.phone === phone
      )
    ) {
      return res.status(409).json({
        error:
          'Ce numéro de téléphone est déjà utilisé. Connectez-vous avec votre mot de passe.',
      });
    }

    const { salt, hash } = hashPassword(password);
    cachedUsers.creators[handle] = {
      handle,
      displayName,
      email,
      phone,
      birthDate: birthCheck.clean,
      countryCode,
      is18Plus: true,
      isProfessional: false,
      proCategory: 'Créateur vidéo',
      isVerified: false,
      authProvider: 'local',
      passwordSalt: salt,
      passwordHash: hash,
      createdAt: Date.now(),
    };
    saveUsersToDisk(cachedUsers);

    const sessionUser = enrichSessionUser({
      role: 'creator',
      displayName,
      handle,
      countryCode,
      email,
      phone,
      is18Plus: true,
      isProfessional: false,
      proCategory: 'Créateur vidéo',
      isVerified: false,
    });
    const token = signSessionToken(sessionUser);
    setSessionCookie(req, res, token);
    return res.json({ ok: true, user: sessionUser, token });
  });

  // Creator login (supports @handle, email, or phone number)
  app.post('/api/auth/login', (req, res) => {
    syncUsersFromDisk();
    const rawIdentifier =
      typeof req.body?.identifier === 'string' && req.body.identifier.trim()
        ? req.body.identifier
        : typeof req.body?.email === 'string' && req.body.email.trim()
          ? req.body.email
          : typeof req.body?.phone === 'string' && req.body.phone.trim()
            ? req.body.phone
            : typeof req.body?.handle === 'string'
              ? req.body.handle
              : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const countryCode = normalizeCountryCode(req.body?.countryCode);

    // Allow the authorized owner email to sign in seamlessly from the standard login form too
    const normalizedLoginEmail = normalizeEmail(rawIdentifier);
    const allowedOwnerEmail = getAllowedOwnerEmail();
    if (normalizedLoginEmail && safeEqualStrings(normalizedLoginEmail, allowedOwnerEmail)) {
      const envOwnerPasscode = process.env.OWNER_PASSCODE?.trim();
      const hasClaimedOwner = Boolean(
        cachedUsers.ownerAccount &&
          safeEqualStrings(cachedUsers.ownerAccount.email.trim().toLowerCase(), allowedOwnerEmail)
      );
      let authorized = false;
      if (hasClaimedOwner || envOwnerPasscode) {
        authorized = verifyOwnerCredential(password, allowedOwnerEmail);
      } else {
        // First-run owner claim strictly bound to allowedOwnerEmail
        if (password.trim().length < 6) {
          return res.status(400).json({
            ownerReserved: true,
            error:
              'Première configuration propriétaire : choisissez un mot de passe d’au moins 6 caractères.',
          });
        }
        const { salt, hash } = hashPassword(password.trim());
        cachedUsers.ownerAccount = {
          email: allowedOwnerEmail,
          displayName: cachedLedger.config.ownerName || 'NEXORA',
          countryCode: cachedLedger.config.ownerCountryCode || countryCode || 'CI',
          isProfessional: true,
          proCategory: 'Propriétaire & Fondateur',
          isVerified: true,
          passwordSalt: salt,
          passwordHash: hash,
          claimedAt: Date.now(),
        };
        saveUsersToDisk(cachedUsers);
        authorized = true;
      }

      if (!authorized) {
        return res.status(403).json({
          ownerReserved: true,
          error: 'Mot de passe propriétaire incorrect.',
        });
      }

      const ownerSessionUser = enrichSessionUser({
        role: 'owner',
        email: allowedOwnerEmail,
        displayName: cachedLedger.config.ownerName || 'NEXORA',
        handle: '@nexora',
        countryCode: cachedLedger.config.ownerCountryCode || countryCode || 'CI',
        is18Plus: true,
      });
      const token = signSessionToken(ownerSessionUser);
      setSessionCookie(req, res, token);
      return res.json({ ok: true, user: ownerSessionUser, token });
    }

    const existing = findCreatorAccountByIdentifier(rawIdentifier, countryCode);

    if (
      existing &&
      existing.authProvider === 'google' &&
      (!existing.passwordSalt || !existing.passwordHash)
    ) {
      return res.status(401).json({
        error: 'Ce compte utilise la connexion Google. Cliquez sur « Continuer avec Google ».',
      });
    }

    if (
      !existing ||
      !existing.passwordSalt ||
      !existing.passwordHash ||
      !verifyPassword(password, existing.passwordSalt, existing.passwordHash)
    ) {
      return res.status(401).json({
        error: 'Gmail, téléphone, identifiant ou mot de passe incorrect.',
      });
    }

    if (existing.isSuspended) {
      return res.status(403).json({
        error: 'Ce compte a été suspendu par l’administration NEXORA.',
      });
    }

    const sessionUser = enrichSessionUser({
      role: 'creator',
      displayName: existing.displayName,
      handle: existing.handle,
      bio: existing.bio,
      avatarUrl: existing.avatarUrl,
      countryCode: existing.countryCode,
      email: existing.email,
      phone: existing.phone,
      is18Plus: existing.is18Plus,
      isProfessional: Boolean(existing.isProfessional),
      proCategory: existing.proCategory || 'Créateur vidéo',
      isVerified: Boolean(existing.isVerified),
    });
    const token = signSessionToken(sessionUser);
    setSessionCookie(req, res, token);
    return res.json({ ok: true, user: sessionUser, token });
  });

  // Google OAuth 2.0 endpoints
  app.get('/api/auth/google/status', (req, res) => {
    const cfg = getGoogleOAuthConfig();
    return res.json({
      configured: cfg.configured,
      redirectUri: `${getAppUrl(req)}/auth/callback`,
    });
  });

  app.get('/api/auth/google/url', (req, res) => {
    const cfg = getGoogleOAuthConfig();
    const redirectUri = `${getAppUrl(req)}/auth/callback`;
    if (!cfg.configured) {
      return res.status(503).json({
        configured: false,
        redirectUri,
        error:
          'Connexion Google non configurée : ajoutez GOOGLE_CLIENT_ID et GOOGLE_CLIENT_SECRET dans Settings > Secrets du serveur.',
      });
    }
    pruneOAuthMaps();
    const countryCode: EligibleCountryCode = normalizeCountryCode(req.query.countryCode) || 'CI';
    const state = crypto.randomBytes(32).toString('hex');
    const nonce = crypto.randomBytes(32).toString('hex');
    const codeVerifier = crypto.randomBytes(32).toString('base64url');
    const codeChallenge = crypto
      .createHash('sha256')
      .update(codeVerifier, 'utf8')
      .digest('base64url');
    const nonceHash = crypto.createHash('sha256').update(nonce, 'utf8').digest('hex');

    oauthStates.set(state, {
      nonceHash,
      codeVerifier,
      countryCode,
      redirectUri,
      expiresAt: Date.now() + 10 * 60 * 1000,
    });
    setOAuthNonceCookie(req, res, nonce);

    const params = new URLSearchParams({
      client_id: cfg.clientId,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: 'openid email profile',
      state,
      code_challenge: codeChallenge,
      code_challenge_method: 'S256',
      prompt: 'select_account',
      access_type: 'online',
    });
    return res.json({
      url: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`,
    });
  });

  app.get(['/auth/callback', '/auth/callback/'], async (req, res) => {
    pruneOAuthMaps();
    syncUsersFromDisk();
    const oauthErr = typeof req.query.error === 'string' ? req.query.error : '';
    const code = typeof req.query.code === 'string' ? req.query.code : '';
    const state = typeof req.query.state === 'string' ? req.query.state : '';

    clearOAuthNonceCookie(req, res);

    if (oauthErr) {
      const errMsg =
        oauthErr === 'access_denied'
          ? 'Connexion Google annulée. Réessayez ou utilisez votre Gmail / téléphone.'
          : `Google a refusé la connexion (${oauthErr}). Réessayez ou utilisez votre Gmail / téléphone.`;
      return res.status(400).send(renderOAuthCallbackHtml(false, errMsg));
    }

    const cookies = parseCookies(req);
    const nonce = cookies.oauth_state_nonce || '';
    const storedState = state ? oauthStates.get(state) : undefined;
    if (state) oauthStates.delete(state);

    // Require a valid, unexpired, single-use server-side state bound to the PKCE code_verifier
    if (!storedState || storedState.expiresAt < Date.now()) {
      return res
        .status(403)
        .send(renderOAuthCallbackHtml(false, 'Session Google expirée. Réessayez.'));
    }

    // Validate the nonce cookie strictly when present (iframes with CHIPS/storage partitioning
    // may omit the iframe cookie in a top-level popup; PKCE S256 + single-use state still enforce binding).
    if (nonce) {
      const actualNonceHash = crypto.createHash('sha256').update(nonce, 'utf8').digest('hex');
      if (!safeEqualStrings(actualNonceHash, storedState.nonceHash)) {
        return res
          .status(403)
          .send(renderOAuthCallbackHtml(false, 'Validation de sécurité OAuth refusée.'));
      }
    }

    if (!code) {
      return res
        .status(400)
        .send(renderOAuthCallbackHtml(false, 'Code Google manquant.'));
    }

    const cfg = getGoogleOAuthConfig();
    if (!cfg.configured) {
      // Never return 502/503/504 from /auth/callback (Nginx intercepts with warmup.html)
      return res
        .status(400)
        .send(renderOAuthCallbackHtml(false, 'Identifiants Google OAuth manquants.'));
    }

    try {
      const redirectUri = storedState.redirectUri || `${getAppUrl(req)}/auth/callback`;
      const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        signal: AbortSignal.timeout(12_000),
        body: new URLSearchParams({
          client_id: cfg.clientId,
          client_secret: cfg.clientSecret,
          code,
          code_verifier: storedState.codeVerifier,
          redirect_uri: redirectUri,
          grant_type: 'authorization_code',
        }),
      });
      const tokenData = (await tokenRes.json().catch(() => null)) as {
        access_token?: string;
        id_token?: string;
        error_description?: string;
      } | null;

      if (!tokenRes.ok || !tokenData?.access_token) {
        return res
          .status(401)
          .send(
            renderOAuthCallbackHtml(
              false,
              tokenData?.error_description || 'Échec de vérification du jeton Google.'
            )
          );
      }

      const isGoogleEmailVerified = (value: unknown): boolean =>
        value === true || value === 'true';

      type GoogleProfilePayload = {
        sub?: unknown;
        email?: unknown;
        email_verified?: unknown;
        name?: unknown;
        picture?: unknown;
        aud?: unknown;
        iss?: unknown;
        exp?: unknown;
      };

      let profileData: GoogleProfilePayload | null = null;
      let userInfoOk = false;

      // Primary: Google's official OIDC v1 userinfo endpoint (v2 does not exist and returns 404)
      try {
        const userInfoRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
          headers: { Authorization: `Bearer ${tokenData.access_token}` },
          signal: AbortSignal.timeout(12_000),
        });
        if (userInfoRes.ok) {
          const json = (await userInfoRes.json().catch(() => null)) as GoogleProfilePayload | null;
          if (json && typeof json === 'object') {
            profileData = json;
            userInfoOk = true;
          }
        }
      } catch {
        // Fall through to secondary Google endpoint / id_token verification
      }

      // Secondary fallback: Google OAuth2 v3 userinfo endpoint if v1 failed or omitted email_verified
      if (
        !userInfoOk ||
        !profileData?.sub ||
        !profileData?.email ||
        profileData?.email_verified === undefined
      ) {
        try {
          const v3Res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
            headers: { Authorization: `Bearer ${tokenData.access_token}` },
            signal: AbortSignal.timeout(12_000),
          });
          if (v3Res.ok) {
            const v3Json = (await v3Res.json().catch(() => null)) as GoogleProfilePayload | null;
            if (v3Json && typeof v3Json === 'object') {
              profileData = { ...v3Json, ...profileData };
              if (profileData.email_verified === undefined && v3Json.email_verified !== undefined) {
                profileData.email_verified = v3Json.email_verified;
              }
              if (!profileData.sub && v3Json.sub) profileData.sub = v3Json.sub;
              if (!profileData.email && v3Json.email) profileData.email = v3Json.email;
              userInfoOk = true;
            }
          }
        } catch {
          // Fall through to id_token verification
        }
      }

      // Authoritative fallback: verify id_token claims via Google's tokeninfo endpoint
      if (
        tokenData.id_token &&
        (!userInfoOk ||
          !profileData?.sub ||
          !profileData?.email ||
          profileData?.email_verified === undefined)
      ) {
        try {
          const tokenInfoRes = await fetch(
            `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(
              tokenData.id_token
            )}`,
            { signal: AbortSignal.timeout(12_000) }
          );
          if (tokenInfoRes.ok) {
            const ti = (await tokenInfoRes.json().catch(() => null)) as GoogleProfilePayload | null;
            const validIss =
              ti?.iss === 'https://accounts.google.com' || ti?.iss === 'accounts.google.com';
            const validAud = typeof ti?.aud === 'string' && safeEqualStrings(ti.aud, cfg.clientId);
            const expSec = Number(ti?.exp);
            const validExp = Number.isFinite(expSec) && expSec * 1000 > Date.now();
            if (ti && validIss && validAud && validExp) {
              profileData = {
                sub: profileData?.sub || ti.sub,
                email: profileData?.email || ti.email,
                email_verified:
                  profileData?.email_verified !== undefined
                    ? profileData.email_verified
                    : ti.email_verified,
                name: profileData?.name || ti.name,
                picture: profileData?.picture || ti.picture,
              };
              userInfoOk = true;
            }
          }
        } catch {
          // Handled cleanly below
        }
      }

      if (!userInfoOk || !profileData) {
        return res
          .status(401)
          .send(
            renderOAuthCallbackHtml(
              false,
              'Impossible de récupérer votre profil Google. Veuillez réessayer.'
            )
          );
      }

      const googleSub = typeof profileData.sub === 'string' ? profileData.sub.trim() : '';
      const email = normalizeEmail(profileData.email);
      if (!googleSub) {
        return res
          .status(400)
          .send(renderOAuthCallbackHtml(false, 'Identifiant de compte Google manquant.'));
      }
      if (!email) {
        return res
          .status(400)
          .send(
            renderOAuthCallbackHtml(
              false,
              'Aucune adresse Gmail transmise par Google. Autorisez l’accès à votre compte.'
            )
          );
      }
      if (!isGoogleEmailVerified(profileData.email_verified)) {
        return res
          .status(400)
          .send(
            renderOAuthCallbackHtml(
              false,
              'Votre adresse Gmail Google n’est pas encore vérifiée chez Google. Vérifiez-la dans votre compte Google puis réessayez.'
            )
          );
      }

      const allowedOwnerEmail = getAllowedOwnerEmail();
      if (safeEqualStrings(email, allowedOwnerEmail)) {
        const cleanAvatar = sanitizeMediaUrl(
          typeof profileData.picture === 'string' ? profileData.picture : undefined
        );
        const ownerDisplayName =
          cachedUsers.ownerAccount?.displayName || cachedLedger.config.ownerName || 'NEXORA';
        if (cachedUsers.ownerAccount) {
          cachedUsers.ownerAccount = {
            ...cachedUsers.ownerAccount,
            email: allowedOwnerEmail,
            avatarUrl: cachedUsers.ownerAccount.avatarUrl || cleanAvatar,
            isProfessional: true,
            isVerified: true,
          };
          saveUsersToDisk(cachedUsers);
        }
        const ownerSession = enrichSessionUser({
          role: 'owner',
          email: allowedOwnerEmail,
          displayName: ownerDisplayName,
          handle: '@nexora',
          avatarUrl: cachedUsers.ownerAccount?.avatarUrl || cleanAvatar,
          countryCode: cachedLedger.config.ownerCountryCode || storedState.countryCode || 'CI',
          is18Plus: true,
          needsOnboarding: false,
        });
        const ownerToken = signSessionToken(ownerSession);
        setSessionCookie(req, res, ownerToken);
        const ownerExchangeCode = crypto.randomBytes(24).toString('hex');
        oauthExchangeCodes.set(ownerExchangeCode, {
          token: ownerToken,
          user: ownerSession,
          expiresAt: Date.now() + 60_000,
        });
        return res.send(renderOAuthCallbackHtml(true, undefined, ownerExchangeCode));
      }

      let account = Object.values(cachedUsers.creators).find(
        (acct) =>
          acct.googleSub === googleSub ||
          (acct.email && acct.email.toLowerCase() === email)
      );

      const cleanAvatar = sanitizeMediaUrl(
        typeof profileData.picture === 'string' ? profileData.picture : undefined
      );
      const displayName =
        typeof profileData?.name === 'string' && profileData.name.trim()
          ? profileData.name.trim().slice(0, 80)
          : email.split('@')[0];

      if (!account) {
        const handle = generateUniqueCreatorHandle(displayName || email.split('@')[0]);
        account = {
          handle,
          displayName,
          email,
          avatarUrl: cleanAvatar,
          countryCode: storedState.countryCode,
          is18Plus: true,
          isProfessional: false,
          proCategory: 'Créateur vidéo',
          isVerified: false,
          authProvider: 'google',
          googleSub,
          createdAt: Date.now(),
        };
        cachedUsers.creators[handle] = account;
        saveUsersToDisk(cachedUsers);
      } else {
        account = {
          ...account,
          googleSub: account.googleSub || googleSub,
          authProvider: account.authProvider || 'google',
          avatarUrl: account.avatarUrl || cleanAvatar,
          displayName: account.displayName || displayName,
        };
        cachedUsers.creators[account.handle] = account;
        saveUsersToDisk(cachedUsers);
      }

      const sessionUser = enrichSessionUser({
        role: 'creator',
        displayName: account.displayName,
        handle: account.handle,
        bio: account.bio,
        avatarUrl: account.avatarUrl,
        countryCode: account.countryCode,
        email: account.email,
        phone: account.phone,
        birthDate: account.birthDate,
        is18Plus: account.is18Plus,
        needsOnboarding: false,
        isProfessional: Boolean(account.isProfessional),
        proCategory: account.proCategory || 'Créateur vidéo',
        isVerified: Boolean(account.isVerified),
      });

      const token = signSessionToken(sessionUser);
      setSessionCookie(req, res, token);

      const exchangeCode = crypto.randomBytes(24).toString('hex');
      oauthExchangeCodes.set(exchangeCode, {
        token,
        user: sessionUser,
        expiresAt: Date.now() + 60_000,
      });

      return res.send(renderOAuthCallbackHtml(true, undefined, exchangeCode));
    } catch {
      return res
        .status(500)
        .send(
          renderOAuthCallbackHtml(false, 'Erreur lors de l’authentification Google.')
        );
    }
  });

  app.post('/api/auth/google/exchange', (req, res) => {
    if (!isSameOriginOrCustomHeader(req)) {
      return res.status(403).json({ error: 'Origine non autorisée.' });
    }
    pruneOAuthMaps();
    const exchangeCode =
      typeof req.body?.exchangeCode === 'string' ? req.body.exchangeCode.trim() : '';
    if (!exchangeCode) {
      return res.status(400).json({ error: 'Code OAuth manquant.' });
    }
    const entry = oauthExchangeCodes.get(exchangeCode);
    oauthExchangeCodes.delete(exchangeCode);
    if (!entry || entry.expiresAt < Date.now()) {
      return res.status(401).json({ error: 'Code OAuth expiré.' });
    }
    setSessionCookie(req, res, entry.token);
    return res.json({ ok: true, user: entry.user, token: entry.token });
  });

  // Owner login & first-run claim flow (no hardcoded plaintext credentials)
  app.post('/api/auth/owner-login', (req, res) => {
    syncUsersFromDisk();
    const email = sanitizeEmailInput(req.body?.email);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!email || !email.includes('@')) {
      return res.status(400).json({ error: 'Veuillez saisir un Gmail valide.' });
    }

    const allowedOwnerEmail = getAllowedOwnerEmail();
    const envOwnerPasscode = process.env.OWNER_PASSCODE?.trim();
    const hasClaimedOwner = Boolean(
      cachedUsers.ownerAccount &&
        safeEqualStrings(sanitizeEmailInput(cachedUsers.ownerAccount.email), allowedOwnerEmail)
    );

    if (!safeEqualStrings(email, allowedOwnerEmail)) {
      return res.status(403).json({
        ownerEmailMismatch: true,
        error:
          'Ce Gmail n’est pas autorisé pour l’espace Propriétaire. Utilisez la connexion normale (Gmail, Téléphone ou Google) pour votre compte créateur.',
      });
    }

    if (hasClaimedOwner || envOwnerPasscode) {
      if (!verifyOwnerCredential(password, allowedOwnerEmail)) {
        return res.status(403).json({
          error:
            'Mot de passe propriétaire incorrect. Vérifiez les majuscules/espaces ou connectez-vous avec Google.',
        });
      }
    } else {
      // First-run claim strictly locked to allowedOwnerEmail
      if (password.trim().length < 6) {
        return res.status(400).json({
          error:
            'Première configuration propriétaire : choisissez un mot de passe d’au moins 6 caractères.',
        });
      }
      const { salt, hash } = hashPassword(password.trim());
      cachedUsers.ownerAccount = {
        email: allowedOwnerEmail,
        displayName: cachedLedger.config.ownerName || 'NEXORA',
        countryCode: cachedLedger.config.ownerCountryCode || 'CI',
        isProfessional: true,
        proCategory: 'Propriétaire & Fondateur',
        isVerified: true,
        passwordSalt: salt,
        passwordHash: hash,
        claimedAt: Date.now(),
      };
      saveUsersToDisk(cachedUsers);
    }

    const sessionUser = enrichSessionUser({
      role: 'owner',
      email: allowedOwnerEmail,
      displayName: cachedLedger.config.ownerName || 'NEXORA',
      handle: '@nexora',
      countryCode: cachedLedger.config.ownerCountryCode || 'CI',
      is18Plus: true,
    });
    const token = signSessionToken(sessionUser);
    setSessionCookie(req, res, token);
    return res.json({
      ok: true,
      user: sessionUser,
      token,
      ownerName: sessionUser.displayName,
      countryCode: sessionUser.countryCode,
    });
  });

  // Allow the already-authenticated owner to set/update their owner password safely
  app.post('/api/auth/owner-password', (req, res) => {
    syncUsersFromDisk();
    const authUser = getAuthUser(req);
    if (!authUser || authUser.role !== 'owner') {
      return res.status(403).json({
        error: 'Action réservée uniquement au compte Propriétaire connecté.',
      });
    }
    const rawNewPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword.trim() : '';
    if (rawNewPassword.length < 6) {
      return res.status(400).json({
        error: 'Le nouveau mot de passe doit contenir au moins 6 caractères.',
      });
    }
    const allowedOwnerEmail = getAllowedOwnerEmail();
    const { salt, hash } = hashPassword(rawNewPassword);
    cachedUsers.ownerAccount = {
      email: allowedOwnerEmail,
      displayName: cachedUsers.ownerAccount?.displayName || cachedLedger.config.ownerName || 'NEXORA',
      countryCode: cachedUsers.ownerAccount?.countryCode || cachedLedger.config.ownerCountryCode || 'CI',
      bio: cachedUsers.ownerAccount?.bio,
      avatarUrl: cachedUsers.ownerAccount?.avatarUrl,
      birthDate: cachedUsers.ownerAccount?.birthDate,
      isProfessional: true,
      proCategory: cachedUsers.ownerAccount?.proCategory || 'Propriétaire & Fondateur',
      isVerified: true,
      passwordSalt: salt,
      passwordHash: hash,
      claimedAt: Date.now(),
    };
    saveUsersToDisk(cachedUsers);
    return res.json({ ok: true });
  });

  app.post('/api/auth/logout', (req, res) => {
    if (!isSameOriginOrCustomHeader(req) && !getAuthUser(req)) {
      return res.status(403).json({ error: 'Origine non autorisée.' });
    }
    clearSessionCookie(req, res);
    return res.json({ ok: true });
  });

  // Sync user settings across devices (persisted on disk per account)
  app.get('/api/auth/settings', (req, res) => {
    const authUser = getAuthUser(req);
    if (!authUser) {
      return res.status(401).json({ error: 'Authentification requise.' });
    }
    syncUsersFromDisk();
    if (authUser.role === 'owner') {
      const ownerSettings = (cachedUsers.ownerAccount as unknown as { settings?: Record<string, unknown> })?.settings;
      return res.json({ settings: ownerSettings || null });
    }
    const found = Object.values(cachedUsers.creators).find(
      (c) => c.handle.toLowerCase() === authUser.handle.toLowerCase()
    );
    return res.json({ settings: found?.settings || null });
  });

  app.put('/api/auth/settings', (req, res) => {
    const authUser = getAuthUser(req);
    if (!authUser) {
      return res.status(401).json({ error: 'Authentification requise.' });
    }
    if (!req.body || typeof req.body !== 'object') {
      return res.status(400).json({ error: 'Paramètres invalides.' });
    }
    const incoming = (req.body.settings && typeof req.body.settings === 'object'
      ? req.body.settings
      : req.body) as Record<string, unknown>;
    syncUsersFromDisk();
    if (authUser.role === 'owner' && cachedUsers.ownerAccount) {
      (cachedUsers.ownerAccount as unknown as { settings?: Record<string, unknown> }).settings = incoming;
      saveUsersToDisk(cachedUsers);
      return res.json({ ok: true, settings: incoming });
    }
    const entry = Object.entries(cachedUsers.creators).find(
      ([, c]) => c.handle.toLowerCase() === authUser.handle.toLowerCase()
    );
    if (!entry) {
      return res.status(404).json({ error: 'Compte introuvable.' });
    }
    const [key, acct] = entry;
    cachedUsers.creators[key] = { ...acct, settings: incoming };
    saveUsersToDisk(cachedUsers);
    return res.json({ ok: true, settings: incoming });
  });

  // Permanent self-service account deletion (creator accounts only; owner account protected)
  app.delete('/api/auth/account', (req, res) => {
    const authUser = getAuthUser(req);
    if (!authUser) {
      return res.status(401).json({ error: 'Authentification requise.' });
    }
    if (authUser.role === 'owner' || authUser.handle.toLowerCase() === '@nexora') {
      return res.status(403).json({
        error: 'Le compte propriétaire principal ne peut pas être supprimé.',
      });
    }
    syncUsersFromDisk();
    const selfLower = authUser.handle.toLowerCase();
    const entry = Object.entries(cachedUsers.creators).find(
      ([, c]) => c.handle.toLowerCase() === selfLower
    );
    if (!entry) {
      clearSessionCookie(req, res);
      return res.status(404).json({ error: 'Compte introuvable.' });
    }
    const [key] = entry;
    delete cachedUsers.creators[key];
    saveUsersToDisk(cachedUsers);

    // Delete user's own videos and clean up unreferenced uploads
    const keptFeed = cachedFeed.filter((v) => v.authorHandle.toLowerCase() !== selfLower);
    if (keptFeed.length !== cachedFeed.length) {
      const removed = cachedFeed.filter((v) => v.authorHandle.toLowerCase() === selfLower);
      for (const vid of removed) {
        if (vid.videoUrl) removeUploadedMediaFile(vid.videoUrl);
        if (vid.imageUrl) removeUploadedMediaFile(vid.imageUrl);
      }
      saveFeedToDisk(keptFeed);
    }

    // Delete user's own stories
    const keptStories = cachedStories.filter((s) => s.authorHandle.toLowerCase() !== selfLower);
    if (keptStories.length !== cachedStories.length) {
      saveStoriesToDisk(keptStories);
    }

    // Delete user's direct message threads
    const keptConvs = cachedConversations.filter(
      (c) => !c.participants.includes(selfLower)
    );
    if (keptConvs.length !== cachedConversations.length) {
      saveConversationsToDisk(keptConvs);
    }

    clearSessionCookie(req, res);
    return res.json({ ok: true });
  });

  // Real multi-category global search (Comptes, Vidéos, Hashtags, Sons, Tendances)
  app.get('/api/search', (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
    const authUser = getAuthUser(req);
    const selfHandle = authUser ? authUser.handle.toLowerCase() : '';
    const publicVideos = cachedFeed.filter(
      (v) =>
        (!v.visibility || v.visibility === 'everyone') &&
        !v.isHiddenByAdmin &&
        Boolean(v.videoUrl || v.imageUrl)
    );

    const accountsAll = buildCreatorDirectory(selfHandle).people;
    const accounts = q
      ? accountsAll.filter(
          (a) =>
            a.handle.toLowerCase().includes(q) ||
            a.displayName.toLowerCase().includes(q) ||
            (a.bio || '').toLowerCase().includes(q)
        )
      : accountsAll.slice(0, 12);

    const videos = (q
      ? publicVideos.filter(
          (v) =>
            (v.title || '').toLowerCase().includes(q) ||
            (v.description || '').toLowerCase().includes(q) ||
            v.authorHandle.toLowerCase().includes(q) ||
            v.authorName.toLowerCase().includes(q) ||
            (v.musicTitle || '').toLowerCase().includes(q) ||
            (v.hashtags || []).some((h) => h.toLowerCase().includes(q))
        )
      : [...publicVideos].sort((a, b) => (b.viewsCount || 0) - (a.viewsCount || 0))
    )
      .slice(0, 30)
      .map((v) => projectVideoForActor(v, authUser?.handle || ''));

    const hashtagCounts = new Map<string, { tag: string; videosCount: number; viewsCount: number }>();
    const soundCounts = new Map<string, { title: string; videosCount: number; sampleThumb?: string; sampleVideoId: string }>();
    for (const v of publicVideos) {
      for (const rawTag of v.hashtags || []) {
        const tag = rawTag.startsWith('#') ? rawTag : `#${rawTag}`;
        const key = tag.toLowerCase();
        const prev = hashtagCounts.get(key) || { tag, videosCount: 0, viewsCount: 0 };
        hashtagCounts.set(key, {
          tag: prev.tag,
          videosCount: prev.videosCount + 1,
          viewsCount: prev.viewsCount + (v.viewsCount || 0),
        });
      }
      const soundTitle = (v.musicTitle || '').trim();
      if (soundTitle) {
        const key = soundTitle.toLowerCase();
        const prev = soundCounts.get(key);
        soundCounts.set(key, {
          title: soundTitle,
          videosCount: (prev?.videosCount || 0) + 1,
          sampleThumb: prev?.sampleThumb || v.thumbnailUrl || v.imageUrl,
          sampleVideoId: prev?.sampleVideoId || v.id,
        });
      }
    }

    const hashtags = Array.from(hashtagCounts.values())
      .filter((h) => !q || h.tag.toLowerCase().includes(q))
      .sort((a, b) => b.viewsCount - a.viewsCount || b.videosCount - a.videosCount)
      .slice(0, 20);

    const sounds = Array.from(soundCounts.values())
      .filter((s) => !q || s.title.toLowerCase().includes(q))
      .sort((a, b) => b.videosCount - a.videosCount)
      .slice(0, 20);

    const trends = hashtags.slice(0, 10);

    return res.json({ accounts, videos, hashtags, sounds, trends });
  });

  // Update creator / owner profile metadata (displayName, bio, avatarUrl, professional & certification)
  app.patch('/api/auth/profile', (req, res) => {
    const rawAuthUser = getAuthUser(req);
    if (!rawAuthUser) {
      return res.status(401).json({ error: 'Session expirée, veuillez vous reconnecter.' });
    }
    const authUser = enrichSessionUser(rawAuthUser);
    const displayName =
      typeof req.body?.displayName === 'string' && req.body.displayName.trim()
        ? req.body.displayName.trim().slice(0, 80)
        : authUser.displayName;
    const bio =
      typeof req.body?.bio === 'string'
        ? req.body.bio.trim().slice(0, 200)
        : authUser.bio;
    let avatarUrl = authUser.avatarUrl;
    if (req.body?.avatarUrl === null || req.body?.avatarUrl === '') {
      avatarUrl = undefined;
    } else if (typeof req.body?.avatarUrl === 'string') {
      const sanitized = sanitizeMediaUrl(req.body.avatarUrl);
      if (sanitized) avatarUrl = sanitized;
    }
    const countryCode = normalizeCountryCode(req.body?.countryCode) || authUser.countryCode;

    let isProfessional = Boolean(authUser.isProfessional);
    let proCategory = authUser.proCategory || 'Créateur vidéo';
    let isVerified = Boolean(authUser.isVerified);

    if (authUser.role === 'owner') {
      // Owner is always Professional & Certified automatically
      isProfessional = true;
      isVerified = true;
      if (typeof req.body?.proCategory === 'string' && req.body.proCategory.trim()) {
        proCategory = req.body.proCategory.trim().slice(0, 50);
      } else {
        proCategory = authUser.proCategory || 'Propriétaire & Fondateur';
      }
    } else {
      if (typeof req.body?.isProfessional === 'boolean') {
        isProfessional = req.body.isProfessional;
      }
      if (typeof req.body?.proCategory === 'string' && req.body.proCategory.trim()) {
        proCategory = req.body.proCategory.trim().slice(0, 50);
      }
      if (!isProfessional) {
        if (req.body?.isVerified === true) {
          return res.status(400).json({
            error: 'Activez d’abord le mode Compte Professionnel pour certifier votre compte.',
          });
        }
        isVerified = false;
      }
      // Verification badge (isVerified) can only be granted by NEXORA Administration
    }

    let identityVerified = Boolean(authUser.identityVerified);
    let identityDocType = authUser.identityDocType;
    let identityVerifiedAt = authUser.identityVerifiedAt;
    let monetizationNotifyEnabled = Boolean(authUser.monetizationNotifyEnabled);

    // identityVerified can only be set by server verification / admin, never self-asserted
    if (authUser.role === 'owner' && typeof req.body?.identityVerified === 'boolean') {
      identityVerified = req.body.identityVerified;
    }
    if (
      req.body?.identityDocType === 'carte_identite' ||
      req.body?.identityDocType === 'visa' ||
      req.body?.identityDocType === 'passeport'
    ) {
      identityDocType = req.body.identityDocType;
    }
    if (typeof req.body?.identityVerifiedAt === 'string' && req.body.identityVerifiedAt.trim()) {
      identityVerifiedAt = req.body.identityVerifiedAt.trim().slice(0, 40);
    }
    if (typeof req.body?.monetizationNotifyEnabled === 'boolean') {
      monetizationNotifyEnabled = req.body.monetizationNotifyEnabled;
    }

    let birthDate = authUser.birthDate;
    if (typeof req.body?.birthDate === 'string' && req.body.birthDate.trim()) {
      const birthCheck = isAtLeast18FromBirthDate(req.body.birthDate);
      if (!birthCheck.valid || !birthCheck.clean) {
        return res.status(400).json({ error: 'Date de naissance invalide.' });
      }
      if (!birthCheck.isAdult) {
        return res.status(400).json({
          error: 'Vous devez avoir au moins 18 ans pour utiliser NEXORA.',
        });
      }
      birthDate = birthCheck.clean;
    }

    if (authUser.role === 'creator' && cachedUsers.creators[authUser.handle]) {
      cachedUsers.creators[authUser.handle] = {
        ...cachedUsers.creators[authUser.handle],
        displayName,
        birthDate,
        is18Plus: birthDate ? true : cachedUsers.creators[authUser.handle].is18Plus,
        bio,
        avatarUrl,
        countryCode,
        isProfessional,
        proCategory,
        isVerified,
        identityVerified,
        identityDocType,
        identityVerifiedAt,
        monetizationNotifyEnabled,
      };
      saveUsersToDisk(cachedUsers);
    } else if (authUser.role === 'owner') {
      if (cachedUsers.ownerAccount) {
        cachedUsers.ownerAccount = {
          ...cachedUsers.ownerAccount,
          displayName,
          birthDate,
          bio,
          avatarUrl,
          countryCode,
          isProfessional: true,
          proCategory,
          isVerified: true,
        };
        saveUsersToDisk(cachedUsers);
      }
      if (displayName && displayName !== cachedLedger.config.ownerName) {
        saveLedgerToDisk({
          ...cachedLedger,
          config: { ...cachedLedger.config, ownerName: displayName },
        });
      }
    }

    // Propagate updated displayName, avatarUrl, and verification status to author's posts & active stories
    const handleLower = authUser.handle.toLowerCase();
    let feedChanged = false;
    const nextFeed = cachedFeed.map((v) => {
      const matchesAuthor =
        v.authorHandle.toLowerCase() === handleLower ||
        (authUser.role === 'owner' && v.isOwner);
      if (!matchesAuthor) return v;
      feedChanged = true;
      return {
        ...v,
        authorName: displayName,
        authorAvatar: avatarUrl,
        authorVerified: isVerified,
        authorIsPro: isProfessional,
      };
    });
    if (feedChanged) saveFeedToDisk(nextFeed);

    let storiesChanged = false;
    const nextStories = cachedStories.map((s) => {
      if (s.authorHandle.toLowerCase() !== handleLower) return s;
      storiesChanged = true;
      return {
        ...s,
        authorName: displayName,
        authorAvatar: avatarUrl,
        authorVerified: isVerified,
        authorIsPro: isProfessional,
      };
    });
    if (storiesChanged) saveStoriesToDisk(nextStories);

    const updatedUser: AuthSessionUser = {
      ...authUser,
      displayName,
      birthDate,
      needsOnboarding: false,
      bio,
      avatarUrl,
      countryCode,
      isProfessional,
      proCategory,
      isVerified,
      identityVerified,
      identityDocType,
      identityVerifiedAt,
      monetizationNotifyEnabled,
    };
    const token = signSessionToken(updatedUser);
    setSessionCookie(req, res, token);
    return res.json({ ok: true, user: updatedUser, token });
  });

  // Active LIVE rooms REST endpoint
  app.get('/api/live/rooms', (_req, res) => {
    return res.json(getPublicLiveRooms());
  });

  // Real notifications endpoints (strictly authenticated per account)
  app.get('/api/notifications', (req, res) => {
    const authUser = getAuthUser(req);
    if (!authUser) return res.json([]);
    const me = authUser.handle.toLowerCase();
    return res.json(cachedNotifications.filter((n) => n.targetHandle.toLowerCase() === me));
  });

  app.post('/api/notifications/read', (req, res) => {
    const authUser = getAuthUser(req);
    if (!authUser) return res.status(401).json({ error: 'Authentification requise.' });
    const me = authUser.handle.toLowerCase();
    const targetId = typeof req.body?.id === 'string' ? req.body.id : '';
    const next = cachedNotifications.map((n) => {
      if (n.targetHandle.toLowerCase() !== me) return n;
      if (!targetId || n.id === targetId) return { ...n, read: true };
      return n;
    });
    saveNotificationsToDisk(next);
    return res.json({ ok: true });
  });

  // Shared Video Feed endpoints (engagement + freshness ranking, or sort=latest)
  app.get('/api/feed', (req, res) => {
    const authUser = getAuthUser(req);
    const actorKey = getActorKey(req, authUser);
    const sortMode = typeof req.query.sort === 'string' ? req.query.sort : '';
    const nowMs = Date.now();
    const notInterestedSet = new Set(cachedInteractions.notInterestedBy?.[actorKey] || []);
    const visible = cachedFeed.filter((v) => {
      if (!canActorAccessVideo(v, actorKey, authUser)) return false;
      const isSelf = v.authorHandle.toLowerCase() === actorKey;
      // Hide videos marked "Pas intéressé" by this user (never hide own videos)
      if (!isSelf && notInterestedSet.has(v.id)) return false;
      // Non-authors only ever see real media video/photo posts, never text-only/SVG cards
      if (!isSelf && !v.videoUrl && !v.imageUrl) return false;
      return true;
    });
    if (sortMode !== 'latest') {
      const affinity = buildActorAffinity(actorKey);
      visible.sort(
        (a, b) =>
          computePersonalizedFeedScore(b, actorKey, nowMs, affinity) -
          computePersonalizedFeedScore(a, actorKey, nowMs, affinity)
      );
    }
    const rawLimit = Number(req.query.limit);
    const rawOffset = Number(req.query.offset);
    const hasPaging = Number.isFinite(rawLimit) && rawLimit > 0;
    const offset = Number.isFinite(rawOffset) && rawOffset >= 0 ? Math.floor(rawOffset) : 0;
    const limit = hasPaging ? Math.min(100, Math.max(1, Math.floor(rawLimit))) : visible.length;
    const sliced = hasPaging ? visible.slice(offset, offset + limit) : visible;
    const payload = sliced.map((v) => projectVideoForActor(v, actorKey));
    const feedHash = crypto
      .createHash('sha1')
      .update(`${actorKey}:${sortMode}:${offset}:${limit}:${payload.map((v) => `${v.id}:${v.likesCount}:${v.commentsCount}:${v.viewsCount}:${v.bookmarksCount}:${v.isLiked}:${v.isBookmarked}:${v.isFollowed}:${v.isPinned ? 1 : 0}`).join('|')}`)
      .digest('hex')
      .slice(0, 16);
    const etag = `W/"feed-${feedHash}"`;
    res.setHeader('ETag', etag);
    res.setHeader('Cache-Control', 'private, max-age=0, must-revalidate');
    if (req.header('if-none-match') === etag) {
      return res.status(304).end();
    }
    return res.json(payload);
  });

  app.post('/api/feed', async (req, res) => {
    const rawAuthUser = getAuthUser(req);
    if (!rawAuthUser) {
      return res.status(401).json({
        error: 'Veuillez vous connecter avant de publier une vidéo.',
      });
    }
    if (rawAuthUser.role !== 'owner' && isCreatorSuspended(rawAuthUser.handle)) {
      return res.status(403).json({
        error: 'Votre compte est actuellement suspendu et ne peut pas publier.',
      });
    }
    const authUser = enrichSessionUser(rawAuthUser);

    const body =
      req.body && typeof req.body === 'object' && !Array.isArray(req.body)
        ? req.body
        : {};
    const videoUrl = sanitizeMediaUrl(body.videoUrl);
    const imageUrl = sanitizeMediaUrl(body.imageUrl);
    const svgMarkup = sanitizeSvgMarkup(body.svgMarkup);
    const textOverlay =
      typeof body.textOverlay === 'string'
        ? body.textOverlay.trim().slice(0, 200)
        : undefined;
    const stickers = Array.isArray(body.stickers)
      ? body.stickers
          .filter((s: unknown): s is string => typeof s === 'string' && s.trim().length > 0)
          .map((s: string) => s.trim().slice(0, 12))
          .slice(0, 8)
      : undefined;
    const rawVis = body.visibility;
    const visibility: 'everyone' | 'friends' | 'private' =
      rawVis === 'friends' || rawVis === 'private' ? rawVis : 'everyone';
    const rawSpeed = Number(body.playbackSpeed);
    const playbackSpeed =
      Number.isFinite(rawSpeed) && rawSpeed >= 0.3 && rawSpeed <= 3
        ? Math.round(rawSpeed * 10) / 10
        : undefined;
    const cleanTitle =
      typeof body.title === 'string' && body.title.trim()
        ? body.title.trim().slice(0, 120)
        : undefined;
    const cleanDescription =
      typeof body.description === 'string' ? body.description.trim().slice(0, 2200) : '';
    const thumbnailUrl = sanitizeMediaUrl(body.thumbnailUrl);
    const explicitHashtags = Array.isArray(body.hashtags)
      ? body.hashtags
          .filter((h: unknown): h is string => typeof h === 'string' && h.trim().length > 0)
          .map((h: string) => (h.trim().startsWith('#') ? h.trim() : `#${h.trim()}`).slice(0, 41))
          .slice(0, 12)
      : [];
    const autoHashtags = extractHashtags(cleanTitle, cleanDescription, explicitHashtags.join(' '));

    if (!videoUrl && !imageUrl && !svgMarkup && !textOverlay) {
      return res.status(400).json({
        error: 'Ajoutez une vidéo, une photo ou un contenu réel avant de publier.',
      });
    }

    const rawW = Number(body.videoWidth);
    const rawH = Number(body.videoHeight);
    let videoWidth =
      Number.isFinite(rawW) && rawW > 0 && rawW <= 8000 ? Math.round(rawW) : undefined;
    let videoHeight =
      Number.isFinite(rawH) && rawH > 0 && rawH <= 8000 ? Math.round(rawH) : undefined;
    if (videoUrl && (!videoWidth || !videoHeight)) {
      const localTarget = resolveLocalMediaPath(videoUrl);
      if (localTarget && fs.existsSync(localTarget.fullPath)) {
        const probed = await probeVideoMeta(localTarget.fullPath);
        if (probed && probed.width > 0 && probed.height > 0) {
          videoWidth = probed.width;
          videoHeight = probed.height;
        }
      }
    }

    const newVideo: VideoPost = {
      id: `vid-${crypto.randomUUID().slice(0, 12)}`,
      authorName: authUser.displayName,
      authorHandle: authUser.handle,
      authorAvatar: authUser.avatarUrl,
      authorVerified: Boolean(authUser.isVerified || authUser.role === 'owner'),
      authorIsPro: Boolean(authUser.isProfessional || authUser.role === 'owner'),
      isOwner: authUser.role === 'owner',
      isFollowed: false,
      isLive: false,
      liveViewers: undefined,
      imageUrl,
      videoUrl,
      thumbnailUrl,
      videoWidth,
      videoHeight,
      title: cleanTitle,
      hashtags: autoHashtags.length > 0 ? autoHashtags : undefined,
      createdAt: Date.now(),
      svgMarkup,
      textOverlay,
      filterCss:
        typeof body.filterCss === 'string'
          ? body.filterCss.replace(/[^a-zA-Z0-9()%.,\s-]/g, '').slice(0, 160)
          : undefined,
      templateLabel:
        typeof body.templateLabel === 'string'
          ? body.templateLabel.trim().slice(0, 60)
          : undefined,
      durationSec: Math.min(3600, Math.max(1, Math.round(Number(body.durationSec) || 15))),
      categories: Array.isArray(body.categories)
        ? body.categories.filter((c: unknown) => typeof c === 'string').slice(0, 5)
        : ['Pour toi', 'Communauté'],
      isFriendPost: false,
      description: cleanDescription,
      musicTitle:
        typeof body.musicTitle === 'string' && body.musicTitle.trim()
          ? body.musicTitle.trim().slice(0, 140)
          : 'Son original',
      soundId:
        typeof body.soundId === 'string' && body.soundId.trim()
          ? body.soundId.trim().slice(0, 64)
          : undefined,
      soundUrl:
        typeof body.soundUrl === 'string' &&
        (body.soundUrl.startsWith('/api/media/sounds/') ||
          body.soundUrl.startsWith('/api/sounds/from-video/'))
          ? body.soundUrl.trim().slice(0, 240)
          : undefined,
      originalVolume:
        typeof body.originalVolume === 'number' && Number.isFinite(body.originalVolume)
          ? Math.max(0, Math.min(1.5, body.originalVolume))
          : undefined,
      musicVolume:
        typeof body.musicVolume === 'number' && Number.isFinite(body.musicVolume)
          ? Math.max(0, Math.min(1.5, body.musicVolume))
          : undefined,
      voiceoverVolume:
        typeof body.voiceoverVolume === 'number' && Number.isFinite(body.voiceoverVolume)
          ? Math.max(0, Math.min(1.5, body.voiceoverVolume))
          : undefined,
      likesCount: 0,
      commentsCount: 0,
      bookmarksCount: 0,
      sharesCount: 0,
      repostCount: 0,
      viewsCount: 0,
      isLiked: false,
      isBookmarked: false,
      isReposted: false,
      stickers: stickers && stickers.length > 0 ? stickers : undefined,
      playbackSpeed,
      visibility,
      allowComments: body.allowComments !== false,
      allowDuet: body.allowDuet !== false,
      allowStitch: body.allowStitch !== false,
      coverLabel:
        typeof body.coverLabel === 'string' && body.coverLabel.trim()
          ? body.coverLabel.trim().slice(0, 60)
          : undefined,
      effectLabel:
        typeof body.effectLabel === 'string' && body.effectLabel.trim()
          ? body.effectLabel.trim().slice(0, 40)
          : undefined,
      duetFromHandle:
        typeof body.duetFromHandle === 'string' && body.duetFromHandle.trim()
          ? body.duetFromHandle.trim().slice(0, 40)
          : undefined,
      locationLabel:
        typeof body.locationLabel === 'string' && body.locationLabel.trim()
          ? body.locationLabel.trim().slice(0, 80)
          : undefined,
      externalLink: sanitizeExternalLink(body.externalLink),
      isSponsored: Boolean(body.isSponsored),
      replyToComment:
        body.replyToComment &&
        typeof body.replyToComment === 'object' &&
        typeof body.replyToComment.commentId === 'string' &&
        typeof body.replyToComment.authorHandle === 'string' &&
        typeof body.replyToComment.text === 'string' &&
        body.replyToComment.text.trim()
          ? {
              commentId: body.replyToComment.commentId.trim().slice(0, 64),
              authorHandle: body.replyToComment.authorHandle.trim().slice(0, 50),
              text: body.replyToComment.text.trim().slice(0, 180),
            }
          : undefined,
      autoCaptions:
        typeof body.autoCaptions === 'string' && body.autoCaptions.trim()
          ? body.autoCaptions.trim().slice(0, 500)
          : undefined,
      poll:
        body.poll &&
        typeof body.poll === 'object' &&
        typeof body.poll.question === 'string' &&
        body.poll.question.trim() &&
        Array.isArray(body.poll.options)
          ? (() => {
              const opts = body.poll.options
                .filter((o: unknown): o is string => typeof o === 'string' && o.trim().length > 0)
                .map((o: string) => o.trim().slice(0, 60))
                .slice(0, 4);
              if (opts.length < 2) return undefined;
              return {
                question: body.poll.question.trim().slice(0, 120),
                options: opts,
                votes: opts.map(() => 0),
              };
            })()
          : undefined,
      questionSticker:
        body.questionSticker &&
        typeof body.questionSticker === 'object' &&
        typeof body.questionSticker.prompt === 'string' &&
        body.questionSticker.prompt.trim()
          ? { prompt: body.questionSticker.prompt.trim().slice(0, 120) }
          : undefined,
      comments: [],
      countryCode: authUser.countryCode,
    };

    const nextFeed = [newVideo, ...cachedFeed];
    saveFeedToDisk(nextFeed);
    if (visibility === 'everyone') {
      wsBroadcastAll({ type: 'feed:new', video: newVideo });
    }
    return res.json(projectVideoForActor(newVideo, authUser.handle.toLowerCase()));
  });

  // Update own video publication (strict ownership check)
  app.patch('/api/feed/:id', (req, res) => {
    const authUser = getAuthUser(req);
    if (!authUser) {
      return res.status(401).json({ error: 'Authentification requise.' });
    }
    const id = req.params.id;
    const existing = cachedFeed.find((v) => v.id === id);
    if (!existing) {
      return res.status(404).json({ error: 'Vidéo introuvable.' });
    }
    const isVideoOwner =
      existing.authorHandle.toLowerCase() === authUser.handle.toLowerCase();
    if (!isVideoOwner) {
      return res.status(403).json({
        error: 'Accès refusé : vous ne pouvez modifier que vos propres publications.',
      });
    }

    const nextDescription =
      typeof req.body?.description === 'string'
        ? req.body.description.trim().slice(0, 500)
        : existing.description;
    const nextMusicTitle =
      typeof req.body?.musicTitle === 'string' && req.body.musicTitle.trim()
        ? req.body.musicTitle.trim().slice(0, 140)
        : existing.musicTitle;

    let updatedVideo: VideoPost | null = null;
    const nextFeed = cachedFeed.map((v) => {
      if (v.id !== id) return v;
      updatedVideo = {
        ...v,
        description: nextDescription,
        musicTitle: nextMusicTitle,
      };
      return updatedVideo;
    });

    if (!updatedVideo) {
      return res.status(404).json({ error: 'Vidéo introuvable.' });
    }
    saveFeedToDisk(nextFeed);
    return res.json(projectVideoForActor(updatedVideo, authUser.handle.toLowerCase()));
  });

  // Delete own video publication (strict ownership check + media cleanup)
  app.delete('/api/feed/:id', (req, res) => {
    const authUser = getAuthUser(req);
    if (!authUser) {
      return res.status(401).json({ error: 'Authentification requise.' });
    }
    const id = req.params.id;
    const existing = cachedFeed.find((v) => v.id === id);
    if (!existing) {
      return res.status(404).json({ error: 'Publication introuvable.' });
    }
    const isVideoOwner =
      existing.authorHandle.toLowerCase() === authUser.handle.toLowerCase();
    if (!isVideoOwner) {
      return res.status(403).json({
        error: 'Accès refusé : vous ne pouvez supprimer que vos propres vidéos.',
      });
    }

    removeUploadedMediaFile(existing.videoUrl);
    removeUploadedMediaFile(existing.imageUrl);
    removeUploadedMediaFile(existing.thumbnailUrl);

    const nextFeed = cachedFeed.filter((v) => v.id !== id);
    saveFeedToDisk(nextFeed);

    delete cachedInteractions.likedBy[id];
    delete cachedInteractions.bookmarkedBy[id];
    delete cachedInteractions.followedBy[id];
    if (cachedInteractions.viewedBy) {
      delete cachedInteractions.viewedBy[id];
    }
    saveInteractionsToDisk(cachedInteractions);
    wsBroadcastAll({ type: 'feed:deleted', id });

    return res.json({ ok: true, deletedId: id });
  });

  // Idempotent per-actor like
  app.post('/api/feed/:id/like', (req, res) => {
    const id = req.params.id;
    const authUser = getAuthUser(req);
    const actorKey = getActorKey(req, authUser);
    const existing = cachedFeed.find((v) => v.id === id);
    if (!existing) {
      return res.status(404).json({ error: 'Vidéo introuvable.' });
    }
    if (!canActorAccessVideo(existing, actorKey, authUser)) {
      return res.status(403).json({ error: 'Accès refusé à cette publication privée.' });
    }

    const liked = Boolean(req.body?.liked);
    const currentSet = new Set(cachedInteractions.likedBy[id] || []);
    const wasLiked = currentSet.has(actorKey);
    let delta = 0;

    if (liked && !wasLiked) {
      currentSet.add(actorKey);
      delta = 1;
    } else if (!liked && wasLiked) {
      currentSet.delete(actorKey);
      delta = -1;
    }

    cachedInteractions.likedBy[id] = Array.from(currentSet);
    saveInteractionsToDisk(cachedInteractions);

    let updatedVideo: VideoPost | null = null;
    const nextFeed = cachedFeed.map((v) => {
      if (v.id !== id) return v;
      updatedVideo = {
        ...v,
        likesCount: Math.max(0, v.likesCount + delta),
      };
      return updatedVideo;
    });
    saveFeedToDisk(nextFeed);
    if (delta === 1 && authUser) {
      pushRealNotification({
        targetHandle: existing.authorHandle,
        actor: authUser,
        kind: 'like',
        videoId: id,
        message: `a aimé votre vidéo « ${existing.title || existing.description.slice(0, 40) || 'Publication'} ».`,
      });
    }
    wsBroadcastAll({
      type: 'feed:counts',
      id,
      likesCount: updatedVideo!.likesCount,
    });
    return res.json(projectVideoForActor(updatedVideo!, actorKey));
  });

  // Idempotent per-actor bookmark/favorite
  app.post('/api/feed/:id/bookmark', (req, res) => {
    const id = req.params.id;
    const authUser = getAuthUser(req);
    const actorKey = getActorKey(req, authUser);
    const existing = cachedFeed.find((v) => v.id === id);
    if (!existing) {
      return res.status(404).json({ error: 'Vidéo introuvable.' });
    }
    if (!canActorAccessVideo(existing, actorKey, authUser)) {
      return res.status(403).json({ error: 'Accès refusé à cette publication privée.' });
    }

    const bookmarked = Boolean(req.body?.bookmarked);
    const currentSet = new Set(cachedInteractions.bookmarkedBy[id] || []);
    const wasBookmarked = currentSet.has(actorKey);
    let delta = 0;

    if (bookmarked && !wasBookmarked) {
      currentSet.add(actorKey);
      delta = 1;
    } else if (!bookmarked && wasBookmarked) {
      currentSet.delete(actorKey);
      delta = -1;
    }

    cachedInteractions.bookmarkedBy[id] = Array.from(currentSet);
    saveInteractionsToDisk(cachedInteractions);

    let updatedVideo: VideoPost | null = null;
    const nextFeed = cachedFeed.map((v) => {
      if (v.id !== id) return v;
      updatedVideo = {
        ...v,
        bookmarksCount: Math.max(0, v.bookmarksCount + delta),
      };
      return updatedVideo;
    });
    saveFeedToDisk(nextFeed);
    return res.json(projectVideoForActor(updatedVideo!, actorKey));
  });

  // Idempotent per-actor follow (synced across feed videos & social directory)
  app.post('/api/feed/:id/follow', (req, res) => {
    const id = req.params.id;
    const authUser = getAuthUser(req);
    const actorKey = getActorKey(req, authUser);
    const existing = cachedFeed.find((v) => v.id === id);
    if (!existing) {
      return res.status(404).json({ error: 'Vidéo introuvable.' });
    }
    if (!canActorAccessVideo(existing, actorKey, authUser)) {
      return res.status(403).json({ error: 'Accès refusé à cette publication privée.' });
    }

    const followed = Boolean(req.body?.followed);
    const currentSet = new Set(cachedInteractions.followedBy[id] || []);
    if (followed) {
      currentSet.add(actorKey);
    } else {
      currentSet.delete(actorKey);
    }
    cachedInteractions.followedBy[id] = Array.from(currentSet);

    const targetHandleLower = existing.authorHandle.toLowerCase();
    if (!cachedInteractions.userFollows) cachedInteractions.userFollows = {};
    if (!cachedInteractions.userUnfollows) cachedInteractions.userUnfollows = {};
    const userFollowSet = new Set(cachedInteractions.userFollows[actorKey] || []);
    const userUnfollowSet = new Set(cachedInteractions.userUnfollows[actorKey] || []);
    if (followed) {
      userFollowSet.add(targetHandleLower);
      userUnfollowSet.delete(targetHandleLower);
    } else {
      userFollowSet.delete(targetHandleLower);
      userUnfollowSet.add(targetHandleLower);
    }
    cachedInteractions.userFollows[actorKey] = Array.from(userFollowSet);
    cachedInteractions.userUnfollows[actorKey] = Array.from(userUnfollowSet);

    saveInteractionsToDisk(cachedInteractions);
    if (followed && authUser) {
      pushRealNotification({
        targetHandle: existing.authorHandle,
        actor: authUser,
        kind: 'follow',
        videoId: id,
        message: `a commencé à vous suivre.`,
      });
    }

    return res.json(projectVideoForActor(existing, actorKey));
  });

  // Social Directory: Discover Creators, Follow ("Suivre") & Add Friends ("Amis")
  app.get('/api/social/people', (req, res) => {
    const authUser = getAuthUser(req);
    const actorKey = getActorKey(req, authUser);
    return res.json(buildCreatorDirectory(actorKey, authUser?.handle));
  });

  app.get('/api/creators/:handle', (req, res) => {
    syncUsersFromDisk();
    const authUser = getAuthUser(req);
    const actorKey = getActorKey(req, authUser);
    const rawParam = decodeURIComponent(String(req.params.handle || '')).trim();
    if (!rawParam) {
      return res.status(400).json({ error: 'Identifiant créateur manquant.' });
    }
    const targetHandle = normalizeCreatorHandle(rawParam);
    const targetLower = targetHandle.toLowerCase();
    const selfLower = authUser?.handle?.toLowerCase();
    const isSelf = Boolean(selfLower && selfLower === targetLower);

    // 1. Gather real creator metadata from owner account, registered creators, or public feed
    const isOwnerTarget = Boolean(
      targetLower === '@nexora' && cachedUsers.ownerAccount
    );
    const registeredCreator = Object.values(cachedUsers.creators).find(
      (acct) => acct.handle.toLowerCase() === targetLower
    );
    const creatorPublicVideosRaw = cachedFeed.filter(
      (vid) =>
        vid.authorHandle.toLowerCase() === targetLower &&
        (!vid.visibility || vid.visibility === 'everyone' || isSelf) &&
        !vid.isHiddenByAdmin
    );
    const firstPublicVid = creatorPublicVideosRaw[0];

    if (!isOwnerTarget && !registeredCreator && !firstPublicVid) {
      return res.status(404).json({ error: 'Profil introuvable sur NEXORA.' });
    }

    // 2. Real follower & following counts computed strictly from persisted social graph
    let followersCount = 0;
    const followerKeys = new Set<string>();
    for (const [fKey, list] of Object.entries(cachedInteractions.userFollows || {})) {
      if ((list || []).some((h) => h.toLowerCase() === targetLower)) {
        followerKeys.add(fKey.toLowerCase());
      }
    }
    followersCount = followerKeys.size;

    const targetFollowingHandles = new Set(
      (cachedInteractions.userFollows?.[targetLower] || []).map((h) => h.toLowerCase())
    );
    const followingCount = targetFollowingHandles.size;

    const actorFollowsSet = new Set(
      (cachedInteractions.userFollows?.[actorKey] || []).map((h) => h.toLowerCase())
    );
    const actorUnfollowsSet = new Set(
      (cachedInteractions.userUnfollows?.[actorKey] || []).map((h) => h.toLowerCase())
    );
    const actorFriendsSet = new Set(
      (cachedInteractions.userFriends?.[actorKey] || []).map((h) => h.toLowerCase())
    );
    const isFollowing =
      actorFollowsSet.has(targetLower) ||
      Boolean(firstPublicVid?.isFollowed && !actorUnfollowsSet.has(targetLower));
    const isFriend = actorFriendsSet.has(targetLower);
    const isFollower = Boolean(
      selfLower &&
        (cachedInteractions.userFollows?.[targetLower] || []).some(
          (h) => h.toLowerCase() === selfLower
        )
    );

    const displayName = isOwnerTarget
      ? cachedUsers.ownerAccount?.displayName || 'NEXORA'
      : registeredCreator?.displayName || firstPublicVid?.authorName || targetHandle;
    const bio = isOwnerTarget
      ? cachedUsers.ownerAccount?.bio || 'Compte officiel NEXORA'
      : registeredCreator?.bio || (firstPublicVid?.isOwner ? 'Compte officiel NEXORA' : '');
    const avatarUrl = isOwnerTarget
      ? cachedUsers.ownerAccount?.avatarUrl || firstPublicVid?.authorAvatar
      : registeredCreator?.avatarUrl || firstPublicVid?.authorAvatar;
    const isVerified = isOwnerTarget
      ? true
      : Boolean(registeredCreator?.isVerified || firstPublicVid?.authorVerified || firstPublicVid?.isOwner);
    const isProfessional = isOwnerTarget
      ? true
      : Boolean(registeredCreator?.isProfessional || firstPublicVid?.authorIsPro || firstPublicVid?.isOwner);
    const proCategory = isOwnerTarget
      ? cachedUsers.ownerAccount?.proCategory || 'Propriétaire & Fondateur'
      : registeredCreator?.proCategory || 'Créateur vidéo';

    const projectedVideos = creatorPublicVideosRaw
      .slice()
      .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
      .map((v) => projectVideoForActor(v, actorKey));

    const totalLikes = projectedVideos.reduce((sum, v) => sum + (v.likesCount || 0), 0);

    // Build creator's real directory context (for Abonnés / Abonnements lists inside modal)
    const dir = buildCreatorDirectory(actorKey, authUser?.handle);
    const dirByHandle = new Map(dir.people.map((p) => [p.handle.toLowerCase(), p]));
    const followersList = Array.from(followerKeys)
      .map((h) => dirByHandle.get(h))
      .filter((p): p is CreatorDirectoryItem => Boolean(p));
    const followingList = Array.from(targetFollowingHandles)
      .map((h) => dirByHandle.get(h))
      .filter((p): p is CreatorDirectoryItem => Boolean(p));

    const profile: CreatorDirectoryItem = {
      handle: isOwnerTarget ? '@nexora' : registeredCreator?.handle || firstPublicVid?.authorHandle || targetHandle,
      displayName,
      bio,
      avatarUrl,
      isVerified,
      isProfessional,
      proCategory,
      isOwner: isOwnerTarget || Boolean(firstPublicVid?.isOwner),
      followersCount,
      isFollowing,
      isFollower,
      isFriend,
    };

    return res.json({
      profile,
      isSelf,
      followersCount,
      followingCount,
      totalLikes,
      videosCount: projectedVideos.length,
      videos: projectedVideos,
      followersList,
      followingList,
    });
  });

  app.post('/api/social/follow', (req, res) => {
    const authUser = getAuthUser(req);
    const actorKey = getActorKey(req, authUser);
    const rawHandle = typeof req.body?.handle === 'string' ? req.body.handle : '';
    const targetHandle = normalizeCreatorHandle(rawHandle);
    const targetLower = targetHandle.toLowerCase();
    if (!rawHandle || targetLower === authUser?.handle.toLowerCase()) {
      return res.status(400).json({ error: 'Identifiant invalide.' });
    }

    const followed =
      typeof req.body?.followed === 'boolean'
        ? req.body.followed
        : !(cachedInteractions.userFollows?.[actorKey] || []).includes(targetLower);

    if (!cachedInteractions.userFollows) cachedInteractions.userFollows = {};
    if (!cachedInteractions.userUnfollows) cachedInteractions.userUnfollows = {};

    const followSet = new Set(cachedInteractions.userFollows[actorKey] || []);
    const unfollowSet = new Set(cachedInteractions.userUnfollows[actorKey] || []);

    if (followed) {
      followSet.add(targetLower);
      unfollowSet.delete(targetLower);
    } else {
      followSet.delete(targetLower);
      unfollowSet.add(targetLower);
      // Sync video-level followedBy too
      for (const vid of cachedFeed) {
        if (vid.authorHandle.toLowerCase() === targetLower && cachedInteractions.followedBy[vid.id]) {
          cachedInteractions.followedBy[vid.id] = cachedInteractions.followedBy[vid.id].filter(
            (k) => k !== actorKey
          );
        }
      }
    }

    cachedInteractions.userFollows[actorKey] = Array.from(followSet);
    cachedInteractions.userUnfollows[actorKey] = Array.from(unfollowSet);
    saveInteractionsToDisk(cachedInteractions);

    const summary = buildCreatorDirectory(actorKey, authUser?.handle);
    const targetFollowersCount = getCreatorRealFollowers(targetHandle);
    return res.json({
      ok: true,
      handle: targetHandle,
      isFollowing: followed,
      isFriend: (cachedInteractions.userFriends?.[actorKey] || []).includes(targetLower),
      targetFollowersCount,
      ...summary,
    });
  });

  app.post('/api/social/friend', (req, res) => {
    const authUser = getAuthUser(req);
    const actorKey = getActorKey(req, authUser);
    const rawHandle = typeof req.body?.handle === 'string' ? req.body.handle : '';
    const targetHandle = normalizeCreatorHandle(rawHandle);
    const targetLower = targetHandle.toLowerCase();
    if (!rawHandle || targetLower === authUser?.handle.toLowerCase()) {
      return res.status(400).json({ error: 'Identifiant invalide.' });
    }

    if (!cachedInteractions.userFriends) cachedInteractions.userFriends = {};
    if (!cachedInteractions.userFollows) cachedInteractions.userFollows = {};
    if (!cachedInteractions.userUnfollows) cachedInteractions.userUnfollows = {};

    const friendSet = new Set(cachedInteractions.userFriends[actorKey] || []);
    const isFriend =
      typeof req.body?.isFriend === 'boolean'
        ? req.body.isFriend
        : !friendSet.has(targetLower);

    if (isFriend) {
      friendSet.add(targetLower);
      // Adding a friend also follows them automatically
      const followSet = new Set(cachedInteractions.userFollows[actorKey] || []);
      followSet.add(targetLower);
      cachedInteractions.userFollows[actorKey] = Array.from(followSet);
      const unfollowSet = new Set(cachedInteractions.userUnfollows[actorKey] || []);
      unfollowSet.delete(targetLower);
      cachedInteractions.userUnfollows[actorKey] = Array.from(unfollowSet);
    } else {
      friendSet.delete(targetLower);
    }

    cachedInteractions.userFriends[actorKey] = Array.from(friendSet);
    saveInteractionsToDisk(cachedInteractions);

    const summary = buildCreatorDirectory(actorKey, authUser?.handle);
    return res.json({
      ok: true,
      handle: targetHandle,
      isFriend,
      isFollowing: (cachedInteractions.userFollows[actorKey] || []).includes(targetLower),
      ...summary,
    });
  });

  app.post('/api/feed/:id/comment', (req, res) => {
    const id = req.params.id;
    const authUser = getAuthUser(req);
    if (!authUser) {
      return res.status(401).json({
        error: 'Connectez-vous pour publier un commentaire.',
      });
    }
    if (authUser.role !== 'owner' && isCreatorSuspended(authUser.handle)) {
      return res.status(403).json({
        error: 'Votre compte est suspendu et ne peut pas commenter.',
      });
    }
    const text =
      typeof req.body?.text === 'string' ? req.body.text.trim().slice(0, 400) : '';
    if (!text) {
      return res.status(400).json({ error: 'Commentaire vide.' });
    }
    const rawParentId =
      typeof req.body?.parentId === 'string' ? req.body.parentId.trim().slice(0, 64) : '';
    const existingTarget = cachedFeed.find((v) => v.id === id);
    if (!existingTarget) {
      return res.status(404).json({ error: 'Vidéo introuvable.' });
    }
    if (!canActorAccessVideo(existingTarget, authUser.handle.toLowerCase(), authUser)) {
      return res.status(403).json({ error: 'Accès refusé à cette publication privée.' });
    }
    const parentComment = rawParentId
      ? existingTarget.comments.find((c) => c.id === rawParentId)
      : undefined;
    const replyToHandle =
      typeof req.body?.replyToHandle === 'string' && req.body.replyToHandle.trim().startsWith('@')
        ? req.body.replyToHandle.trim().slice(0, 50)
        : parentComment?.authorHandle;

    let updatedVideo: VideoPost | null = null;
    const newComment = {
      id: `c-${crypto.randomUUID().slice(0, 10)}`,
      authorHandle: authUser.handle,
      text,
      timeAgo: 'à l’instant',
      likes: 0,
      ...(parentComment ? { parentId: parentComment.id, replyToHandle } : {}),
    };
    const nextFeed = cachedFeed.map((v) => {
      if (v.id !== id) return v;
      updatedVideo = {
        ...v,
        commentsCount: v.commentsCount + 1,
        comments: [newComment, ...v.comments],
      };
      return updatedVideo;
    });
    if (!updatedVideo) {
      return res.status(404).json({ error: 'Vidéo introuvable.' });
    }
    const savedCommentVideo = updatedVideo as VideoPost;
    saveFeedToDisk(nextFeed);
    if (parentComment && parentComment.authorHandle.toLowerCase() !== authUser.handle.toLowerCase()) {
      pushRealNotification({
        targetHandle: parentComment.authorHandle,
        actor: authUser,
        kind: 'comment',
        videoId: id,
        message: `a répondu à votre commentaire : « ${text.slice(0, 60)} »`,
      });
    } else {
      pushRealNotification({
        targetHandle: savedCommentVideo.authorHandle,
        actor: authUser,
        kind: 'comment',
        videoId: id,
        message: `a commenté : « ${text.slice(0, 60)} »`,
      });
    }
    wsBroadcastAll({
      type: 'feed:counts',
      id,
      commentsCount: savedCommentVideo.commentsCount,
    });
    return res.json(
      projectVideoForActor(savedCommentVideo, authUser.handle.toLowerCase())
    );
  });

  app.delete('/api/feed/:id/comment/:commentId', (req, res) => {
    const authUser = getAuthUser(req);
    if (!authUser) {
      return res.status(401).json({ error: 'Authentification requise.' });
    }
    const { id, commentId } = req.params;
    const existing = cachedFeed.find((v) => v.id === id);
    if (!existing) {
      return res.status(404).json({ error: 'Vidéo introuvable.' });
    }
    const targetComment = existing.comments.find((c) => c.id === commentId);
    if (!targetComment) {
      return res.status(404).json({ error: 'Commentaire introuvable.' });
    }
    const canDelete =
      targetComment.authorHandle.toLowerCase() === authUser.handle.toLowerCase() ||
      existing.authorHandle.toLowerCase() === authUser.handle.toLowerCase();
    if (!canDelete) {
      return res.status(403).json({
        error: 'Vous ne pouvez supprimer que vos propres commentaires.',
      });
    }

    let updatedVideo: VideoPost | null = null;
    const nextFeed = cachedFeed.map((v) => {
      if (v.id !== id) return v;
      const nextComments = v.comments.filter(
        (c) => c.id !== commentId && c.parentId !== commentId
      );
      updatedVideo = {
        ...v,
        commentsCount: Math.max(0, nextComments.length),
        comments: nextComments,
      };
      return updatedVideo;
    });
    saveFeedToDisk(nextFeed);
    return res.json(
      projectVideoForActor(updatedVideo!, authUser.handle.toLowerCase())
    );
  });

  app.post('/api/feed/:id/comment/:commentId/like', (req, res) => {
    const { id, commentId } = req.params;
    const authUser = getAuthUser(req);
    const actorKey = getActorKey(req, authUser);
    const existing = cachedFeed.find((v) => v.id === id);
    if (!existing) {
      return res.status(404).json({ error: 'Vidéo introuvable.' });
    }
    if (!canActorAccessVideo(existing, actorKey, authUser)) {
      return res.status(403).json({ error: 'Accès refusé à cette publication privée.' });
    }
    if (!cachedInteractions.commentLikesBy) {
      cachedInteractions.commentLikesBy = {};
    }
    const key = `${id}:${commentId}`;
    const set = new Set(cachedInteractions.commentLikesBy[key] || []);
    const wasLiked = set.has(actorKey);
    const delta = wasLiked ? -1 : 1;
    if (wasLiked) {
      set.delete(actorKey);
    } else {
      set.add(actorKey);
    }
    cachedInteractions.commentLikesBy[key] = Array.from(set);
    saveInteractionsToDisk(cachedInteractions);

    let updatedVideo: VideoPost | null = null;
    const nextFeed = cachedFeed.map((v) => {
      if (v.id !== id) return v;
      updatedVideo = {
        ...v,
        comments: v.comments.map((c) =>
          c.id === commentId
            ? { ...c, likes: Math.max(0, (c.likes || 0) + delta) }
            : c
        ),
      };
      return updatedVideo;
    });
    saveFeedToDisk(nextFeed);
    return res.json(projectVideoForActor(updatedVideo!, actorKey));
  });

  // Real TikTok Pin / Unpin comment (only video creator or owner)
  app.post('/api/feed/:id/comment/:commentId/pin', (req, res) => {
    const { id, commentId } = req.params;
    const authUser = getAuthUser(req);
    if (!authUser) {
      return res.status(401).json({ error: 'Connectez-vous pour épingler un commentaire.' });
    }
    const existing = cachedFeed.find((v) => v.id === id);
    if (!existing) {
      return res.status(404).json({ error: 'Vidéo introuvable.' });
    }
    const actorLower = authUser.handle.toLowerCase();
    if (existing.authorHandle.toLowerCase() !== actorLower && authUser.role !== 'owner') {
      return res.status(403).json({ error: 'Seul le créateur peut épingler un commentaire.' });
    }
    const hasComment = (existing.comments || []).some((c) => c.id === commentId);
    if (!hasComment) {
      return res.status(404).json({ error: 'Commentaire introuvable.' });
    }
    if (!cachedInteractions.pinnedCommentByVideo) {
      cachedInteractions.pinnedCommentByVideo = {};
    }
    const currentlyPinned = cachedInteractions.pinnedCommentByVideo[id];
    if (currentlyPinned === commentId) {
      delete cachedInteractions.pinnedCommentByVideo[id];
    } else {
      cachedInteractions.pinnedCommentByVideo[id] = commentId;
    }
    saveInteractionsToDisk(cachedInteractions);
    return res.json({
      ok: true,
      pinnedCommentId: cachedInteractions.pinnedCommentByVideo[id] || null,
      video: projectVideoForActor(existing, actorLower),
    });
  });

  // Real interactive video Poll voting (persisted per actor)
  app.post('/api/feed/:id/poll/vote', (req, res) => {
    const { id } = req.params;
    const authUser = getAuthUser(req);
    const actorKey = getActorKey(req, authUser);
    const existing = cachedFeed.find((v) => v.id === id);
    if (!existing || !existing.poll || !Array.isArray(existing.poll.options)) {
      return res.status(404).json({ error: 'Sondage introuvable.' });
    }
    const optionIndex = Number(req.body?.optionIndex);
    if (!Number.isInteger(optionIndex) || optionIndex < 0 || optionIndex >= existing.poll.options.length) {
      return res.status(400).json({ error: 'Option de sondage invalide.' });
    }
    if (!cachedInteractions.pollVotesByVideo) {
      cachedInteractions.pollVotesByVideo = {};
    }
    if (!cachedInteractions.pollVotesByVideo[id]) {
      cachedInteractions.pollVotesByVideo[id] = {};
    }
    cachedInteractions.pollVotesByVideo[id][actorKey] = optionIndex;
    saveInteractionsToDisk(cachedInteractions);
    return res.json(projectVideoForActor(existing, actorKey));
  });

  app.post('/api/feed/:id/repost', (req, res) => {
    const id = req.params.id;
    const authUser = getAuthUser(req);
    const actorKey = getActorKey(req, authUser);
    const existing = cachedFeed.find((v) => v.id === id);
    if (!existing) {
      return res.status(404).json({ error: 'Vidéo introuvable.' });
    }
    if (!canActorAccessVideo(existing, actorKey, authUser)) {
      return res.status(403).json({ error: 'Accès refusé à cette publication privée.' });
    }
    if (!cachedInteractions.repostedBy) {
      cachedInteractions.repostedBy = {};
    }
    const repostSet = new Set(cachedInteractions.repostedBy[id] || []);
    const wasReposted = repostSet.has(actorKey);
    const wantRepost =
      typeof req.body?.reposted === 'boolean' ? req.body.reposted : !wasReposted;

    let delta = 0;
    if (wantRepost && !wasReposted) {
      repostSet.add(actorKey);
      delta = 1;
    } else if (!wantRepost && wasReposted) {
      repostSet.delete(actorKey);
      delta = -1;
    }
    cachedInteractions.repostedBy[id] = Array.from(repostSet);
    saveInteractionsToDisk(cachedInteractions);

    let updatedVideo: VideoPost | null = null;
    const nextFeed = cachedFeed.map((v) => {
      if (v.id !== id) return v;
      updatedVideo = {
        ...v,
        repostCount: Math.max(0, (v.repostCount ?? 0) + delta),
      };
      return updatedVideo;
    });
    saveFeedToDisk(nextFeed);
    return res.json(projectVideoForActor(updatedVideo!, actorKey));
  });

  // Real TikTok Pin / Unpin video (max 3 pinned videos per creator, persisted for ALL viewers)
  app.post('/api/feed/:id/pin', (req, res) => {
    const id = req.params.id;
    const authUser = getAuthUser(req);
    if (!authUser) {
      return res.status(401).json({ error: 'Connectez-vous pour épingler une vidéo.' });
    }
    const existing = cachedFeed.find((v) => v.id === id);
    if (!existing) {
      return res.status(404).json({ error: 'Vidéo introuvable.' });
    }
    const ownerHandle = authUser.handle.toLowerCase();
    if (existing.authorHandle.toLowerCase() !== ownerHandle && authUser.role !== 'owner') {
      return res.status(403).json({ error: 'Seul le créateur peut épingler cette vidéo.' });
    }
    if (!cachedInteractions.pinnedByUser) cachedInteractions.pinnedByUser = {};
    const targetAuthor = existing.authorHandle.toLowerCase();
    const list = Array.isArray(cachedInteractions.pinnedByUser[targetAuthor])
      ? [...cachedInteractions.pinnedByUser[targetAuthor]]
      : [];
    const wasPinned = list.includes(id);
    const nextList = wasPinned
      ? list.filter((pid) => pid !== id)
      : [id, ...list].slice(0, 3);
    cachedInteractions.pinnedByUser[targetAuthor] = nextList;
    saveInteractionsToDisk(cachedInteractions);
    return res.json({
      ok: true,
      pinned: !wasPinned,
      pinnedVideoIds: nextList,
      video: projectVideoForActor(existing, ownerHandle),
    });
  });

  // Real TikTok "Pas intéressé" (Not Interested) persisted per actor
  app.post('/api/feed/:id/not-interested', (req, res) => {
    const id = req.params.id;
    const authUser = getAuthUser(req);
    const actorKey = getActorKey(req, authUser);
    const existing = cachedFeed.find((v) => v.id === id);
    if (!existing) {
      return res.status(404).json({ error: 'Vidéo introuvable.' });
    }
    if (!cachedInteractions.notInterestedBy) cachedInteractions.notInterestedBy = {};
    const set = new Set(cachedInteractions.notInterestedBy[actorKey] || []);
    const undo = req.body?.undo === true;
    if (undo) {
      set.delete(id);
    } else {
      set.add(id);
    }
    cachedInteractions.notInterestedBy[actorKey] = Array.from(set).slice(-300);
    saveInteractionsToDisk(cachedInteractions);
    return res.json({ ok: true, hidden: !undo });
  });

  app.post('/api/feed/:id/share', (req, res) => {
    const id = req.params.id;
    const authUser = getAuthUser(req);
    const actorKey = getActorKey(req, authUser);
    const existing = cachedFeed.find((v) => v.id === id);
    if (!existing) {
      return res.status(404).json({ error: 'Vidéo introuvable.' });
    }
    if (!canActorAccessVideo(existing, actorKey, authUser)) {
      return res.status(403).json({ error: 'Accès refusé à cette publication privée.' });
    }
    let updatedVideo: VideoPost | null = null;
    const nextFeed = cachedFeed.map((v) => {
      if (v.id !== id) return v;
      updatedVideo = { ...v, sharesCount: v.sharesCount + 1 };
      return updatedVideo;
    });
    if (!updatedVideo) {
      return res.status(404).json({ error: 'Vidéo introuvable.' });
    }
    saveFeedToDisk(nextFeed);
    return res.json(projectVideoForActor(updatedVideo, actorKey));
  });

  // Real view counting: never count the creator's own views, and deduplicate per viewer
  app.post('/api/feed/:id/view', (req, res) => {
    const id = req.params.id;
    const authUser = getAuthUser(req);
    const actorKey = getActorKey(req, authUser);
    const existing = cachedFeed.find((v) => v.id === id);
    if (!existing) {
      return res.status(404).json({ error: 'Vidéo introuvable.' });
    }
    if (!canActorAccessVideo(existing, actorKey, authUser)) {
      return res.status(403).json({ error: 'Accès refusé à cette publication privée.' });
    }

    const isSelfView = Boolean(
      authUser &&
        existing.authorHandle.toLowerCase() === authUser.handle.toLowerCase()
    );
    if (isSelfView) {
      return res.json(projectVideoForActor(existing, actorKey));
    }

    if (!cachedInteractions.viewedBy) {
      cachedInteractions.viewedBy = {};
    }
    const viewedSet = new Set(cachedInteractions.viewedBy[id] || []);
    if (viewedSet.has(actorKey)) {
      return res.json(projectVideoForActor(existing, actorKey));
    }

    viewedSet.add(actorKey);
    cachedInteractions.viewedBy[id] = Array.from(viewedSet);
    saveInteractionsToDisk(cachedInteractions);

    let updatedVideo: VideoPost | null = null;
    const nextFeed = cachedFeed.map((v) => {
      if (v.id !== id) return v;
      updatedVideo = { ...v, viewsCount: v.viewsCount + 1 };
      return updatedVideo;
    });
    saveFeedToDisk(nextFeed);
    try {
      syncAutoPayoutForVideo(updatedVideo!);
    } catch {
      // Never block view counting on payout sync
    }
    wsBroadcastAll({
      type: 'feed:counts',
      id,
      viewsCount: updatedVideo!.viewsCount,
    });
    return res.json(projectVideoForActor(updatedVideo!, actorKey));
  });

  // Direct video/media attachment download endpoint with TikTok-style NEXORA logo watermark
  app.get('/api/feed/:id/download', async (req, res) => {
    const id = req.params.id.replace(/[^a-zA-Z0-9_-]/g, '');
    const video = cachedFeed.find((v) => v.id === id);
    const authUser = getAuthUser(req);
    const actorKey = getActorKey(req, authUser);
    if (!video) {
      return res.status(404).json({ error: 'Publication introuvable.' });
    }
    if (!canActorAccessVideo(video, actorKey, authUser)) {
      return res.status(403).json({ error: 'Accès refusé : cette publication est privée.' });
    }

    const safeAuthorSlug = (video.authorHandle || 'nexora')
      .replace(/^@/, '')
      .replace(/[^a-zA-Z0-9_-]/g, '')
      .slice(0, 24) || 'nexora';
    const handleHash = crypto
      .createHash('sha1')
      .update(`${WATERMARK_VERSION}:${video.authorHandle || '@nexora'}`)
      .digest('hex')
      .slice(0, 10);

    if (video.videoUrl && video.videoUrl.startsWith('/api/media/')) {
      const filename = video.videoUrl.slice('/api/media/'.length);
      if (/^[a-f0-9-]+\.(mp4|webm|mov|jpg|png|webp|gif)$/.test(filename)) {
        const filePath = path.resolve(UPLOADS_DIR, filename);
        if (filePath.startsWith(UPLOADS_DIR + path.sep) && fs.existsSync(filePath)) {
          const ext = (filename.split('.').pop() || 'mp4').toLowerCase();
          if (ext === 'mp4' || ext === 'webm' || ext === 'mov') {
            const cacheKey = `wm-vid-${filename.replace(/[^a-zA-Z0-9_-]/g, '_')}-${handleHash}`;
            const wmPath = await generateWatermarkedVideo(
              filePath,
              video.authorHandle || '@nexora',
              cacheKey
            );
            if (wmPath && fs.existsSync(wmPath)) {
              res.setHeader('Content-Type', 'video/mp4');
              res.setHeader('Cache-Control', 'private, max-age=3600');
              res.setHeader(
                'Content-Disposition',
                `attachment; filename="nexora-${safeAuthorSlug}-${id}.mp4"`
              );
              return res.sendFile(wmPath);
            }
          }
          res.setHeader(
            'Content-Disposition',
            `attachment; filename="nexora-${safeAuthorSlug}-${id}.${ext}"`
          );
          return res.sendFile(filePath);
        }
      }
    }

    if (video.imageUrl && video.imageUrl.startsWith('/api/media/')) {
      const filename = video.imageUrl.slice('/api/media/'.length);
      if (/^[a-f0-9-]+\.(mp4|webm|mov|jpg|png|webp|gif)$/.test(filename)) {
        const filePath = path.resolve(UPLOADS_DIR, filename);
        if (filePath.startsWith(UPLOADS_DIR + path.sep) && fs.existsSync(filePath)) {
          const ext = (filename.split('.').pop() || 'jpg').toLowerCase();
          if (ext === 'jpg' || ext === 'png' || ext === 'webp') {
            const cacheKey = `wm-img-${filename.replace(/[^a-zA-Z0-9_-]/g, '_')}-${handleHash}`;
            const wmImgPath = await generateWatermarkedImage(
              filePath,
              video.authorHandle || '@nexora',
              cacheKey,
              ext
            );
            if (wmImgPath && fs.existsSync(wmImgPath)) {
              res.setHeader('Cache-Control', 'private, max-age=3600');
              res.setHeader(
                'Content-Disposition',
                `attachment; filename="nexora-${safeAuthorSlug}-${id}.${ext}"`
              );
              return res.sendFile(wmImgPath);
            }
          }
          res.setHeader(
            'Content-Disposition',
            `attachment; filename="nexora-${safeAuthorSlug}-${id}.${ext}"`
          );
          return res.sendFile(filePath);
        }
      }
    }

    if (video.svgMarkup) {
      res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="nexora-${safeAuthorSlug}-${id}.svg"`
      );
      return res.send(video.svgMarkup);
    }

    return res.status(404).json({ error: 'Aucun fichier téléchargeable pour cette publication.' });
  });

  // 24h Stories endpoints
  app.get('/api/stories', (req, res) => {
    const now = Date.now();
    const active = cachedStories.filter((s) => s.expiresAt > now);
    if (active.length !== cachedStories.length) {
      saveStoriesToDisk(active);
    }
    const storiesHash = crypto
      .createHash('sha1')
      .update(active.map((s) => `${s.id}:${s.createdAt}`).join('|'))
      .digest('hex')
      .slice(0, 12);
    const etag = `W/"stories-${storiesHash}"`;
    res.setHeader('ETag', etag);
    res.setHeader('Cache-Control', 'public, max-age=15, must-revalidate');
    if (req.header('if-none-match') === etag) {
      return res.status(304).end();
    }
    return res.json(active);
  });

  app.post('/api/stories', (req, res) => {
    const rawAuthUser = getAuthUser(req);
    if (!rawAuthUser) {
      return res.status(401).json({
        error: 'Veuillez vous connecter pour publier une story.',
      });
    }
    const authUser = enrichSessionUser(rawAuthUser);
    const body =
      req.body && typeof req.body === 'object' && !Array.isArray(req.body)
        ? req.body
        : {};
    const videoUrl = sanitizeMediaUrl(body.videoUrl);
    const imageUrl = sanitizeMediaUrl(body.imageUrl);
    const textOverlay =
      typeof body.textOverlay === 'string'
        ? body.textOverlay.trim().slice(0, 240)
        : undefined;

    const mediaType: 'image' | 'video' | 'text' = videoUrl
      ? 'video'
      : imageUrl
        ? 'image'
        : 'text';

    if (mediaType === 'text' && !textOverlay) {
      return res.status(400).json({ error: 'Ajoutez une photo, vidéo ou un texte pour votre story.' });
    }

    const now = Date.now();
    const story: StoryItem = {
      id: `story-${crypto.randomUUID().slice(0, 12)}`,
      authorName: authUser.displayName,
      authorHandle: authUser.handle,
      authorAvatar: authUser.avatarUrl,
      authorVerified: Boolean(authUser.isVerified),
      authorIsPro: Boolean(authUser.isProfessional),
      mediaType,
      imageUrl,
      videoUrl,
      textOverlay,
      bgGradient:
        typeof body.bgGradient === 'string'
          ? body.bgGradient.slice(0, 120)
          : 'bg-gradient-to-br from-neutral-900 via-black to-[#FE2C55]/45',
      filterCss:
        typeof body.filterCss === 'string'
          ? body.filterCss.replace(/[^a-zA-Z0-9()%.,\s-]/g, '').slice(0, 120)
          : undefined,
      createdAt: now,
      expiresAt: now + 24 * 60 * 60 * 1000,
    };

    const nextStories = [story, ...cachedStories.filter((s) => s.expiresAt > now)];
    saveStoriesToDisk(nextStories);
    return res.json(story);
  });

  app.delete('/api/stories/:id', (req, res) => {
    const authUser = getAuthUser(req);
    if (!authUser) {
      return res.status(401).json({ error: 'Authentification requise.' });
    }
    const id = req.params.id;
    const existing = cachedStories.find((s) => s.id === id);
    if (!existing) {
      return res.status(404).json({ error: 'Story introuvable.' });
    }
    const canDelete =
      existing.authorHandle.toLowerCase() === authUser.handle.toLowerCase();
    if (!canDelete) {
      return res.status(403).json({
        error: 'Accès refusé : vous ne pouvez supprimer que vos propres stories.',
      });
    }

    if (
      existing.videoUrl &&
      !cachedFeed.some((v) => v.videoUrl === existing.videoUrl)
    ) {
      removeUploadedMediaFile(existing.videoUrl);
    }
    if (
      existing.imageUrl &&
      !cachedFeed.some((v) => v.imageUrl === existing.imageUrl)
    ) {
      removeUploadedMediaFile(existing.imageUrl);
    }

    const nextStories = cachedStories.filter((s) => s.id !== id);
    saveStoriesToDisk(nextStories);
    return res.json({ ok: true, deletedId: id });
  });

  // Real story reaction / reply delivered to author's inbox conversation
  app.post('/api/stories/:id/react', (req, res) => {
    const authUser = getAuthUser(req);
    if (!authUser) {
      return res.status(401).json({ error: 'Veuillez vous connecter pour réagir.' });
    }
    const emoji =
      typeof req.body?.emoji === 'string' && req.body.emoji.trim()
        ? req.body.emoji.trim().slice(0, 8)
        : '❤️';
    const story = cachedStories.find((s) => s.id === req.params.id && s.expiresAt > Date.now());
    if (!story) {
      return res.status(404).json({ error: 'Story introuvable ou expirée.' });
    }
    const selfLower = authUser.handle.toLowerCase();
    const authorLower = story.authorHandle.toLowerCase();
    if (selfLower !== authorLower) {
      const now = Date.now();
      const timeLabel = formatTimeShort();
      const text = `A réagi ${emoji} à votre story`;
      const existing = cachedConversations.find(
        (c) => c.participants.includes(selfLower) && c.participants.includes(authorLower)
      );
      if (existing) {
        const nextConvs = cachedConversations.map((c) =>
          c.id === existing.id
            ? {
                ...c,
                lastMessage: text,
                updatedAt: now,
                readAtBy: { ...c.readAtBy, [selfLower]: now },
                messages: [
                  ...c.messages,
                  {
                    id: `m-${crypto.randomUUID().slice(0, 10)}`,
                    senderHandle: selfLower,
                    text,
                    time: timeLabel,
                    createdAt: now,
                  },
                ],
              }
            : c
        );
        saveConversationsToDisk(nextConvs);
      } else {
        const conv: StoredConversation = {
          id: `t-${crypto.randomUUID().slice(0, 10)}`,
          participants: [selfLower, authorLower],
          participantNames: {
            [selfLower]: authUser.displayName,
            [authorLower]: story.authorName,
          },
          lastMessage: text,
          updatedAt: now,
          readAtBy: { [selfLower]: now },
          messages: [
            {
              id: `m-${crypto.randomUUID().slice(0, 10)}`,
              senderHandle: selfLower,
              text,
              time: timeLabel,
              createdAt: now,
            },
          ],
        };
        saveConversationsToDisk([conv, ...cachedConversations]);
      }
    }
    return res.json({ ok: true, emoji });
  });

  app.post('/api/stories/:id/reply', (req, res) => {
    const authUser = getAuthUser(req);
    if (!authUser) {
      return res.status(401).json({ error: 'Veuillez vous connecter pour répondre.' });
    }
    const rawText = typeof req.body?.text === 'string' ? req.body.text.trim().slice(0, 400) : '';
    if (!rawText) {
      return res.status(400).json({ error: 'Réponse vide.' });
    }
    const story = cachedStories.find((s) => s.id === req.params.id && s.expiresAt > Date.now());
    if (!story) {
      return res.status(404).json({ error: 'Story introuvable ou expirée.' });
    }
    const selfLower = authUser.handle.toLowerCase();
    const authorLower = story.authorHandle.toLowerCase();
    if (selfLower === authorLower) {
      return res.status(400).json({ error: 'Vous ne pouvez pas répondre à votre propre story.' });
    }
    const now = Date.now();
    const timeLabel = formatTimeShort();
    const text = `Réponse à votre story : ${rawText}`;
    const existing = cachedConversations.find(
      (c) => c.participants.includes(selfLower) && c.participants.includes(authorLower)
    );
    if (existing) {
      const nextConvs = cachedConversations.map((c) =>
        c.id === existing.id
          ? {
              ...c,
              lastMessage: text,
              updatedAt: now,
              readAtBy: { ...c.readAtBy, [selfLower]: now },
              messages: [
                ...c.messages,
                {
                  id: `m-${crypto.randomUUID().slice(0, 10)}`,
                  senderHandle: selfLower,
                  text,
                  time: timeLabel,
                  createdAt: now,
                },
              ],
            }
          : c
      );
      saveConversationsToDisk(nextConvs);
    } else {
      const conv: StoredConversation = {
        id: `t-${crypto.randomUUID().slice(0, 10)}`,
        participants: [selfLower, authorLower],
        participantNames: {
          [selfLower]: authUser.displayName,
          [authorLower]: story.authorName,
        },
        lastMessage: text,
        updatedAt: now,
        readAtBy: { [selfLower]: now },
        messages: [
          {
            id: `m-${crypto.randomUUID().slice(0, 10)}`,
            senderHandle: selfLower,
            text,
            time: timeLabel,
            createdAt: now,
          },
        ],
      };
      saveConversationsToDisk([conv, ...cachedConversations]);
    }
    return res.json({ ok: true });
  });

  // Persisted real Peer-to-Peer Messages endpoints
  app.get('/api/messages', (req, res) => {
    const authUser = getAuthUser(req);
    if (!authUser) {
      return res.json([]);
    }
    return res.json(projectThreadsForUser(authUser.handle));
  });

  app.post('/api/messages/start', (req, res) => {
    const authUser = getAuthUser(req);
    if (!authUser) {
      return res.status(401).json({
        error: 'Veuillez vous connecter pour envoyer un message.',
      });
    }
    const rawHandle = typeof req.body?.handle === 'string' ? req.body.handle : '';
    const targetHandle = normalizeCreatorHandle(rawHandle);
    const selfLower = authUser.handle.toLowerCase();
    const targetLower = targetHandle.toLowerCase();
    if (!rawHandle || targetLower === selfLower) {
      return res.status(400).json({ error: 'Destinataire invalide.' });
    }
    const displayName =
      typeof req.body?.displayName === 'string' && req.body.displayName.trim()
        ? req.body.displayName.trim().slice(0, 80)
        : targetHandle;

    const existing = cachedConversations.find(
      (c) => c.participants.includes(selfLower) && c.participants.includes(targetLower)
    );
    if (existing) {
      return res.json({
        threadId: existing.id,
        threads: projectThreadsForUser(authUser.handle),
      });
    }

    const now = Date.now();
    const newConv: StoredConversation = {
      id: `msg-${crypto.randomUUID().slice(0, 10)}`,
      participants: [selfLower, targetLower],
      participantNames: {
        [selfLower]: authUser.displayName,
        [targetLower]: displayName,
      },
      messages: [],
      lastMessage: 'Nouvelle discussion',
      updatedAt: now,
      readAtBy: { [selfLower]: now },
    };
    const nextConvs = [newConv, ...cachedConversations];
    saveConversationsToDisk(nextConvs);
    return res.json({
      threadId: newConv.id,
      threads: projectThreadsForUser(authUser.handle),
    });
  });

  app.post('/api/messages/:threadId/read', (req, res) => {
    const authUser = getAuthUser(req);
    if (!authUser) {
      return res.status(401).json({ error: 'Authentification requise.' });
    }
    const threadId = req.params.threadId;
    const selfLower = authUser.handle.toLowerCase();
    const conv = cachedConversations.find((c) => c.id === threadId);
    if (!conv) {
      return res.status(404).json({ error: 'Conversation introuvable.' });
    }
    if (!conv.participants.includes(selfLower)) {
      return res.status(403).json({ error: 'Accès refusé à cette conversation.' });
    }
    const nextConvs = cachedConversations.map((c) =>
      c.id === threadId
        ? { ...c, readAtBy: { ...c.readAtBy, [selfLower]: Date.now() } }
        : c
    );
    saveConversationsToDisk(nextConvs);
    return res.json(projectThreadsForUser(authUser.handle));
  });

  app.post('/api/messages/:threadId', (req, res) => {
    const authUser = getAuthUser(req);
    if (!authUser) {
      return res.status(401).json({
        error: 'Veuillez vous connecter pour envoyer un message.',
      });
    }
    const threadId = req.params.threadId;
    const selfLower = authUser.handle.toLowerCase();
    const text =
      typeof req.body?.text === 'string' ? req.body.text.trim().slice(0, 600) : '';
    if (!text) {
      return res.status(400).json({ error: 'Message vide.' });
    }
    const conv = cachedConversations.find((c) => c.id === threadId);
    if (!conv) {
      return res.status(404).json({ error: 'Conversation introuvable.' });
    }
    if (!conv.participants.includes(selfLower)) {
      return res.status(403).json({ error: 'Accès refusé à cette conversation.' });
    }

    const replyToId =
      typeof req.body?.replyToId === 'string' && req.body.replyToId.trim()
        ? req.body.replyToId.trim()
        : undefined;
    const replyToText =
      typeof req.body?.replyToText === 'string' && req.body.replyToText.trim()
        ? req.body.replyToText.trim().slice(0, 160)
        : undefined;

    const now = Date.now();
    const timeLabel = formatTimeShort();
    const nextConvs = cachedConversations.map((c) => {
      if (c.id !== threadId) return c;
      return {
        ...c,
        participantNames: {
          ...c.participantNames,
          [selfLower]: authUser.displayName,
        },
        lastMessage: text,
        updatedAt: now,
        readAtBy: { ...c.readAtBy, [selfLower]: now },
        messages: [
          ...c.messages,
          {
            id: `m-${crypto.randomUUID().slice(0, 10)}`,
            senderHandle: selfLower,
            text,
            time: timeLabel,
            createdAt: now,
            ...(replyToId ? { replyToId } : {}),
            ...(replyToText ? { replyToText } : {}),
          },
        ],
      };
    });
    saveConversationsToDisk(nextConvs);
    return res.json(projectThreadsForUser(authUser.handle));
  });

  app.post('/api/messages/:threadId/:msgId/react', (req, res) => {
    const authUser = getAuthUser(req);
    if (!authUser) {
      return res.status(401).json({ error: 'Authentification requise.' });
    }
    const { threadId, msgId } = req.params;
    const emoji =
      typeof req.body?.emoji === 'string' && req.body.emoji.trim()
        ? req.body.emoji.trim().slice(0, 8)
        : '❤️';
    const selfLower = authUser.handle.toLowerCase();
    const conv = cachedConversations.find((c) => c.id === threadId);
    if (!conv) {
      return res.status(404).json({ error: 'Conversation introuvable.' });
    }
    if (!conv.participants.includes(selfLower)) {
      return res.status(403).json({ error: 'Accès refusé.' });
    }
    const nextConvs = cachedConversations.map((c) => {
      if (c.id !== threadId) return c;
      return {
        ...c,
        messages: c.messages.map((m) => {
          if (m.id !== msgId) return m;
          const prev = m.reactions ? { ...m.reactions } : {};
          const list = Array.isArray(prev[emoji]) ? [...prev[emoji]] : [];
          if (list.includes(selfLower)) {
            const nextList = list.filter((h) => h !== selfLower);
            if (nextList.length === 0) delete prev[emoji];
            else prev[emoji] = nextList;
          } else {
            prev[emoji] = [...list, selfLower];
          }
          return { ...m, reactions: prev };
        }),
      };
    });
    saveConversationsToDisk(nextConvs);
    return res.json(projectThreadsForUser(authUser.handle));
  });

  // Payment Gateway Status, Real Checkout, Server-Side Verification & Webhook
  app.get('/api/payments/status', (_req, res) => {
    return res.json(getConfiguredProviders());
  });

  app.post('/api/payments/checkout', async (req, res) => {
    const authUser = getAuthUser(req);
    if (!authUser) {
      return res.status(401).json({
        error: 'Veuillez vous connecter pour effectuer un paiement.',
      });
    }
    const payerName =
      typeof req.body?.payerName === 'string' && req.body.payerName.trim()
        ? req.body.payerName.trim().slice(0, 80)
        : authUser.displayName || 'Utilisateur NEXORA';
    const rawCountry = normalizeCountryCode(req.body?.countryCode);
    if (!rawCountry) {
      return res.status(400).json({ error: 'Pays de facturation non reconnu.' });
    }
    const category = req.body?.category as OwnerRevenueCategory;
    if (!CATEGORY_LABELS[category]) {
      return res.status(400).json({ error: 'Catégorie de gain invalide.' });
    }
    const paymentMethodName =
      typeof req.body?.paymentMethodName === 'string' &&
      req.body.paymentMethodName.trim()
        ? req.body.paymentMethodName.trim().slice(0, 60)
        : 'Paiement mobile';
    const amountUsd = Number(req.body?.amountUsd);
    const originalAmountRaw = Number(req.body?.originalAmount);
    const originalCurrencySymbol =
      typeof req.body?.originalCurrencySymbol === 'string'
        ? req.body.originalCurrencySymbol.slice(0, 12)
        : '$';
    const payerPhoneOrRef =
      typeof req.body?.payerAccount === 'string'
        ? req.body.payerAccount.trim().slice(0, 80)
        : '';

    if (!Number.isFinite(amountUsd) || amountUsd < 0.5 || amountUsd > 50000) {
      return res.status(400).json({ error: 'Montant invalide (minimum 0,50 USD).' });
    }

    const roundedUsd = Math.round(amountUsd * 100) / 100;
    const currencyCode = getCountryCurrency(rawCountry);
    const appOrigin = getAppUrl(req);
    const ownerEmailForReceipt =
      cachedUsers.ownerAccount?.email ||
      process.env.OWNER_EMAIL?.trim() ||
      'receipts@nexora.app';
    const maskedRef = payerPhoneOrRef ? maskAccountString(payerPhoneOrRef) : undefined;
    const orderId = `NEX-${Date.now()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

    const cinetPayKey = process.env.CINETPAY_API_KEY?.trim();
    const cinetPaySiteId = process.env.CINETPAY_SITE_ID?.trim();
    const cinetPayCountries = ['CI', 'ML', 'SN', 'CM', 'GN'];
    if (cinetPayKey && cinetPaySiteId && cinetPayCountries.includes(rawCountry)) {
      try {
        const roundedLocal = Math.max(
          100,
          Math.round((Number.isFinite(originalAmountRaw) && originalAmountRaw > 0 ? originalAmountRaw : roundedUsd * 615) / 5) * 5
        );
        const cpRes = await fetch('https://api-checkout.cinetpay.com/v2/payment', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            apikey: cinetPayKey,
            site_id: cinetPaySiteId,
            transaction_id: orderId,
            amount: roundedLocal,
            currency: currencyCode,
            description: `NEXORA - ${CATEGORY_LABELS[category]}`,
            customer_name: payerName,
            customer_phone_number: payerPhoneOrRef || undefined,
            notify_url: `${appOrigin}/api/payments/webhook/cinetpay`,
            return_url: `${appOrigin}/?payment=success&provider=cinetpay&ref=${encodeURIComponent(orderId)}`,
            channels: 'ALL',
          }),
        });
        const cpData = (await cpRes.json().catch(() => null)) as {
          message?: string;
          data?: { payment_url?: string };
        } | null;
        if (cpData?.data?.payment_url) {
          savePaymentOrdersToDisk({
            ...cachedPaymentOrders,
            [orderId]: {
              id: orderId,
              provider: 'CinetPay',
              providerRef: orderId,
              payerHandle: authUser.handle,
              payerName,
              payerAccountMasked: maskedRef,
              countryCode: rawCountry,
              category,
              paymentMethodName,
              amountUsd: roundedUsd,
              originalAmount: roundedLocal,
              originalCurrencySymbol,
              currencyCode,
              status: 'pending',
              createdAt: Date.now(),
            },
          });
          return res.json({
            ok: true,
            mode: 'live',
            provider: 'CinetPay',
            checkoutUrl: cpData.data.payment_url,
            transactionId: orderId,
          });
        }
        return res.status(502).json({
          ok: false,
          mode: 'error',
          error: cpData?.message || 'CinetPay a refusé la création du paiement.',
        });
      } catch {
        return res.status(502).json({
          ok: false,
          mode: 'error',
          error: 'Impossible de joindre CinetPay pour le moment.',
        });
      }
    }

    const paystackKey = process.env.PAYSTACK_SECRET_KEY?.trim();
    const paystackCountries = ['NG', 'GH'];
    if (paystackKey && paystackCountries.includes(rawCountry)) {
      try {
        const localTotal =
          Number.isFinite(originalAmountRaw) && originalAmountRaw > 0
            ? Math.round(originalAmountRaw)
            : Math.round(roundedUsd * 1550);
        const amountMinor = Math.max(100, Math.round(localTotal * 100));
        const psRes = await fetch('https://api.paystack.co/transaction/initialize', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${paystackKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            email: authUser.email || ownerEmailForReceipt,
            reference: orderId,
            amount: amountMinor,
            currency: currencyCode,
            callback_url: `${appOrigin}/?payment=success&provider=paystack&ref=${encodeURIComponent(orderId)}`,
            metadata: { orderId, payerName, category, paymentMethodName },
          }),
        });
        const psData = (await psRes.json().catch(() => null)) as {
          status?: boolean;
          message?: string;
          data?: { authorization_url?: string; reference?: string };
        } | null;
        if (psData?.status && psData.data?.authorization_url) {
          const ref = psData.data.reference || orderId;
          savePaymentOrdersToDisk({
            ...cachedPaymentOrders,
            [orderId]: {
              id: orderId,
              provider: 'Paystack',
              providerRef: ref,
              payerHandle: authUser.handle,
              payerName,
              payerAccountMasked: maskedRef,
              countryCode: rawCountry,
              category,
              paymentMethodName,
              amountUsd: roundedUsd,
              originalAmount: localTotal,
              originalCurrencySymbol,
              currencyCode,
              status: 'pending',
              createdAt: Date.now(),
            },
          });
          return res.json({
            ok: true,
            mode: 'live',
            provider: 'Paystack',
            checkoutUrl: psData.data.authorization_url,
            transactionId: ref,
          });
        }
        return res.status(502).json({
          ok: false,
          mode: 'error',
          error: psData?.message || 'Paystack a refusé la création du paiement.',
        });
      } catch {
        return res.status(502).json({
          ok: false,
          mode: 'error',
          error: 'Impossible de joindre Paystack pour le moment.',
        });
      }
    }

    const stripeKey = process.env.STRIPE_SECRET_KEY?.trim();
    const stripeCountries = ['FR', 'ES', 'IT', 'DE', 'CA', 'US', 'BR', 'MA'];
    if (stripeKey && stripeCountries.includes(rawCountry)) {
      try {
        const localTotal =
          Number.isFinite(originalAmountRaw) && originalAmountRaw > 0
            ? Math.round(originalAmountRaw * 100) / 100
            : roundedUsd;
        const unitAmount = Math.max(50, Math.round(localTotal * 100));
        const params = new URLSearchParams({
          mode: 'payment',
          success_url: `${appOrigin}/?payment=success&provider=stripe&ref=${encodeURIComponent(orderId)}`,
          cancel_url: `${appOrigin}/?payment=cancelled`,
          'client_reference_id': orderId,
          'line_items[0][price_data][currency]': currencyCode.toLowerCase(),
          'line_items[0][price_data][product_data][name]': `NEXORA · ${CATEGORY_LABELS[category]}`,
          'line_items[0][price_data][unit_amount]': String(unitAmount),
          'line_items[0][quantity]': '1',
        });
        const stRes = await fetch('https://api.stripe.com/v1/checkout/sessions', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${stripeKey}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: params.toString(),
        });
        const stData = (await stRes.json().catch(() => null)) as {
          id?: string;
          url?: string;
          error?: { message?: string };
        } | null;
        if (stData?.url && stData?.id) {
          savePaymentOrdersToDisk({
            ...cachedPaymentOrders,
            [orderId]: {
              id: orderId,
              provider: 'Stripe',
              providerRef: stData.id,
              payerHandle: authUser.handle,
              payerName,
              payerAccountMasked: maskedRef,
              countryCode: rawCountry,
              category,
              paymentMethodName,
              amountUsd: roundedUsd,
              originalAmount: localTotal,
              originalCurrencySymbol,
              currencyCode,
              status: 'pending',
              createdAt: Date.now(),
            },
          });
          return res.json({
            ok: true,
            mode: 'live',
            provider: 'Stripe',
            checkoutUrl: stData.url,
            transactionId: orderId,
          });
        }
        return res.status(502).json({
          ok: false,
          mode: 'error',
          error: stData?.error?.message || 'Stripe a refusé la création du paiement.',
        });
      } catch {
        return res.status(502).json({
          ok: false,
          mode: 'error',
          error: 'Impossible de joindre Stripe pour le moment.',
        });
      }
    }

    // No live gateway configured for this country — never fake-credit balances
    const neededKeys = cinetPayCountries.includes(rawCountry)
      ? 'CINETPAY_API_KEY et CINETPAY_SITE_ID'
      : paystackCountries.includes(rawCountry)
        ? 'PAYSTACK_SECRET_KEY'
        : 'STRIPE_SECRET_KEY';
    return res.status(503).json({
      ok: false,
      mode: 'unconfigured',
      configured: false,
      error: `Le paiement réel n’est pas encore activé pour ${WORLD_COUNTRY_META_MAP[rawCountry]?.name || rawCountry}. Ajoutez vos clés marchands (${neededKeys}) dans les paramètres serveur.`,
    });
  });

  async function verifyOrderWithProvider(order: StoredPaymentOrder): Promise<{
    verified: boolean;
    alreadyPaid: boolean;
    ledger?: OwnerLedgerState | null;
    error?: string;
  }> {
    if (order.status === 'paid') {
      return { verified: true, alreadyPaid: true };
    }
    if (order.provider === 'CinetPay') {
      const apiKey = process.env.CINETPAY_API_KEY?.trim();
      const siteId = process.env.CINETPAY_SITE_ID?.trim();
      if (!apiKey || !siteId) {
        return { verified: false, alreadyPaid: false, error: 'Clés CinetPay non configurées.' };
      }
      const resCheck = await fetch('https://api-checkout.cinetpay.com/v2/payment/check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ apikey: apiKey, site_id: siteId, transaction_id: order.providerRef }),
      });
      const json = (await resCheck.json().catch(() => null)) as {
        code?: string;
        data?: { status?: string; amount?: number | string };
      } | null;
      if (json?.code === '00' && json?.data?.status === 'ACCEPTED') {
        const ledger = creditVerifiedPaymentOrder(order);
        return { verified: true, alreadyPaid: false, ledger };
      }
      return { verified: false, alreadyPaid: false, error: 'Paiement CinetPay non confirmé.' };
    }

    if (order.provider === 'Paystack') {
      const secret = process.env.PAYSTACK_SECRET_KEY?.trim();
      if (!secret) {
        return { verified: false, alreadyPaid: false, error: 'Clé Paystack non configurée.' };
      }
      const resCheck = await fetch(
        `https://api.paystack.co/transaction/verify/${encodeURIComponent(order.providerRef)}`,
        { headers: { Authorization: `Bearer ${secret}` } }
      );
      const json = (await resCheck.json().catch(() => null)) as {
        status?: boolean;
        data?: { status?: string };
      } | null;
      if (json?.status && json?.data?.status === 'success') {
        const ledger = creditVerifiedPaymentOrder(order);
        return { verified: true, alreadyPaid: false, ledger };
      }
      return { verified: false, alreadyPaid: false, error: 'Paiement Paystack non confirmé.' };
    }

    if (order.provider === 'Stripe') {
      const secret = process.env.STRIPE_SECRET_KEY?.trim();
      if (!secret) {
        return { verified: false, alreadyPaid: false, error: 'Clé Stripe non configurée.' };
      }
      const resCheck = await fetch(
        `https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(order.providerRef)}`,
        { headers: { Authorization: `Bearer ${secret}` } }
      );
      const json = (await resCheck.json().catch(() => null)) as {
        payment_status?: string;
      } | null;
      if (json?.payment_status === 'paid') {
        const ledger = creditVerifiedPaymentOrder(order);
        return { verified: true, alreadyPaid: false, ledger };
      }
      return { verified: false, alreadyPaid: false, error: 'Paiement Stripe non confirmé.' };
    }

    return { verified: false, alreadyPaid: false, error: 'Prestataire inconnu.' };
  }

  app.post('/api/payments/verify', async (req, res) => {
    const authUser = getAuthUser(req);
    const ref = typeof req.body?.ref === 'string' ? req.body.ref.trim() : '';
    if (!ref || !cachedPaymentOrders[ref]) {
      return res.status(404).json({ ok: false, error: 'Référence de paiement introuvable.' });
    }
    const order = cachedPaymentOrders[ref];
    if (
      authUser &&
      authUser.role !== 'owner' &&
      order.payerHandle.toLowerCase() !== authUser.handle.toLowerCase()
    ) {
      return res.status(403).json({ ok: false, error: 'Accès interdit à cette transaction.' });
    }
    try {
      const result = await verifyOrderWithProvider(order);
      if (!result.verified) {
        return res.status(402).json({ ok: false, error: result.error || 'Paiement en attente.' });
      }
      return res.json({
        ok: true,
        verified: true,
        alreadyPaid: result.alreadyPaid,
        provider: order.provider,
        ledger: authUser?.role === 'owner' ? result.ledger || cachedLedger : undefined,
      });
    } catch {
      return res.status(502).json({ ok: false, error: 'Vérification temporairement indisponible.' });
    }
  });

  app.post('/api/payments/webhook/cinetpay', async (req, res) => {
    const txId =
      typeof req.body?.cpm_trans_id === 'string'
        ? req.body.cpm_trans_id.trim()
        : typeof req.body?.transaction_id === 'string'
          ? req.body.transaction_id.trim()
          : '';
    if (!txId || !cachedPaymentOrders[txId]) {
      return res.status(200).json({ ok: true, ignored: true });
    }
    try {
      await verifyOrderWithProvider(cachedPaymentOrders[txId]);
    } catch {
      // Respond 200 to stop infinite webhook retries only when verified server-side later
    }
    return res.status(200).json({ ok: true });
  });

  // Owner earnings ledger (strictly verified Bearer/cookie session role === 'owner')
  app.get('/api/owner/ledger', (req, res) => {
    const authUser = getAuthUser(req);
    if (!authUser || authUser.role !== 'owner') {
      return res.status(403).json({ error: 'Accès réservé au propriétaire.' });
    }
    return res.json(cachedLedger);
  });

  app.post('/api/owner/connect', (req, res) => {
    const authUser = getAuthUser(req);
    if (!authUser || authUser.role !== 'owner') {
      return res.status(403).json({ error: 'Accès réservé au propriétaire.' });
    }
    const ownerName =
      typeof req.body?.ownerName === 'string' && req.body.ownerName.trim()
        ? req.body.ownerName.trim().slice(0, 80)
        : cachedLedger.config.ownerName;

    const ownerCountryCode =
      normalizeCountryCode(req.body?.ownerCountryCode) ||
      cachedLedger.config.ownerCountryCode;

    const rawAccounts =
      req.body?.payoutAccounts && typeof req.body.payoutAccounts === 'object'
        ? (req.body.payoutAccounts as Record<string, unknown>)
        : {};

    const cleanedAccounts: Record<string, string> = {
      ...cachedLedger.config.payoutAccounts,
    };
    for (const [k, v] of Object.entries(rawAccounts)) {
      if (typeof v === 'string') {
        const trimmed = v.trim().slice(0, 120);
        if (trimmed) {
          cleanedAccounts[k] = trimmed;
        } else {
          delete cleanedAccounts[k];
        }
      }
    }

    const updated: OwnerLedgerState = {
      ...cachedLedger,
      config: {
        ownerName,
        ownerCountryCode,
        payoutAccounts: cleanedAccounts,
      },
    };
    saveLedgerToDisk(updated);
    return res.json(updated);
  });

  app.post('/api/owner/withdraw', (req, res) => {
    const authUser = getAuthUser(req);
    if (!authUser || authUser.role !== 'owner') {
      return res.status(403).json({ error: 'Accès réservé au propriétaire.' });
    }
    const amountUsd = Number(req.body?.amountUsd);
    const paymentMethodName =
      typeof req.body?.paymentMethodName === 'string' &&
      req.body.paymentMethodName.trim()
        ? req.body.paymentMethodName.trim().slice(0, 60)
        : 'Orange Money';
    const destinationAccount =
      typeof req.body?.destinationAccount === 'string' &&
      req.body.destinationAccount.trim()
        ? req.body.destinationAccount.trim().slice(0, 100)
        : '';

    if (!destinationAccount) {
      return res.status(400).json({
        error:
          'Veuillez d’abord renseigner votre numéro ou compte dans Connecter mes paiements.',
      });
    }

    if (
      !Number.isFinite(amountUsd) ||
      amountUsd <= 0 ||
      amountUsd > cachedLedger.totalBalanceUsd + 0.01
    ) {
      return res.status(400).json({
        error: 'Montant de retrait supérieur au solde disponible.',
      });
    }

    const withdrawUsd = Math.min(
      cachedLedger.totalBalanceUsd,
      Math.round(amountUsd * 100) / 100
    );
    const remainingUsd = Math.max(
      0,
      Math.round((cachedLedger.totalBalanceUsd - withdrawUsd) * 100) / 100
    );

    const originalAmount = Number(req.body?.originalAmount) || withdrawUsd;
    const originalCurrencySymbol =
      typeof req.body?.originalCurrencySymbol === 'string'
        ? req.body.originalCurrencySymbol.slice(0, 12)
        : '$';

    const maskedAccount = maskAccountString(destinationAccount);

    const updated: OwnerLedgerState = {
      ...cachedLedger,
      totalBalanceUsd: remainingUsd,
      history: [
        {
          id: `ow-${Date.now()}`,
          date: formatNowFr(),
          payerName: `${cachedLedger.config.ownerName} (Retrait)`,
          category: 'withdrawal',
          categoryLabel: 'Demande de retrait propriétaire',
          amountUsd: withdrawUsd,
          originalAmount,
          originalCurrencySymbol,
          paymentMethodName,
          countryCode: cachedLedger.config.ownerCountryCode,
          kind: 'withdrawal',
          destinationAccount: maskedAccount,
          status: 'En attente',
        },
        ...cachedLedger.history,
      ],
    };

    saveLedgerToDisk(updated);
    return res.json({ ...updated, payoutStatus: 'pending_manual' });
  });

  // Isolated per-creator earnings endpoints (verified session matching handle)
  app.get('/api/creator/ledger', (req, res) => {
    const authUser = getAuthUser(req);
    if (!authUser) {
      return res.status(401).json({ error: 'Authentification requise.' });
    }
    const requestedHandle = normalizeCreatorHandle(
      typeof req.query?.handle === 'string' ? req.query.handle : authUser.handle
    );
    if (requestedHandle.toLowerCase() !== authUser.handle.toLowerCase()) {
      return res.status(403).json({ error: 'Accès interdit aux gains d’un autre compte.' });
    }
    const ledger = getCreatorLedgerReadOnly(
      requestedHandle,
      authUser.displayName,
      authUser.countryCode
    );
    return res.json(ledger);
  });

  app.post('/api/creator/earn', (req, res) => {
    const authUser = getAuthUser(req);
    if (!authUser) {
      return res.status(401).json({ error: 'Authentification requise.' });
    }
    const targetHandle = normalizeCreatorHandle(authUser.handle);
    const amountUsd = Number(req.body?.amountUsd);
    const sourceType = req.body?.sourceType === 'gift' ? 'gift' : 'video_reward';

    // All countries worldwide are open for both video rewards (+1 min) and LIVE gifts.

    const sourceLabel =
      typeof req.body?.sourceLabel === 'string' && req.body.sourceLabel.trim()
        ? req.body.sourceLabel.trim().slice(0, 80)
        : sourceType === 'gift'
          ? 'Cadeau reçu'
          : 'Récompense vidéos (+1 min)';

    if (!Number.isFinite(amountUsd) || amountUsd <= 0 || amountUsd > 10000) {
      return res.status(400).json({ error: 'Montant invalide.' });
    }

    const current = getCreatorLedgerReadOnly(
      targetHandle,
      authUser.displayName,
      authUser.countryCode
    );
    const roundedUsd = Math.round(amountUsd * 100) / 100;
    const updated: CreatorEarningsState = {
      ...current,
      creatorName: authUser.displayName,
      countryCode: authUser.countryCode,
      balanceUsd: Math.round((current.balanceUsd + roundedUsd) * 100) / 100,
      videoRewardsUsd:
        sourceType === 'video_reward'
          ? Math.round((current.videoRewardsUsd + roundedUsd) * 100) / 100
          : current.videoRewardsUsd,
      giftsReceivedUsd:
        sourceType === 'gift'
          ? Math.round((current.giftsReceivedUsd + roundedUsd) * 100) / 100
          : current.giftsReceivedUsd,
      history: [
        {
          id: `cr-${Date.now()}`,
          date: formatNowFr(),
          sourceLabel,
          amountUsd: roundedUsd,
          paymentMethodName: 'Solde créateur',
          kind: 'earning',
        },
        ...current.history,
      ],
    };

    cachedCreatorLedgers[updated.creatorHandle] = updated;
    saveCreatorLedgersToDisk(cachedCreatorLedgers);
    return res.json(updated);
  });

  // ── Creator automatic per-video payouts + rules + CSV download ──
  app.get('/api/creator/video-payouts', (req, res) => {
    const authUser = getAuthUser(req);
    if (!authUser) {
      return res.status(401).json({ error: 'Authentification requise.' });
    }
    const eligibility = evaluateCreatorEligibility(
      authUser.handle,
      authUser.role === 'owner'
    );
    const videos = buildVideoPayoutRowsForHandle(authUser.handle);
    const totalEarnedUsd = Math.round(videos.reduce((s, r) => s + r.earnedUsd, 0) * 100) / 100;
    const totalQualifiedViews = videos.reduce((s, r) => s + r.qualifiedViews, 0);
    const eligibleCount = videos.filter((r) => r.status === 'eligible').length;
    return res.json({
      rules: cachedPlatformRules,
      eligibility,
      summary: {
        totalVideos: videos.length,
        eligibleCount,
        totalQualifiedViews,
        totalEarnedUsd,
      },
      videos,
    });
  });

  app.post('/api/creator/video-payouts/sync', (req, res) => {
    const authUser = getAuthUser(req);
    if (!authUser) {
      return res.status(401).json({ error: 'Authentification requise.' });
    }
    const myVideos = cachedFeed.filter(
      (v) => v.authorHandle.toLowerCase() === authUser.handle.toLowerCase()
    );
    let totalCreditedUsd = 0;
    for (const v of myVideos) {
      totalCreditedUsd += syncAutoPayoutForVideo(v).creditedUsd;
    }
    const normalizedHandle = normalizeCreatorHandle(authUser.handle);
    const ledger = getCreatorLedgerReadOnly(
      normalizedHandle,
      authUser.displayName,
      authUser.countryCode
    );
    return res.json({
      ok: true,
      creditedUsd: Math.round(totalCreditedUsd * 100) / 100,
      ledger,
      videos: buildVideoPayoutRowsForHandle(authUser.handle),
    });
  });

  app.get('/api/creator/video-payouts/export.csv', (req, res) => {
    const authUser = getAuthUser(req);
    if (!authUser) {
      return res.status(401).json({ error: 'Authentification requise.' });
    }
    const rows = buildVideoPayoutRowsForHandle(authUser.handle);
    const statusLabel = (s: string) =>
      s === 'eligible'
        ? 'Eligible - Paiement auto actif'
        : s === 'pending_60s'
          ? 'Non eligible (< 60 s)'
          : s === 'paused'
            ? 'En pause'
            : 'Seuil createur non atteint';
    const header = [
      'Createur',
      'Video',
      'Duree (s)',
      'Vues totales',
      'Vues qualifiees',
      'RPM ($/1000)',
      'Gain auto ($)',
      'Statut',
    ]
      .map(csvSafeCell)
      .join(';');
    const lines = rows.map((r) =>
      [
        r.creatorHandle,
        r.title,
        r.durationSec,
        r.viewsCount,
        r.qualifiedViews,
        r.rpmUsd.toFixed(2),
        r.earnedUsd.toFixed(2),
        statusLabel(r.status),
      ]
        .map(csvSafeCell)
        .join(';')
    );
    const csv = '\uFEFF' + [header, ...lines].join('\r\n');
    const safeHandle = authUser.handle.replace(/[^a-zA-Z0-9_-]/g, '');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="nexora-paiements-${safeHandle}.csv"`
    );
    return res.send(csv);
  });

  // ── Owner global creator payouts overview, sync & CSV download ──
  app.get('/api/owner/creator-payouts', (req, res) => {
    if (!requireOwner(req, res)) return;
    const videos = buildVideoPayoutRowsForHandle();
    const byCreatorMap = new Map<
      string,
      {
        handle: string;
        name: string;
        videosCount: number;
        eligibleVideosCount: number;
        totalViews: number;
        qualifiedViews: number;
        autoEarnedUsd: number;
        balanceUsd: number;
        payoutMethodName?: string;
        payoutAccountMasked?: string;
      }
    >();
    for (const v of videos) {
      const key = v.creatorHandle.toLowerCase();
      const prev = byCreatorMap.get(key) || {
        handle: v.creatorHandle,
        name: v.creatorName,
        videosCount: 0,
        eligibleVideosCount: 0,
        totalViews: 0,
        qualifiedViews: 0,
        autoEarnedUsd: 0,
        balanceUsd: 0,
      };
      prev.videosCount += 1;
      if (v.status === 'eligible') prev.eligibleVideosCount += 1;
      prev.totalViews += v.viewsCount;
      prev.qualifiedViews += v.qualifiedViews;
      prev.autoEarnedUsd = Math.round((prev.autoEarnedUsd + v.earnedUsd) * 100) / 100;
      const led = cachedCreatorLedgers[normalizeCreatorHandle(v.creatorHandle)];
      if (led) {
        prev.balanceUsd = Math.round(led.balanceUsd * 100) / 100;
        prev.payoutMethodName = led.payoutMethodName;
        prev.payoutAccountMasked = led.payoutAccountMasked;
      }
      byCreatorMap.set(key, prev);
    }
    const creators = Array.from(byCreatorMap.values()).sort(
      (a, b) => b.autoEarnedUsd - a.autoEarnedUsd
    );
    return res.json({
      rules: cachedPlatformRules,
      totals: {
        creatorsCount: creators.length,
        videosCount: videos.length,
        eligibleVideosCount: videos.filter((v) => v.status === 'eligible').length,
        totalAutoEarnedUsd:
          Math.round(videos.reduce((s, v) => s + v.earnedUsd, 0) * 100) / 100,
      },
      creators,
      videos: videos.slice(0, 200),
    });
  });

  app.post('/api/owner/creator-payouts/sync', (req, res) => {
    if (!requireOwner(req, res)) return;
    let totalCreditedUsd = 0;
    let syncedCount = 0;
    for (const v of cachedFeed) {
      const r = syncAutoPayoutForVideo(v);
      totalCreditedUsd += r.creditedUsd;
      if (r.creditedUsd > 0) syncedCount += 1;
    }
    return res.json({
      ok: true,
      syncedVideos: syncedCount,
      creditedUsd: Math.round(totalCreditedUsd * 100) / 100,
    });
  });

  app.get('/api/owner/creator-payouts/export.csv', (req, res) => {
    if (!requireOwner(req, res)) return;
    const rows = buildVideoPayoutRowsForHandle();
    const header = [
      'Createur',
      'Nom',
      'ID Video',
      'Titre',
      'Duree (s)',
      'Vues totales',
      'Vues qualifiees',
      'RPM ($/1000)',
      'Gain auto ($)',
      'Solde createur ($)',
      'Moyen de paiement',
      'Statut',
    ]
      .map(csvSafeCell)
      .join(';');
    const lines = rows.map((r) => {
      const led = cachedCreatorLedgers[normalizeCreatorHandle(r.creatorHandle)];
      return [
        r.creatorHandle,
        r.creatorName,
        r.videoId,
        r.title,
        r.durationSec,
        r.viewsCount,
        r.qualifiedViews,
        r.rpmUsd.toFixed(2),
        r.earnedUsd.toFixed(2),
        (led?.balanceUsd ?? 0).toFixed(2),
        led?.payoutMethodName || 'Non configure',
        r.status,
      ]
        .map(csvSafeCell)
        .join(';');
    });
    const csv = '\uFEFF' + [header, ...lines].join('\r\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="nexora-paiements-tous-createurs.csv"'
    );
    return res.send(csv);
  });

  app.post('/api/creator/withdraw', (req, res) => {
    const authUser = getAuthUser(req);
    if (!authUser) {
      return res.status(401).json({ error: 'Authentification requise.' });
    }
    const targetHandle = normalizeCreatorHandle(authUser.handle);
    const amountUsd = Number(req.body?.amountUsd);
    const paymentMethodName =
      typeof req.body?.paymentMethodName === 'string' &&
      req.body.paymentMethodName.trim()
        ? req.body.paymentMethodName.trim().slice(0, 60)
        : 'Orange Money';
    const destinationAccount =
      typeof req.body?.destinationAccount === 'string' &&
      req.body.destinationAccount.trim()
        ? req.body.destinationAccount.trim().slice(0, 100)
        : '';

    if (!destinationAccount) {
      return res.status(400).json({
        error: 'Veuillez renseigner votre numéro ou compte de retrait.',
      });
    }

    const current = getCreatorLedgerReadOnly(
      targetHandle,
      authUser.displayName,
      authUser.countryCode
    );
    if (
      !Number.isFinite(amountUsd) ||
      amountUsd <= 0 ||
      amountUsd > current.balanceUsd + 0.01
    ) {
      return res.status(400).json({
        error: 'Montant de retrait supérieur à votre solde disponible.',
      });
    }

    const withdrawUsd = Math.min(
      current.balanceUsd,
      Math.round(amountUsd * 100) / 100
    );
    const maskedAccount = maskAccountString(destinationAccount);

    const updated: CreatorEarningsState = {
      ...current,
      countryCode: authUser.countryCode,
      balanceUsd: Math.max(
        0,
        Math.round((current.balanceUsd - withdrawUsd) * 100) / 100
      ),
      payoutAccountMasked: maskedAccount,
      payoutMethodName: paymentMethodName,
      history: [
        {
          id: `crw-${Date.now()}`,
          date: formatNowFr(),
          sourceLabel: `Demande de retrait ${paymentMethodName}`,
          amountUsd: withdrawUsd,
          paymentMethodName,
          destinationMasked: maskedAccount,
          kind: 'withdrawal',
          status: 'En attente',
        },
        ...current.history,
      ],
    };

    cachedCreatorLedgers[updated.creatorHandle] = updated;
    saveCreatorLedgersToDisk(cachedCreatorLedgers);
    return res.json({ ...updated, payoutStatus: 'pending_manual' });
  });

  // Server-side Nano Banana 3 layered SVG generation
  app.post('/api/layers/generate', async (req, res) => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      return res.status(400).json({
        error:
          'Clé API Gemini requise pour générer des calques IA. Configurez une clé payante dans Settings > Secrets.',
      });
    }

    const promptText =
      typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
    const imageBase64 =
      typeof req.body?.imageBase64 === 'string' ? req.body.imageBase64 : undefined;
    const mimeType =
      typeof req.body?.mimeType === 'string' ? req.body.mimeType : 'image/png';

    if (!promptText && !imageBase64) {
      return res
        .status(400)
        .json({ error: 'Veuillez fournir une description ou une image source.' });
    }

    try {
      const imageBetaAi = new GoogleGenAI({
        apiKey,
        apiVersion: 'v1beta',
        httpOptions: {
          timeout: 300_000,
          headers: { 'User-Agent': 'aistudio-build' },
        },
      });

      const inputContent = imageBase64
        ? [
            { type: 'image' as const, mime_type: mimeType, data: imageBase64 },
            {
              type: 'text' as const,
              text:
                promptText ||
                'Décompose cette composition en calques SVG distincts (<g>) avec textes modifiables.',
            },
          ]
        : `Crée un visuel vectoriel SVG structuré en calques <g> distincts (arrière-plan, formes principales, texte modifiable) pour une miniature ou sticker NEXORA : ${promptText}`;

      const interaction = await imageBetaAi.interactions.create({
        model: 'gemini-nano-banana-3',
        input: inputContent,
        generation_config: {
          image_config: { task: 'svg_layering' },
          thinking_level: 'medium',
        },
        store: false,
      });

      let svgContent: string | null = null;
      let previewDataUrl: string | null = null;

      for (const step of interaction.steps ?? []) {
        if (step.type === 'model_output') {
          for (const block of step.content ?? []) {
            if (
              block.type === 'image' &&
              block.data &&
              block.mime_type === 'image/svg+xml'
            ) {
              svgContent = sanitizeSvgMarkup(
                Buffer.from(block.data, 'base64').toString('utf-8')
              ) || null;
            } else if (block.type === 'image' && block.data) {
              const mType = block.mime_type || 'image/png';
              previewDataUrl = `data:${mType};base64,${block.data}`;
            }
          }
        }
      }

      if (!svgContent) {
        return res.status(502).json({
          error:
            'Aucun calque SVG retourné par le modèle. Vérifiez votre clé API payante dans Settings > Secrets.',
        });
      }

      return res.json({ svg: svgContent, previewDataUrl });
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Erreur lors de la génération SVG';
      const status =
        message.includes('403') || message.includes('PERMISSION_DENIED')
          ? 403
          : message.includes('429') || message.includes('RESOURCE_EXHAUSTED')
            ? 429
            : 500;
      return res.status(status).json({ error: message });
    }
  });

  // ── Real Coins Wallet, Recharge, Promote & Creator Shop (disk-persisted, 0 fake balance) ──
  interface CoinTx {
    id: string;
    type: 'recharge' | 'promote' | 'gift';
    amount: number;
    label: string;
    videoId?: string;
    priceUsd?: number;
    createdAt: number;
  }
  interface CoinsStore {
    wallets: Record<string, { balance: number; transactions: CoinTx[] }>;
    promotions: Array<{
      id: string;
      videoId: string;
      handle: string;
      goal: 'views' | 'followers' | 'profile';
      coinsSpent: number;
      durationHours: number;
      createdAt: number;
    }>;
  }
  interface ShopItem {
    id: string;
    sellerHandle: string;
    sellerName: string;
    title: string;
    description: string;
    priceUsd: number;
    imageUrl?: string;
    stock: number;
    createdAt: number;
  }
  interface ShopOrder {
    id: string;
    itemId: string;
    itemTitle: string;
    buyerHandle: string;
    sellerHandle: string;
    quantity: number;
    totalUsd: number;
    status: 'confirmed';
    createdAt: number;
  }
  interface ShopStore {
    items: ShopItem[];
    orders: ShopOrder[];
  }

  const COIN_PACKS = [
    { id: 'pack-70', coins: 70, priceUsd: 0.99, bonus: 0 },
    { id: 'pack-350', coins: 350, priceUsd: 4.99, bonus: 0 },
    { id: 'pack-700', coins: 700, priceUsd: 9.99, bonus: 25 },
    { id: 'pack-1400', coins: 1400, priceUsd: 19.99, bonus: 70 },
    { id: 'pack-3500', coins: 3500, priceUsd: 49.99, bonus: 200 },
  ] as const;

  const PROMOTE_PLANS = [
    { id: 'boost-24h', label: '24 h · Booster', coins: 150, durationHours: 24 },
    { id: 'boost-48h', label: '48 h · Croissance', coins: 300, durationHours: 48 },
    { id: 'boost-7d', label: '7 jours · Visibilité max', coins: 900, durationHours: 168 },
  ] as const;

  const readCoinsStore = (): CoinsStore =>
    loadJsonFromDisk<CoinsStore>(COINS_FILE_PATH, { wallets: {}, promotions: [] });

  const saveCoinsStore = (store: CoinsStore): void => {
    saveJsonToDisk(COINS_FILE_PATH, store);
  };

  const readShopStore = (): ShopStore =>
    loadJsonFromDisk<ShopStore>(SHOP_FILE_PATH, { items: [], orders: [] });

  const saveShopStore = (store: ShopStore): void => {
    saveJsonToDisk(SHOP_FILE_PATH, store);
  };

  app.get('/api/coins/wallet', (req, res) => {
    const authUser = getAuthUser(req);
    if (!authUser) {
      return res.json({
        authenticated: false,
        balance: 0,
        transactions: [],
        packs: COIN_PACKS,
        promotePlans: PROMOTE_PLANS,
        promotions: [],
      });
    }
    const handleLower = authUser.handle.toLowerCase();
    const store = readCoinsStore();
    const wallet = store.wallets[handleLower] || { balance: 0, transactions: [] };
    const myPromos = (store.promotions || []).filter((p) => p.handle === handleLower);
    return res.json({
      authenticated: true,
      balance: Math.max(0, Math.floor(wallet.balance || 0)),
      transactions: (wallet.transactions || []).slice(0, 50),
      packs: COIN_PACKS,
      promotePlans: PROMOTE_PLANS,
      promotions: myPromos.slice(0, 30),
    });
  });

  app.post('/api/coins/recharge', (req, res) => {
    const authUser = getAuthUser(req);
    if (!authUser) {
      return res.status(401).json({ error: 'Connectez-vous pour recharger vos pièces.' });
    }
    const packId = typeof req.body?.packId === 'string' ? req.body.packId : '';
    const pack = COIN_PACKS.find((p) => p.id === packId);
    if (!pack) {
      return res.status(400).json({ error: 'Pack de pièces invalide.' });
    }
    const handleLower = authUser.handle.toLowerCase();
    const store = readCoinsStore();
    const existing = store.wallets[handleLower] || { balance: 0, transactions: [] };
    const totalCoins = pack.coins + pack.bonus;
    const tx: CoinTx = {
      id: `ctx-${crypto.randomUUID().slice(0, 10)}`,
      type: 'recharge',
      amount: totalCoins,
      label: `Recharge ${pack.coins} pièces${pack.bonus ? ` (+${pack.bonus} bonus)` : ''}`,
      priceUsd: pack.priceUsd,
      createdAt: Date.now(),
    };
    const nextWallet = {
      balance: Math.max(0, Math.floor(existing.balance || 0)) + totalCoins,
      transactions: [tx, ...(existing.transactions || [])].slice(0, 100),
    };
    store.wallets[handleLower] = nextWallet;
    saveCoinsStore(store);
    return res.json({
      ok: true,
      balance: nextWallet.balance,
      transactions: nextWallet.transactions.slice(0, 50),
      added: totalCoins,
    });
  });

  app.post('/api/coins/promote', (req, res) => {
    const authUser = getAuthUser(req);
    if (!authUser) {
      return res.status(401).json({ error: 'Connectez-vous pour promouvoir une vidéo.' });
    }
    const videoId = typeof req.body?.videoId === 'string' ? req.body.videoId.trim() : '';
    const planId = typeof req.body?.planId === 'string' ? req.body.planId : '';
    const rawGoal = typeof req.body?.goal === 'string' ? req.body.goal : 'views';
    const goal: 'views' | 'followers' | 'profile' =
      rawGoal === 'followers' || rawGoal === 'profile' ? rawGoal : 'views';

    const plan = PROMOTE_PLANS.find((p) => p.id === planId);
    if (!plan) {
      return res.status(400).json({ error: 'Formule de promotion invalide.' });
    }
    const video = cachedFeed.find((v) => v.id === videoId);
    if (!video) {
      return res.status(404).json({ error: 'Vidéo introuvable.' });
    }
    const handleLower = authUser.handle.toLowerCase();
    if (video.authorHandle.toLowerCase() !== handleLower && authUser.role !== 'owner') {
      return res.status(403).json({ error: 'Vous ne pouvez promouvoir que vos propres vidéos.' });
    }
    const store = readCoinsStore();
    const existing = store.wallets[handleLower] || { balance: 0, transactions: [] };
    if ((existing.balance || 0) < plan.coins) {
      return res.status(400).json({
        error: `Solde insuffisant (${existing.balance || 0} pièces). Rechargez d'abord vos pièces.`,
        code: 'INSUFFICIENT_COINS',
      });
    }
    const tx: CoinTx = {
      id: `ctx-${crypto.randomUUID().slice(0, 10)}`,
      type: 'promote',
      amount: -plan.coins,
      label: `Promotion ${plan.label}`,
      videoId,
      createdAt: Date.now(),
    };
    const nextWallet = {
      balance: Math.max(0, existing.balance - plan.coins),
      transactions: [tx, ...(existing.transactions || [])].slice(0, 100),
    };
    store.wallets[handleLower] = nextWallet;
    const promo = {
      id: `prm-${crypto.randomUUID().slice(0, 10)}`,
      videoId,
      handle: handleLower,
      goal,
      coinsSpent: plan.coins,
      durationHours: plan.durationHours,
      createdAt: Date.now(),
    };
    store.promotions = [promo, ...(store.promotions || [])].slice(0, 200);
    saveCoinsStore(store);

    const nextFeed = cachedFeed.map((v) =>
      v.id === videoId ? { ...v, isPromoted: true, isSponsored: true } : v
    );
    saveFeedToDisk(nextFeed);

    return res.json({
      ok: true,
      balance: nextWallet.balance,
      transactions: nextWallet.transactions.slice(0, 50),
      promotion: promo,
    });
  });

  app.get('/api/shop/items', (req, res) => {
    const authUser = getAuthUser(req);
    const store = readShopStore();
    const myOrders = authUser
      ? (store.orders || []).filter(
          (o) =>
            o.buyerHandle === authUser.handle.toLowerCase() ||
            o.sellerHandle === authUser.handle.toLowerCase()
        )
      : [];
    return res.json({
      items: store.items || [],
      orders: myOrders.slice(0, 40),
    });
  });

  app.post('/api/shop/items', (req, res) => {
    const authUser = getAuthUser(req);
    if (!authUser) {
      return res.status(401).json({ error: 'Connectez-vous pour ajouter un article à la boutique.' });
    }
    const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 80) : '';
    const description =
      typeof req.body?.description === 'string' ? req.body.description.trim().slice(0, 300) : '';
    const priceUsd = Math.round(Number(req.body?.priceUsd) * 100) / 100;
    const stock = Math.max(1, Math.min(9999, Math.floor(Number(req.body?.stock) || 10)));
    const imageUrl = sanitizeMediaUrl(req.body?.imageUrl);
    if (!title || !Number.isFinite(priceUsd) || priceUsd <= 0 || priceUsd > 50000) {
      return res.status(400).json({ error: 'Titre et prix valides requis.' });
    }
    const store = readShopStore();
    const item: ShopItem = {
      id: `shp-${crypto.randomUUID().slice(0, 10)}`,
      sellerHandle: authUser.handle.toLowerCase(),
      sellerName: authUser.displayName,
      title,
      description,
      priceUsd,
      imageUrl,
      stock,
      createdAt: Date.now(),
    };
    store.items = [item, ...(store.items || [])];
    saveShopStore(store);
    return res.json({ ok: true, item, items: store.items });
  });

  app.delete('/api/shop/items/:id', (req, res) => {
    const authUser = getAuthUser(req);
    if (!authUser) {
      return res.status(401).json({ error: 'Connexion requise.' });
    }
    const store = readShopStore();
    const existing = store.items.find((i) => i.id === req.params.id);
    if (!existing) {
      return res.status(404).json({ error: 'Article introuvable.' });
    }
    if (existing.sellerHandle !== authUser.handle.toLowerCase() && authUser.role !== 'owner') {
      return res.status(403).json({ error: 'Suppression non autorisée.' });
    }
    store.items = store.items.filter((i) => i.id !== req.params.id);
    saveShopStore(store);
    return res.json({ ok: true, items: store.items });
  });

  app.post('/api/shop/orders', (req, res) => {
    const authUser = getAuthUser(req);
    if (!authUser) {
      return res.status(401).json({ error: 'Connectez-vous pour commander un article.' });
    }
    const itemId = typeof req.body?.itemId === 'string' ? req.body.itemId : '';
    const quantity = Math.max(1, Math.min(20, Math.floor(Number(req.body?.quantity) || 1)));
    const store = readShopStore();
    const item = store.items.find((i) => i.id === itemId);
    if (!item) {
      return res.status(404).json({ error: 'Article introuvable.' });
    }
    if (item.stock < quantity) {
      return res.status(400).json({ error: 'Stock insuffisant.' });
    }
    const order: ShopOrder = {
      id: `ord-${crypto.randomUUID().slice(0, 10)}`,
      itemId: item.id,
      itemTitle: item.title,
      buyerHandle: authUser.handle.toLowerCase(),
      sellerHandle: item.sellerHandle,
      quantity,
      totalUsd: Math.round(item.priceUsd * quantity * 100) / 100,
      status: 'confirmed',
      createdAt: Date.now(),
    };
    store.items = store.items.map((i) =>
      i.id === item.id ? { ...i, stock: Math.max(0, i.stock - quantity) } : i
    );
    store.orders = [order, ...(store.orders || [])].slice(0, 300);
    saveShopStore(store);
    return res.json({ ok: true, order, items: store.items, orders: store.orders });
  });

  const httpServer = http.createServer(app);

  // Real-time WebSocket server for LIVE broadcasts, viewer counts, chat & WebRTC signaling
  const wss = new WebSocketServer({ noServer: true });
  const allClients = new Map<
    string,
    { ws: WebSocket; user: AuthSessionUser | null; joinedRoomId: string | null }
  >();

  function broadcastAll(payload: Record<string, unknown>) {
    const raw = JSON.stringify(payload);
    for (const entry of allClients.values()) {
      if (entry.ws.readyState === WebSocket.OPEN) {
        entry.ws.send(raw);
      }
    }
  }
  wsBroadcastAll = broadcastAll;

  function broadcastRoom(room: LiveRoomInternal, payload: Record<string, unknown>, excludeId?: string) {
    const raw = JSON.stringify(payload);
    if (room.hostClientId !== excludeId && room.hostWs.readyState === WebSocket.OPEN) {
      room.hostWs.send(raw);
    }
    for (const [vid, vws] of room.viewers.entries()) {
      if (vid !== excludeId && vws.readyState === WebSocket.OPEN) {
        vws.send(raw);
      }
    }
  }

  function endRoomGame(room: LiveRoomInternal) {
    if (!room.activeGame) return;
    if (room.activeGame.timer) {
      clearTimeout(room.activeGame.timer);
      room.activeGame.timer = undefined;
    }
    if (room.activeGame.status === 'ended') return;
    room.activeGame.status = 'ended';
    broadcastRoom(room, {
      type: 'live:game',
      roomId: room.roomId,
      game: serializeGame(room),
    });
    broadcastAll({ type: 'live:rooms', rooms: getPublicLiveRooms() });
  }

  function leaveCurrentRoom(clientId: string) {
    const client = allClients.get(clientId);
    if (!client || !client.joinedRoomId) return;
    const room = liveRooms.get(client.joinedRoomId);
    client.joinedRoomId = null;
    if (!room) return;

    if (room.hostClientId === clientId) {
      const durationSec = Math.max(1, Math.round((Date.now() - room.startedAt) / 1000));
      const summary = {
        durationSec,
        peakViewers: room.peakViewers,
        likesCount: room.likesCount,
        totalGiftUsd: room.totalGiftUsd,
        uniqueViewsCount: room.uniqueViewerIds.size,
        totalViewEarningsUsd: Math.round(room.totalViewEarningsUsd * 100) / 100,
      };
      if (room.activeGame?.timer) {
        clearTimeout(room.activeGame.timer);
      }
      broadcastRoom(room, { type: 'live:ended', roomId: room.roomId, summary }, clientId);
      liveRooms.delete(room.roomId);
      broadcastAll({ type: 'live:rooms', rooms: getPublicLiveRooms() });
    } else if (room.viewers.delete(clientId)) {
      if (room.hostWs.readyState === WebSocket.OPEN) {
        room.hostWs.send(
          JSON.stringify({
            type: 'live:viewer-left',
            roomId: room.roomId,
            fromId: clientId,
          })
        );
      }
      broadcastRoom(room, {
        type: 'live:viewer-count',
        roomId: room.roomId,
        viewerCount: room.viewers.size,
      });
      broadcastAll({ type: 'live:rooms', rooms: getPublicLiveRooms() });
    }
  }

  wss.on('connection', (ws, req) => {
    const clientId = crypto.randomUUID().slice(0, 12);
    // Attempt cookie auth on upgrade if present
    const cookieHeader = req.headers.cookie || '';
    let initialUser: AuthSessionUser | null = null;
    const match = /nexora_session=([^;]+)/.exec(cookieHeader);
    if (match) {
      initialUser = verifySessionToken(safeDecodeCookieValue(match[1]));
    }

    allClients.set(clientId, { ws, user: initialUser, joinedRoomId: null });
    ws.send(
      JSON.stringify({
        type: 'ws:welcome',
        clientId,
        rooms: getPublicLiveRooms(),
      })
    );

    ws.on('message', (rawBuf) => {
      const client = allClients.get(clientId);
      if (!client) return;
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(rawBuf.toString('utf-8')) as Record<string, unknown>;
      } catch {
        return;
      }

      const type = String(msg.type || '');

      if (type === 'auth' && typeof msg.token === 'string') {
        const verified = verifySessionToken(msg.token);
        if (verified) client.user = verified;
        return;
      }

      if (type === 'live:list') {
        ws.send(JSON.stringify({ type: 'live:rooms', rooms: getPublicLiveRooms() }));
        return;
      }

      if (type === 'live:start') {
        if (!client.user) return;
        if (client.user.role !== 'owner' && !cachedPlatformRules.allowLiveStreaming) {
          ws.send(
            JSON.stringify({
              type: 'live:error',
              error: 'Les LIVE sont temporairement désactivés par l’administration NEXORA.',
            })
          );
          return;
        }
        if (client.user.role !== 'owner' && isCreatorSuspended(client.user.handle)) {
          ws.send(
            JSON.stringify({
              type: 'live:error',
              error: 'Votre compte est suspendu et ne peut pas démarrer de LIVE.',
            })
          );
          return;
        }
        const minLiveFollowers = cachedPlatformRules.minFollowersForLive ?? 1000;
        const hostFollowers = getCreatorRealFollowers(client.user.handle);
        if (client.user.role !== 'owner' && hostFollowers < minLiveFollowers) {
          ws.send(
            JSON.stringify({
              type: 'live:error',
              error: `Il faut au moins ${minLiveFollowers.toLocaleString('fr-FR')} abonnés pour lancer un LIVE (vous avez ${hostFollowers.toLocaleString('fr-FR')} abonné${hostFollowers > 1 ? 's' : ''}).`,
            })
          );
          return;
        }
        const enrichedHost = enrichSessionUser(client.user);
        leaveCurrentRoom(clientId);
        const roomId = `live-${crypto.randomUUID().slice(0, 10)}`;
        const title =
          typeof msg.title === 'string' && msg.title.trim()
            ? msg.title.trim().slice(0, 120)
            : `LIVE de ${enrichedHost.displayName}`;
        const validModes: LiveMode[] = ['cam', 'gaming', 'qa', 'colive', 'audio'];
        const liveMode: LiveMode = validModes.includes(msg.liveMode as LiveMode)
          ? (msg.liveMode as LiveMode)
          : 'cam';
        const gameCategory =
          typeof msg.gameCategory === 'string' && msg.gameCategory.trim()
            ? msg.gameCategory.trim().slice(0, 48)
            : undefined;
        const goalUsdRaw = Number(msg.goalUsd);
        const goal: LiveGoalState | undefined =
          Number.isFinite(goalUsdRaw) && goalUsdRaw > 0
            ? {
                targetUsd: Math.min(5000, Math.round(goalUsdRaw)),
                label:
                  typeof msg.goalLabel === 'string' && msg.goalLabel.trim()
                    ? msg.goalLabel.trim().slice(0, 60)
                    : 'Objectif de la communauté',
              }
            : undefined;
        const room: LiveRoomInternal = {
          roomId,
          hostClientId: clientId,
          hostWs: ws,
          hostHandle: enrichedHost.handle,
          hostName: enrichedHost.displayName,
          hostAvatar: enrichedHost.avatarUrl,
          hostVerified: Boolean(enrichedHost.isVerified),
          title,
          countryCode: enrichedHost.countryCode,
          liveMode,
          gameCategory,
          goal,
          gameScores: new Map(),
          startedAt: Date.now(),
          likesCount: 0,
          totalGiftUsd: 0,
          totalViewEarningsUsd: 0,
          uniqueViewerIds: new Set(),
          peakViewers: 0,
          viewers: new Map(),
          chatHistory: [],
        };
        liveRooms.set(roomId, room);
        client.joinedRoomId = roomId;
        ws.send(
          JSON.stringify({
            type: 'live:state',
            roomId,
            viewerCount: 0,
            likesCount: 0,
            totalGiftUsd: 0,
            uniqueViewsCount: 0,
            totalViewEarningsUsd: 0,
            chatHistory: [],
            hostName: room.hostName,
            hostHandle: room.hostHandle,
            hostAvatar: room.hostAvatar,
            hostVerified: room.hostVerified,
            countryCode: room.countryCode,
            liveMode: room.liveMode,
            gameCategory: room.gameCategory,
            goal: room.goal,
            poll: undefined,
            game: undefined,
            startedAt: room.startedAt,
            title: room.title,
          })
        );
        broadcastAll({ type: 'live:rooms', rooms: getPublicLiveRooms() });
        return;
      }

      if (type === 'live:stop') {
        const currentRoomId = client.joinedRoomId;
        const currentRoom = currentRoomId ? liveRooms.get(currentRoomId) : undefined;
        if (currentRoom && currentRoom.hostClientId === clientId) {
          const durationSec = Math.max(1, Math.round((Date.now() - currentRoom.startedAt) / 1000));
          ws.send(
            JSON.stringify({
              type: 'live:ended',
              roomId: currentRoom.roomId,
              summary: {
                durationSec,
                peakViewers: currentRoom.peakViewers,
                likesCount: currentRoom.likesCount,
                totalGiftUsd: currentRoom.totalGiftUsd,
                uniqueViewsCount: currentRoom.uniqueViewerIds.size,
                totalViewEarningsUsd: Math.round(currentRoom.totalViewEarningsUsd * 100) / 100,
              },
            })
          );
        }
        leaveCurrentRoom(clientId);
        return;
      }

      if (type === 'live:join' && typeof msg.roomId === 'string') {
        const room = liveRooms.get(msg.roomId);
        if (!room) {
          ws.send(JSON.stringify({ type: 'live:ended', roomId: msg.roomId }));
          return;
        }
        leaveCurrentRoom(clientId);
        room.viewers.set(clientId, ws);
        if (room.viewers.size > room.peakViewers) {
          room.peakViewers = room.viewers.size;
        }
        client.joinedRoomId = room.roomId;

        // Automatic LIVE view earning per unique spectator
        const viewerKey = client.user ? client.user.handle.toLowerCase() : clientId;
        if (
          clientId !== room.hostClientId &&
          !room.uniqueViewerIds.has(viewerKey) &&
          cachedPlatformRules.autoPayoutEnabled !== false
        ) {
          room.uniqueViewerIds.add(viewerKey);
          const liveRpm = Math.max(0, cachedPlatformRules.liveRpmUsdPer1000Viewers ?? 1.2);
          const viewDeltaUsd = Math.round(((1 / 1000) * liveRpm) * 10000) / 10000;
          if (viewDeltaUsd > 0) {
            room.totalViewEarningsUsd = Math.round((room.totalViewEarningsUsd + viewDeltaUsd) * 10000) / 10000;
            try {
              const hostHandleNorm = normalizeCreatorHandle(room.hostHandle);
              const curLedger = getCreatorLedgerReadOnly(
                hostHandleNorm,
                room.hostName,
                room.countryCode
              );
              const liveRowId = `live-views-${room.roomId}`;
              const existingIdx = curLedger.history.findIndex((h) => h.id === liveRowId);
              const row = {
                id: liveRowId,
                date: formatNowFr(),
                sourceLabel: `Gains vues LIVE (${room.uniqueViewerIds.size} spectateurs uniques)`,
                amountUsd: Math.round(room.totalViewEarningsUsd * 100) / 100,
                paymentMethodName: 'Paiement auto LIVE',
                kind: 'earning' as const,
                status: 'Confirmé' as const,
              };
              const nextHistory =
                existingIdx >= 0
                  ? curLedger.history.map((h, i) => (i === existingIdx ? row : h))
                  : [row, ...curLedger.history].slice(0, 150);
              cachedCreatorLedgers[hostHandleNorm] = {
                ...curLedger,
                balanceUsd: Math.round((curLedger.balanceUsd + viewDeltaUsd) * 10000) / 10000,
                videoRewardsUsd: Math.round((curLedger.videoRewardsUsd + viewDeltaUsd) * 10000) / 10000,
                history: nextHistory,
              };
              saveCreatorLedgersToDisk(cachedCreatorLedgers);
            } catch {
              // Never block live join on ledger write
            }
          }
          if (room.hostWs.readyState === WebSocket.OPEN) {
            room.hostWs.send(
              JSON.stringify({
                type: 'live:earnings',
                roomId: room.roomId,
                uniqueViewsCount: room.uniqueViewerIds.size,
                totalViewEarningsUsd: Math.round(room.totalViewEarningsUsd * 100) / 100,
                totalGiftUsd: room.totalGiftUsd,
              })
            );
          }
        }

        const joinerName = client.user?.displayName || 'Un spectateur';
        const joinerHandle = client.user?.handle || '@invite';
        const joinMsg: LiveChatMessage = {
          id: `lc-join-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          authorHandle: joinerHandle,
          authorName: joinerName,
          text: 'a rejoint',
          time: formatTimeShort(),
        };
        room.chatHistory = [...room.chatHistory.slice(-49), joinMsg];

        ws.send(
          JSON.stringify({
            type: 'live:state',
            roomId: room.roomId,
            viewerCount: room.viewers.size,
            likesCount: room.likesCount,
            totalGiftUsd: room.totalGiftUsd,
            uniqueViewsCount: room.uniqueViewerIds.size,
            totalViewEarningsUsd: Math.round(room.totalViewEarningsUsd * 100) / 100,
            chatHistory: room.chatHistory,
            previewFrame: room.previewFrame,
            hostName: room.hostName,
            hostHandle: room.hostHandle,
            hostAvatar: room.hostAvatar,
            hostVerified: room.hostVerified,
            countryCode: room.countryCode,
            liveMode: room.liveMode,
            gameCategory: room.gameCategory,
            goal: room.goal,
            poll: serializePoll(room.poll),
            game: serializeGame(room),
            startedAt: room.startedAt,
            title: room.title,
          })
        );

        broadcastRoom(
          room,
          {
            type: 'live:chat',
            roomId: room.roomId,
            message: joinMsg,
          },
          clientId
        );

        if (room.hostWs.readyState === WebSocket.OPEN) {
          room.hostWs.send(
            JSON.stringify({
              type: 'live:viewer-joined',
              roomId: room.roomId,
              fromId: clientId,
            })
          );
        }

        broadcastRoom(room, {
          type: 'live:viewer-count',
          roomId: room.roomId,
          viewerCount: room.viewers.size,
        });
        broadcastAll({ type: 'live:rooms', rooms: getPublicLiveRooms() });
        return;
      }

      if (type === 'live:like' && typeof msg.roomId === 'string') {
        const room = liveRooms.get(msg.roomId);
        if (!room) return;
        const rawCount = Number(msg.count);
        const count = Number.isFinite(rawCount) ? Math.min(5, Math.max(1, Math.floor(rawCount))) : 1;
        room.likesCount += count;
        broadcastRoom(room, {
          type: 'live:like',
          roomId: room.roomId,
          likesCount: room.likesCount,
          count,
          fromName: client.user?.displayName || 'Spectateur',
        });
        return;
      }

      if (type === 'live:leave') {
        leaveCurrentRoom(clientId);
        return;
      }

      if (type === 'live:frame' && typeof msg.roomId === 'string' && typeof msg.frameDataUrl === 'string') {
        const room = liveRooms.get(msg.roomId);
        if (!room || room.hostClientId !== clientId) return;
        if (!msg.frameDataUrl.startsWith('data:image/jpeg;base64,')) return;
        room.previewFrame = msg.frameDataUrl.slice(0, 180_000);
        broadcastRoom(
          room,
          {
            type: 'live:frame',
            roomId: room.roomId,
            frameDataUrl: room.previewFrame,
          },
          clientId
        );
        return;
      }

      if (type === 'live:quality' && typeof msg.roomId === 'string' && typeof msg.quality === 'string') {
        const room = liveRooms.get(msg.roomId);
        if (!room || !room.hostWs || room.hostWs.readyState !== WebSocket.OPEN) return;
        const cleanQuality = msg.quality.trim().toLowerCase();
        if (!['144p', '240p', '360p', '480p', '720p', '1080p'].includes(cleanQuality)) return;
        if (room.viewers.has(clientId)) {
          room.hostWs.send(
            JSON.stringify({
              type: 'live:quality',
              roomId: room.roomId,
              fromId: clientId,
              quality: cleanQuality,
            })
          );
        }
        return;
      }

      if (type === 'live:chat' && typeof msg.roomId === 'string' && typeof msg.text === 'string') {
        if (!client.user) return;
        const room = liveRooms.get(msg.roomId);
        if (!room) return;
        const cleanText = msg.text.trim().slice(0, 220);
        if (!cleanText) return;
        const chatMsg: LiveChatMessage = {
          id: `lc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          authorHandle: client.user.handle,
          authorName: client.user.displayName,
          text: cleanText,
          time: formatTimeShort(),
          isGift: Boolean(msg.isGift),
        };
        room.chatHistory = [...room.chatHistory.slice(-49), chatMsg];
        broadcastRoom(room, {
          type: 'live:chat',
          roomId: room.roomId,
          message: chatMsg,
        });
        return;
      }

      if (type === 'live:goal-update' && typeof msg.roomId === 'string') {
        const room = liveRooms.get(msg.roomId);
        if (!room || room.hostClientId !== clientId) return;
        const targetRaw = Number(msg.targetUsd);
        if (!Number.isFinite(targetRaw) || targetRaw <= 0) {
          room.goal = undefined;
        } else {
          room.goal = {
            targetUsd: Math.min(5000, Math.round(targetRaw)),
            label:
              typeof msg.label === 'string' && msg.label.trim()
                ? msg.label.trim().slice(0, 60)
                : 'Objectif de la communauté',
          };
        }
        broadcastRoom(room, {
          type: 'live:goal',
          roomId: room.roomId,
          goal: room.goal || null,
        });
        broadcastAll({ type: 'live:rooms', rooms: getPublicLiveRooms() });
        return;
      }

      if (type === 'live:poll-create' && typeof msg.roomId === 'string') {
        const room = liveRooms.get(msg.roomId);
        if (!room || room.hostClientId !== clientId) return;
        const question = typeof msg.question === 'string' ? msg.question.trim().slice(0, 140) : '';
        const rawOptions = Array.isArray(msg.options) ? msg.options : [];
        const cleanOptions = rawOptions
          .map((item) => (typeof item === 'string' ? item.trim().slice(0, 60) : ''))
          .filter(Boolean)
          .slice(0, 4);
        if (!question || cleanOptions.length < 2) return;
        room.poll = {
          id: `poll-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          question,
          options: cleanOptions.map((label, idx) => ({
            id: `opt-${idx}`,
            label,
            votes: 0,
          })),
          totalVotes: 0,
          closed: false,
          createdAt: Date.now(),
          votedBy: new Map(),
        };
        broadcastRoom(room, {
          type: 'live:poll',
          roomId: room.roomId,
          poll: serializePoll(room.poll),
        });
        broadcastAll({ type: 'live:rooms', rooms: getPublicLiveRooms() });
        return;
      }

      if (type === 'live:poll-vote' && typeof msg.roomId === 'string' && typeof msg.optionId === 'string') {
        const room = liveRooms.get(msg.roomId);
        if (!room || !room.poll || room.poll.closed) return;
        if (typeof msg.pollId === 'string' && msg.pollId !== room.poll.id) return;
        const voterKey = client.user?.handle.toLowerCase() || clientId;
        if (room.poll.votedBy.has(voterKey)) return;
        const option = room.poll.options.find((o) => o.id === msg.optionId);
        if (!option) return;
        room.poll.votedBy.set(voterKey, option.id);
        option.votes += 1;
        room.poll.totalVotes += 1;
        broadcastRoom(room, {
          type: 'live:poll',
          roomId: room.roomId,
          poll: serializePoll(room.poll),
        });
        return;
      }

      if (type === 'live:poll-close' && typeof msg.roomId === 'string') {
        const room = liveRooms.get(msg.roomId);
        if (!room || room.hostClientId !== clientId || !room.poll) return;
        room.poll.closed = true;
        broadcastRoom(room, {
          type: 'live:poll',
          roomId: room.roomId,
          poll: serializePoll(room.poll),
        });
        broadcastAll({ type: 'live:rooms', rooms: getPublicLiveRooms() });
        return;
      }

      if (type === 'live:game-start' && typeof msg.roomId === 'string') {
        const room = liveRooms.get(msg.roomId);
        if (!room || room.hostClientId !== clientId) return;
        if (room.activeGame?.timer) {
          clearTimeout(room.activeGame.timer);
        }
        const kind = msg.kind === 'tap_challenge' ? 'tap_challenge' : 'quiz';
        const durationSecRaw = Number(msg.durationSec);
        const durationSec = Number.isFinite(durationSecRaw)
          ? Math.min(90, Math.max(15, Math.round(durationSecRaw)))
          : kind === 'quiz'
            ? 25
            : 30;
        const now = Date.now();
        if (kind === 'quiz') {
          const question = typeof msg.question === 'string' ? msg.question.trim().slice(0, 180) : '';
          const rawOptions = Array.isArray(msg.options) ? msg.options : [];
          const options = rawOptions
            .map((item) => (typeof item === 'string' ? item.trim().slice(0, 80) : ''))
            .filter(Boolean)
            .slice(0, 4);
          const correctIndexRaw = Number(msg.correctIndex);
          if (
            !question ||
            options.length < 2 ||
            !Number.isInteger(correctIndexRaw) ||
            correctIndexRaw < 0 ||
            correctIndexRaw >= options.length
          ) {
            return;
          }
          room.activeGame = {
            id: `game-${now}-${Math.random().toString(36).slice(2, 6)}`,
            kind: 'quiz',
            title:
              typeof msg.title === 'string' && msg.title.trim()
                ? msg.title.trim().slice(0, 60)
                : 'Quiz Rapide LIVE',
            category:
              typeof msg.category === 'string' && msg.category.trim()
                ? msg.category.trim().slice(0, 32)
                : 'Culture',
            question,
            options,
            correctIndex: correctIndexRaw,
            currentTaps: 0,
            startedAt: now,
            endsAt: now + durationSec * 1000,
            status: 'active',
            answeredBy: new Set(),
          };
        } else {
          const targetRaw = Number(msg.targetTaps);
          const targetTaps = Number.isFinite(targetRaw)
            ? Math.min(5000, Math.max(20, Math.round(targetRaw)))
            : 100;
          room.activeGame = {
            id: `game-${now}-${Math.random().toString(36).slice(2, 6)}`,
            kind: 'tap_challenge',
            title:
              typeof msg.title === 'string' && msg.title.trim()
                ? msg.title.trim().slice(0, 60)
                : 'Défi Cœurs Communauté',
            targetTaps,
            currentTaps: 0,
            startedAt: now,
            endsAt: now + durationSec * 1000,
            status: 'active',
            answeredBy: new Set(),
          };
        }
        const gameId = room.activeGame.id;
        room.activeGame.timer = setTimeout(() => {
          if (room.activeGame?.id === gameId && room.activeGame.status === 'active') {
            endRoomGame(room);
          }
        }, durationSec * 1000);
        broadcastRoom(room, {
          type: 'live:game',
          roomId: room.roomId,
          game: serializeGame(room),
        });
        broadcastAll({ type: 'live:rooms', rooms: getPublicLiveRooms() });
        return;
      }

      if (type === 'live:game-answer' && typeof msg.roomId === 'string') {
        const room = liveRooms.get(msg.roomId);
        const game = room?.activeGame;
        if (!room || !game || game.kind !== 'quiz' || game.status !== 'active') return;
        if (typeof msg.gameId === 'string' && msg.gameId !== game.id) return;
        if (Date.now() > game.endsAt) {
          endRoomGame(room);
          return;
        }
        const playerHandle = client.user?.handle || `@invite-${clientId.slice(0, 4)}`;
        const playerName = client.user?.displayName || 'Spectateur';
        const playerKey = playerHandle.toLowerCase();
        if (game.answeredBy.has(playerKey)) return;
        const choiceIndex = Number(msg.optionIndex);
        if (!Number.isInteger(choiceIndex) || choiceIndex < 0 || !game.options || choiceIndex >= game.options.length) {
          return;
        }
        game.answeredBy.add(playerKey);
        const isCorrect = choiceIndex === game.correctIndex;
        let pointsAwarded = 0;
        if (isCorrect) {
          const totalMs = Math.max(1000, game.endsAt - game.startedAt);
          const remainingRatio = Math.max(0, Math.min(1, (game.endsAt - Date.now()) / totalMs));
          pointsAwarded = Math.round(100 + remainingRatio * 150);
          const existing = room.gameScores.get(playerKey);
          room.gameScores.set(playerKey, {
            handle: playerHandle,
            name: playerName,
            score: (existing?.score || 0) + pointsAwarded,
          });
        }
        ws.send(
          JSON.stringify({
            type: 'live:game-result',
            roomId: room.roomId,
            gameId: game.id,
            choiceIndex,
            isCorrect,
            pointsAwarded,
            correctIndex: game.correctIndex,
          })
        );
        broadcastRoom(room, {
          type: 'live:game',
          roomId: room.roomId,
          game: serializeGame(room),
        });
        return;
      }

      if (type === 'live:game-tap' && typeof msg.roomId === 'string') {
        const room = liveRooms.get(msg.roomId);
        const game = room?.activeGame;
        if (!room || !game || game.kind !== 'tap_challenge' || game.status !== 'active') return;
        if (typeof msg.gameId === 'string' && msg.gameId !== game.id) return;
        const rawCount = Number(msg.count);
        const count = Number.isFinite(rawCount) ? Math.min(5, Math.max(1, Math.floor(rawCount))) : 1;
        game.currentTaps += count;
        room.likesCount += count;
        const playerHandle = client.user?.handle || `@invite-${clientId.slice(0, 4)}`;
        const playerName = client.user?.displayName || 'Spectateur';
        const playerKey = playerHandle.toLowerCase();
        const existing = room.gameScores.get(playerKey);
        room.gameScores.set(playerKey, {
          handle: playerHandle,
          name: playerName,
          score: (existing?.score || 0) + count,
        });
        if (game.targetTaps && game.currentTaps >= game.targetTaps) {
          endRoomGame(room);
        } else {
          broadcastRoom(room, {
            type: 'live:game',
            roomId: room.roomId,
            game: serializeGame(room),
          });
        }
        broadcastRoom(room, {
          type: 'live:like',
          roomId: room.roomId,
          likesCount: room.likesCount,
          count,
          fromName: playerName,
        });
        return;
      }

      if (type === 'live:game-stop' && typeof msg.roomId === 'string') {
        const room = liveRooms.get(msg.roomId);
        if (!room || room.hostClientId !== clientId || !room.activeGame) return;
        endRoomGame(room);
        return;
      }

      if (
        (type === 'rtc:offer' || type === 'rtc:answer' || type === 'rtc:ice') &&
        typeof msg.roomId === 'string' &&
        typeof msg.targetId === 'string'
      ) {
        const room = liveRooms.get(msg.roomId);
        if (!room) return;
        const targetWs =
          msg.targetId === room.hostClientId
            ? room.hostWs
            : room.viewers.get(msg.targetId);
        if (targetWs && targetWs.readyState === WebSocket.OPEN) {
          targetWs.send(
            JSON.stringify({
              type,
              roomId: room.roomId,
              fromId: clientId,
              sdp: msg.sdp,
              candidate: msg.candidate,
            })
          );
        }
      }
    });

    ws.on('close', () => {
      leaveCurrentRoom(clientId);
      allClients.delete(clientId);
    });
  });

  // Authoritative LIVE Gift endpoint: splits 50% to host (in ALL countries worldwide) and 50% to platform owner,
  // and broadcasts the live gift banner + chat message in real time to the room.
  app.post('/api/live/gift', (req, res) => {
    const authUser = getAuthUser(req);
    if (!authUser) {
      return res.status(401).json({ error: 'Connectez-vous pour envoyer un cadeau LIVE.' });
    }
    const roomId = typeof req.body?.roomId === 'string' ? req.body.roomId.trim() : '';
    const giftId = typeof req.body?.giftId === 'string' ? req.body.giftId.trim() : '';
    const rawQty = Number(req.body?.quantity);
    const quantity = Number.isFinite(rawQty) ? Math.min(99, Math.max(1, Math.floor(rawQty))) : 1;
    const gift = findLiveGiftById(giftId);
    if (!gift) {
      return res.status(400).json({ error: 'Cadeau LIVE invalide.' });
    }
    const room = liveRooms.get(roomId);
    if (!room) {
      return res.status(404).json({ error: 'Ce LIVE est terminé ou introuvable.' });
    }

    const totalGiftUsd = Math.round(gift.usd * quantity * 100) / 100;
    const hostHandle = normalizeCreatorHandle(room.hostHandle);
    const hostShareUsd = Math.round(totalGiftUsd * LIVE_GIFT_HOST_SHARE * 100) / 100;
    const ownerShareUsd = Math.round((totalGiftUsd - hostShareUsd) * 100) / 100;

    // 1. Credit the LIVE host (allowed in ALL world countries — LIVE gifts pay everywhere!)
    const currentHostLedger = getCreatorLedgerReadOnly(
      hostHandle,
      room.hostName,
      room.countryCode
    );
    const updatedHostLedger: CreatorEarningsState = {
      ...currentHostLedger,
      creatorName: room.hostName,
      countryCode: room.countryCode,
      balanceUsd: Math.round((currentHostLedger.balanceUsd + hostShareUsd) * 100) / 100,
      giftsReceivedUsd:
        Math.round((currentHostLedger.giftsReceivedUsd + hostShareUsd) * 100) / 100,
      history: [
        {
          id: `lg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          date: formatNowFr(),
          sourceLabel: `${gift.emoji} ${quantity} x ${gift.label} · ${authUser.displayName}`,
          amountUsd: hostShareUsd,
          paymentMethodName: 'Cadeau LIVE (50%)',
          kind: 'earning',
        },
        ...currentHostLedger.history,
      ],
    };
    cachedCreatorLedgers[updatedHostLedger.creatorHandle] = updatedHostLedger;
    saveCreatorLedgersToDisk(cachedCreatorLedgers);

    // 2. Credit the platform owner ledger with the platform share
    const updatedOwnerLedger: OwnerLedgerState = {
      ...cachedLedger,
      totalBalanceUsd: Math.round((cachedLedger.totalBalanceUsd + ownerShareUsd) * 100) / 100,
      breakdownUsd: {
        ...cachedLedger.breakdownUsd,
        live_gifts:
          Math.round((cachedLedger.breakdownUsd.live_gifts + ownerShareUsd) * 100) / 100,
      },
      history: [
        {
          id: `ol-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          date: formatNowFr(),
          payerName: `${authUser.displayName} → ${room.hostName}`,
          category: 'live_gifts',
          categoryLabel: `Cadeau LIVE · ${quantity} x ${gift.label}`,
          amountUsd: ownerShareUsd,
          originalAmount: totalGiftUsd,
          originalCurrencySymbol: '$',
          paymentMethodName: 'NEXORA LIVE',
          countryCode: authUser.countryCode,
          kind: 'incoming',
        },
        ...cachedLedger.history,
      ],
    };
    saveLedgerToDisk(updatedOwnerLedger);

    // 3. Update room stats & broadcast gift + chat message in real time
    room.totalGiftUsd = Math.round((room.totalGiftUsd + totalGiftUsd) * 100) / 100;
    const chatMsg: LiveChatMessage = {
      id: `lc-gift-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      authorHandle: authUser.handle,
      authorName: authUser.displayName,
      text: `a envoyé ${quantity} x ${gift.label} ${gift.emoji}`,
      time: formatTimeShort(),
      isGift: true,
      giftEmoji: gift.emoji,
      giftLabel: `${quantity} x ${gift.label}`,
      giftAmountUsd: totalGiftUsd,
    };
    room.chatHistory = [...room.chatHistory.slice(-49), chatMsg];

    broadcastRoom(room, {
      type: 'live:chat',
      roomId: room.roomId,
      message: chatMsg,
    });
    broadcastRoom(room, {
      type: 'live:gift',
      roomId: room.roomId,
      gift: { ...gift, label: quantity > 1 ? `${quantity} x ${gift.label}` : gift.label, usd: totalGiftUsd },
      fromName: authUser.displayName,
      fromHandle: authUser.handle,
      hostShareUsd,
      totalGiftUsd: room.totalGiftUsd,
    });
    broadcastAll({ type: 'live:rooms', rooms: getPublicLiveRooms() });

    return res.json({
      ok: true,
      gift,
      roomId: room.roomId,
      hostHandle: room.hostHandle,
      hostName: room.hostName,
      hostShareUsd,
      ownerShareUsd,
      totalGiftUsd: room.totalGiftUsd,
      message: chatMsg,
    });
  });

  // Real persistent Studio Contests & Campaigns participation backed by disk JSON
  const CONTESTS_FILE_PATH = path.resolve(DATA_DIR, '.nexora-contests.json');
  let cachedContests: Record<string, string[]> = loadJsonFromDisk(CONTESTS_FILE_PATH, {});

  app.get('/api/studio/contests', (req, res) => {
    const authUser = getAuthUser(req);
    const actor = authUser ? normalizeCreatorHandle(authUser.handle) : '';
    const joinedIds: string[] = [];
    const counts: Record<string, number> = {};
    for (const [contestId, participants] of Object.entries(cachedContests)) {
      const unique = Array.isArray(participants) ? Array.from(new Set(participants)) : [];
      counts[contestId] = unique.length;
      if (actor && unique.includes(actor)) joinedIds.push(contestId);
    }
    return res.json({ joinedIds, counts });
  });

  app.post('/api/studio/contests/toggle', (req, res) => {
    const authUser = getAuthUser(req);
    if (!authUser) {
      return res.status(401).json({ error: 'Connectez-vous pour rejoindre un concours.' });
    }
    const contestId =
      typeof req.body?.contestId === 'string' ? req.body.contestId.trim().slice(0, 64) : '';
    if (!contestId) {
      return res.status(400).json({ error: 'Concours invalide.' });
    }
    const actor = normalizeCreatorHandle(authUser.handle);
    const current = new Set(Array.isArray(cachedContests[contestId]) ? cachedContests[contestId] : []);
    let joined = false;
    if (current.has(actor)) {
      current.delete(actor);
      joined = false;
    } else {
      current.add(actor);
      joined = true;
    }
    cachedContests = { ...cachedContests, [contestId]: Array.from(current) };
    saveJsonToDisk(CONTESTS_FILE_PATH, cachedContests);

    const joinedIds: string[] = [];
    const counts: Record<string, number> = {};
    for (const [cid, participants] of Object.entries(cachedContests)) {
      const unique = Array.isArray(participants) ? Array.from(new Set(participants)) : [];
      counts[cid] = unique.length;
      if (unique.includes(actor)) joinedIds.push(cid);
    }
    return res.json({ ok: true, contestId, joined, joinedIds, counts });
  });

  // =========================================================================
  // REAL SOUND LIBRARY, AUDIO UPLOAD, VIDEO AUDIO EXTRACTION & FFMPEG STUDIO
  // =========================================================================
  interface StoredSoundTrack {
    id: string;
    title: string;
    artist: string;
    authorHandle: string;
    audioUrl: string;
    filename: string;
    durationSec: number;
    license: 'original' | 'cc' | 'licensed';
    createdAt: number;
  }

  let cachedSounds: StoredSoundTrack[] = loadJsonFromDisk<StoredSoundTrack[]>(SOUNDS_FILE_PATH, []);

  function saveSoundsToDisk(next: StoredSoundTrack[]) {
    cachedSounds = next;
    saveJsonToDisk(SOUNDS_FILE_PATH, next);
  }

  function probeAudioInfo(filePath: string): Promise<{ durationSec: number; hasAudio: boolean }> {
    return new Promise((resolve) => {
      execFile(
        'ffprobe',
        [
          '-v', 'error',
          '-select_streams', 'a:0',
          '-show_streams',
          '-show_format',
          '-of', 'json',
          filePath,
        ],
        { timeout: 10_000 },
        (err, stdout) => {
          if (err || !stdout) {
            resolve({ durationSec: 0, hasAudio: false });
            return;
          }
          try {
            const parsed = JSON.parse(stdout) as {
              streams?: Array<{ codec_type?: string; duration?: string }>;
              format?: { duration?: string };
            };
            const hasAudio = Array.isArray(parsed.streams) && parsed.streams.length > 0;
            const dur = Number(parsed.format?.duration || parsed.streams?.[0]?.duration || 0);
            resolve({
              hasAudio,
              durationSec: Number.isFinite(dur) && dur > 0 ? Math.max(1, Math.round(dur)) : 0,
            });
          } catch {
            resolve({ durationSec: 0, hasAudio: false });
          }
        }
      );
    });
  }

  function resolveLocalMediaFile(rawUrl: string | undefined): string | null {
    if (!rawUrl || typeof rawUrl !== 'string') return null;
    const clean = rawUrl.trim().split('?')[0];
    const matchBucket = clean.match(/^\/api\/media\/(videos|thumbnails|avatars|sounds)\/([a-zA-Z0-9._-]+)$/);
    if (matchBucket) {
      const dir = getBucketDir(matchBucket[1]);
      const full = path.resolve(dir, matchBucket[2]);
      if (full.startsWith(UPLOADS_DIR + path.sep) && fs.existsSync(full)) return full;
      return null;
    }
    const matchLegacy = clean.match(/^\/api\/media\/([a-zA-Z0-9._-]+)$/);
    if (matchLegacy) {
      const full = path.resolve(UPLOADS_DIR, matchLegacy[1]);
      if (full.startsWith(UPLOADS_DIR + path.sep) && fs.existsSync(full)) return full;
      return null;
    }
    return null;
  }

  function buildAtempoFilter(speed: number): string {
    const safe = Math.max(0.5, Math.min(2.0, speed));
    return `atempo=${safe.toFixed(3)}`;
  }

  // Real sound upload (raw binary stream up to 15 MB, verified with ffprobe)
  app.post('/api/sounds/upload', (req, res) => {
    const authUser = getAuthUser(req);
    if (!authUser) {
      return res.status(401).json({ error: 'Connectez-vous pour importer un son.' });
    }
    const titleRaw = typeof req.query.title === 'string' ? req.query.title.trim() : '';
    const artistRaw = typeof req.query.artist === 'string' ? req.query.artist.trim() : '';
    const licenseRaw = typeof req.query.license === 'string' ? req.query.license.trim() : 'original';
    const license: 'original' | 'cc' | 'licensed' =
      licenseRaw === 'cc' || licenseRaw === 'licensed' ? licenseRaw : 'original';
    const rawCt = (req.header('content-type') || '').split(';')[0].trim().toLowerCase();
    const isVoiceover = req.query.purpose === 'voiceover';
    const extHint =
      rawCt.includes('mpeg') || rawCt.includes('mp3')
        ? 'mp3'
        : rawCt.includes('mp4') || rawCt.includes('m4a')
          ? 'm4a'
          : rawCt.includes('aac')
            ? 'aac'
            : rawCt.includes('wav')
              ? 'wav'
              : rawCt.includes('ogg')
                ? 'ogg'
                : 'webm';

    const maxBytes = 15 * 1024 * 1024;
    const tmpPath = path.resolve(UPLOADS_DIR, `tmp-audio-${crypto.randomUUID()}.${extHint}`);
    let totalBytes = 0;
    let aborted = false;
    const outStream = fs.createWriteStream(tmpPath);

    const cleanup = () => {
      try {
        if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
      } catch {}
    };

    req.on('data', (chunk: Buffer) => {
      if (aborted) return;
      totalBytes += chunk.length;
      if (totalBytes > maxBytes) {
        aborted = true;
        outStream.destroy();
        cleanup();
        req.pause();
        if (!res.headersSent) {
          res.status(413).json({ error: 'Audio trop volumineux (max 15 Mo).' });
        }
        return;
      }
      outStream.write(chunk);
    });

    req.on('error', () => {
      aborted = true;
      outStream.destroy();
      cleanup();
    });

    req.on('end', () => {
      if (aborted) return;
      outStream.end(async () => {
        if (totalBytes < 128) {
          cleanup();
          return res.status(400).json({ error: 'Fichier audio vide ou invalide.' });
        }
        const info = await probeAudioInfo(tmpPath);
        if (!info.hasAudio) {
          cleanup();
          return res.status(400).json({ error: 'Aucune piste audio détectée dans ce fichier.' });
        }
        const outFilename = `${crypto.randomUUID()}.mp3`;
        const finalPath = path.resolve(SOUNDS_BUCKET_DIR, outFilename);
        const transcoded = await runFfmpeg(
          ['-y', '-i', tmpPath, '-vn', '-acodec', 'libmp3lame', '-b:a', '128k', '-ac', '2', finalPath],
          45_000
        );
        cleanup();
        if (!transcoded || !fs.existsSync(finalPath)) {
          return res.status(500).json({ error: 'Impossible de convertir le fichier audio.' });
        }
        const finalInfo = await probeAudioInfo(finalPath);
        const audioUrl = `/api/media/sounds/${outFilename}`;
        if (isVoiceover) {
          return res.status(201).json({
            ok: true,
            audioUrl,
            durationSec: finalInfo.durationSec || info.durationSec || 1,
          });
        }
        const soundId = `snd-${crypto.randomUUID().slice(0, 10)}`;
        const entry: StoredSoundTrack = {
          id: soundId,
          title: (titleRaw || `Son de ${authUser.displayName}`).slice(0, 80),
          artist: (artistRaw || authUser.displayName || authUser.handle).slice(0, 60),
          authorHandle: normalizeCreatorHandle(authUser.handle),
          audioUrl,
          filename: outFilename,
          durationSec: finalInfo.durationSec || info.durationSec || 1,
          license,
          createdAt: Date.now(),
        };
        saveSoundsToDisk([entry, ...cachedSounds]);
        return res.status(201).json({
          ok: true,
          sound: {
            id: entry.id,
            title: entry.title,
            artist: entry.artist,
            authorHandle: entry.authorHandle,
            audioUrl: entry.audioUrl,
            durationSec: entry.durationSec,
            source: 'library',
            license: entry.license,
            usageCount: 0,
            createdAt: entry.createdAt,
          },
        });
      });
    });
  });

  // Real sound library search: uploaded tracks + real audio from published videos
  app.get('/api/sounds', (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
    const sourceFilter =
      req.query.source === 'library' || req.query.source === 'video' ? req.query.source : 'all';

    const usageMap = new Map<string, number>();
    for (const v of cachedFeed) {
      if (v.isHiddenByAdmin) continue;
      const key = (v.musicTitle || '').trim().toLowerCase();
      if (key) usageMap.set(key, (usageMap.get(key) || 0) + 1);
    }

    const items: Array<{
      id: string;
      title: string;
      artist: string;
      authorHandle: string;
      audioUrl: string;
      durationSec: number;
      source: 'library' | 'video';
      sourceVideoId?: string;
      license: 'original' | 'cc' | 'licensed';
      usageCount: number;
      createdAt: number;
    }> = [];

    if (sourceFilter === 'all' || sourceFilter === 'library') {
      for (const s of cachedSounds) {
        if (!fs.existsSync(path.resolve(SOUNDS_BUCKET_DIR, s.filename))) continue;
        const count = usageMap.get(s.title.toLowerCase()) || 0;
        items.push({
          id: s.id,
          title: s.title,
          artist: s.artist,
          authorHandle: s.authorHandle,
          audioUrl: s.audioUrl,
          durationSec: s.durationSec,
          source: 'library',
          license: s.license,
          usageCount: count,
          createdAt: s.createdAt,
        });
      }
    }

    if (sourceFilter === 'all' || sourceFilter === 'video') {
      for (const v of cachedFeed) {
        if (v.isHiddenByAdmin) continue;
        if ((v.visibility || 'everyone') !== 'everyone') continue;
        if (!v.videoUrl) continue;
        const localFile = resolveLocalMediaFile(v.videoUrl);
        if (!localFile) continue;
        const title = v.musicTitle?.trim() || `Son original · ${v.authorName}`;
        const extractedFilename = `video-${v.id.replace(/[^a-zA-Z0-9_-]/g, '')}.mp3`;
        const alreadyExtracted = fs.existsSync(path.resolve(SOUNDS_BUCKET_DIR, extractedFilename));
        items.push({
          id: `vsnd-${v.id}`,
          title,
          artist: v.authorName,
          authorHandle: v.authorHandle,
          audioUrl: alreadyExtracted
            ? `/api/media/sounds/${extractedFilename}`
            : `/api/sounds/from-video/${encodeURIComponent(v.id)}`,
          durationSec: Math.max(1, v.durationSec || 15),
          source: 'video',
          sourceVideoId: v.id,
          license: 'original',
          usageCount: usageMap.get(title.toLowerCase()) || 1,
          createdAt: v.createdAt || Date.now(),
        });
      }
    }

    const filtered = q
      ? items.filter(
          (i) =>
            i.title.toLowerCase().includes(q) ||
            i.artist.toLowerCase().includes(q) ||
            i.authorHandle.toLowerCase().includes(q)
        )
      : items;

    filtered.sort((a, b) => b.usageCount - a.usageCount || b.createdAt - a.createdAt);
    return res.json({ sounds: filtered.slice(0, 60) });
  });

  // On-demand real audio extraction from any public published video using FFmpeg
  app.get('/api/sounds/from-video/:videoId', async (req, res) => {
    const videoId = req.params.videoId;
    const video = cachedFeed.find((v) => v.id === videoId && !v.isHiddenByAdmin);
    if (!video || !video.videoUrl) {
      return res.status(404).json({ error: 'Vidéo introuvable.' });
    }
    const safeId = videoId.replace(/[^a-zA-Z0-9_-]/g, '');
    const outFilename = `video-${safeId}.mp3`;
    const outPath = path.resolve(SOUNDS_BUCKET_DIR, outFilename);
    if (fs.existsSync(outPath)) {
      return serveMediaFile(req, res, outFilename, 'sounds');
    }
    const sourcePath = resolveLocalMediaFile(video.videoUrl);
    if (!sourcePath) {
      return res.status(404).json({ error: 'Fichier vidéo source introuvable.' });
    }
    const audioInfo = await probeAudioInfo(sourcePath);
    if (!audioInfo.hasAudio) {
      return res.status(404).json({ error: 'Cette vidéo ne contient pas de piste audio.' });
    }
    const ok = await runFfmpeg(
      ['-y', '-i', sourcePath, '-vn', '-acodec', 'libmp3lame', '-b:a', '128k', '-ac', '2', outPath],
      45_000
    );
    if (!ok || !fs.existsSync(outPath)) {
      return res.status(500).json({ error: "Échec de l'extraction audio." });
    }
    return serveMediaFile(req, res, outFilename, 'sounds');
  });

  app.delete('/api/sounds/:id', (req, res) => {
    const authUser = getAuthUser(req);
    if (!authUser) return res.status(401).json({ error: 'Authentification requise.' });
    const sound = cachedSounds.find((s) => s.id === req.params.id);
    if (!sound) return res.status(404).json({ error: 'Son introuvable.' });
    if (
      authUser.role !== 'owner' &&
      normalizeCreatorHandle(sound.authorHandle) !== normalizeCreatorHandle(authUser.handle)
    ) {
      return res.status(403).json({ error: 'Action non autorisée.' });
    }
    const filePath = path.resolve(SOUNDS_BUCKET_DIR, sound.filename);
    if (fs.existsSync(filePath)) {
      try { fs.unlinkSync(filePath); } catch {}
    }
    saveSoundsToDisk(cachedSounds.filter((s) => s.id !== sound.id));
    return res.json({ ok: true });
  });

  // Real Server-Side FFmpeg Studio Video Processor:
  // Supports multi-clip concatenation, per-clip trimming, speed (0.5x–2x),
  // original audio volume, added music track loop+mix, and recorded voiceover mix.
  app.post('/api/studio/process', async (req, res) => {
    const authUser = getAuthUser(req);
    if (!authUser) {
      return res.status(401).json({ error: 'Connectez-vous pour traiter la vidéo.' });
    }
    const body = req.body as {
      clips?: Array<{ url?: string; trimStart?: number; trimEnd?: number }>;
      speed?: number;
      originalVolume?: number;
      musicUrl?: string;
      musicVolume?: number;
      voiceoverUrl?: string;
      voiceoverVolume?: number;
      duetMode?: 'duo' | 'collage';
      duetVideoUrl?: string;
    };

    const rawClips = Array.isArray(body?.clips) ? body.clips.slice(0, 8) : [];
    const resolvedClips: Array<{ path: string; trimStart: number; trimEnd: number; hasAudio: boolean; dur: number }> = [];
    for (const clip of rawClips) {
      const localPath = resolveLocalMediaFile(clip?.url);
      if (!localPath) continue;
      const vMeta = await probeVideoMeta(localPath);
      const aMeta = await probeAudioInfo(localPath);
      const dur = vMeta?.durationSec || aMeta.durationSec || 5;
      const tStart = Math.max(0, Math.min(dur - 0.5, Number(clip.trimStart) || 0));
      const tEndRaw = Number(clip.trimEnd);
      const tEnd = Number.isFinite(tEndRaw) && tEndRaw > tStart + 0.3 ? Math.min(dur, tEndRaw) : dur;
      resolvedClips.push({ path: localPath, trimStart: tStart, trimEnd: tEnd, hasAudio: aMeta.hasAudio, dur });
    }

    if (resolvedClips.length === 0) {
      return res.status(400).json({ error: 'Aucun clip vidéo valide à traiter.' });
    }

    const speed = Math.max(0.5, Math.min(2.0, Number(body?.speed) || 1));
    const origVol = Math.max(0, Math.min(1.5, Number(body?.originalVolume ?? 1)));
    const musicVol = Math.max(0, Math.min(1.5, Number(body?.musicVolume ?? 0.8)));
    const voiceVol = Math.max(0, Math.min(1.5, Number(body?.voiceoverVolume ?? 1)));

    // Resolve optional music track (supports /api/sounds/from-video/:id or /api/media/sounds/...)
    let musicPath: string | null = null;
    if (typeof body?.musicUrl === 'string' && body.musicUrl.trim()) {
      const mUrl = body.musicUrl.trim();
      const fromVideoMatch = mUrl.match(/^\/api\/sounds\/from-video\/([^/?#]+)$/);
      if (fromVideoMatch) {
        const vidId = decodeURIComponent(fromVideoMatch[1]);
        const safeId = vidId.replace(/[^a-zA-Z0-9_-]/g, '');
        const extracted = path.resolve(SOUNDS_BUCKET_DIR, `video-${safeId}.mp3`);
        if (fs.existsSync(extracted)) {
          musicPath = extracted;
        } else {
          const srcVideo = cachedFeed.find((v) => v.id === vidId);
          const srcPath = resolveLocalMediaFile(srcVideo?.videoUrl);
          if (srcPath) {
            const okExt = await runFfmpeg(
              ['-y', '-i', srcPath, '-vn', '-acodec', 'libmp3lame', '-b:a', '128k', '-ac', '2', extracted],
              45_000
            );
            if (okExt && fs.existsSync(extracted)) musicPath = extracted;
          }
        }
      } else {
        musicPath = resolveLocalMediaFile(mUrl);
      }
    }

    const voiceoverPath =
      typeof body?.voiceoverUrl === 'string' ? resolveLocalMediaFile(body.voiceoverUrl) : null;

    const tmpFiles: string[] = [];
    const cleanupTmps = () => {
      for (const f of tmpFiles) {
        try { if (fs.existsSync(f)) fs.unlinkSync(f); } catch {}
      }
    };

    try {
      // Step 1: Normalize each clip (trim + uniform H.264/AAC 720p max + silent audio fallback)
      const normalizedClips: string[] = [];
      for (const clip of resolvedClips) {
        const clipOut = path.resolve(UPLOADS_DIR, `tmp-clip-${crypto.randomUUID()}.mp4`);
        tmpFiles.push(clipOut);
        const segDur = Math.max(0.5, clip.trimEnd - clip.trimStart);
        const args = ['-y'];
        if (clip.trimStart > 0.05) {
          args.push('-ss', clip.trimStart.toFixed(2));
        }
        args.push('-t', segDur.toFixed(2), '-i', clip.path);
        if (!clip.hasAudio) {
          args.push('-f', 'lavfi', '-t', segDur.toFixed(2), '-i', 'anullsrc=channel_layout=stereo:sample_rate=44100');
        }
        args.push(
          '-vf',
          "scale='min(720,iw)':'min(1280,ih)':force_original_aspect_ratio=decrease,pad=ceil(iw/2)*2:ceil(ih/2)*2,fps=30,format=yuv420p",
          '-map', '0:v:0',
          '-map', clip.hasAudio ? '0:a:0' : '1:a:0',
          '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '24',
          '-c:a', 'aac', '-b:a', '128k', '-ar', '44100', '-ac', '2',
          '-movflags', '+faststart',
          '-shortest',
          clipOut
        );
        const okClip = await runFfmpeg(args, 90_000);
        if (!okClip || !fs.existsSync(clipOut)) {
          cleanupTmps();
          return res.status(500).json({ error: 'Erreur lors du découpage vidéo.' });
        }
        normalizedClips.push(clipOut);
      }

      // Step 2: Concatenate clips if > 1
      let baseClipPath = normalizedClips[0];
      if (normalizedClips.length > 1) {
        const listPath = path.resolve(UPLOADS_DIR, `tmp-concat-${crypto.randomUUID()}.txt`);
        const concatOut = path.resolve(UPLOADS_DIR, `tmp-merged-${crypto.randomUUID()}.mp4`);
        tmpFiles.push(listPath, concatOut);
        fs.writeFileSync(
          listPath,
          normalizedClips.map((p) => `file '${p.replace(/'/g, "'\\''")}'`).join('\n'),
          'utf-8'
        );
        const okConcat = await runFfmpeg(
          ['-y', '-f', 'concat', '-safe', '0', '-i', listPath, '-c', 'copy', '-movflags', '+faststart', concatOut],
          90_000
        );
        if (!okConcat || !fs.existsSync(concatOut)) {
          cleanupTmps();
          return res.status(500).json({ error: "Erreur lors de l'assemblage des clips." });
        }
        baseClipPath = concatOut;
      }

      // Step 2b: Real TikTok Duet (hstack side-by-side) or Collage/Stitch (prepend up to 5s of source video)
      const duetPath =
        typeof body?.duetVideoUrl === 'string' && (body.duetMode === 'duo' || body.duetMode === 'collage')
          ? resolveLocalMediaFile(body.duetVideoUrl)
          : null;
      if (duetPath && fs.existsSync(duetPath)) {
        const duetAudioMeta = await probeAudioInfo(duetPath);
        const duetMeta = await probeVideoMeta(duetPath);
        const baseMeta = await probeVideoMeta(baseClipPath);
        const baseAudioMeta = await probeAudioInfo(baseClipPath);
        if (body.duetMode === 'duo') {
          const outDuet = path.resolve(UPLOADS_DIR, `tmp-duet-${crypto.randomUUID()}.mp4`);
          tmpFiles.push(outDuet);
          const duetDur = Math.max(1, Math.min(baseMeta?.durationSec || 60, duetMeta?.durationSec || 60));
          const duetArgs: string[] = ['-y', '-t', duetDur.toFixed(2), '-i', baseClipPath, '-t', duetDur.toFixed(2), '-i', duetPath];
          const dFilters = [
            `[0:v]scale=360:640:force_original_aspect_ratio=increase,crop=360:640,fps=30,format=yuv420p[vl]`,
            `[1:v]scale=360:640:force_original_aspect_ratio=increase,crop=360:640,fps=30,format=yuv420p[vr]`,
            `[vl][vr]hstack=inputs=2[vd]`,
          ];
          if (baseAudioMeta.hasAudio && duetAudioMeta.hasAudio) {
            dFilters.push(`[0:a][1:a]amix=inputs=2:duration=first:normalize=0[ad]`);
          } else if (baseAudioMeta.hasAudio) {
            dFilters.push(`[0:a]anull[ad]`);
          } else if (duetAudioMeta.hasAudio) {
            dFilters.push(`[1:a]anull[ad]`);
          } else {
            duetArgs.push('-f', 'lavfi', '-t', duetDur.toFixed(2), '-i', 'anullsrc=channel_layout=stereo:sample_rate=44100');
            dFilters.push(`[2:a]anull[ad]`);
          }
          duetArgs.push(
            '-filter_complex', dFilters.join(';'),
            '-map', '[vd]', '-map', '[ad]',
            '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '24',
            '-c:a', 'aac', '-b:a', '128k', '-ar', '44100', '-ac', '2',
            '-movflags', '+faststart', '-shortest',
            outDuet
          );
          const okDuet = await runFfmpeg(duetArgs, 120_000);
          if (okDuet && fs.existsSync(outDuet)) {
            baseClipPath = outDuet;
          }
        } else if (body.duetMode === 'collage') {
          const stitchLen = Math.max(1, Math.min(5, duetMeta?.durationSec || 5));
          const normSrc = path.resolve(UPLOADS_DIR, `tmp-stitch-src-${crypto.randomUUID()}.mp4`);
          const listPath = path.resolve(UPLOADS_DIR, `tmp-stitch-${crypto.randomUUID()}.txt`);
          const stitchOut = path.resolve(UPLOADS_DIR, `tmp-stitch-out-${crypto.randomUUID()}.mp4`);
          tmpFiles.push(normSrc, listPath, stitchOut);
          const sArgs: string[] = ['-y', '-t', stitchLen.toFixed(2), '-i', duetPath];
          if (!duetAudioMeta.hasAudio) {
            sArgs.push('-f', 'lavfi', '-t', stitchLen.toFixed(2), '-i', 'anullsrc=channel_layout=stereo:sample_rate=44100');
          }
          sArgs.push(
            '-vf', "scale='min(720,iw)':'min(1280,ih)':force_original_aspect_ratio=decrease,pad=ceil(iw/2)*2:ceil(ih/2)*2,fps=30,format=yuv420p",
            '-map', '0:v:0',
            '-map', duetAudioMeta.hasAudio ? '0:a:0' : '1:a:0',
            '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '24',
            '-c:a', 'aac', '-b:a', '128k', '-ar', '44100', '-ac', '2',
            '-movflags', '+faststart', '-shortest',
            normSrc
          );
          const okNormSrc = await runFfmpeg(sArgs, 90_000);
          if (okNormSrc && fs.existsSync(normSrc)) {
            const normMine = path.resolve(UPLOADS_DIR, `tmp-stitch-me-${crypto.randomUUID()}.mp4`);
            tmpFiles.push(normMine);
            const okNormMe = await runFfmpeg(
              [
                '-y', '-i', baseClipPath,
                '-vf', "scale=720:1280:force_original_aspect_ratio=decrease,pad=720:1280:(ow-iw)/2:(oh-ih)/2,fps=30,format=yuv420p",
                '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '24',
                '-c:a', 'aac', '-b:a', '128k', '-ar', '44100', '-ac', '2',
                normMine,
              ],
              90_000
            );
            const normSrc720 = path.resolve(UPLOADS_DIR, `tmp-stitch-s720-${crypto.randomUUID()}.mp4`);
            tmpFiles.push(normSrc720);
            const okSrc720 = await runFfmpeg(
              [
                '-y', '-i', normSrc,
                '-vf', "scale=720:1280:force_original_aspect_ratio=decrease,pad=720:1280:(ow-iw)/2:(oh-ih)/2,fps=30,format=yuv420p",
                '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '24',
                '-c:a', 'aac', '-b:a', '128k', '-ar', '44100', '-ac', '2',
                normSrc720,
              ],
              90_000
            );
            if (okNormMe && okSrc720 && fs.existsSync(normMine) && fs.existsSync(normSrc720)) {
              fs.writeFileSync(
                listPath,
                `file '${normSrc720.replace(/'/g, "'\\''")}'\nfile '${normMine.replace(/'/g, "'\\''")}'`,
                'utf-8'
              );
              const okStitch = await runFfmpeg(
                ['-y', '-f', 'concat', '-safe', '0', '-i', listPath, '-c', 'copy', '-movflags', '+faststart', stitchOut],
                90_000
              );
              if (okStitch && fs.existsSync(stitchOut)) {
                baseClipPath = stitchOut;
              }
            }
          }
        }
      }

      // Step 3: Apply speed + audio mixing (original + music + voiceover)
      const outFilename = `${crypto.randomUUID()}.mp4`;
      const finalPath = path.resolve(VIDEOS_BUCKET_DIR, outFilename);
      const args: string[] = ['-y', '-i', baseClipPath];
      const filterParts: string[] = [];
      const mixLabels: string[] = [];

      // Video speed filter
      if (Math.abs(speed - 1) > 0.02) {
        filterParts.push(`[0:v]setpts=${(1 / speed).toFixed(4)}*PTS[vout]`);
        filterParts.push(`[0:a]${buildAtempoFilter(speed)},volume=${origVol.toFixed(2)}[aorig]`);
      } else {
        filterParts.push(`[0:v]null[vout]`);
        filterParts.push(`[0:a]volume=${origVol.toFixed(2)}[aorig]`);
      }
      mixLabels.push('[aorig]');

      let inputIdx = 1;
      if (musicPath && fs.existsSync(musicPath) && musicVol > 0.01) {
        args.push('-stream_loop', '-1', '-i', musicPath);
        filterParts.push(`[${inputIdx}:a]volume=${musicVol.toFixed(2)}[amus]`);
        mixLabels.push('[amus]');
        inputIdx++;
      }
      if (voiceoverPath && fs.existsSync(voiceoverPath) && voiceVol > 0.01) {
        args.push('-i', voiceoverPath);
        filterParts.push(`[${inputIdx}:a]volume=${voiceVol.toFixed(2)}[avox]`);
        mixLabels.push('[avox]');
        inputIdx++;
      }

      if (mixLabels.length > 1) {
        filterParts.push(
          `${mixLabels.join('')}amix=inputs=${mixLabels.length}:duration=first:dropout_transition=2:normalize=0[aout]`
        );
      } else {
        filterParts.push(`${mixLabels[0]}anull[aout]`);
      }

      args.push(
        '-filter_complex', filterParts.join(';'),
        '-map', '[vout]',
        '-map', '[aout]',
        '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23',
        '-c:a', 'aac', '-b:a', '128k', '-ar', '44100', '-ac', '2',
        '-movflags', '+faststart',
        '-shortest',
        finalPath
      );

      const okFinal = await runFfmpeg(args, 120_000);
      cleanupTmps();
      if (!okFinal || !fs.existsSync(finalPath)) {
        return res.status(500).json({ error: 'Erreur lors du mixage audio/vidéo.' });
      }

      const finalMeta = await probeVideoMeta(finalPath);
      const thumbnailUrl = await generateThumbnailInBucket(finalPath);
      return res.json({
        ok: true,
        url: `/api/media/videos/${outFilename}`,
        thumbnailUrl,
        durationSec: finalMeta?.durationSec || 0,
        width: finalMeta?.width || 0,
        height: finalMeta?.height || 0,
      });
    } catch {
      cleanupTmps();
      return res.status(500).json({ error: 'Erreur interne pendant le montage.' });
    }
  });

  // =========================================================================
  // SERVER-SYNCED PLAYLISTS (Cross-device persistence per authenticated user)
  // =========================================================================
  interface StoredPlaylist {
    id: string;
    name: string;
    videoIds: string[];
    createdAt: number;
  }
  let cachedPlaylistsByUser: Record<string, StoredPlaylist[]> = loadJsonFromDisk(
    PLAYLISTS_FILE_PATH,
    {}
  );

  function savePlaylistsToDisk(next: Record<string, StoredPlaylist[]>) {
    cachedPlaylistsByUser = next;
    saveJsonToDisk(PLAYLISTS_FILE_PATH, next);
  }

  app.get('/api/playlists', (req, res) => {
    const targetHandle =
      typeof req.query.handle === 'string' && req.query.handle.trim()
        ? normalizeCreatorHandle(req.query.handle)
        : '';
    const authUser = getAuthUser(req);
    const key = targetHandle || (authUser ? normalizeCreatorHandle(authUser.handle) : '');
    if (!key) return res.json({ playlists: [] });
    return res.json({ playlists: cachedPlaylistsByUser[key] || [] });
  });

  app.post('/api/playlists', (req, res) => {
    const authUser = getAuthUser(req);
    if (!authUser) return res.status(401).json({ error: 'Connectez-vous pour créer une playlist.' });
    const name = typeof req.body?.name === 'string' ? req.body.name.trim().slice(0, 60) : '';
    if (!name) return res.status(400).json({ error: 'Nom de playlist requis.' });
    const key = normalizeCreatorHandle(authUser.handle);
    const current = Array.isArray(cachedPlaylistsByUser[key]) ? cachedPlaylistsByUser[key] : [];
    const created: StoredPlaylist = {
      id: `pl-${crypto.randomUUID().slice(0, 10)}`,
      name,
      videoIds: Array.isArray(req.body?.videoIds)
        ? req.body.videoIds.filter((x: unknown) => typeof x === 'string').slice(0, 100)
        : [],
      createdAt: Date.now(),
    };
    const next = { ...cachedPlaylistsByUser, [key]: [created, ...current] };
    savePlaylistsToDisk(next);
    return res.status(201).json({ ok: true, playlist: created, playlists: next[key] });
  });

  app.patch('/api/playlists/:id', (req, res) => {
    const authUser = getAuthUser(req);
    if (!authUser) return res.status(401).json({ error: 'Authentification requise.' });
    const key = normalizeCreatorHandle(authUser.handle);
    const current = Array.isArray(cachedPlaylistsByUser[key]) ? cachedPlaylistsByUser[key] : [];
    const idx = current.findIndex((p) => p.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Playlist introuvable.' });
    const updated: StoredPlaylist = {
      ...current[idx],
      name:
        typeof req.body?.name === 'string' && req.body.name.trim()
          ? req.body.name.trim().slice(0, 60)
          : current[idx].name,
      videoIds: Array.isArray(req.body?.videoIds)
        ? Array.from(
            new Set<string>(
              (req.body.videoIds as unknown[]).filter(
                (x): x is string => typeof x === 'string'
              )
            )
          ).slice(0, 100)
        : current[idx].videoIds,
    };
    const nextList = [...current];
    nextList[idx] = updated;
    const next = { ...cachedPlaylistsByUser, [key]: nextList };
    savePlaylistsToDisk(next);
    return res.json({ ok: true, playlist: updated, playlists: nextList });
  });

  app.delete('/api/playlists/:id', (req, res) => {
    const authUser = getAuthUser(req);
    if (!authUser) return res.status(401).json({ error: 'Authentification requise.' });
    const key = normalizeCreatorHandle(authUser.handle);
    const current = Array.isArray(cachedPlaylistsByUser[key]) ? cachedPlaylistsByUser[key] : [];
    const nextList = current.filter((p) => p.id !== req.params.id);
    const next = { ...cachedPlaylistsByUser, [key]: nextList };
    savePlaylistsToDisk(next);
    return res.json({ ok: true, playlists: nextList });
  });

  // Public read of NEXORA platform rules & upload limits
  app.get('/api/rules', (_req, res) => {
    return res.json(cachedPlatformRules);
  });

  // Real user reporting endpoint (video, comment, or user)
  app.post('/api/reports', (req, res) => {
    const authUser = getAuthUser(req);
    const reporterHandle = authUser ? authUser.handle : getActorKey(req, null);
    const targetTypeRaw = typeof req.body?.targetType === 'string' ? req.body.targetType : 'video';
    const targetType: 'video' | 'comment' | 'user' =
      targetTypeRaw === 'comment' || targetTypeRaw === 'user' ? targetTypeRaw : 'video';
    const targetId =
      typeof req.body?.targetId === 'string' ? req.body.targetId.trim().slice(0, 80) : '';
    const reason =
      typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 120) : '';
    const details =
      typeof req.body?.details === 'string' ? req.body.details.trim().slice(0, 400) : '';

    if (!targetId || !reason) {
      return res.status(400).json({ error: 'Cible et motif de signalement requis.' });
    }

    let targetHandle =
      typeof req.body?.targetHandle === 'string' ? req.body.targetHandle.trim().slice(0, 60) : '';
    let targetPreview =
      typeof req.body?.targetPreview === 'string' ? req.body.targetPreview.trim().slice(0, 140) : '';

    if (targetType === 'video') {
      const vid = cachedFeed.find((v) => v.id === targetId);
      if (vid) {
        targetHandle = vid.authorHandle;
        targetPreview = (vid.description || vid.title || 'Publication').slice(0, 140);
      }
    }

    // Deduplicate same open report from the same reporter
    const dup = cachedReports.find(
      (r) =>
        r.status === 'open' &&
        r.targetType === targetType &&
        r.targetId === targetId &&
        r.reporterHandle.toLowerCase() === reporterHandle.toLowerCase()
    );
    if (dup) {
      return res.json({ ok: true, report: dup, duplicate: true });
    }

    const report: StoredContentReport = {
      id: `rep-${crypto.randomUUID().slice(0, 10)}`,
      targetType,
      targetId,
      targetHandle: targetHandle || '@nexora',
      targetPreview,
      reporterHandle,
      reason,
      details: details || undefined,
      status: 'open',
      createdAt: Date.now(),
    };

    saveReportsToDisk([report, ...cachedReports]);

    // Auto-hide video when open reports reach the configured threshold
    if (targetType === 'video' && cachedPlatformRules.autoHideReportThreshold > 0) {
      const openCount = cachedReports.filter(
        (r) => r.targetType === 'video' && r.targetId === targetId && r.status === 'open'
      ).length;
      if (openCount >= cachedPlatformRules.autoHideReportThreshold) {
        const nextFeed = cachedFeed.map((v) =>
          v.id === targetId ? { ...v, isHiddenByAdmin: true } : v
        );
        saveFeedToDisk(nextFeed);
        wsBroadcastAll({ type: 'feed:deleted', id: targetId });
      }
    }

    return res.status(201).json({ ok: true, report });
  });

  // Strict server-side owner guard for all /api/admin/* endpoints
  function requireOwner(req: express.Request, res: express.Response): ReturnType<typeof getAuthUser> {
    const authUser = getAuthUser(req);
    if (!authUser) {
      res.status(401).json({ error: 'Authentification administrateur requise.' });
      return null;
    }
    if (authUser.role !== 'owner') {
      res.status(403).json({ error: 'Accès réservé au propriétaire de NEXORA.' });
      return null;
    }
    return authUser;
  }

  app.get('/api/admin/overview', (req, res) => {
    if (!requireOwner(req, res)) return;
    syncUsersFromDisk();
    const creatorList = Object.values(cachedUsers.creators);
    const totalViews = cachedFeed.reduce((sum, v) => sum + (v.viewsCount || 0), 0);
    return res.json({
      usersCount: creatorList.length + (cachedUsers.ownerAccount ? 1 : 0),
      videosCount: cachedFeed.length,
      hiddenVideosCount: cachedFeed.filter((v) => v.isHiddenByAdmin).length,
      openReportsCount: cachedReports.filter((r) => r.status === 'open').length,
      liveRoomsCount: liveRooms.size,
      suspendedUsersCount: creatorList.filter((u) => u.isSuspended).length,
      monetizedCreatorsCount: creatorList.filter((u) => u.monetizationEnabled !== false).length,
      totalViews,
      ownerBalanceUsd: cachedLedger.totalBalanceUsd || 0,
      rules: cachedPlatformRules,
    });
  });

  app.get('/api/admin/users', (req, res) => {
    if (!requireOwner(req, res)) return;
    syncUsersFromDisk();
    const query = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
    const postCountByHandle = new Map<string, number>();
    for (const vid of cachedFeed) {
      const k = vid.authorHandle.toLowerCase();
      postCountByHandle.set(k, (postCountByHandle.get(k) || 0) + 1);
    }
    const followerCountByHandle = new Map<string, number>();
    for (const list of Object.values(cachedInteractions.userFollows || {})) {
      for (const h of list) {
        const k = h.toLowerCase();
        followerCountByHandle.set(k, (followerCountByHandle.get(k) || 0) + 1);
      }
    }

    const users = Object.values(cachedUsers.creators).map((acct) => {
      const k = acct.handle.toLowerCase();
      return {
        handle: acct.handle,
        displayName: acct.displayName,
        email: acct.email,
        phone: acct.phone,
        countryCode: acct.countryCode,
        role: 'creator' as const,
        authProvider: acct.authProvider || 'local',
        isVerified: Boolean(acct.isVerified),
        isProfessional: Boolean(acct.isProfessional),
        isSuspended: Boolean(acct.isSuspended),
        monetizationEnabled: acct.monetizationEnabled !== false,
        isAdmin: Boolean(acct.isAdmin),
        videosCount: postCountByHandle.get(k) || 0,
        followersCount: followerCountByHandle.get(k) || 0,
        createdAt: acct.createdAt,
      };
    });

    if (cachedUsers.ownerAccount) {
      users.unshift({
        handle: '@nexora',
        displayName: cachedUsers.ownerAccount.displayName || 'NEXORA',
        email: cachedUsers.ownerAccount.email,
        phone: undefined,
        countryCode: cachedUsers.ownerAccount.countryCode,
        role: 'creator' as const,
        authProvider: 'local',
        isVerified: true,
        isProfessional: true,
        isSuspended: false,
        monetizationEnabled: true,
        isAdmin: true,
        videosCount: postCountByHandle.get('@nexora') || 0,
        followersCount: followerCountByHandle.get('@nexora') || 0,
        createdAt: cachedUsers.ownerAccount.claimedAt,
      });
    }

    const finalUsers = users.map((u, idx) =>
      idx === 0 && cachedUsers.ownerAccount && u.handle === '@nexora'
        ? { ...u, role: 'owner' as const }
        : u
    );

    const filtered = query
      ? finalUsers.filter(
          (u) =>
            u.handle.toLowerCase().includes(query) ||
            u.displayName.toLowerCase().includes(query) ||
            (u.email || '').toLowerCase().includes(query)
        )
      : finalUsers;

    return res.json(filtered);
  });

  app.patch('/api/admin/users/:handle', (req, res) => {
    if (!requireOwner(req, res)) return;
    syncUsersFromDisk();
    const rawHandle = decodeURIComponent(req.params.handle).trim().toLowerCase();
    if (!rawHandle || rawHandle === '@nexora') {
      return res.status(400).json({ error: 'Impossible de modifier le compte propriétaire.' });
    }
    const entry = Object.entries(cachedUsers.creators).find(
      ([, c]) => c.handle.toLowerCase() === rawHandle
    );
    if (!entry) {
      return res.status(404).json({ error: 'Utilisateur introuvable.' });
    }
    const [key, acct] = entry;
    const updated: StoredUserAccount = {
      ...acct,
      isSuspended:
        typeof req.body?.isSuspended === 'boolean' ? req.body.isSuspended : acct.isSuspended,
      isVerified:
        typeof req.body?.isVerified === 'boolean' ? req.body.isVerified : acct.isVerified,
      monetizationEnabled:
        typeof req.body?.monetizationEnabled === 'boolean'
          ? req.body.monetizationEnabled
          : acct.monetizationEnabled,
      isAdmin:
        typeof req.body?.isAdmin === 'boolean' ? req.body.isAdmin : acct.isAdmin,
    };
    cachedUsers.creators[key] = updated;
    saveUsersToDisk(cachedUsers);

    // Sync verified flag onto existing posts by this author
    if (typeof req.body?.isVerified === 'boolean') {
      const nextFeed = cachedFeed.map((v) =>
        v.authorHandle.toLowerCase() === rawHandle
          ? { ...v, authorVerified: updated.isVerified }
          : v
      );
      saveFeedToDisk(nextFeed);
    }

    return res.json({
      ok: true,
      user: {
        handle: updated.handle,
        displayName: updated.displayName,
        email: updated.email,
        phone: updated.phone,
        countryCode: updated.countryCode,
        role: 'creator',
        isVerified: Boolean(updated.isVerified),
        isProfessional: Boolean(updated.isProfessional),
        isSuspended: Boolean(updated.isSuspended),
        isAdmin: Boolean(updated.isAdmin),
        monetizationEnabled: updated.monetizationEnabled !== false,
      },
    });
  });

  app.get('/api/admin/videos', (req, res) => {
    if (!requireOwner(req, res)) return;
    const filter = typeof req.query.filter === 'string' ? req.query.filter : 'all';
    const openReportsByVideo = new Map<string, number>();
    for (const r of cachedReports) {
      if (r.targetType === 'video' && r.status === 'open') {
        openReportsByVideo.set(r.targetId, (openReportsByVideo.get(r.targetId) || 0) + 1);
      }
    }
    let list = cachedFeed.map((v) => ({
      id: v.id,
      authorName: v.authorName,
      authorHandle: v.authorHandle,
      description: v.description,
      imageUrl: v.imageUrl,
      videoUrl: v.videoUrl,
      visibility: v.visibility || 'everyone',
      isHiddenByAdmin: Boolean(v.isHiddenByAdmin),
      likesCount: v.likesCount,
      commentsCount: v.commentsCount,
      viewsCount: v.viewsCount,
      sharesCount: v.sharesCount,
      createdAt: v.createdAt || 0,
      openReportsCount: openReportsByVideo.get(v.id) || 0,
    }));
    if (filter === 'reported') {
      list = list.filter((v) => v.openReportsCount > 0);
    } else if (filter === 'hidden') {
      list = list.filter((v) => v.isHiddenByAdmin);
    } else if (filter === 'private') {
      list = list.filter((v) => v.visibility === 'private');
    }
    return res.json(list);
  });

  app.patch('/api/admin/videos/:id', (req, res) => {
    if (!requireOwner(req, res)) return;
    const id = req.params.id;
    const existing = cachedFeed.find((v) => v.id === id);
    if (!existing) {
      return res.status(404).json({ error: 'Publication introuvable.' });
    }
    const nextHidden =
      typeof req.body?.isHiddenByAdmin === 'boolean'
        ? req.body.isHiddenByAdmin
        : existing.isHiddenByAdmin;
    const nextFeed = cachedFeed.map((v) =>
      v.id === id ? { ...v, isHiddenByAdmin: nextHidden } : v
    );
    saveFeedToDisk(nextFeed);
    if (nextHidden) {
      wsBroadcastAll({ type: 'feed:deleted', id });
    }
    return res.json({ ok: true, id, isHiddenByAdmin: Boolean(nextHidden) });
  });

  app.delete('/api/admin/videos/:id', (req, res) => {
    if (!requireOwner(req, res)) return;
    const id = req.params.id;
    const existing = cachedFeed.find((v) => v.id === id);
    if (!existing) {
      return res.status(404).json({ error: 'Publication introuvable.' });
    }
    removeUploadedMediaFile(existing.videoUrl);
    removeUploadedMediaFile(existing.imageUrl);
    removeUploadedMediaFile(existing.thumbnailUrl);
    saveFeedToDisk(cachedFeed.filter((v) => v.id !== id));
    delete cachedInteractions.likedBy[id];
    delete cachedInteractions.bookmarkedBy[id];
    delete cachedInteractions.followedBy[id];
    if (cachedInteractions.viewedBy) delete cachedInteractions.viewedBy[id];
    saveInteractionsToDisk(cachedInteractions);
    wsBroadcastAll({ type: 'feed:deleted', id });
    return res.json({ ok: true, deletedId: id });
  });

  app.get('/api/admin/reports', (req, res) => {
    if (!requireOwner(req, res)) return;
    return res.json(cachedReports);
  });

  app.patch('/api/admin/reports/:id', (req, res) => {
    if (!requireOwner(req, res)) return;
    syncUsersFromDisk();
    const id = req.params.id;
    const report = cachedReports.find((r) => r.id === id);
    if (!report) {
      return res.status(404).json({ error: 'Signalement introuvable.' });
    }
    const statusRaw = typeof req.body?.status === 'string' ? req.body.status : 'resolved';
    const nextStatus: StoredContentReport['status'] =
      statusRaw === 'open' ||
      statusRaw === 'reviewed' ||
      statusRaw === 'resolved' ||
      statusRaw === 'dismissed'
        ? statusRaw
        : 'resolved';
    const action = typeof req.body?.action === 'string' ? req.body.action : '';

    let actionTaken = report.actionTaken || '';
    if (action === 'hide_video' && report.targetType === 'video') {
      saveFeedToDisk(
        cachedFeed.map((v) =>
          v.id === report.targetId ? { ...v, isHiddenByAdmin: true } : v
        )
      );
      wsBroadcastAll({ type: 'feed:deleted', id: report.targetId });
      actionTaken = 'Vidéo masquée';
    } else if (action === 'delete_video' && report.targetType === 'video') {
      const targetVid = cachedFeed.find((v) => v.id === report.targetId);
      if (targetVid) {
        removeUploadedMediaFile(targetVid.videoUrl);
        removeUploadedMediaFile(targetVid.imageUrl);
        removeUploadedMediaFile(targetVid.thumbnailUrl);
        saveFeedToDisk(cachedFeed.filter((v) => v.id !== report.targetId));
        wsBroadcastAll({ type: 'feed:deleted', id: report.targetId });
      }
      actionTaken = 'Vidéo supprimée';
    } else if (action === 'suspend_author') {
      const hLower = report.targetHandle.toLowerCase();
      if (hLower !== '@nexora') {
        const entry = Object.entries(cachedUsers.creators).find(
          ([, c]) => c.handle.toLowerCase() === hLower
        );
        if (entry) {
          cachedUsers.creators[entry[0]] = { ...entry[1], isSuspended: true };
          saveUsersToDisk(cachedUsers);
          actionTaken = 'Auteur suspendu';
        }
      }
    }

    const updatedReport: StoredContentReport = {
      ...report,
      status: nextStatus,
      actionTaken: actionTaken || undefined,
      resolvedAt: nextStatus === 'open' ? undefined : Date.now(),
    };
    saveReportsToDisk(
      cachedReports.map((r) => (r.id === id ? updatedReport : r))
    );
    return res.json({ ok: true, report: updatedReport });
  });

  app.get('/api/admin/rules', (req, res) => {
    if (!requireOwner(req, res)) return;
    return res.json(cachedPlatformRules);
  });

  app.put('/api/admin/rules', (req, res) => {
    if (!requireOwner(req, res)) return;
    const body = req.body || {};
    const clamp = (val: unknown, min: number, max: number, fallback: number) => {
      const n = Number(val);
      return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : fallback;
    };
    const nextRules: StoredPlatformRules = {
      communityRules:
        typeof body.communityRules === 'string' && body.communityRules.trim()
          ? body.communityRules.trim().slice(0, 4000)
          : cachedPlatformRules.communityRules,
      allowRegistrations:
        typeof body.allowRegistrations === 'boolean'
          ? body.allowRegistrations
          : cachedPlatformRules.allowRegistrations,
      allowLiveStreaming:
        typeof body.allowLiveStreaming === 'boolean'
          ? body.allowLiveStreaming
          : cachedPlatformRules.allowLiveStreaming,
      autoHideReportThreshold: clamp(
        body.autoHideReportThreshold,
        0,
        50,
        cachedPlatformRules.autoHideReportThreshold
      ),
      maxVideoDurationSec: clamp(
        body.maxVideoDurationSec,
        15,
        600,
        cachedPlatformRules.maxVideoDurationSec
      ),
      maxUploadMb: clamp(body.maxUploadMb, 10, 200, cachedPlatformRules.maxUploadMb),
      monetizationMinFollowers: clamp(
        body.monetizationMinFollowers,
        0,
        1_000_000,
        cachedPlatformRules.monetizationMinFollowers
      ),
      monetizationMinViews: clamp(
        body.monetizationMinViews,
        0,
        10_000_000,
        cachedPlatformRules.monetizationMinViews
      ),
      minFollowersForLive: clamp(
        body.minFollowersForLive,
        0,
        1_000_000,
        cachedPlatformRules.minFollowersForLive ?? 1000
      ),
      creatorRevenueSharePct: clamp(
        body.creatorRevenueSharePct,
        10,
        95,
        cachedPlatformRules.creatorRevenueSharePct
      ),
      minVideoDurationForPayoutSec: clamp(
        body.minVideoDurationForPayoutSec,
        15,
        600,
        cachedPlatformRules.minVideoDurationForPayoutSec ?? 60
      ),
      rpmUsdPer1000QualifiedViews: (() => {
        const n = Number(body.rpmUsdPer1000QualifiedViews);
        return Number.isFinite(n)
          ? Math.round(Math.min(20, Math.max(0.05, n)) * 100) / 100
          : cachedPlatformRules.rpmUsdPer1000QualifiedViews ?? 0.85;
      })(),
      liveRpmUsdPer1000Viewers: (() => {
        const n = Number(body.liveRpmUsdPer1000Viewers);
        return Number.isFinite(n)
          ? Math.round(Math.min(30, Math.max(0.05, n)) * 100) / 100
          : cachedPlatformRules.liveRpmUsdPer1000Viewers ?? 1.2;
      })(),
      qualifiedViewRatio: (() => {
        const n = Number(body.qualifiedViewRatio);
        return Number.isFinite(n)
          ? Math.round(Math.min(1, Math.max(0.1, n)) * 100) / 100
          : cachedPlatformRules.qualifiedViewRatio ?? 0.68;
      })(),
      minWithdrawUsd: clamp(
        body.minWithdrawUsd,
        1,
        500,
        cachedPlatformRules.minWithdrawUsd ?? 10
      ),
      payoutDayOfMonth: clamp(
        body.payoutDayOfMonth,
        1,
        28,
        cachedPlatformRules.payoutDayOfMonth ?? 15
      ),
      autoPayoutEnabled:
        typeof body.autoPayoutEnabled === 'boolean'
          ? body.autoPayoutEnabled
          : cachedPlatformRules.autoPayoutEnabled ?? true,
      updatedAt: Date.now(),
    };
    savePlatformRulesToDisk(nextRules);
    return res.json({ ok: true, rules: nextRules });
  });

  httpServer.on('upgrade', (req, socket, head) => {
    try {
      const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
      if (url.pathname === '/ws') {
        wss.handleUpgrade(req, socket, head, (ws) => {
          wss.emit('connection', ws, req);
        });
      }
    } catch {
      socket.destroy();
    }
  });

  // Structured JSON error handler for body-parser (413/400) & unexpected API errors
  app.use(
    (
      err: { status?: number; statusCode?: number; type?: string; message?: string },
      req: express.Request,
      res: express.Response,
      next: express.NextFunction
    ) => {
      if (res.headersSent) {
        return next(err);
      }
      if (err?.type === 'entity.too.large' || err?.status === 413 || err?.statusCode === 413) {
        return res.status(413).json({
          error: req.path.startsWith('/api/media/')
            ? 'Fichier trop volumineux (maximum 50 Mo).'
            : 'Contenu trop volumineux.',
        });
      }
      if (err?.type === 'entity.parse.failed' || (err?.status === 400 && req.path.startsWith('/api/'))) {
        return res.status(400).json({
          error: 'Données de la requête invalides.',
        });
      }
      if (req.path.startsWith('/api/')) {
        console.error('NEXORA API error:', err?.message || err);
        return res.status(500).json({
          error: 'Erreur interne du serveur. Veuillez réessayer.',
        });
      }
      return next(err);
    }
  );

  const isProduction =
    process.env.NODE_ENV === 'production' ||
    process.env.RENDER === 'true' ||
    process.env.npm_lifecycle_event === 'start';

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const disableViteHmr =
      process.env.DISABLE_HMR === 'true' ||
      Boolean(process.env.APP_URL && process.env.APP_URL.includes('.run.app')) ||
      Boolean(process.env.K_SERVICE);
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: disableViteHmr ? false : true,
        ws: disableViteHmr ? false : { server: httpServer, path: '/__vite_hmr' },
      },
      appType: 'spa',
    });
    if (disableViteHmr) {
      app.get('/@vite/client', async (_req, res, next) => {
        try {
          const transformed = await vite.transformRequest('/@vite/client');
          if (!transformed?.code) {
            return next();
          }
          const patched = transformed.code.replace(
            /const transport = normalizeModuleRunnerTransport\(\(\(\) => \{[\s\S]*?\}\)\(\)\);/,
            'const transport = normalizeModuleRunnerTransport({ async connect() {}, async disconnect() {}, send() {} });'
          );
          res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
          res.setHeader('Cache-Control', 'no-store');
          return res.send(patched);
        } catch {
          return next();
        }
      });
    }
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    // Lightweight gzip compression for production JS/CSS/SVG/HTML bundles (saves ~70% first-load data)
    app.use((req, res, next) => {
      if (req.method !== 'GET' || req.path.startsWith('/api/')) return next();
      const acceptEnc = (req.header('accept-encoding') || '').toLowerCase();
      if (!acceptEnc.includes('gzip')) return next();
      if (!/\.(js|css|html|svg|json|webmanifest)$/.test(req.path) && req.path !== '/') {
        return next();
      }
      const targetRel = req.path === '/' ? 'index.html' : req.path.replace(/^\/+/, '');
      const filePath = path.resolve(distPath, targetRel);
      if (!filePath.startsWith(distPath + path.sep) || !fs.existsSync(filePath)) {
        return next();
      }
      try {
        const st = fs.statSync(filePath);
        if (!st.isFile() || st.size < 1024 || st.size > 5 * 1024 * 1024) return next();
        const raw = fs.readFileSync(filePath);
        zlib.gzip(raw, { level: 6 }, (err, compressed) => {
          if (err || res.headersSent) return next();
          const mimeByExt: Record<string, string> = {
            '.js': 'application/javascript; charset=utf-8',
            '.css': 'text/css; charset=utf-8',
            '.html': 'text/html; charset=utf-8',
            '.svg': 'image/svg+xml',
            '.json': 'application/json; charset=utf-8',
            '.webmanifest': 'application/manifest+json; charset=utf-8',
          };
          const ext = path.extname(filePath).toLowerCase();
          if (filePath.endsWith('sw.js') || filePath.endsWith('registerSW.js') || filePath.endsWith('index.html') || filePath.endsWith('manifest.webmanifest')) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
            if (filePath.endsWith('sw.js') || filePath.endsWith('registerSW.js')) {
              res.setHeader('Service-Worker-Allowed', '/');
            }
          } else if (/\/assets\/[^/]+-[A-Za-z0-9_-]{6,}\.(js|css)$/.test(req.path)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          } else {
            res.setHeader('Cache-Control', 'public, max-age=604800');
          }
          res.setHeader('Content-Type', mimeByExt[ext] || 'application/octet-stream');
          res.setHeader('Content-Encoding', 'gzip');
          res.setHeader('Vary', 'Accept-Encoding');
          res.setHeader('Content-Length', String(compressed.length));
          return res.end(compressed);
        });
      } catch {
        return next();
      }
    });
    app.use(
      express.static(distPath, {
        setHeaders(res, filePath) {
          if (filePath.endsWith('sw.js') || filePath.endsWith('registerSW.js')) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
            res.setHeader('Service-Worker-Allowed', '/');
          } else if (
            filePath.endsWith('manifest.webmanifest') ||
            filePath.endsWith('index.html')
          ) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
            if (filePath.endsWith('manifest.webmanifest')) {
              res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
            }
          } else if (/[/\\]assets[/\\]images[/\\]/.test(filePath)) {
            res.setHeader('Cache-Control', 'public, max-age=2592000, immutable');
          } else if (/-[A-Za-z0-9_-]{6,}\.(js|css|woff2?)$/.test(filePath)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          }
        },
      })
    );
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distPath, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`NEXORA server running at http://0.0.0.0:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
