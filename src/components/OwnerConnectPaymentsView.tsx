import React, { useState } from 'react';
import { Check, CheckCircle2, ChevronLeft, Globe, Smartphone, User } from 'lucide-react';
import { EligibleCountryCode, OwnerConfig } from '../types/nexora';
import { ALL_COUNTRIES, getCountryByCode } from '../data/countriesAndPayments';

interface OwnerConnectPaymentsViewProps {
  config: OwnerConfig;
  onBack: () => void;
  onSave: (nextConfig: OwnerConfig) => Promise<void>;
}

export function OwnerConnectPaymentsView({
  config,
  onBack,
  onSave,
}: OwnerConnectPaymentsViewProps) {
  const [ownerName, setOwnerName] = useState(config.ownerName || 'NEXORA');
  const [countryCode, setCountryCode] = useState<EligibleCountryCode>(
    config.ownerCountryCode || 'CI'
  );
  const [accounts, setAccounts] = useState<Record<string, string>>(
    config.payoutAccounts || {}
  );
  const [saving, setSaving] = useState(false);
  const [savedBanner, setSavedBanner] = useState(false);

  const selectedCountry = getCountryByCode(countryCode);

  const handleAccountChange = (methodId: string, val: string) => {
    const key = `${countryCode}_${methodId}`;
    setAccounts((prev) => ({ ...prev, [key]: val }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedBanner(false);
    try {
      await onSave({
        ownerName: ownerName.trim() || 'NEXORA',
        ownerCountryCode: countryCode,
        payoutAccounts: accounts,
      });
      setSavedBanner(true);
      setTimeout(() => {
        setSavedBanner(false);
        onBack();
      }, 900);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-[calc(100dvh-64px)] bg-white text-black pb-24 flex flex-col">
      <header className="sticky top-0 z-20 bg-white border-b border-neutral-200 px-4">
        <div className="max-w-xl mx-auto h-14 flex items-center justify-between">
          <button
            type="button"
            onClick={onBack}
            aria-label="Retour"
            className="min-w-[40px] min-h-[40px] -ml-2 flex items-center justify-center rounded-full hover:bg-neutral-100 text-black cursor-pointer"
          >
            <ChevronLeft className="w-6 h-6" strokeWidth={2.2} />
          </button>

          <h1 className="font-display font-bold text-base sm:text-lg text-black text-center">
            Connecter mes paiements
          </h1>

          <div className="w-10" aria-hidden="true" />
        </div>
      </header>

      <form
        onSubmit={handleSubmit}
        className="max-w-xl w-full mx-auto flex-1 px-5 sm:px-6 pt-6 pb-8 space-y-6"
      >
        {savedBanner && (
          <div className="p-3.5 rounded-xl bg-black text-white text-xs font-semibold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>
              Informations enregistrées pour {ownerName} ({selectedCountry.name}).
            </span>
          </div>
        )}

        <div className="space-y-1">
          <h2 className="font-display font-bold text-xl text-black">
            Compte propriétaire NEXORA
          </h2>
          <p className="text-sm text-neutral-500">
            Configurez votre nom, votre pays et vos numéros pour recevoir vos gains.
          </p>
        </div>

        {/* Mon nom */}
        <div className="space-y-2">
          <label className="flex items-center gap-2 text-xs font-bold text-black">
            <User className="w-4 h-4" />
            <span>Mon nom</span>
          </label>
          <input
            type="text"
            required
            value={ownerName}
            onChange={(e) => setOwnerName(e.target.value)}
            placeholder="Votre nom ou NEXORA"
            className="w-full h-12 px-4 rounded-xl border border-neutral-300 bg-white text-sm font-medium text-black focus:outline-none focus:border-black"
          />
        </div>

        {/* Mon pays (tous les pays du monde) */}
        <div className="space-y-2">
          <label className="flex items-center gap-2 text-xs font-bold text-black">
            <Globe className="w-4 h-4" />
            <span>Mon pays (disponible dans tous les pays)</span>
          </label>
          <select
            value={countryCode}
            onChange={(e) => setCountryCode(e.target.value as EligibleCountryCode)}
            className="w-full h-12 px-4 rounded-xl border border-neutral-300 bg-white text-sm font-semibold text-black focus:outline-none focus:border-black cursor-pointer"
          >
            {ALL_COUNTRIES.map((c) => (
              <option key={c.code} value={c.code}>
                {c.flag} {c.name} ({c.currencySymbol})
              </option>
            ))}
          </select>
        </div>

        {/* Numéros / Moyens de paiement du pays choisi (ex: Orange Money, Wave, MTN MoMo pour CI) */}
        <div className="space-y-4 pt-2 border-t border-neutral-200">
          <div className="flex items-center gap-2 text-xs font-bold text-black">
            <Smartphone className="w-4 h-4" />
            <span>
              Mes numéros &amp; comptes · {selectedCountry.flag}{' '}
              {selectedCountry.name}
            </span>
          </div>

          {selectedCountry.paymentMethods.map((method) => {
            const key = `${countryCode}_${method.id}`;
            const val = accounts[key] ?? '';
            return (
              <div key={method.id} className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-neutral-800">
                    Mon numéro / compte {method.name}
                  </label>
                  {val.trim() && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-black">
                      <Check className="w-3.5 h-3.5" /> Connecté
                    </span>
                  )}
                </div>
                <input
                  type="text"
                  value={val}
                  onChange={(e) => handleAccountChange(method.id, e.target.value)}
                  placeholder={method.placeholder}
                  className="w-full h-12 px-4 rounded-xl border border-neutral-300 bg-neutral-50 text-sm text-black focus:outline-none focus:border-black focus:bg-white"
                />
              </div>
            );
          })}
        </div>

        <button
          type="submit"
          disabled={saving}
          className="w-full h-13 rounded-xl bg-black hover:bg-neutral-900 disabled:opacity-50 text-white font-semibold text-sm flex items-center justify-center transition-colors cursor-pointer"
        >
          {saving ? 'Enregistrement...' : 'Enregistrer mes paiements'}
        </button>
      </form>
    </div>
  );
}
