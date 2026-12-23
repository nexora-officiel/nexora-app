// Shared authoritative LIVE gifts catalog used by both server.ts and LiveRoomModal.tsx.
// Server always computes gift price & split (50% host / 50% platform) from giftId.

export interface LiveGiftDef {
  id: string;
  label: string;
  emoji: string;
  coins: number;
  usd: number;
}

export const LIVE_GIFTS: LiveGiftDef[] = [
  { id: 'rose', label: 'Rose NEXORA', emoji: '🌹', coins: 1, usd: 0.5 },
  { id: 'heart', label: 'Cœur LIVE', emoji: '💖', coins: 5, usd: 1 },
  { id: 'mic', label: 'Micro d’Or', emoji: '🎤', coins: 10, usd: 2 },
  { id: 'star', label: 'Étoile d’Or', emoji: '⭐', coins: 25, usd: 5 },
  { id: 'diamond', label: 'Diamant', emoji: '💎', coins: 50, usd: 10 },
  { id: 'crown', label: 'Couronne', emoji: '👑', coins: 100, usd: 25 },
  { id: 'rocket', label: 'Fusée', emoji: '🚀', coins: 200, usd: 50 },
  { id: 'lion', label: 'Lion NEXORA', emoji: '🦁', coins: 500, usd: 100 },
];

export const LIVE_GIFT_HOST_SHARE = 0.5;

export function findLiveGiftById(id: unknown): LiveGiftDef | undefined {
  if (typeof id !== 'string') return undefined;
  return LIVE_GIFTS.find((g) => g.id === id);
}
