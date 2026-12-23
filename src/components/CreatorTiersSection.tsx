import React from 'react';
import { Award, Check, Lock, Radio, ShieldCheck, TrendingUp } from 'lucide-react';
import { EligibleCountry, UserProfile } from '../types/nexora';
import {
  formatUsdAsLocal,
  isMonetizationEligibleCountry,
} from '../data/countriesAndPayments';

interface CreatorTiersSectionProps {
  profile: UserProfile;
  country: EligibleCountry;
  monthlyViewsCount: number;
  compact?: boolean;
}

interface TierDef {
  level: string;
  title: string;
  subtitle: string;
  requirementLabel: string;
  rewardLabel: string;
  currentValue: number;
  targetValue: number;
  unlocked: boolean;
  icon: typeof Radio;
  liveOnlyEligible?: boolean;
}

export function CreatorTiersSection({
  profile,
  country,
  monthlyViewsCount,
  compact = false,
}: CreatorTiersSectionProps) {
  const isOwner = profile.role === 'owner';
  const eligible = isOwner || isMonetizationEligibleCountry(profile.countryCode);

  const minPayoutUsd = 10;
  const minPayoutFormatted = formatUsdAsLocal(minPayoutUsd, country.code);

  const tiers: TierDef[] = [
    {
      level: 'Palier 1',
      title: 'Découverte & LIVE',
      subtitle: 'Actif dans tous les pays du monde',
      requirementLabel: profile.is18Plus ? 'Compte majeur vérifié (18+)' : 'Avoir au moins 18 ans',
      rewardLabel: '50 % des cadeaux LIVE reçus',
      currentValue: profile.is18Plus ? 1 : 0,
      targetValue: 1,
      unlocked: profile.is18Plus,
      icon: Radio,
      liveOnlyEligible: true,
    },
    {
      level: 'Palier 2',
      title: 'Créateur LIVE confirmé',
      subtitle: 'Objectifs cadeaux et Co-LIVE',
      requirementLabel: `${profile.followersCount.toLocaleString('fr-FR')} / 1 000 abonnés`,
      rewardLabel: `Retrait dès ${minPayoutFormatted} (${minPayoutUsd} $)`,
      currentValue: Math.min(profile.followersCount, 1000),
      targetValue: 1000,
      unlocked: profile.followersCount >= 1000,
      icon: TrendingUp,
      liveOnlyEligible: true,
    },
    {
      level: 'Palier 3',
      title: 'Programme Récompenses',
      subtitle: eligible
        ? `Disponible dans ${country.flag} ${country.name}`
        : 'Réservé aux 15 pays éligibles (LIVE actif partout)',
      requirementLabel: `${profile.followersCount.toLocaleString('fr-FR')} / 10 000 abonnés · ${monthlyViewsCount.toLocaleString('fr-FR')} / 100 000 vues (30 j)`,
      rewardLabel: 'Paiement par vues qualifiées (+1 min)',
      currentValue:
        Math.min(profile.followersCount / 10000, 1) * 50 +
        Math.min(monthlyViewsCount / 100000, 1) * 50,
      targetValue: 100,
      unlocked:
        eligible &&
        profile.is18Plus &&
        profile.followersCount >= 10000 &&
        monthlyViewsCount >= 100000,
      icon: Award,
    },
    {
      level: 'Palier 4',
      title: 'Créateur Partenaire',
      subtitle: 'Vérification d’identité et priorité paiement',
      requirementLabel: `${profile.followersCount.toLocaleString('fr-FR')} / 50 000 abonnés · Identité vérifiée`,
      rewardLabel: 'RPM prioritaire et retraits accélérés',
      currentValue:
        Math.min(profile.followersCount / 50000, 1) * 70 +
        (profile.identityVerified ? 30 : 0),
      targetValue: 100,
      unlocked:
        eligible &&
        Boolean(profile.identityVerified) &&
        profile.followersCount >= 50000,
      icon: ShieldCheck,
    },
  ];

  const currentTierIndex = tiers.reduce(
    (acc, t, idx) => (t.unlocked ? idx : acc),
    -1
  );

  return (
    <section className="space-y-3">
      <div className="flex items-baseline justify-between gap-2">
        <div>
          <h2 className="font-display font-bold text-base sm:text-lg text-neutral-950 tracking-tight">
            Paliers d’évaluation créateur
          </h2>
          <p className="text-xs text-neutral-500 mt-0.5">
            Progression réelle calculée sur vos abonnés, vues (30 j) et pays de résidence.
          </p>
        </div>
        <span className="text-xs font-semibold text-neutral-700 tabular-nums shrink-0">
          {Math.max(0, currentTierIndex + 1)} / {tiers.length}
        </span>
      </div>

      <div className="rounded-2xl border border-neutral-200 bg-white divide-y divide-neutral-100 overflow-hidden">
        {tiers.map((tier, idx) => {
          const Icon = tier.icon;
          const pct = Math.max(
            tier.unlocked ? 100 : 0,
            Math.min(100, Math.round((tier.currentValue / tier.targetValue) * 100))
          );
          const lockedByCountry = !eligible && !tier.liveOnlyEligible;

          return (
            <div
              key={tier.level}
              className={`p-4 ${compact ? 'py-3.5' : 'sm:p-5'} space-y-2.5 ${
                lockedByCountry ? 'bg-neutral-50/70' : 'bg-white'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                      tier.unlocked
                        ? 'bg-neutral-950 text-white'
                        : lockedByCountry
                          ? 'bg-neutral-200/70 text-neutral-400'
                          : 'bg-neutral-100 text-neutral-700'
                    }`}
                  >
                    {tier.unlocked ? (
                      <Check className="w-4 h-4 stroke-[2.6]" />
                    ) : lockedByCountry ? (
                      <Lock className="w-4 h-4" />
                    ) : (
                      <Icon className="w-4 h-4" />
                    )}
                  </div>

                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-xs text-neutral-500">
                      <span className="font-semibold text-neutral-700">{tier.level}</span>
                      <span aria-hidden="true">·</span>
                      <span className="truncate">{tier.subtitle}</span>
                    </div>
                    <h3 className="font-display font-bold text-sm text-neutral-950 mt-0.5">
                      {tier.title}
                    </h3>
                    <p className="text-xs text-neutral-600 mt-0.5">
                      {tier.rewardLabel}
                    </p>
                  </div>
                </div>

                <span
                  className={`text-xs font-semibold tabular-nums shrink-0 ${
                    tier.unlocked
                      ? 'text-emerald-700'
                      : lockedByCountry
                        ? 'text-neutral-400'
                        : 'text-neutral-600'
                  }`}
                >
                  {tier.unlocked
                    ? 'Atteint'
                    : lockedByCountry
                      ? '15 pays'
                      : `${pct} %`}
                </span>
              </div>

              {!lockedByCountry && (
                <div className="pl-12 space-y-1.5">
                  <div className="h-1.5 rounded-full bg-neutral-100 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        tier.unlocked
                          ? 'bg-neutral-950'
                          : idx === 2
                            ? 'bg-[#FE2C55]'
                            : 'bg-[#20D5EC]'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <div className="text-[11px] text-neutral-500 tabular-nums">
                    {tier.requirementLabel}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <p className="text-[11px] text-neutral-500 leading-relaxed">
        Seuil minimum de retrait local : <strong className="text-neutral-800 tabular-nums">{minPayoutFormatted}</strong> ({minPayoutUsd} USD) via les moyens disponibles dans {country.flag} {country.name}.
      </p>
    </section>
  );
}
