export type EligibleCountryCode = string;

export interface PaymentMethodDef {
  id: string;
  name: string;
  type: 'mobile_money' | 'card' | 'wallet' | 'bank';
  placeholder: string;
  inputLabel: string;
  processingTime: string;
  accentColor: string;
}

export interface EligibleCountry {
  code: EligibleCountryCode;
  name: string;
  dialCode: string;
  currency: string;
  currencySymbol: string;
  flag: string;
  region: string;
  monetizationEligible?: boolean;
  paymentMethods: PaymentMethodDef[];
}

export type HomeFeedTab =
  | 'LIVE'
  | 'Communauté'
  | 'Paris'
  | 'Explorer'
  | 'Suivis'
  | 'Pour toi';

export type AppTab =
  | 'home'
  | 'friends'
  | 'create'
  | 'messages'
  | 'profile'
  | 'studio'
  | 'monetization'
  | 'payments'
  | 'owner_earnings'
  | 'owner_connect'
  | 'creator_earnings'
  | 'settings'
  | 'admin';

export type CreateMode =
  | 'STORY'
  | 'CAMÉRA'
  | 'MONTAGE'
  | 'MODÈLES'
  | 'PHOTO'
  | 'TEXTE'
  | 'CRÉER'
  | 'LIVE';

export interface VideoComment {
  id: string;
  authorHandle: string;
  text: string;
  timeAgo: string;
  likes: number;
  isLiked?: boolean;
  isPinned?: boolean;
  parentId?: string;
  replyToHandle?: string;
}

export interface SoundTrack {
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
}

export interface PlaylistItem {
  id: string;
  name: string;
  videoIds: string[];
  createdAt: number;
}

export interface VideoPost {
  id: string;
  authorName: string;
  authorHandle: string;
  authorAvatar?: string;
  authorVerified?: boolean;
  authorIsPro?: boolean;
  isOwner?: boolean;
  isFollowed: boolean;
  isLive?: boolean;
  liveViewers?: number;
  imageUrl?: string;
  videoUrl?: string;
  thumbnailUrl?: string;
  videoWidth?: number;
  videoHeight?: number;
  videoDataUrl?: string;
  title?: string;
  hashtags?: string[];
  createdAt?: number;
  svgMarkup?: string;
  textOverlay?: string;
  bgGradient?: string;
  filterCss?: string;
  templateLabel?: string;
  durationSec: number;
  categories: HomeFeedTab[];
  isFriendPost?: boolean;
  description: string;
  musicTitle: string;
  soundId?: string;
  soundUrl?: string;
  originalVolume?: number;
  musicVolume?: number;
  voiceoverVolume?: number;
  likesCount: number;
  commentsCount: number;
  bookmarksCount: number;
  sharesCount: number;
  repostCount?: number;
  viewsCount: number;
  isLiked: boolean;
  isBookmarked: boolean;
  isReposted?: boolean;
  isPinned?: boolean;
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
  isPromoted?: boolean;
  isHiddenByAdmin?: boolean;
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
    myVoteIndex?: number | null;
  };
  questionSticker?: {
    prompt: string;
  };
  comments: VideoComment[];
  countryCode: EligibleCountryCode;
}

export interface LiveChatMessage {
  id: string;
  authorHandle: string;
  authorName: string;
  text: string;
  time: string;
  isGift?: boolean;
  giftEmoji?: string;
  giftLabel?: string;
  giftAmountUsd?: number;
}

export type LiveMode = 'cam' | 'gaming' | 'qa' | 'colive' | 'audio';

export interface LiveGoalState {
  targetUsd: number;
  label: string;
}

export interface LivePollOption {
  id: string;
  label: string;
  votes: number;
}

export interface LivePollState {
  id: string;
  question: string;
  options: LivePollOption[];
  totalVotes: number;
  closed: boolean;
  createdAt: number;
  userChoiceId?: string;
}

export interface LiveLeaderboardEntry {
  handle: string;
  name: string;
  score: number;
}

export interface LiveMiniGameState {
  id: string;
  kind: 'quiz' | 'tap_challenge';
  title: string;
  category?: string;
  question?: string;
  options?: string[];
  correctIndex?: number;
  targetTaps?: number;
  currentTaps?: number;
  endsAt: number;
  startedAt: number;
  status: 'active' | 'ended';
  totalAnswers?: number;
  leaderboard: LiveLeaderboardEntry[];
}

export interface LiveLaunchConfig {
  title: string;
  liveMode: LiveMode;
  gameCategory?: string;
  goalUsd?: number;
  goalLabel?: string;
  quality?: '720p' | '1080p';
}

