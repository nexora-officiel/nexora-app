import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  ChevronLeft,
  Download,
  Gift,
  Loader2,
  Megaphone,
  PlusCircle,
  RefreshCw,
  Settings2,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Wallet,
} from 'lucide-react';
import {
  OwnerLedgerState,
  OwnerRevenueCategory,
} from '../types/nexora';
import {
  convertUsdToLocal,
  formatFcfaAmount,
  formatUsdAmount,
  formatUsdAsLocal,
  getCountryByCode,
} from '../data/countriesAndPayments';
import { apiFetch } from '../utils/apiClient';

interface OwnerEarningsViewProps {
  ledger: OwnerLedgerState;
  onBack: () => void;
  onOpenConnectPayments: () => void;
  onOpenUserPayModal: (defaultCategory?: OwnerRevenueCategory) => void;
  onWithdraw: (payload: {
    methodId: string;
    methodName: string;
    destinationAccount: string;
    amountUsd: number;
    originalAmount: number;
    originalCurrencySymbol: string;
  }) => Promise<void>;
}

function maskPaymentAccount(raw?: string): string {
  if (!raw || !raw.trim()) return '';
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

export function OwnerEarningsView({
  ledger,
  onBack,
  onOpenConnectPayments,
  onOpenUserPayModal,
  onWithdraw,
}: OwnerEarningsViewProps) {
  const ownerCountry = getCountryByCode(ledger.config.ownerCountryCode);
  const availableMethods = ownerCountry.paymentMethods;

  const firstLinkedMethod =
    availableMethods.find(
      (m) => ledger.config.payoutAccounts[`${ownerCountry.code}_${m.id}`]
    ) ?? availableMethods[0];

  const [selectedMethodId, setSelectedMethodId] = useState<string>(
    firstLinkedMethod.id
  );

  useEffect(() => {
    const linked = availableMethods.find(
      (m) => ledger.config.payoutAccounts[`${ownerCountry.code}_${m.id}`]
    );
    if (linked && !ledger.config.payoutAccounts[`${ownerCountry.code}_${selectedMethodId}`]) {
      setSelectedMethodId(linked.id);
    } else if (!availableMethods.some((m) => m.id === selectedMethodId)) {
      setSelectedMethodId(availableMethods[0].id);
    }
  }, [ownerCountry.code, ledger.config.payoutAccounts, availableMethods, selectedMethodId]);
  const [withdrawPercent, setWithdrawPercent] = useState<number>(100);
  const [busy, setBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const activeMethod =
    availableMethods.find((m) => m.id === selectedMethodId) ??
    availableMethods[0];

  const destinationAccount =
    ledger.config.payoutAccounts[`${ownerCountry.code}_${activeMethod.id}`] ??
    '';

  const isFcfaCountry =
    ownerCountry.currency === 'XOF' || ownerCountry.currency === 'XAF';

  const withdrawAmountUsd =
    Math.round(ledger.totalBalanceUsd * (withdrawPercent / 100) * 100) / 100;
  const withdrawOriginalAmount = convertUsdToLocal(
    withdrawAmountUsd,
    ownerCountry.code
  );

  interface OwnerCreatorPayoutItem {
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
  interface OwnerPayoutRules {
    monetizationMinFollowers: number;
    monetizationMinViews: number;
    minFollowersForLive?: number;
    minVideoDurationForPayoutSec: number;
    rpmUsdPer1000QualifiedViews: number;
    liveRpmUsdPer1000Viewers?: number;
    minWithdrawUsd: number;
    payoutDayOfMonth: number;
    autoPayoutEnabled: boolean;
  }
  interface OwnerPayoutOverview {
    rules: OwnerPayoutRules;
    totals: {
      creatorsCount: number;
      videosCount: number;
      eligibleVideosCount: number;
      totalAutoEarnedUsd: number;
    };
    creators: OwnerCreatorPayoutItem[];
  }

  const [creatorPayouts, setCreatorPayouts] = useState<OwnerPayoutOverview | null>(null);
  const [rulesDraft, setRulesDraft] = useState<OwnerPayoutRules | null>(null);
  const [syncingAll, setSyncingAll] = useState(false);
  const [savingRules, setSavingRules] = useState(false);

  const loadOwnerCreatorPayouts = useCallback(async () => {
    try {
      const res = await apiFetch('/api/owner/creator-payouts');
      if (res.ok) {
        const data = (await res.json()) as OwnerPayoutOverview;
        setCreatorPayouts(data);
        setRulesDraft(data.rules);
      }
    } catch {
      // Non-blocking
    }
  }, []);

  useEffect(() => {
    void loadOwnerCreatorPayouts();
  }, [loadOwnerCreatorPayouts]);

  const handleSyncAllCreators = async () => {
    setSyncingAll(true);
    setStatusMessage(null);
    try {
      const res = await apiFetch('/api/owner/creator-payouts/sync', {
        method: 'POST',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setStatusMessage({ type: 'error', text: data.error || 'Synchronisation impossible.' });
        return;
      }
      await loadOwnerCreatorPayouts();
      setStatusMessage({
        type: 'success',
        text: `Synchronisation terminée : ${data.syncedVideos || 0} vidéo(s) créditée(s) (+${formatUsdAmount(data.creditedUsd || 0)}).`,
      });
    } finally {
      setSyncingAll(false);
    }
  };

  const handleSaveRules = async () => {
    if (!rulesDraft) return;
    setSavingRules(true);
    setStatusMessage(null);
    try {
      const res = await apiFetch('/api/admin/rules', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(rulesDraft),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setStatusMessage({ type: 'error', text: data.error || 'Enregistrement impossible.' });
        return;
      }
      await loadOwnerCreatorPayouts();
      setStatusMessage({ type: 'success', text: 'Règles de paiement automatique enregistrées.' });
    } finally {
      setSavingRules(false);
    }
  };

  const handleDownloadAllCreatorsCsv = async () => {
    try {
      const res = await apiFetch('/api/owner/creator-payouts/export.csv');
      if (!res.ok) {
        setStatusMessage({ type: 'error', text: 'Téléchargement CSV impossible.' });
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'nexora-paiements-tous-createurs.csv';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setStatusMessage({ type: 'error', text: 'Erreur réseau lors du téléchargement.' });
    }
  };

  const handleWithdrawClick = async () => {
    setStatusMessage(null);
    if (!destinationAccount.trim()) {
      setStatusMessage({
        type: 'error',
        text: `Aucun numéro ou compte enregistré pour ${activeMethod.name}. Touchez "Connecter mes paiements" pour l'ajouter.`,
      });
      return;
    }
    if (ledger.totalBalanceUsd <= 0 || withdrawAmountUsd <= 0) {
      setStatusMessage({
        type: 'error',
        text: 'Votre solde disponible est à 0 pour le moment.',
      });
      return;
    }

    setBusy(true);
    try {
      await onWithdraw({
        methodId: activeMethod.id,
        methodName: activeMethod.name,
        destinationAccount,
        amountUsd: withdrawAmountUsd,
        originalAmount: withdrawOriginalAmount,
        originalCurrencySymbol: ownerCountry.currencySymbol,
      });
      setStatusMessage({
        type: 'success',
        text: `Demande de retrait de ${withdrawOriginalAmount.toLocaleString('fr-FR')} ${ownerCountry.currencySymbol} (${formatUsdAmount(withdrawAmountUsd)}) enregistrée pour ${activeMethod.name} (${maskPaymentAccount(destinationAccount)}). En attente de virement réel.`,
      });
    } catch (err: unknown) {
      setStatusMessage({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Impossible de finaliser le retrait.',
      });
    } finally {
      setBusy(false);
    }
  };

  const categoryCards: Array<{
    key: OwnerRevenueCategory;
    label: string;
    amountUsd: number;
    icon: typeof Megaphone;
  }> = [
    {
      key: 'ads',
      label: 'Gains Publicités',
      amountUsd: ledger.breakdownUsd.ads,
      icon: Megaphone,
    },
    {
      key: 'subscriptions',
      label: 'Gains Abonnements',
      amountUsd: ledger.breakdownUsd.subscriptions,
      icon: Sparkles,
    },
    {
      key: 'live_gifts',
      label: 'Gains Cadeaux LIVE',
      amountUsd: ledger.breakdownUsd.live_gifts,
      icon: Gift,
    },
    {
      key: 'shop',
      label: 'Gains Boutique',
      amountUsd: ledger.breakdownUsd.shop,
      icon: ShoppingBag,
    },
  ];

  return (
    <div className="min-h-[calc(100dvh-64px)] bg-white text-black pb-24">
      {/* Header */}
      <header className="sticky top-0 z-20 bg-white border-b border-neutral-200 px-4">
        <div className="max-w-2xl mx-auto h-14 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onBack}
            aria-label="Retour"
            className="min-w-[40px] min-h-[40px] -ml-2 flex items-center justify-center rounded-full hover:bg-neutral-100 text-black cursor-pointer shrink-0"
          >
            <ChevronLeft className="w-6 h-6" strokeWidth={2.2} />
          </button>

          <h1 className="font-display font-bold text-base sm:text-lg text-black text-center truncate">
            Mes Gains - Propriétaire
          </h1>

          <button
            type="button"
            onClick={onOpenConnectPayments}
            className="h-9 px-3 rounded-lg bg-black hover:bg-neutral-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
          >
            <Settings2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Connecter mes paiements</span>
            <span className="sm:hidden">Comptes</span>
          </button>
        </div>
      </header>

      <div className="max-w-2xl mx-auto px-4 sm:px-6 pt-5 space-y-6">
        <p className="text-xs text-neutral-500 border-b border-neutral-100 pb-3">
          Solde exemple — aucun fonds réel transféré dans cet aperçu.
        </p>

        {statusMessage && (
          <div
            className={`p-4 rounded-xl border text-xs font-semibold flex items-start gap-2.5 ${
              statusMessage.type === 'success'
                ? 'bg-neutral-950 text-white border-neutral-950'
                : 'bg-neutral-50 text-black border-neutral-300'
            }`}
          >
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{statusMessage.text}</span>
          </div>
        )}

        {/* 1. Solde total en FCFA, en Dollars, selon mon pays */}
        <section className="rounded-2xl border border-neutral-200 bg-white p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <span className="text-xs font-semibold text-neutral-500">
                Solde total plateforme
              </span>
              <p className="text-xs text-neutral-500 mt-0.5">
                Propriétaire : <strong className="text-black">{ledger.config.ownerName}</strong> ·{' '}
                {ownerCountry.flag} {ownerCountry.name}
              </p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-neutral-100 flex items-center justify-center text-black shrink-0">
              <Wallet className="w-5 h-5" />
            </div>
          </div>

          <div className="space-y-1">
            <div className="font-display font-extrabold text-3xl sm:text-4xl text-black tabular-nums">
              {isFcfaCountry
                ? formatFcfaAmount(ledger.totalBalanceUsd)
                : formatUsdAsLocal(ledger.totalBalanceUsd, ownerCountry.code)}
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm font-semibold text-neutral-600 tabular-nums">
              <span>{formatUsdAmount(ledger.totalBalanceUsd)} USD</span>
              {!isFcfaCountry && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{formatFcfaAmount(ledger.totalBalanceUsd)}</span>
                </>
              )}
            </div>
          </div>

          {/* Choix du compte de retrait + Bouton noir "Retirer mon argent" */}
          <div className="pt-4 border-t border-neutral-200 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-black">
                Recevoir sur mon compte ({ownerCountry.name})
              </span>
              <button
                type="button"
                onClick={onOpenConnectPayments}
                className="text-xs font-semibold text-black underline underline-offset-2 cursor-pointer"
              >
                Connecter mes paiements
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {availableMethods.map((method) => {
                const accountVal =
                  ledger.config.payoutAccounts[`${ownerCountry.code}_${method.id}`];
                const isSelected = activeMethod.id === method.id;
                return (
                  <button
                    key={method.id}
                    type="button"
                    onClick={() => setSelectedMethodId(method.id)}
                    className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                      isSelected
                        ? 'border-black bg-neutral-950 text-white'
                        : 'border-neutral-200 bg-neutral-50 text-black hover:bg-neutral-100'
                    }`}
                  >
                    <div className="text-xs font-bold">{method.name}</div>
                    <div
                      className={`text-[11px] mt-0.5 truncate tabular-nums ${
                        isSelected ? 'text-neutral-300' : 'text-neutral-500'
                      }`}
                    >
                      {accountVal ? maskPaymentAccount(accountVal) : 'Non connecté'}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2 pt-1">
              {[25, 50, 100].map((pct) => (
                <button
                  key={pct}
                  type="button"
                  onClick={() => setWithdrawPercent(pct)}
                  className={`flex-1 h-9 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                    withdrawPercent === pct
                      ? 'border-black bg-black text-white'
                      : 'border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50'
                  }`}
                >
                  {pct === 100 ? 'Tout retirer' : `${pct} %`}
                </button>
              ))}
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={handleWithdrawClick}
              className="w-full h-13 rounded-xl bg-black hover:bg-neutral-900 disabled:opacity-50 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <ArrowUpRight className="w-4 h-4" />
              <span>
                {busy
                  ? 'Envoi en cours...'
                  : `Retirer mon argent (${withdrawOriginalAmount.toLocaleString('fr-FR')} ${ownerCountry.currencySymbol})`}
              </span>
            </button>
          </div>
        </section>

        {/* 2. En dessous, 4 cases : Publicités, Abonnements, Cadeaux LIVE, Boutique */}
        <section className="grid grid-cols-2 gap-3">
          {categoryCards.map((card) => {
            const Icon = card.icon;
            return (
              <div
                key={card.key}
                className="rounded-2xl border border-neutral-200 bg-white p-4 flex flex-col justify-between gap-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-neutral-600 leading-snug">
                    {card.label}
                  </span>
                  <span className="w-8 h-8 rounded-lg bg-neutral-100 text-black flex items-center justify-center shrink-0">
                    <Icon className="w-4 h-4" />
                  </span>
                </div>

                <div>
                  <div className="font-display font-extrabold text-lg sm:text-xl text-black tabular-nums">
                    {isFcfaCountry
                      ? formatFcfaAmount(card.amountUsd)
                      : formatUsdAsLocal(card.amountUsd, ownerCountry.code)}
                  </div>
                  <div className="text-[11px] font-medium text-neutral-500 tabular-nums mt-0.5">
                    {formatUsdAmount(card.amountUsd)} USD
                  </div>
                </div>
              </div>
            );
          })}
        </section>

        {/* Action pour encaisser / tester un paiement utilisateur direct */}
        <section className="rounded-2xl border border-neutral-200 bg-neutral-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display font-bold text-sm text-black">
              Encaisser un paiement utilisateur
            </h2>
            <p className="text-xs text-neutral-500 mt-0.5">
              Chaque paiement (LIVE, Boutique, Abonnement ou Pub) s&apos;ajoute directement à votre solde.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onOpenUserPayModal('live_gifts')}
            className="h-10 px-4 rounded-xl bg-black hover:bg-neutral-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
          >
            <PlusCircle className="w-4 h-4" />
            <span>Recevoir un paiement</span>
          </button>
        </section>

        {/* Paiements automatiques créateurs (par vidéo) + règles + téléchargement CSV */}
        <section className="rounded-2xl border border-neutral-200 bg-white overflow-hidden">
          <div className="px-5 py-4 border-b border-neutral-200 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display font-bold text-base text-black flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#FE2C55]" />
                <span>Paiements automatiques des créateurs</span>
              </h2>
              <p className="text-xs text-neutral-500 mt-0.5">
                Calcul automatique par vidéo selon vos règles et export CSV complet.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={syncingAll}
                onClick={() => void handleSyncAllCreators()}
                className="h-9 px-3 rounded-lg border border-neutral-300 bg-white hover:bg-neutral-50 text-black text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {syncingAll ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="w-3.5 h-3.5" />
                )}
                <span>Synchroniser tout</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadAllCreatorsCsv}
                className="h-9 px-3 rounded-lg bg-[#FE2C55] hover:bg-[#e1244a] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Télécharger créateurs CSV</span>
              </button>
            </div>
          </div>

          {creatorPayouts && rulesDraft && (
            <div className="p-5 space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                <div className="rounded-xl bg-neutral-50 border border-neutral-200 p-3">
                  <div className="text-neutral-500">Créateurs</div>
                  <div className="font-bold text-black text-base tabular-nums">
                    {creatorPayouts.totals.creatorsCount}
                  </div>
                </div>
                <div className="rounded-xl bg-neutral-50 border border-neutral-200 p-3">
                  <div className="text-neutral-500">Vidéos éligibles</div>
                  <div className="font-bold text-black text-base tabular-nums">
                    {creatorPayouts.totals.eligibleVideosCount} / {creatorPayouts.totals.videosCount}
                  </div>
                </div>
                <div className="rounded-xl bg-neutral-50 border border-neutral-200 p-3 col-span-2">
                  <div className="text-neutral-500">Total paiements auto crédités</div>
                  <div className="font-bold text-emerald-700 text-base tabular-nums">
                    {formatUsdAmount(creatorPayouts.totals.totalAutoEarnedUsd)} USD
                  </div>
                </div>
              </div>

              {/* Réglages des règles automatiques */}
              <div className="rounded-xl bg-neutral-50 border border-neutral-200 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-black">Règles de paiement automatique</span>
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-black cursor-pointer">
                    <input
                      type="checkbox"
                      checked={rulesDraft.autoPayoutEnabled}
                      onChange={(e) =>
                        setRulesDraft({ ...rulesDraft, autoPayoutEnabled: e.target.checked })
                      }
                      className="accent-[#FE2C55]"
                    />
                    <span>Activé</span>
                  </label>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                  <label className="space-y-1">
                    <span className="text-neutral-600">RPM ($ / 1 000 vues qual.)</span>
                    <input
                      type="number"
                      step="0.05"
                      min="0.05"
                      max="20"
                      value={rulesDraft.rpmUsdPer1000QualifiedViews}
                      onChange={(e) =>
                        setRulesDraft({
                          ...rulesDraft,
                          rpmUsdPer1000QualifiedViews: Number(e.target.value),
                        })
                      }
                      className="w-full h-9 px-2.5 rounded-lg border border-neutral-300 bg-white text-black"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-neutral-600">Durée min vidéo (s)</span>
                    <input
                      type="number"
                      min="15"
                      max="600"
                      value={rulesDraft.minVideoDurationForPayoutSec}
                      onChange={(e) =>
                        setRulesDraft({
                          ...rulesDraft,
                          minVideoDurationForPayoutSec: Number(e.target.value),
                        })
                      }
                      className="w-full h-9 px-2.5 rounded-lg border border-neutral-300 bg-white text-black"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-neutral-600">Jour de versement</span>
                    <input
                      type="number"
                      min="1"
                      max="28"
                      value={rulesDraft.payoutDayOfMonth}
                      onChange={(e) =>
                        setRulesDraft({
                          ...rulesDraft,
                          payoutDayOfMonth: Number(e.target.value),
                        })
                      }
                      className="w-full h-9 px-2.5 rounded-lg border border-neutral-300 bg-white text-black"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-neutral-600">Abonnés min</span>
                    <input
                      type="number"
                      min="0"
                      value={rulesDraft.monetizationMinFollowers}
                      onChange={(e) =>
                        setRulesDraft({
                          ...rulesDraft,
                          monetizationMinFollowers: Number(e.target.value),
                        })
                      }
                      className="w-full h-9 px-2.5 rounded-lg border border-neutral-300 bg-white text-black"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-neutral-600">Vues min (30 j)</span>
                    <input
                      type="number"
                      min="0"
                      value={rulesDraft.monetizationMinViews}
                      onChange={(e) =>
                        setRulesDraft({
                          ...rulesDraft,
                          monetizationMinViews: Number(e.target.value),
                        })
                      }
                      className="w-full h-9 px-2.5 rounded-lg border border-neutral-300 bg-white text-black"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-neutral-600">Seuil retrait ($)</span>
                    <input
                      type="number"
                      min="1"
                      value={rulesDraft.minWithdrawUsd}
                      onChange={(e) =>
                        setRulesDraft({
                          ...rulesDraft,
                          minWithdrawUsd: Number(e.target.value),
                        })
                      }
                      className="w-full h-9 px-2.5 rounded-lg border border-neutral-300 bg-white text-black"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-neutral-600">Abonnés min LIVE</span>
                    <input
                      type="number"
                      min="0"
                      value={rulesDraft.minFollowersForLive ?? 1000}
                      onChange={(e) =>
                        setRulesDraft({
                          ...rulesDraft,
                          minFollowersForLive: Number(e.target.value),
                        })
                      }
                      className="w-full h-9 px-2.5 rounded-lg border border-neutral-300 bg-white text-black"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-neutral-600">RPM LIVE ($ / 1 000 vues)</span>
                    <input
                      type="number"
                      step="0.05"
                      min="0.05"
                      max="30"
                      value={rulesDraft.liveRpmUsdPer1000Viewers ?? 1.2}
                      onChange={(e) =>
                        setRulesDraft({
                          ...rulesDraft,
                          liveRpmUsdPer1000Viewers: Number(e.target.value),
                        })
                      }
                      className="w-full h-9 px-2.5 rounded-lg border border-neutral-300 bg-white text-black"
                    />
                  </label>
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={savingRules}
                    onClick={() => void handleSaveRules()}
                    className="h-9 px-4 rounded-lg bg-black hover:bg-neutral-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {savingRules ? 'Enregistrement...' : 'Enregistrer les règles'}
                  </button>
                </div>
              </div>

              {creatorPayouts.creators.length > 0 && (
                <div className="divide-y divide-neutral-100 rounded-xl border border-neutral-200 overflow-hidden">
                  {creatorPayouts.creators.map((c) => (
                    <div
                      key={c.handle}
                      className="px-4 py-3 flex items-center justify-between gap-3 bg-white"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-black truncate">
                          {c.name} <span className="font-normal text-neutral-500">{c.handle}</span>
                        </div>
                        <div className="text-[11px] text-neutral-500 tabular-nums">
                          {c.eligibleVideosCount}/{c.videosCount} vidéos éligibles ·{' '}
                          {c.qualifiedViews.toLocaleString('fr-FR')} vues qual. ·{' '}
                          {c.payoutMethodName || 'Paiement non configuré'}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-sm font-bold text-emerald-700 tabular-nums">
                          {formatUsdAmount(c.autoEarnedUsd)}
                        </div>
                        <div className="text-[10px] text-neutral-500 tabular-nums">
                          Solde : {formatUsdAmount(c.balanceUsd)}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>

        {/* 3. En dessous, liste : "Historique des paiements" */}
        <section className="rounded-2xl border border-neutral-200 bg-white overflow-hidden">
          <div className="px-5 py-4 border-b border-neutral-200 flex items-center justify-between">
            <h2 className="font-display font-bold text-base text-black">
              Historique des paiements
            </h2>
            <span className="text-xs font-semibold text-neutral-500">
              {ledger.history.length} opérations
            </span>
          </div>

          {ledger.history.length === 0 ? (
            <div className="p-6 text-center text-xs text-neutral-500">
              Aucun paiement ou retrait enregistré pour le moment.
            </div>
          ) : (
            <div className="divide-y divide-neutral-100">
            {ledger.history.map((item) => {
              const txCountry = getCountryByCode(item.countryCode);
              const isWithdrawal = item.kind === 'withdrawal';
              return (
                <div
                  key={item.id}
                  className="px-5 py-4 flex items-center justify-between gap-3"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <span
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                        isWithdrawal
                          ? 'bg-neutral-950 text-white'
                          : 'bg-neutral-100 text-black'
                      }`}
                    >
                      {isWithdrawal ? (
                        <ArrowUpRight className="w-4 h-4" />
                      ) : (
                        <ArrowDownLeft className="w-4 h-4" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <div className="font-semibold text-sm text-black truncate">
                        {item.payerName}
                      </div>
                      <div className="text-xs text-neutral-500 mt-0.5">
                        {item.date} · {item.categoryLabel}
                      </div>
                      <div className="text-xs font-medium text-neutral-700 mt-0.5">
                        {txCountry.flag} {item.paymentMethodName}
                        {item.destinationAccount
                          ? ` → ${maskPaymentAccount(item.destinationAccount)}`
                          : ''}
                      </div>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <div
                      className={`tabular-nums font-bold text-sm ${
                        isWithdrawal ? 'text-neutral-700' : 'text-black'
                      }`}
                    >
                      {isWithdrawal ? '-' : '+'}
                      {formatUsdAsLocal(item.amountUsd, ownerCountry.code)}
                    </div>
                    <div className="text-[11px] tabular-nums text-neutral-500 mt-0.5">
                      {item.originalAmount.toLocaleString('fr-FR')}{' '}
                      {item.originalCurrencySymbol} · {formatUsdAmount(item.amountUsd)}
                    </div>
                    {item.status && (
                      <div
                        className={`text-[10px] font-semibold mt-0.5 ${
                          item.status === 'En attente'
                            ? 'text-amber-600'
                            : 'text-emerald-600'
                        }`}
                      >
                        {item.status}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
