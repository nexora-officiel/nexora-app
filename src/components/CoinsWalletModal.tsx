import React, { useCallback, useEffect, useState } from 'react';
import {
  X,
  Coins,
  TrendingUp,
  Crown,
  ShoppingBag,
  Check,
  Plus,
  Trash2,
  Loader2,
  AlertCircle,
  Sparkles,
  Play,
} from 'lucide-react';
import type { VideoPost } from '../types/nexora';
import { apiFetch } from '../utils/apiClient';

export type CoinsModalTab = 'coins' | 'promote' | 'subscriptions' | 'shop';

interface CoinPack {
  id: string;
  coins: number;
  priceUsd: number;
  bonus: number;
}

interface PromotePlan {
  id: string;
  label: string;
  coins: number;
  durationHours: number;
}

interface CoinTx {
  id: string;
  type: 'recharge' | 'promote' | 'gift';
  amount: number;
  label: string;
  videoId?: string;
  priceUsd?: number;
  createdAt: number;
}

interface PromotionRecord {
  id: string;
  videoId: string;
  goal: 'views' | 'followers' | 'profile';
  coinsSpent: number;
  durationHours: number;
  createdAt: number;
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

interface CoinsWalletModalProps {
  open: boolean;
  initialTab?: CoinsModalTab;
  initialPromoteVideoId?: string | null;
  onClose: () => void;
  isAuthenticated: boolean;
  currentUserHandle: string;
  isOwner?: boolean;
  myVideos: VideoPost[];
  onRequireAuth: () => void;
  onOpenSubscriptions?: () => void;
  onVideoPromoted?: (videoId: string) => void;
}

export const CoinsWalletModal: React.FC<CoinsWalletModalProps> = ({
  open,
  initialTab = 'coins',
  initialPromoteVideoId = null,
  onClose,
  isAuthenticated,
  currentUserHandle,
  isOwner = false,
  myVideos,
  onRequireAuth,
  onOpenSubscriptions,
  onVideoPromoted,
}) => {
  const [tab, setTab] = useState<CoinsModalTab>(initialTab);
  const [loading, setLoading] = useState(false);
  const [actionBusy, setActionBusy] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [balance, setBalance] = useState(0);
  const [transactions, setTransactions] = useState<CoinTx[]>([]);
  const [packs, setPacks] = useState<CoinPack[]>([]);
  const [promotePlans, setPromotePlans] = useState<PromotePlan[]>([]);
  const [promotions, setPromotions] = useState<PromotionRecord[]>([]);

  const [selectedVideoId, setSelectedVideoId] = useState<string>('');
  const [selectedPlanId, setSelectedPlanId] = useState<string>('boost-24h');
  const [promoteGoal, setPromoteGoal] = useState<'views' | 'followers' | 'profile'>('views');

  const [shopItems, setShopItems] = useState<ShopItem[]>([]);
  const [shopOrders, setShopOrders] = useState<ShopOrder[]>([]);
  const [showAddItem, setShowAddItem] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newPrice, setNewPrice] = useState('');
  const [newStock, setNewStock] = useState('10');

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      setErrorMsg(null);
      setSuccessMsg(null);
    }
  }, [open, initialTab]);

  useEffect(() => {
    if (initialPromoteVideoId) {
      setSelectedVideoId(initialPromoteVideoId);
    } else if (!selectedVideoId && myVideos.length > 0) {
      setSelectedVideoId(myVideos[0].id);
    }
  }, [initialPromoteVideoId, myVideos, selectedVideoId]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [walletRes, shopRes] = await Promise.all([
        apiFetch('/api/coins/wallet'),
        apiFetch('/api/shop/items'),
      ]);
      if (walletRes.ok) {
        const w = await walletRes.json();
        setBalance(Number(w.balance) || 0);
        setTransactions(Array.isArray(w.transactions) ? w.transactions : []);
        setPacks(Array.isArray(w.packs) ? w.packs : []);
        setPromotePlans(Array.isArray(w.promotePlans) ? w.promotePlans : []);
        setPromotions(Array.isArray(w.promotions) ? w.promotions : []);
      }
      if (shopRes.ok) {
        const s = await shopRes.json();
        setShopItems(Array.isArray(s.items) ? s.items : []);
        setShopOrders(Array.isArray(s.orders) ? s.orders : []);
      }
    } catch {
      setErrorMsg('Impossible de charger les données. Vérifiez votre connexion.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open) {
      void loadData();
    }
  }, [open, loadData]);

  if (!open) return null;

  const flashSuccess = (msg: string) => {
    setErrorMsg(null);
    setSuccessMsg(msg);
    window.setTimeout(() => setSuccessMsg((prev) => (prev === msg ? null : prev)), 3500);
  };

  const handleRecharge = async (pack: CoinPack) => {
    if (!isAuthenticated) {
      onRequireAuth();
      return;
    }
    setActionBusy(pack.id);
    setErrorMsg(null);
    try {
      const res = await apiFetch('/api/coins/recharge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ packId: pack.id }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(data.error || 'Recharge impossible.');
        return;
      }
      setBalance(Number(data.balance) || 0);
      setTransactions(Array.isArray(data.transactions) ? data.transactions : []);
      flashSuccess(`+${data.added} pièces ajoutées à votre solde !`);
    } catch {
      setErrorMsg('Erreur réseau pendant la recharge.');
    } finally {
      setActionBusy(null);
    }
  };

  const handlePromote = async () => {
    if (!isAuthenticated) {
      onRequireAuth();
      return;
    }
    if (!selectedVideoId) {
      setErrorMsg('Choisissez une de vos vidéos à promouvoir.');
      return;
    }
    setActionBusy('promote');
    setErrorMsg(null);
    try {
      const res = await apiFetch('/api/coins/promote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          videoId: selectedVideoId,
          planId: selectedPlanId,
          goal: promoteGoal,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(data.error || 'Promotion impossible.');
        if (data.code === 'INSUFFICIENT_COINS') {
          setTab('coins');
        }
        return;
      }
      setBalance(Number(data.balance) || 0);
      setTransactions(Array.isArray(data.transactions) ? data.transactions : []);
      if (data.promotion) {
        setPromotions((prev) => [data.promotion, ...prev]);
      }
      onVideoPromoted?.(selectedVideoId);
      flashSuccess('Votre vidéo est maintenant en promotion !');
    } catch {
      setErrorMsg('Erreur réseau pendant la promotion.');
    } finally {
      setActionBusy(null);
    }
  };

  const handleCreateShopItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) {
      onRequireAuth();
      return;
    }
    setActionBusy('add-item');
    setErrorMsg(null);
    try {
      const res = await apiFetch('/api/shop/items', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: newTitle,
          description: newDesc,
          priceUsd: Number(newPrice),
          stock: Number(newStock) || 10,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(data.error || 'Ajout impossible.');
        return;
      }
      setShopItems(Array.isArray(data.items) ? data.items : []);
      setNewTitle('');
      setNewDesc('');
      setNewPrice('');
      setNewStock('10');
      setShowAddItem(false);
      flashSuccess('Article ajouté à la boutique !');
    } catch {
      setErrorMsg('Erreur réseau.');
    } finally {
      setActionBusy(null);
    }
  };

  const handleDeleteShopItem = async (itemId: string) => {
    setActionBusy(`del-${itemId}`);
    try {
      const res = await apiFetch(`/api/shop/items/${encodeURIComponent(itemId)}`, {
        method: 'DELETE',
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && Array.isArray(data.items)) {
        setShopItems(data.items);
        flashSuccess('Article supprimé.');
      }
    } finally {
      setActionBusy(null);
    }
  };

  const handleOrderShopItem = async (item: ShopItem) => {
    if (!isAuthenticated) {
      onRequireAuth();
      return;
    }
    setActionBusy(`buy-${item.id}`);
    setErrorMsg(null);
    try {
      const res = await apiFetch('/api/shop/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ itemId: item.id, quantity: 1 }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(data.error || 'Commande impossible.');
        return;
      }
      if (Array.isArray(data.items)) setShopItems(data.items);
      if (Array.isArray(data.orders)) setShopOrders(data.orders);
      flashSuccess(`Commande confirmée : ${item.title} !`);
    } catch {
      setErrorMsg('Erreur réseau.');
    } finally {
      setActionBusy(null);
    }
  };

  const tabs: Array<{ id: CoinsModalTab; label: string; icon: React.ReactNode }> = [
    { id: 'coins', label: 'Pièces', icon: <Coins className="h-4 w-4" /> },
    { id: 'promote', label: 'Promouvoir', icon: <TrendingUp className="h-4 w-4" /> },
    { id: 'subscriptions', label: 'Abonnements', icon: <Crown className="h-4 w-4" /> },
    { id: 'shop', label: 'Boutique', icon: <ShoppingBag className="h-4 w-4" /> },
  ];

  const userLower = currentUserHandle.toLowerCase();

  return (
    <div
      className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Pièces, Promotion et Boutique NEXORA"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg max-h-[90vh] flex flex-col bg-[#121216] text-white rounded-t-2xl sm:rounded-2xl border border-white/10 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3.5 border-b border-white/10 bg-[#121216]">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-full bg-amber-500/20 flex items-center justify-center">
              <Coins className="h-4 w-4 text-amber-400" />
            </div>
            <div>
              <h2 className="text-[15px] font-bold leading-tight">NEXORA · Options payantes</h2>
              <p className="text-[11px] text-neutral-400">
                Solde actuel : <span className="text-amber-400 font-semibold">{balance} pièces</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="grid grid-cols-4 border-b border-white/10 bg-[#0d0d11]">
          {tabs.map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setTab(t.id);
                  setErrorMsg(null);
                }}
                className={`relative flex items-center justify-center gap-1.5 py-3 text-[12px] font-semibold whitespace-nowrap transition-colors ${
                  active ? 'text-white' : 'text-neutral-400 hover:text-neutral-200'
                }`}
              >
                {t.icon}
                <span>{t.label}</span>
                {active && (
                  <span className="absolute bottom-0 left-3 right-3 h-[2px] bg-[#FE2C55] rounded-full" />
                )}
              </button>
            );
          })}
        </div>

        {/* Alerts */}
        {errorMsg && (
          <div className="mx-4 mt-3 px-3 py-2 rounded-xl bg-red-500/15 border border-red-500/30 text-red-200 text-[12px] flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}
        {successMsg && (
          <div className="mx-4 mt-3 px-3 py-2 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-200 text-[12px] flex items-center gap-2">
            <Check className="h-4 w-4 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {loading ? (
            <div className="py-12 flex items-center justify-center text-neutral-400 gap-2 text-sm">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Chargement...</span>
            </div>
          ) : tab === 'coins' ? (
            <>
              <div className="rounded-2xl bg-gradient-to-br from-amber-500/20 via-[#1c1c24] to-[#1c1c24] border border-amber-400/25 p-4 flex items-center justify-between">
                <div>
                  <p className="text-[11px] uppercase tracking-wider text-amber-300 font-semibold">
                    Solde de pièces
                  </p>
                  <div className="flex items-center gap-2 mt-1">
                    <Coins className="h-6 w-6 text-amber-400" />
                    <span className="text-3xl font-extrabold">{balance}</span>
                  </div>
                  <p className="text-[11px] text-neutral-400 mt-1">
                    Utilisez vos pièces pour les cadeaux LIVE et Promouvoir.
                  </p>
                </div>
              </div>

              <div>
                <h3 className="text-[13px] font-bold mb-2.5">Recharger des pièces</h3>
                <div className="grid grid-cols-2 gap-2.5">
                  {packs.map((pack) => (
                    <button
                      key={pack.id}
                      type="button"
                      disabled={actionBusy === pack.id}
                      onClick={() => void handleRecharge(pack)}
                      className="rounded-xl bg-[#1c1c24] hover:bg-[#252530] border border-white/10 hover:border-amber-400/40 p-3 text-left transition-all flex flex-col justify-between min-h-[82px]"
                    >
                      <div className="flex items-center justify-between">
                        <span className="flex items-center gap-1.5 font-extrabold text-[16px]">
                          <Coins className="h-4 w-4 text-amber-400" />
                          {pack.coins}
                        </span>
                        {pack.bonus > 0 && (
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#FE2C55]/20 text-[#FE2C55]">
                            +{pack.bonus}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center justify-between mt-2">
                        <span className="text-[12px] text-neutral-300 font-semibold">
                          ${pack.priceUsd.toFixed(2)}
                        </span>
                        {actionBusy === pack.id && (
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-400" />
                        )}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {transactions.length > 0 && (
                <div>
                  <h3 className="text-[13px] font-bold mb-2">Historique récent</h3>
                  <div className="space-y-1.5">
                    {transactions.slice(0, 8).map((tx) => (
                      <div
                        key={tx.id}
                        className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#1c1c24] border border-white/5 text-[12px]"
                      >
                        <span className="text-neutral-200 truncate pr-2">{tx.label}</span>
                        <span
                          className={`font-bold shrink-0 ${
                            tx.amount >= 0 ? 'text-emerald-400' : 'text-[#FE2C55]'
                          }`}
                        >
                          {tx.amount >= 0 ? `+${tx.amount}` : tx.amount}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          ) : tab === 'promote' ? (
            <>
              <div className="rounded-xl bg-[#1c1c24] border border-white/10 p-3.5 flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-[#FE2C55]/20 flex items-center justify-center shrink-0">
                  <Sparkles className="h-5 w-5 text-[#FE2C55]" />
                </div>
                <div>
                  <h3 className="text-[14px] font-bold">Promouvoir une vidéo</h3>
                  <p className="text-[12px] text-neutral-400">
                    Touchez plus de personnes dans le fil Pour toi.
                  </p>
                </div>
              </div>

              <div>
                <p className="text-[12px] font-semibold text-neutral-300 mb-2">
                  1. Choisissez votre objectif
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'views', label: 'Plus de vues' },
                      { id: 'followers', label: 'Plus d’abonnés' },
                      { id: 'profile', label: 'Visites profil' },
                    ] as const
                  ).map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => setPromoteGoal(g.id)}
                      className={`py-2.5 px-2 rounded-xl text-[12px] font-semibold border transition-colors ${
                        promoteGoal === g.id
                          ? 'bg-[#FE2C55]/20 border-[#FE2C55] text-white'
                          : 'bg-[#1c1c24] border-white/10 text-neutral-300'
                      }`}
                    >
                      {g.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="text-[12px] font-semibold text-neutral-300 mb-2">
                  2. Choisissez la vidéo
                </p>
                {myVideos.length === 0 ? (
                  <p className="text-[12px] text-neutral-400 bg-[#1c1c24] rounded-xl p-3 border border-white/10">
                    Publiez d’abord une vidéo pour pouvoir la promouvoir.
                  </p>
                ) : (
                  <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                    {myVideos.map((vid) => {
                      const active = selectedVideoId === vid.id;
                      return (
                        <button
                          key={vid.id}
                          type="button"
                          onClick={() => setSelectedVideoId(vid.id)}
                          className={`w-full flex items-center gap-2.5 p-2 rounded-xl border text-left transition-colors ${
                            active
                              ? 'bg-[#FE2C55]/15 border-[#FE2C55]'
                              : 'bg-[#1c1c24] border-white/10 hover:bg-[#252530]'
                          }`}
                        >
                          <div className="w-10 h-12 rounded-lg bg-black overflow-hidden shrink-0 flex items-center justify-center">
                            {vid.thumbnailUrl || vid.imageUrl ? (
                              <img
                                src={vid.thumbnailUrl || vid.imageUrl}
                                alt=""
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <Play className="h-4 w-4 text-neutral-400" />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-[12px] font-semibold truncate">
                              {vid.description || vid.title || 'Vidéo sans titre'}
                            </p>
                            <p className="text-[11px] text-neutral-400">
                              {vid.viewsCount} vues · {vid.likesCount} j’aime
                              {vid.isPromoted ? ' · Déjà promue' : ''}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div>
                <p className="text-[12px] font-semibold text-neutral-300 mb-2">
                  3. Choisissez la durée
                </p>
                <div className="space-y-2">
                  {promotePlans.map((plan) => (
                    <button
                      key={plan.id}
                      type="button"
                      onClick={() => setSelectedPlanId(plan.id)}
                      className={`w-full flex items-center justify-between p-3 rounded-xl border transition-colors ${
                        selectedPlanId === plan.id
                          ? 'bg-[#FE2C55]/15 border-[#FE2C55]'
                          : 'bg-[#1c1c24] border-white/10'
                      }`}
                    >
                      <span className="text-[13px] font-semibold">{plan.label}</span>
                      <span className="flex items-center gap-1 text-amber-400 font-bold text-[13px]">
                        <Coins className="h-3.5 w-3.5" />
                        {plan.coins}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                disabled={actionBusy === 'promote' || myVideos.length === 0}
                onClick={() => void handlePromote()}
                className="w-full py-3 rounded-xl bg-[#FE2C55] hover:bg-[#e1244a] disabled:opacity-50 font-bold text-[14px] flex items-center justify-center gap-2 transition-colors"
              >
                {actionBusy === 'promote' && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>Lancer la promotion</span>
              </button>

              {promotions.length > 0 && (
                <div>
                  <h4 className="text-[12px] font-bold text-neutral-300 mb-1.5">
                    Promotions actives ({promotions.length})
                  </h4>
                  <div className="space-y-1.5">
                    {promotions.slice(0, 5).map((p) => (
                      <div
                        key={p.id}
                        className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#1c1c24] text-[12px]"
                      >
                        <span className="text-neutral-300">
                          {p.durationHours} h · {p.goal === 'views' ? 'Vues' : p.goal === 'followers' ? 'Abonnés' : 'Profil'}
                        </span>
                        <span className="text-amber-400 font-semibold">{p.coinsSpent} pièces</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          ) : tab === 'subscriptions' ? (
            <div className="space-y-3">
              <div className="rounded-2xl bg-gradient-to-br from-[#FE2C55]/25 via-[#1c1c24] to-[#1c1c24] border border-[#FE2C55]/30 p-4">
                <div className="flex items-center gap-2 mb-1">
                  <Crown className="h-5 w-5 text-amber-400" />
                  <h3 className="text-[15px] font-bold">Abonnement aux créateurs</h3>
                </div>
                <p className="text-[12px] text-neutral-300 leading-relaxed">
                  Soutenez vos créateurs préférés avec un badge exclusif, des vidéos réservées aux abonnés et des autocollants spéciaux pendant les LIVE.
                </p>
              </div>
              <div className="space-y-2">
                {[
                  { name: 'Supporter', price: '$2.99 / mois', perks: 'Badge abonné + émojis LIVE' },
                  { name: 'VIP Créateur', price: '$6.99 / mois', perks: 'Vidéos privées + chat prioritaire' },
                  { name: 'Ambassadeur', price: '$14.99 / mois', perks: 'Accès total + coulisses & LIVE privés' },
                ].map((tier) => (
                  <div
                    key={tier.name}
                    className="rounded-xl bg-[#1c1c24] border border-white/10 p-3.5 flex items-center justify-between"
                  >
                    <div>
                      <p className="text-[14px] font-bold">{tier.name}</p>
                      <p className="text-[11px] text-neutral-400">{tier.perks}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (!isAuthenticated) {
                          onRequireAuth();
                          return;
                        }
                        if (onOpenSubscriptions) {
                          onClose();
                          onOpenSubscriptions();
                        } else {
                          flashSuccess(`Formule ${tier.name} prête dans votre espace Paiements.`);
                        }
                      }}
                      className="px-3 py-2 rounded-lg bg-[#FE2C55] hover:bg-[#e1244a] text-[12px] font-bold whitespace-nowrap"
                    >
                      {tier.price}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-[14px] font-bold">Boutique NEXORA</h3>
                  <p className="text-[11px] text-neutral-400">
                    {shopItems.length} article{shopItems.length > 1 ? 's' : ''} en vente
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (!isAuthenticated) {
                      onRequireAuth();
                      return;
                    }
                    setShowAddItem((v) => !v);
                  }}
                  className="flex items-center gap-1 px-3 py-2 rounded-xl bg-[#FE2C55] hover:bg-[#e1244a] text-[12px] font-bold"
                >
                  <Plus className="h-4 w-4" />
                  <span>Vendre</span>
                </button>
              </div>

              {showAddItem && (
                <form
                  onSubmit={(e) => void handleCreateShopItem(e)}
                  className="rounded-xl bg-[#1c1c24] border border-white/10 p-3 space-y-2.5"
                >
                  <input
                    type="text"
                    required
                    placeholder="Nom du produit"
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    className="w-full rounded-lg bg-black/50 border border-white/10 px-3 py-2 text-[13px] text-white outline-none focus:border-[#FE2C55]"
                  />
                  <input
                    type="text"
                    placeholder="Description courte"
                    value={newDesc}
                    onChange={(e) => setNewDesc(e.target.value)}
                    className="w-full rounded-lg bg-black/50 border border-white/10 px-3 py-2 text-[13px] text-white outline-none focus:border-[#FE2C55]"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="number"
                      step="0.01"
                      min="0.5"
                      required
                      placeholder="Prix ($)"
                      value={newPrice}
                      onChange={(e) => setNewPrice(e.target.value)}
                      className="w-full rounded-lg bg-black/50 border border-white/10 px-3 py-2 text-[13px] text-white outline-none focus:border-[#FE2C55]"
                    />
                    <input
                      type="number"
                      min="1"
                      placeholder="Stock"
                      value={newStock}
                      onChange={(e) => setNewStock(e.target.value)}
                      className="w-full rounded-lg bg-black/50 border border-white/10 px-3 py-2 text-[13px] text-white outline-none focus:border-[#FE2C55]"
                    />
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowAddItem(false)}
                      className="px-3 py-1.5 rounded-lg bg-white/10 text-[12px] font-semibold"
                    >
                      Annuler
                    </button>
                    <button
                      type="submit"
                      disabled={actionBusy === 'add-item'}
                      className="px-3 py-1.5 rounded-lg bg-[#FE2C55] text-[12px] font-bold"
                    >
                      Publier l’article
                    </button>
                  </div>
                </form>
              )}

              {shopItems.length === 0 ? (
                <div className="rounded-2xl bg-[#1c1c24] border border-white/10 p-6 text-center text-neutral-400">
                  <ShoppingBag className="h-8 w-8 mx-auto mb-2 opacity-60" />
                  <p className="text-[13px] font-semibold text-neutral-200">
                    Aucun article pour le moment
                  </p>
                  <p className="text-[12px] mt-1">
                    Touchez « Vendre » pour ajouter votre premier produit dans la boutique.
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  {shopItems.map((item) => {
                    const canDelete = isOwner || item.sellerHandle === userLower;
                    return (
                      <div
                        key={item.id}
                        className="rounded-xl bg-[#1c1c24] border border-white/10 p-3 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="text-[13px] font-bold truncate">{item.title}</p>
                          {item.description && (
                            <p className="text-[11px] text-neutral-400 truncate">
                              {item.description}
                            </p>
                          )}
                          <p className="text-[11px] text-neutral-400 mt-0.5">
                            Par {item.sellerName} · Stock : {item.stock}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            disabled={item.stock < 1 || actionBusy === `buy-${item.id}`}
                            onClick={() => void handleOrderShopItem(item)}
                            className="px-3 py-2 rounded-lg bg-[#FE2C55] hover:bg-[#e1244a] disabled:opacity-40 text-[12px] font-bold"
                          >
                            ${item.priceUsd.toFixed(2)}
                          </button>
                          {canDelete && (
                            <button
                              type="button"
                              aria-label="Supprimer l'article"
                              onClick={() => void handleDeleteShopItem(item.id)}
                              className="w-8 h-8 rounded-lg bg-white/10 hover:bg-red-500/20 text-neutral-300 hover:text-red-300 flex items-center justify-center"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {shopOrders.length > 0 && (
                <div>
                  <h4 className="text-[12px] font-bold text-neutral-300 mb-1.5">
                    Mes commandes ({shopOrders.length})
                  </h4>
                  <div className="space-y-1.5">
                    {shopOrders.slice(0, 6).map((o) => (
                      <div
                        key={o.id}
                        className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#1c1c24] text-[12px]"
                      >
                        <span className="truncate pr-2">{o.itemTitle}</span>
                        <span className="text-emerald-400 font-bold shrink-0">
                          ${o.totalUsd.toFixed(2)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