export interface LiveRoomSummary {
  roomId: string;
  hostHandle: string;
  hostName: string;
  hostAvatar?: string;
  hostVerified?: boolean;
  title: string;
  countryCode: EligibleCountryCode;
  liveMode?: LiveMode;
  gameCategory?: string;
  goal?: LiveGoalState;
  hasActiveGame?: boolean;
  hasActivePoll?: boolean;
  viewerCount: number;
  likesCount?: number;
  totalGiftUsd?: number;
  startedAt: number;
  previewFrame?: string;
}

export interface StoryItem {
  id: string;
  authorName: string;
  authorHandle: string;
  authorAvatar?: string;
  authorVerified?: boolean;
  authorIsPro?: boolean;
  mediaType: 'image' | 'video' | 'text';
  imageUrl?: string;
  videoUrl?: string;
  textOverlay?: string;
  bgGradient?: string;
  filterCss?: string;
  createdAt: number;
  expiresAt: number;
}

export interface AuthSessionUser {
  role: UserRole;
  displayName: string;
  handle: string;
  bio?: string;
  avatarUrl?: string;
  countryCode: EligibleCountryCode;
  email?: string;
  phone?: string;
  birthDate?: string;
  is18Plus: boolean;
  needsOnboarding?: boolean;
  isProfessional?: boolean;
  proCategory?: string;
  isVerified?: boolean;
  identityVerified?: boolean;
  identityDocType?: IdentityDocType;
  identityVerifiedAt?: string;
  monetizationNotifyEnabled?: boolean;
}

export interface CreatorDirectoryItem {
  handle: string;
  displayName: string;
  bio?: string;
  avatarUrl?: string;
  isVerified?: boolean;
  isProfessional?: boolean;
  proCategory?: string;
  isOwner?: boolean;
  followersCount: number;
  isFollowing: boolean;
  isFollower?: boolean;
  isFriend: boolean;
}

export interface DraftPost {
  id: string;
  mode: CreateMode;
  description: string;
  musicTitle: string;
  imageUrl?: string;
  videoUrl?: string;
  svgMarkup?: string;
  textOverlay?: string;
  filterCss?: string;
  stickers?: string[];
  visibility?: 'everyone' | 'friends' | 'private';
  allowComments?: boolean;
  allowDuet?: boolean;
  allowStitch?: boolean;
  durationSec: number;
  savedAt: string;
}

export interface MessageThread {
  id: string;
  name: string;
  handle: string;
  lastMessage: string;
  timeAgo: string;
  unreadCount: number;
  category: 'message' | 'activity';
  messages: Array<{
    id: string;
    sender: 'them' | 'me';
    text: string;
    time: string;
    replyToId?: string;
    replyToText?: string;
    reactions?: Record<string, string[]>;
  }>;
}

export interface PaymentTransaction {
  id: string;
  methodName: string;
  accountLabel: string;
  amount: number;
  currencySymbol: string;
  kind: 'retrait' | 'recharge';
  date: string;
  status: 'Confirmé';
}

export type IdentityDocType = 'carte_identite' | 'visa' | 'passeport';

export type UserRole = 'owner' | 'creator';

export interface UserProfile {
  registered: boolean;
  role: UserRole;
  displayName: string;
  handle: string;
  bio: string;
  avatarUrl?: string;
  countryCode: EligibleCountryCode;
  email?: string;
  phone?: string;
  is18Plus: boolean;
  isProfessional?: boolean;
  proCategory?: string;
  isVerified?: boolean;
  followingCount: number;
  followersCount: number;
  likesCount: number;
  monthlyViewsCount: number;
  monetizationNotifyEnabled: boolean;
  identityVerified: boolean;
  identityDocType?: IdentityDocType;
  identityPhotoDataUrl?: string;
  identityVerifiedAt?: string;
  linkedPaymentAccounts: Record<string, string>;
  preferredPaymentMethodId: string;
  creatorBalanceLocal: number;
  transactions: PaymentTransaction[];
}

export interface CreatorHistoryItem {
  id: string;
  date: string;
  sourceLabel: string;
  amountUsd: number;
  paymentMethodName: string;
  destinationMasked?: string;
  kind: 'earning' | 'withdrawal';
  status?: 'Confirmé' | 'En attente';
}

export interface CreatorEarningsState {
  creatorHandle: string;
  creatorName: string;
  countryCode: EligibleCountryCode;
  balanceUsd: number;
  videoRewardsUsd: number;
  giftsReceivedUsd: number;
  payoutAccountMasked?: string;
  payoutMethodName?: string;
  history: CreatorHistoryItem[];
}

