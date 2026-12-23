import type {
  DraftPost,
  MessageThread,
  UserProfile,
  VideoPost,
} from '../types/nexora.ts';

export const SOUND_LIBRARY = [
  { id: 's1', title: 'Ambiance Studio · Afro-Trap Beat (Original)', duration: '1:18' },
  { id: 's2', title: 'Abidjan Vibe · Coupé-Décalé Mix', duration: '1:05' },
  { id: 's3', title: 'Nuit Urbaine · Drill Instrumental', duration: '1:24' },
  { id: 's4', title: 'Énergie · Rythme Pop', duration: '1:42' },
  { id: 's5', title: 'Dakar Freestyle · Afro House Rhythm', duration: '1:12' },
];

export const DEFAULT_USER_PROFILE: UserProfile = {
  registered: false,
  role: 'creator',
  displayName: 'Invité',
  handle: '@utilisateur',
  bio: '',
  countryCode: 'CI',
  is18Plus: true,
  isProfessional: false,
  proCategory: 'Créateur vidéo',
  isVerified: false,
  followingCount: 0,
  followersCount: 0,
  likesCount: 0,
  monthlyViewsCount: 0,
  monetizationNotifyEnabled: false,
  identityVerified: false,
  linkedPaymentAccounts: {},
  preferredPaymentMethodId: 'orange_money',
  creatorBalanceLocal: 0,
  transactions: [],
};

export const INITIAL_VIDEOS: VideoPost[] = [];

export const INITIAL_DRAFTS: DraftPost[] = [];

export const INITIAL_MESSAGES: MessageThread[] = [];

export const PRESET_EDITABLE_SVGS: Array<{ id: string; label: string; svg: string }> = [];
