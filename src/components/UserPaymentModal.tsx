import React, { useState } from 'react';
import {
  CheckCircle2,
  CreditCard,
  ExternalLink,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import {
  EligibleCountryCode,
  OwnerRevenueCategory,
} from '../types/nexora';
import {
  USD_EXCHANGE_RATES,
  ALL_COUNTRIES,
  convertUsdToLocal,
  formatUsdAmount,
  getCountryByCode,
} from '../data/countriesAndPayments';

import { apiFetch } from '../utils/apiClient';

export interface CheckoutResult {
  mode: 'live' | 'unconfigured' | 'error';
  provider?: string;
  checkoutUrl?: string;
  transactionId?: string;
  error?: string;
}

interface UserPaymentModalProps {
  isOpen: boolean;
  defaultCountryCode: EligibleCountryCode;
  defaultPayerName: string;
  defaultCategory: OwnerRevenueCategory;
  ownerName: string;
  onClose: () => void;
  onPayToOwner: (payload: {
    payerName: string;
    payerAccount?: string;
    countryCode: EligibleCountryCode;
    category: OwnerRevenueCategory;
    paymentMethodName: string;
    amountUsd: number;
    originalAmount: number;
    originalCurrencySymbol: string;
  }) => Promise<CheckoutResult>;
}

const CATEGORY_PRESETS: Record<
  OwnerRevenueCategory,
  {
    title: string;
    options: Array<{ label: string; usd: number }>;
  }
> = {
  live_gifts: {
    title: 'Envoyer un Cadeau LIVE',
    options: [
      { label: 'Rose NEXORA', usd: 2 },
      { label: 'Étoile d’Or', usd: 10 },
      { label: 'Couronne LIVE', usd: 25 },
    ],
  },
  subscriptions: {
    title: 'Abonnement Créateur',
    options: [
      { label: 'Pass Supporter · 1 mois', usd: 5 },
      { label: 'Pass VIP · 3 mois', usd: 14 },
      { label: 'Pass Premium · 1 an', usd: 49 },
    ],
  },
  shop: {
    title: 'Achat NEXORA Shop',
    options: [
      { label: 'Pack Accessoire NEXORA', usd: 28 },
      { label: 'Édition Limitée NEXORA', usd: 35 },
      { label: 'Pack Créateur Complet', usd: 65 },
    ],
  },
  ads: {
    title: 'Paiement Publicité',
    options: [
      { label: 'Boost Vidéo 24h', usd: 15 },
      { label: 'Campagne 7 jours', usd: 45 },
      { label: 'Campagne 30 jours', usd: 120 },
    ],
  },
};

export function UserPaymentModal({
  isOpen,
  defaultCountryCode,
  defaultPayerName,
  defaultCategory,
  ownerName,
  onClose,
  onPayToOwner,
}: UserPaymentModalProps) {
  const [payerName, setPayerName] = useState(defaultPayerName || 'Client NEXORA');
  const [payerAccount, setPayerAccount] = useState('');
  const [countryCode, setCountryCode] = useState<EligibleCountryCode>(
    defaultCountryCode
  );
  const [category, setCategory] = useState<OwnerRevenueCategory>(defaultCategory);
  const country = getCountryByCode(countryCode);
  const [selectedMethodId, setSelectedMethodId] = useState<string>(
    country.paymentMethods[0].id
  );
  const [selectedUsd, setSelectedUsd] = useState<number>(
    CATEGORY_PRESETS[defaultCategory].options[0].usd
  );
  const [customLocalInput, setCustomLocalInput] = useState<string>('');
  const [gatewayStatus, setGatewayStatus] = useState<{
    cinetpay: boolean;
    paystack: boolean;
    stripe: boolean;
    hasAnyLiveGateway: boolean;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successInfo, setSuccessInfo] = useState<{
    text: string;
    checkoutUrl?: string;
    provider?: string;
  } | null>(null);

  React.useEffect(() => {
    if (!isOpen) return;
    let active = true;
    apiFetch('/api/payments/status')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data && typeof data.hasAnyLiveGateway === 'boolean') {
          setGatewayStatus(data);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const isCountryLiveReady = (() => {
    if (!gatewayStatus) return null;
    if (['CI', 'ML', 'SN', 'CM', 'GN'].includes(countryCode)) return gatewayStatus.cinetpay;
    if (['NG', 'GH'].includes(countryCode)) return gatewayStatus.paystack;
    return gatewayStatus.stripe;
  })();

  const activeMethod =
    country.paymentMethods.find((m) => m.id === selectedMethodId) ??
    country.paymentMethods[0];

  const customLocalNum = Number(customLocalInput);
  const isCustomActive =
    customLocalInput.trim().length > 0 &&
    Number.isFinite(customLocalNum) &&
    customLocalNum > 0;

  const rate = USD_EXCHANGE_RATES[countryCode] ?? 1;
  const effectiveUsd = isCustomActive
    ? Math.max(0.5, Math.round((customLocalNum / rate) * 100) / 100)
    : selectedUsd;
  const localAmount = isCustomActive
    ? Math.round(customLocalNum)
    : convertUsdToLocal(selectedUsd, countryCode);

  const handleCountryChange = (nextCode: EligibleCountryCode) => {
    setCountryCode(nextCode);
    const nextCountry = getCountryByCode(nextCode);
    setSelectedMethodId(nextCountry.paymentMethods[0].id);
  };

  const handleCategoryChange = (nextCat: OwnerRevenueCategory) => {
    setCategory(nextCat);
    setSelectedUsd(CATEGORY_PRESETS[nextCat].options[0].usd);
    setCustomLocalInput('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (effectiveUsd <= 0) {
      setErrorMsg('Veuillez choisir ou saisir un montant valide.');
      return;
    }

    setSubmitting(true);
    try {
      const result = await onPayToOwner({
        payerName: payerName.trim() || 'Utilisateur NEXORA',
        payerAccount: payerAccount.trim() || undefined,
        countryCode,
        category,
        paymentMethodName: activeMethod.name,
        amountUsd: effectiveUsd,
        originalAmount: localAmount,
        originalCurrencySymbol: country.currencySymbol,
      });

      if (result.mode === 'live' && result.checkoutUrl) {
        setSuccessInfo({
          text: `Paiement sécurisé ${result.provider} prêt (${localAmount.toLocaleString('fr-FR')} ${country.currencySymbol}). Finalisez le règlement puis revenez sur NEXORA : votre transaction sera vérifiée automatiquement.`,
          checkoutUrl: result.checkoutUrl,
          provider: result.provider,
        });
        return;
      }

      setErrorMsg(
        result.error ||
          'Le paiement réel n’est pas encore activé pour ce pays. Configurez les clés marchands (CinetPay, Paystack ou Stripe) côté serveur.'
      );
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Impossible de finaliser le paiement.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full max-w-md bg-white text-black rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 space-y-4 shadow-2xl max-h-[90dvh] overflow-y-auto">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display font-bold text-lg text-black">
              {CATEGORY_PRESETS[category].title}
            </h2>
            <p className="text-xs text-neutral-500">
              Crédit direct sur le solde de {ownerName}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="w-9 h-9 rounded-full hover:bg-neutral-100 flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {successInfo ? (
          <div className="p-5 rounded-2xl bg-neutral-950 text-white text-center space-y-3">
            <CheckCircle2 className="w-8 h-8 mx-auto text-[#25F4EE]" />
            <p className="text-sm font-semibold">{successInfo.text}</p>
            {successInfo.checkoutUrl && (
              <a
                href={successInfo.checkoutUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full h-11 rounded-xl bg-white text-black text-xs font-bold inline-flex items-center justify-center gap-2"
              >
                <ExternalLink className="w-4 h-4" />
                <span>Payer via {successInfo.provider}</span>
              </a>
            )}
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Catégorie */}
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { id: 'live_gifts', label: 'Cadeau LIVE' },
                  { id: 'shop', label: 'Boutique' },
                  { id: 'subscriptions', label: 'Abonnement' },
                  { id: 'ads', label: 'Publicité' },
                ] as Array<{ id: OwnerRevenueCategory; label: string }>
              ).map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => handleCategoryChange(cat.id)}
                  className={`h-9 rounded-xl border text-xs font-semibold cursor-pointer ${
                    category === cat.id
                      ? 'border-black bg-black text-white'
                      : 'border-neutral-200 bg-neutral-50 text-neutral-700'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            {/* Nom utilisateur & Pays */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Votre nom
                </label>
                <input
                  type="text"
                  required
                  value={payerName}
                  onChange={(e) => setPayerName(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl border border-neutral-300 text-sm text-black focus:outline-none focus:border-black"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Votre pays
                </label>
                <select
                  value={countryCode}
                  onChange={(e) =>
                    handleCountryChange(e.target.value as EligibleCountryCode)
                  }
                  className="w-full h-11 px-3 rounded-xl border border-neutral-300 bg-white text-sm font-medium text-black focus:outline-none focus:border-black cursor-pointer"
                >
                  {ALL_COUNTRIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.flag} {c.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Montant / Article */}
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-neutral-700">
                Choisir le montant
              </label>
              <div className="space-y-2">
                {CATEGORY_PRESETS[category].options.map((opt) => {
                  const localVal = convertUsdToLocal(opt.usd, countryCode);
                  const isSel = !isCustomActive && selectedUsd === opt.usd;
                  return (
                    <button
                      key={opt.label}
                      type="button"
                      onClick={() => {
                        setSelectedUsd(opt.usd);
                        setCustomLocalInput('');
                      }}
                      className={`w-full px-3.5 py-2.5 rounded-xl border flex items-center justify-between text-xs font-semibold cursor-pointer ${
                        isSel
                          ? 'border-black bg-neutral-950 text-white'
                          : 'border-neutral-200 bg-neutral-50 text-black'
                      }`}
                    >
                      <span>{opt.label}</span>
                      <span className="font-mono-num">
                        {localVal.toLocaleString('fr-FR')} {country.currencySymbol} (
                        {formatUsdAmount(opt.usd)})
                      </span>
                    </button>
                  );
                })}
              </div>

              <input
                type="number"
                min={1}
                value={customLocalInput}
                onChange={(e) => setCustomLocalInput(e.target.value)}
                placeholder={`Ou saisissez un montant en ${country.currencySymbol}...`}
                className="w-full h-10 px-3 rounded-xl border border-neutral-300 text-xs text-black font-mono-num focus:outline-none focus:border-black"
              />
            </div>

            {/* Moyens de paiement exclusifs du pays */}
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-neutral-700">
                Moyen de paiement · {country.flag} {country.name}
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {country.paymentMethods.map((method) => {
                  const isSel = activeMethod.id === method.id;
                  return (
                    <button
                      key={method.id}
                      type="button"
                      onClick={() => setSelectedMethodId(method.id)}
                      className={`p-2.5 rounded-xl border text-left cursor-pointer ${
                        isSel
                          ? 'border-black bg-black text-white'
                          : 'border-neutral-200 bg-white text-black hover:bg-neutral-50'
                      }`}
                    >
                      <div className="mb-1">
                        {method.type === 'mobile_money' ? (
                          <Smartphone className="w-4 h-4" />
                        ) : (
                          <CreditCard className="w-4 h-4" />
                        )}
                      </div>
                      <div className="text-xs font-bold leading-tight">
                        {method.name}
                      </div>
                    </button>
                  );
                })}
              </div>

              <input
                type="text"
                value={payerAccount}
                onChange={(e) => setPayerAccount(e.target.value)}
                placeholder={`${activeMethod.inputLabel} (${activeMethod.placeholder})`}
                className="w-full h-10 px-3 rounded-xl border border-neutral-300 text-xs text-black focus:outline-none focus:border-black"
              />
            </div>

            {isCountryLiveReady === false && (
              <p className="text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2.5 leading-relaxed">
                Passerelle de paiement réel non activée pour {country.name}. Aucun débit ne sera effectué tant que les clés marchands ({['CI', 'ML', 'SN', 'CM', 'GN'].includes(countryCode) ? 'CinetPay' : ['NG', 'GH'].includes(countryCode) ? 'Paystack' : 'Stripe'}) ne sont pas configurées côté serveur.
              </p>
            )}

            {errorMsg && (
              <p className="text-xs font-semibold text-[#FE2C55]">{errorMsg}</p>
            )}

            <button
              type="submit"
              disabled={submitting || isCountryLiveReady === false}
              className="w-full h-12 rounded-xl bg-black hover:bg-neutral-900 disabled:opacity-50 text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>
                {submitting
                  ? 'Paiement en cours...'
                  : `Payer ${localAmount.toLocaleString('fr-FR')} ${country.currencySymbol} via ${activeMethod.name}`}
              </span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