export type OwnerRevenueCategory =
  | 'ads'
  | 'subscriptions'
  | 'live_gifts'
  | 'shop';

export interface OwnerHistoryItem {
  id: string;
  date: string;
  payerName: string;
  category: OwnerRevenueCategory | 'withdrawal';
  categoryLabel: string;
  amountUsd: number;
  originalAmount: number;
  originalCurrencySymbol: string;
  paymentMethodName: string;
  countryCode: EligibleCountryCode;
  kind: 'incoming' | 'withdrawal';
  destinationAccount?: string;
  status?: 'Confirmé' | 'En attente';
}

export interface OwnerConfig {
  ownerName: string;
  ownerCountryCode: EligibleCountryCode;
  payoutAccounts: Record<string, string>;
}

export interface OwnerLedgerState {
  config: OwnerConfig;
  totalBalanceUsd: number;
  breakdownUsd: {
    ads: number;
    subscriptions: number;
    live_gifts: number;
    shop: number;
  };
  history: OwnerHistoryItem[];
}

export type VideoQualityTier = '144p' | '240p' | '360p' | '480p' | '720p' | '1080p';
export type VideoQualityMode = 'auto' | 'high' | 'medium' | 'low' | VideoQualityTier;
export type ResolvedVideoQuality = VideoQualityTier;
export type PreloadStrategy = 'smart' | 'wifi_only' | 'off';

export interface NetworkProfileState {
  isOnline: boolean;
  effectiveType: 'slow-2g' | '2g' | '3g' | '4g' | 'unknown';
  downlinkMbps: number | null;
  rttMs: number | null;
  saveData: boolean;
  resolvedQuality: ResolvedVideoQuality;
  isSlowConnection: boolean;
  shouldPreloadNext: boolean;
  preloadDepth: 'full_prefetch' | 'initial_chunk' | 'poster_only' | 'none';
  preloadBytesLimit: number;
  cdnEnabled?: boolean;
  cdnBaseUrl?: string;
}

export interface AppSettings {
  privateAccount: boolean;
  showActivityStatus: boolean;
  suggestAccount: boolean;
  allowVideoDownloads: boolean;
  commentsAudience: 'everyone' | 'friends' | 'off';
  messagesAudience: 'everyone' | 'friends' | 'off';
  duetAudience: 'everyone' | 'friends' | 'off';
  stitchAudience: 'everyone' | 'friends' | 'off';
  mentionsAudience: 'everyone' | 'friends' | 'off';
  likedVideosVisibility: 'everyone' | 'only_me';
  followingListVisibility: 'everyone' | 'only_me';
  autoPlayVideos: boolean;
  autoScroll: boolean;
  showCaptions: boolean;
  filteredKeywords: string[];
  dataSaver: boolean;
  lowBandwidthMode: boolean;
  videoQuality: VideoQualityMode;
  smartCacheEnabled: boolean;
  preloadMode: PreloadStrategy;
  appLanguage: 'fr' | 'en' | 'es';
  darkMode?: boolean;
  screenTimeLimitMin: 0 | 40 | 60 | 90;
  notifications: {
    likes: boolean;
    comments: boolean;
    followers: boolean;
    messages: boolean;
    live: boolean;
  };
  blockedHandles: string[];
}

export interface AppNotification {
  id: string;
  targetHandle: string;
  actorHandle: string;
  actorName: string;
  actorAvatar?: string;
  kind: 'like' | 'comment' | 'follow' | 'new_post';
  videoId?: string;
  message: string;
  createdAt: number;
  read: boolean;
}

export interface ContentReport {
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

export interface PlatformRules {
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

export interface AdminUserSummary {
  handle: string;
  displayName: string;
  email?: string;
  phone?: string;
  countryCode: EligibleCountryCode;
  role: 'owner' | 'creator';
  authProvider?: 'local' | 'google';
  isVerified: boolean;
  isProfessional: boolean;
  isSuspended: boolean;
  isAdmin?: boolean;
  monetizationEnabled: boolean;
  videosCount: number;
  followersCount: number;
  createdAt: number;
}

export interface AdminOverviewData {
  usersCount: number;
  videosCount: number;
  hiddenVideosCount: number;
  openReportsCount: number;
  liveRoomsCount: number;
  suspendedUsersCount: number;
  monetizedCreatorsCount: number;
  totalViews: number;
  ownerBalanceUsd: number;
  rules: PlatformRules;
}
