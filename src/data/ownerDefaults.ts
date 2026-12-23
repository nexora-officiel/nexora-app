import type { OwnerLedgerState } from '../types/nexora.ts';

export const DEFAULT_OWNER_LEDGER: OwnerLedgerState = {
  config: {
    ownerName: 'NEXORA',
    ownerCountryCode: 'CI',
    payoutAccounts: {},
  },
  totalBalanceUsd: 0,
  breakdownUsd: {
    ads: 0,
    subscriptions: 0,
    live_gifts: 0,
    shop: 0,
  },
  history: [],
};
