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
  MONETIZATION_COUNTRY_CODES,
  WORLD_COUNTRY_META_MAP,
  isMonetizationEligibleCountry,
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
const UPLOADS_DIR = path.resolve(DATA_DIR, '.nexora-uploads');
const MEDIA_BUCKETS = new Set(['videos', 'thumbnails', 'avatars']);
const VIDEOS_BUCKET_DIR = path.resolve(UPLOADS_DIR, 'videos');
const THUMBNAILS_BUCKET_DIR = path.resolve(UPLOADS_DIR, 'thumbnails');
const AVATARS_BUCKET_DIR = path.resolve(UPLOADS_DIR, 'avatars');

for (const dir of [UPLOADS_DIR, VIDEOS_BUCKET_DIR, THUMBNAILS_BUCKET_DIR, AVATARS_BUCKET_DIR]) {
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
  }
);
if (!cachedInteractions.viewedBy) cachedInteractions.viewedBy = {};
if (!cachedInteractions.repostedBy) cachedInteractions.repostedBy = {};
if (!cachedInteractions.commentLikesBy) cachedInteractions.commentLikesBy = {};
if (!cachedInteractions.userFollows) cachedInteractions.userFollows = {};
if (!cachedInteractions.userUnfollows) cachedInteractions.userUnfollows = {};
if (!cachedInteractions.userFriends) cachedInteractions.userFriends = {};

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
  creatorRevenueSharePct: number;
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
  monetizationMinFollowers: 1000,
  monetizationMinViews: 10000,
  creatorRevenueSharePct: 60,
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
  return {
    ...video,
    authorVerified: video.isOwner ? true : video.authorVerified,
    authorIsPro: video.isOwner ? true : video.authorIsPro,
    isLiked: likedList.includes(actorKey),
    isBookmarked: bookmarkedList.includes(actorKey),
    isReposted: repostedList.includes(actorKey),
    repostCount: video.repostCount ?? 0,
    isFollowed,
    isFriendPost,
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

  // 1. Active feed authors
  for (const vid of cachedFeed) {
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
    // Preserve original quality for normal uploads (<= 15 MB); gently optimize huge files without ever cropping
    if (stat.size <= 15 * 1024 * 1024) return;
    const dir = getBucketDir(bucket);
    const tmpCompressed = path.resolve(dir, `${filename}.opt.mp4`);
    const ok = await runFfmpeg(
      [
        '-y', '-i', originalPath,
        '-map', '0:v:0', '-map', '0:a:0?',
        '-vf', "scale='min(1080,iw)':-2",
        '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '22',
        '-maxrate', '4000k', '-bufsize', '8000k',
        '-pix_fmt', 'yuv420p', '-movflags', '+faststart',
        '-c:a', 'aac', '-b:a', '128k',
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
    const visible = cachedFeed.filter((v) =>
      canActorAccessVideo(v, actorKey, authUser)
    );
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
      .update(`${actorKey}:${sortMode}:${offset}:${limit}:${payload.map((v) => `${v.id}:${v.likesCount}:${v.commentsCount}:${v.viewsCount}:${v.bookmarksCount}:${v.isLiked}:${v.isBookmarked}:${v.isFollowed}`).join('|')}`)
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
      Number.isFinite(rawSpeed) && rawSpeed >= 0.5 && rawSpeed <= 2
        ? rawSpeed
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
          : 'Son original · NEXORA',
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
    return res.json({
      ok: true,
      handle: targetHandle,
      isFollowing: followed,
      isFriend: (cachedInteractions.userFriends?.[actorKey] || []).includes(targetLower),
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
    wsBroadcastAll({
      type: 'feed:counts',
      id,
      viewsCount: updatedVideo!.viewsCount,
    });
    return res.json(projectVideoForActor(updatedVideo!, actorKey));
  });

  // Direct video/media attachment download endpoint
  app.get('/api/feed/:id/download', (req, res) => {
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

    if (video.videoUrl && video.videoUrl.startsWith('/api/media/')) {
      const filename = video.videoUrl.slice('/api/media/'.length);
      if (/^[a-f0-9-]+\.(mp4|webm|mov|jpg|png|webp|gif)$/.test(filename)) {
        const filePath = path.resolve(UPLOADS_DIR, filename);
        if (filePath.startsWith(UPLOADS_DIR + path.sep) && fs.existsSync(filePath)) {
          const ext = filename.split('.').pop() || 'mp4';
          res.setHeader(
            'Content-Disposition',
            `attachment; filename="nexora-${id}.${ext}"`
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
          const ext = filename.split('.').pop() || 'jpg';
          res.setHeader(
            'Content-Disposition',
            `attachment; filename="nexora-${id}.${ext}"`
          );
          return res.sendFile(filePath);
        }
      }
    }

    if (video.svgMarkup) {
      res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="nexora-${id}.svg"`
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
          },
        ],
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

    // Strict 15-country monetization rule: video rewards are ONLY available in the 15 eligible countries.
    // LIVE gifts ('gift') are available and pay creators in ALL countries worldwide.
    if (
      sourceType === 'video_reward' &&
      authUser.role !== 'owner' &&
      !isMonetizationEligibleCountry(authUser.countryCode)
    ) {
      return res.status(403).json({
        error:
          'La monétisation vidéo est uniquement disponible dans les 15 pays éligibles. Dans votre pays, seuls les cadeaux LIVE rémunèrent les créateurs.',
        monetizationEligible: false,
        eligibleCountryCodes: MONETIZATION_COUNTRY_CODES,
      });
    }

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
      creatorRevenueSharePct: clamp(
        body.creatorRevenueSharePct,
        10,
        95,
        cachedPlatformRules.creatorRevenueSharePct
      ),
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
