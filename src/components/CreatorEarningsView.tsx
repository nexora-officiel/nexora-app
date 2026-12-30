import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Award,
  CheckCircle2,
  ChevronLeft,
  Clapperboard,
  Download,
  Gift,
  Loader2,
  Radio,
  RefreshCw,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { CreatorEarningsState, UserProfile } from '../types/nexora';
import {
  convertUsdToLocal,
  formatFcfaAmount,
  formatUsdAmount,
  formatUsdAsLocal,
  getCountryByCode,
  isMonetizationEligibleCountry,
} from '../data/countriesAndPayments';
import { CreatorTiersSection } from './CreatorTiersSection';
import { apiFetch } from '../utils/apiClient';

interface CreatorEarningsViewProps {
  profile: UserProfile;
  creatorLedger: CreatorEarningsState;
  onBack: () => void;
  onOpenRewards: () => void;
  onStartLive?: () => void;
  onWithdrawCreator: (payload: {
    paymentMethodName: string;
    destinationAccount: string;
    amountUsd: number;
  }) => Promise<void>;
}

function maskAccount(raw?: string): string {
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

export function CreatorEarningsView({
  profile,
  creatorLedger,
  onBack,
  onOpenRewards,
  onStartLive,
  onWithdrawCreator,
}: CreatorEarningsViewProps) {
  const country = getCountryByCode(profile.countryCode);
  const monetizationEligible =
    profile.role === 'owner' || isMonetizationEligibleCountry(profile.countryCode);
  const availableMethods = country.paymentMethods;

  const [selectedMethodId, setSelectedMethodId] = useState<string>(
    availableMethods[0].id
  );
  const [accountInput, setAccountInput] = useState<string>(
    profile.linkedPaymentAccounts[`${country.code}_${availableMethods[0].id}`] ??
      ''
  );
  const [withdrawPercent, setWithdrawPercent] = useState<number>(100);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const activeMethod =
    availableMethods.find((m) => m.id === selectedMethodId) ??
    availableMethods[0];

  const isFcfaCountry =
    country.currency === 'XOF' || country.currency === 'XAF';

  const withdrawUsd =
    Math.round(creatorLedger.balanceUsd * (withdrawPercent / 100) * 100) / 100;
  const withdrawLocal = convertUsdToLocal(withdrawUsd, country.code);

  const handleMethodSelect = (methodId: string) => {
    setSelectedMethodId(methodId);
    const saved =
      profile.linkedPaymentAccounts[`${country.code}_${methodId}`] ?? '';
    setAccountInput(saved);
  };

  interface VideoPayoutRow {
    videoId: string;
    title: string;
    durationSec: number;
    viewsCount: number;
    qualifiedViews: number;
    rpmUsd: number;
    earnedUsd: number;
    estimatedUsd: number;
    status: 'eligible' | 'pending_60s' | 'pending_threshold' | 'paused';
    downloadUrl: string;
  }
  interface AutoPayoutPayload {
    eligibility: {
      eligible: boolean;
      isOwner: boolean;
      followers: number;
      minFollowers: number;
      followersMet: boolean;
      views: number;
      minViews: number;
      viewsMet: boolean;
      minDurationSec: number;
      rpmUsd: number;
      qualifiedViewRatio: number;
      minWithdrawUsd: number;
      payoutDayOfMonth: number;
      autoPayoutEnabled: boolean;
    };
    summary: {
      totalVideos: number;
      eligibleCount: number;
      totalQualifiedViews: number;
      totalEarnedUsd: number;
    };
    videos: VideoPayoutRow[];
  }

  const [autoPayouts, setAutoPayouts] = useState<AutoPayoutPayload | null>(null);
  const [syncingAuto, setSyncingAuto] = useState(false);

  const loadAutoPayouts = useCallback(async () => {
    try {
      const res = await apiFetch('/api/creator/video-payouts');
      if (res.ok) {
        const data = (await res.json()) as AutoPayoutPayload;
        setAutoPayouts(data);
      }
    } catch {
      // Non-blocking
    }
  }, []);

  useEffect(() => {
    void loadAutoPayouts();
  }, [loadAutoPayouts]);

  const handleSyncAutoPayouts = async () => {
    setSyncingAuto(true);
    setFeedback(null);
    try {
      const res = await apiFetch('/api/creator/video-payouts/sync', {
        method: 'POST',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedback({ type: 'error', text: data.error || 'Synchronisation impossible.' });
        return;
      }
      await loadAutoPayouts();
      setFeedback({
        type: 'success',
        text:
          data.creditedUsd > 0
            ? `Paiement automatique calculé : +${formatUsdAmount(data.creditedUsd)} crédités sur votre solde.`
            : 'Tous vos gains par vidéo sont déjà à jour.',
      });
    } catch {
      setFeedback({ type: 'error', text: 'Erreur réseau lors de la synchronisation.' });
    } finally {
      setSyncingAuto(false);
    }
  };

  const handleDownloadStatementCsv = async () => {
    try {
      const res = await apiFetch('/api/creator/video-payouts/export.csv');
      if (!res.ok) {
        setFeedback({ type: 'error', text: 'Téléchargement du relevé impossible.' });
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `nexora-paiements-${profile.handle.replace(/[^a-zA-Z0-9_-]/g, '')}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setFeedback({ type: 'error', text: 'Erreur réseau lors du téléchargement.' });
    }
  };

  const handleWithdrawSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    if (!accountInput.trim()) {
      setFeedback({
        type: 'error',
        text: `Veuillez saisir votre ${activeMethod.inputLabel}.`,
      });
      return;
    }

    if (creatorLedger.balanceUsd <= 0 || withdrawUsd <= 0) {
      setFeedback({
        type: 'error',
        text: 'Votre solde créateur disponible est à 0 pour le moment.',
      });
      return;
    }

    setBusy(true);
    try {
      await onWithdrawCreator({
        paymentMethodName: activeMethod.name,
        destinationAccount: accountInput.trim(),
        amountUsd: withdrawUsd,
      });
      setFeedback({
        type: 'success',
        text: `Demande de retrait de ${withdrawLocal.toLocaleString('fr-FR')} ${country.currencySymbol} (${formatUsdAmount(withdrawUsd)}) enregistrée pour ${activeMethod.name} (${maskAccount(accountInput)}). En attente de virement réel.`,
      });
    } catch (err: unknown) {
      setFeedback({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Erreur lors du retrait créateur.',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-[calc(100dvh-64px)] bg-white text-black pb-24">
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
            Mes Gains - Créateur
          </h1>

          <button
            type="button"
            onClick={onOpenRewards}
            className="h-9 px-3 rounded-lg border border-neutral-300 bg-white hover:bg-neutral-50 text-black text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
          >
            <Award className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Récompenses</span>
          </button>
        </div>
      </header>

      <div className="max-w-2xl mx-auto px-4 sm:px-6 pt-5 space-y-6">
        <div className="flex items-center justify-between gap-2 flex-wrap border-b border-neutral-100 pb-3">
          <div className="flex items-center gap-2">
            <span
              className={`w-2 h-2 rounded-full ${
                monetizationEligible ? 'bg-emerald-500' : 'bg-[#20D5EC]'
              }`}
            />
            <span className="text-xs font-semibold text-neutral-900">
              Monétisation vidéo et LIVE actifs dans tous les pays
            </span>
          </div>
          <span className="text-xs text-neutral-500 tabular-nums">
            {country.flag} {country.name} · Seuil {formatUsdAsLocal(10, country.code)}
          </span>
        </div>

        {feedback && (
          <div
            className={`p-4 rounded-xl border text-xs font-semibold flex items-start gap-2.5 ${
              feedback.type === 'success'
                ? 'bg-neutral-950 text-white border-neutral-950'
                : 'bg-neutral-50 text-black border-neutral-300'
            }`}
          >
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{feedback.text}</span>
          </div>
        )}

        {/* Solde personnel du créateur uniquement */}
        <section className="rounded-2xl border border-neutral-200 bg-white p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <span className="text-xs font-semibold uppercase tracking-wide text-neutral-500">
                Mon solde créateur · {profile.handle}
              </span>
              <p className="text-xs text-neutral-500 mt-0.5">
                Créateur : <strong className="text-black">{profile.displayName}</strong> ·{' '}
                {country.flag} {country.name}
              </p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-neutral-100 flex items-center justify-center text-black shrink-0">
              <Wallet className="w-5 h-5" />
            </div>
          </div>

          <div className="space-y-1">
            <div className="font-display font-extrabold text-3xl sm:text-4xl text-black tabular-nums">
              {isFcfaCountry
                ? formatFcfaAmount(creatorLedger.balanceUsd)
                : formatUsdAsLocal(creatorLedger.balanceUsd, country.code)}
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm font-semibold text-neutral-600 tabular-nums">
              <span>{formatUsdAmount(creatorLedger.balanceUsd)} USD</span>
              {!isFcfaCountry && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{formatFcfaAmount(creatorLedger.balanceUsd)}</span>
                </>
              )}
            </div>
          </div>

          {/* Retrait du créateur selon son pays */}
          <form
            onSubmit={handleWithdrawSubmit}
            className="pt-4 border-t border-neutral-200 space-y-3"
          >
            <div className="text-xs font-bold text-black">
              Retirer mes gains ({country.flag} {country.name})
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {availableMethods.map((method) => {
                const isSel = activeMethod.id === method.id;
                const savedVal =
                  profile.linkedPaymentAccounts[`${country.code}_${method.id}`];
                return (
                  <button
                    key={method.id}
                    type="button"
                    onClick={() => handleMethodSelect(method.id)}
                    className={`p-3 rounded-xl border text-left cursor-pointer transition-colors ${
                      isSel
                        ? 'border-black bg-neutral-950 text-white'
                        : 'border-neutral-200 bg-neutral-50 text-black hover:bg-neutral-100'
                    }`}
                  >
                    <div className="text-xs font-bold">{method.name}</div>
                    <div
                      className={`text-[11px] mt-0.5 tabular-nums ${
                        isSel ? 'text-neutral-300' : 'text-neutral-500'
                      }`}
                    >
                      {savedVal ? maskAccount(savedVal) : 'À renseigner'}
                    </div>
                  </button>
                );
              })}
            </div>

            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                {activeMethod.inputLabel}
              </label>
              <input
                type="text"
                value={accountInput}
                onChange={(e) => setAccountInput(e.target.value)}
                placeholder={activeMethod.placeholder}
                className="w-full h-11 px-3.5 rounded-xl border border-neutral-300 bg-white text-sm text-black focus:outline-none focus:border-black"
              />
            </div>

            <div className="flex items-center gap-2">
              {[25, 50, 100].map((pct) => (
                <button
                  key={pct}
                  type="button"
                  onClick={() => setWithdrawPercent(pct)}
                  className={`flex-1 h-9 rounded-lg border text-xs font-semibold cursor-pointer ${
                    withdrawPercent === pct
                      ? 'border-black bg-black text-white'
                      : 'border-neutral-200 bg-white text-neutral-700'
                  }`}
                >
                  {pct === 100 ? 'Tout retirer' : `${pct} %`}
                </button>
              ))}
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full h-13 rounded-xl bg-black hover:bg-neutral-900 disabled:opacity-50 text-white font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
            >
              <ArrowUpRight className="w-4 h-4" />
              <span>
                {busy
                  ? 'Retrait en cours...'
                  : `Retirer mes gains (${withdrawLocal.toLocaleString('fr-FR')} ${country.currencySymbol})`}
              </span>
            </button>
          </form>
        </section>

        {/* Ses propres sources de gains uniquement */}
        <section className="grid grid-cols-2 gap-3">
          <div className="rounded-2xl border border-neutral-200 bg-white p-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-neutral-600">
                Gains Vidéos (+1 min)
              </span>
              <span className="w-8 h-8 rounded-lg bg-neutral-100 flex items-center justify-center text-black">
                <Clapperboard className="w-4 h-4" />
              </span>
            </div>
            <div>
              <div className="font-display font-extrabold text-lg sm:text-xl text-black tabular-nums">
                {isFcfaCountry
                  ? formatFcfaAmount(creatorLedger.videoRewardsUsd)
                  : formatUsdAsLocal(creatorLedger.videoRewardsUsd, country.code)}
              </div>
              <div className="text-[11px] tabular-nums text-neutral-500">
                {formatUsdAmount(creatorLedger.videoRewardsUsd)} USD
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-neutral-200 bg-white p-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-neutral-600">
                Cadeaux LIVE reçus
              </span>
              <span className="w-8 h-8 rounded-lg bg-neutral-100 flex items-center justify-center text-black">
                <Gift className="w-4 h-4" />
              </span>
            </div>
            <div>
              <div className="font-display font-extrabold text-lg sm:text-xl text-black tabular-nums">
                {isFcfaCountry
                  ? formatFcfaAmount(creatorLedger.giftsReceivedUsd)
                  : formatUsdAsLocal(creatorLedger.giftsReceivedUsd, country.code)}
              </div>
              <div className="text-[11px] tabular-nums text-neutral-500">
                {formatUsdAmount(creatorLedger.giftsReceivedUsd)} USD
              </div>
            </div>
          </div>
        </section>

        {!monetizationEligible && onStartLive && creatorLedger.balanceUsd === 0 && (
          <button
            type="button"
            onClick={onStartLive}
            className="w-full h-12 rounded-xl bg-[#FE2C55] hover:bg-[#e8244b] text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
          >
            <Radio className="w-4 h-4" />
            <span>Lancer un LIVE pour recevoir des cadeaux</span>
          </button>
        )}

        {/* Paiements automatiques par vidéo (règles + export CSV) */}
        <section className="rounded-2xl border border-neutral-200 bg-white overflow-hidden">
          <div className="px-5 py-4 border-b border-neutral-200 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display font-bold text-base text-black flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#FE2C55]" />
                <span>Paiements automatiques par vidéo</span>
              </h2>
              <p className="text-xs text-neutral-500 mt-0.5">
                Chaque nouvelle vue qualifiée crédite automatiquement votre solde selon les règles NEXORA.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleSyncAutoPayouts()}
                disabled={syncingAuto}
                className="h-9 px-3 rounded-lg border border-neutral-300 bg-white hover:bg-neutral-50 text-black text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {syncingAuto ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="w-3.5 h-3.5" />
                )}
                <span>Synchroniser</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadStatementCsv}
                className="h-9 px-3 rounded-lg bg-black hover:bg-neutral-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Télécharger CSV</span>
              </button>
            </div>
          </div>

          {autoPayouts && (
            <div className="p-5 space-y-4">
              {/* Règles actives */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                <div className="rounded-xl bg-neutral-50 border border-neutral-200 p-3">
                  <div className="text-neutral-500">RPM / 1 000 vues qual.</div>
                  <div className="font-bold text-black mt-0.5 tabular-nums">
                    {formatUsdAmount(autoPayouts.eligibility.rpmUsd)} USD
                  </div>
                </div>
                <div className="rounded-xl bg-neutral-50 border border-neutral-200 p-3">
                  <div className="text-neutral-500">Durée minimale</div>
                  <div className="font-bold text-black mt-0.5 tabular-nums">
                    {autoPayouts.eligibility.minDurationSec} s (1 min)
                  </div>
                </div>
                <div className="rounded-xl bg-neutral-50 border border-neutral-200 p-3">
                  <div className="text-neutral-500">Versement mensuel</div>
                  <div className="font-bold text-black mt-0.5">
                    Le {autoPayouts.eligibility.payoutDayOfMonth} du mois
                  </div>
                </div>
                <div className="rounded-xl bg-neutral-50 border border-neutral-200 p-3">
                  <div className="text-neutral-500">Abonnés requis</div>
                  <div className={`font-bold mt-0.5 tabular-nums ${autoPayouts.eligibility.followersMet ? 'text-emerald-600' : 'text-black'}`}>
                    {autoPayouts.eligibility.isOwner
                      ? 'Éligible (Propriétaire)'
                      : `${autoPayouts.eligibility.followers.toLocaleString('fr-FR')} / ${autoPayouts.eligibility.minFollowers.toLocaleString('fr-FR')}`}
                  </div>
                </div>
                <div className="rounded-xl bg-neutral-50 border border-neutral-200 p-3">
                  <div className="text-neutral-500">Vues (30 jours)</div>
                  <div className={`font-bold mt-0.5 tabular-nums ${autoPayouts.eligibility.viewsMet ? 'text-emerald-600' : 'text-black'}`}>
                    {autoPayouts.eligibility.isOwner
                      ? 'Éligible (Propriétaire)'
                      : `${autoPayouts.eligibility.views.toLocaleString('fr-FR')} / ${autoPayouts.eligibility.minViews.toLocaleString('fr-FR')}`}
                  </div>
                </div>
                <div className="rounded-xl bg-neutral-50 border border-neutral-200 p-3">
                  <div className="text-neutral-500">Seuil de retrait</div>
                  <div className="font-bold text-black mt-0.5 tabular-nums">
                    {formatUsdAmount(autoPayouts.eligibility.minWithdrawUsd)} USD
                  </div>
                </div>
              </div>

              {/* Détail par vidéo */}
              {autoPayouts.videos.length === 0 ? (
                <p className="text-xs text-neutral-500 text-center py-4">
                  Publiez une vidéo d&apos;au moins {autoPayouts.eligibility.minDurationSec} s pour activer les paiements automatiques par vidéo.
                </p>
              ) : (
                <div className="divide-y divide-neutral-100 rounded-xl border border-neutral-200 overflow-hidden">
                  {autoPayouts.videos.map((row) => (
                    <div
                      key={row.videoId}
                      className="px-4 py-3 flex items-center justify-between gap-3 bg-white hover:bg-neutral-50"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-semibold text-black truncate">
                          {row.title}
                        </div>
                        <div className="text-[11px] text-neutral-500 mt-0.5 tabular-nums">
                          {row.durationSec}s · {row.viewsCount.toLocaleString('fr-FR')} vues ·{' '}
                          {row.qualifiedViews.toLocaleString('fr-FR')} qualifiées · RPM {formatUsdAmount(row.rpmUsd)}
                        </div>
                        <div className="mt-1">
                          <span
                            className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded-full ${
                              row.status === 'eligible'
                                ? 'bg-emerald-50 text-emerald-700'
                                : row.status === 'pending_60s'
                                  ? 'bg-neutral-100 text-neutral-600'
                                  : 'bg-amber-50 text-amber-700'
                            }`}
                          >
                            {row.status === 'eligible'
                              ? 'Paiement auto actif'
                              : row.status === 'pending_60s'
                                ? `Trop courte (< ${autoPayouts.eligibility.minDurationSec} s)`
                                : row.status === 'paused'
                                  ? 'En pause'
                                  : 'Seuil créateur requis'}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <div className="text-right">
                          <div className="text-sm font-bold text-black tabular-nums">
                            +{formatUsdAmount(row.earnedUsd)}
                          </div>
                          <div className="text-[10px] text-neutral-500 tabular-nums">
                            {formatUsdAsLocal(row.earnedUsd, country.code)}
                          </div>
                        </div>
                        <a
                          href={row.downloadUrl}
                          download
                          aria-label="Télécharger la vidéo"
                          title="Télécharger la vidéo"
                          className="w-8 h-8 rounded-lg border border-neutral-200 hover:bg-neutral-100 flex items-center justify-center text-black"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </a>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>

        <CreatorTiersSection
          profile={profile}
          country={country}
          monthlyViewsCount={profile.monthlyViewsCount}
          compact
        />

        {/* Historique personnel du créateur uniquement */}
        <section className="rounded-2xl border border-neutral-200 bg-white overflow-hidden">
          <div className="px-5 py-4 border-b border-neutral-200 flex items-center justify-between">
            <h2 className="font-display font-bold text-base text-black">
              Mon historique de paiements
            </h2>
            <span className="text-xs font-semibold text-neutral-500">
              {creatorLedger.history.length} opérations
            </span>
          </div>

          {creatorLedger.history.length === 0 ? (
            <div className="p-6 text-center text-xs text-neutral-500">
              Aucun gain ou retrait enregistré sur {profile.handle} pour le moment.
            </div>
          ) : (
            <div className="divide-y divide-neutral-100">
              {creatorLedger.history.map((item) => {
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
                          {item.sourceLabel}
                        </div>
                        <div className="text-xs text-neutral-500 mt-0.5">
                          {item.date} · {item.paymentMethodName}
                          {item.destinationMasked
                            ? ` → ${item.destinationMasked}`
                            : ''}
                        </div>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="tabular-nums font-bold text-sm text-black">
                        {isWithdrawal ? '-' : '+'}
                        {formatUsdAsLocal(item.amountUsd, country.code)}
                      </div>
                      <div className="text-[11px] tabular-nums text-neutral-500">
                        {formatUsdAmount(item.amountUsd)} USD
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
