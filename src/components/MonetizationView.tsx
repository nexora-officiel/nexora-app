import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  Check,
  CheckCircle2,
  Clapperboard,
  FileBadge2,
  Gift,
  Globe2,
  IdCard,
  Radio,
  Share2,
  ShieldCheck,
  TrendingUp,
  Upload,
  Wallet,
  X,
} from 'lucide-react';
import {
  CreatorEarningsState,
  IdentityDocType,
  UserProfile,
  VideoPost,
} from '../types/nexora';
import {
  ELIGIBLE_COUNTRIES,
  formatLocalAmount,
  formatUsdAmount,
  formatUsdAsLocal,
  getCountryByCode,
  isMonetizationEligibleCountry,
} from '../data/countriesAndPayments';
import { CreatorTiersSection } from './CreatorTiersSection';

interface MonetizationViewProps {
  profile: UserProfile;
  videos?: VideoPost[];
  creatorLedger?: CreatorEarningsState;
  creatorBalanceUsd: number;
  onBack: () => void;
  onToggleNotify: () => void;
  onVerifyIdentity: (docType: IdentityDocType, photoDataUrl: string) => void;
  onOpenWithdraw: () => void;
  onStartLive?: () => void;
}

const DOC_OPTIONS: Array<{
  id: IdentityDocType;
  label: string;
  subtitle: string;
}> = [
  {
    id: 'carte_identite',
    label: "Carte d'identité",
    subtitle: 'Recto bien lisible dans le cadre',
  },
  {
    id: 'visa',
    label: 'Visa',
    subtitle: 'Page complète du visa',
  },
  {
    id: 'passeport',
    label: 'Passeport',
    subtitle: 'Page photo et bande MRZ',
  },
];

export function MonetizationView({
  profile,
  videos = [],
  creatorLedger,
  creatorBalanceUsd,
  onBack,
  onToggleNotify,
  onVerifyIdentity,
  onOpenWithdraw,
  onStartLive,
}: MonetizationViewProps) {
  const country = getCountryByCode(profile.countryCode);
  const monetizationEligible =
    profile.role === 'owner' || isMonetizationEligibleCountry(profile.countryCode);

  const followersTarget = 10000;
  const viewsTarget = 100000;

  const myVideos = useMemo(
    () =>
      videos.filter(
        (v) => v.authorHandle.toLowerCase() === profile.handle.toLowerCase()
      ),
    [videos, profile.handle]
  );

  const eligibleVideos = useMemo(
    () => myVideos.filter((v) => v.durationSec >= 60),
    [myVideos]
  );

  const shortVideosCount = myVideos.length - eligibleVideos.length;

  const realEligibleViews = eligibleVideos.reduce((s, v) => s + v.viewsCount, 0);
  const countedMonthlyViews = Math.max(profile.monthlyViewsCount, realEligibleViews);

  const criteriaMet =
    profile.is18Plus &&
    profile.followersCount >= followersTarget &&
    countedMonthlyViews >= viewsTarget;

  const followersPct = Math.min(
    100,
    Math.round((profile.followersCount / followersTarget) * 100)
  );
  const viewsPct = Math.min(
    100,
    Math.round((countedMonthlyViews / viewsTarget) * 100)
  );

  const [docType, setDocType] = useState<IdentityDocType>(
    profile.identityDocType ?? 'carte_identite'
  );
  const [photoPreview, setPhotoPreview] = useState<string | undefined>(
    profile.identityPhotoDataUrl
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handlePhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPhotoPreview(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleConfirmVerification = (e: React.FormEvent) => {
    e.preventDefault();
    if (!photoPreview) {
      setErrorMsg(
        "Veuillez prendre ou importer une photo dans le cadre d'identité."
      );
      return;
    }
    setErrorMsg(null);
    onVerifyIdentity(docType, photoPreview);
  };

  const qualifiedTotalViews = useMemo(() => {
    if (eligibleVideos.length === 0) {
      return Math.round(countedMonthlyViews * 0.68);
    }
    const fromVideos = eligibleVideos.reduce(
      (sum, v) => sum + Math.round(v.viewsCount * 0.68),
      0
    );
    return Math.max(fromVideos, Math.round(countedMonthlyViews * 0.68));
  }, [eligibleVideos, countedMonthlyViews]);

  const rpmBaseEur = 0.85;
  const estimatedEur = Math.round((qualifiedTotalViews / 1000) * rpmBaseEur * 100) / 100;
  const estimatedLocalLabel = formatLocalAmount(estimatedEur, country);
  const ratePer1kLabel = formatLocalAmount(rpmBaseEur, country);

  const docLabel =
    DOC_OPTIONS.find((d) => d.id === (profile.identityDocType ?? docType))
      ?.label ?? "Carte d'identité";

  const [copiedShare, setCopiedShare] = useState(false);

  const handleShareProgram = () => {
    const text = 'Programme de Récompenses pour les créateurs NEXORA';
    if (navigator.share) {
      navigator.share({ title: text, text }).catch(() => {});
      return;
    }
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedShare(true);
    window.setTimeout(() => setCopiedShare(false), 1800);
  };

  return (
    <div className="min-h-[calc(100dvh-64px)] bg-white text-black pb-28 flex flex-col">
      <header className="bg-white pt-[env(safe-area-inset-top)] sticky top-0 z-20">
        <div className="max-w-xl mx-auto h-14 px-4 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onBack}
            aria-label="Retour"
            className="w-10 h-10 -ml-2 flex items-center justify-center text-black hover:bg-neutral-100 rounded-full transition-colors cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-6 h-6" strokeWidth={2.2} />
          </button>

          {criteriaMet ? (
            <h1 className="font-display font-bold text-[16px] text-black text-center truncate">
              Programme de Récompenses
            </h1>
          ) : (
            <div className="flex-1" />
          )}

          <button
            type="button"
            onClick={handleShareProgram}
            aria-label="Partager"
            className="w-10 h-10 -mr-2 flex items-center justify-center text-black hover:bg-neutral-100 rounded-full transition-colors cursor-pointer shrink-0"
          >
            {copiedShare ? (
              <Check className="w-5 h-5 text-emerald-600" />
            ) : (
              <Share2 className="w-5 h-5" strokeWidth={2.2} />
            )}
          </button>
        </div>
      </header>

      <div className="max-w-xl w-full mx-auto flex-1 px-5 pt-2 pb-6 flex flex-col gap-7">
        {!monetizationEligible ? (
          <div className="space-y-6 pt-2">
            <section className="relative rounded-2xl bg-neutral-950 text-white p-6 space-y-4 overflow-hidden shadow-sm">
              <img
                src="/assets/images/creator-filming.jpg"
                alt=""
                aria-hidden="true"
                referrerPolicy="no-referrer"
                className="absolute inset-0 w-full h-full object-cover opacity-35"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/75 to-black/55" />
              <div className="relative z-10 space-y-4">
                <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#25F4EE]">
                  <Globe2 className="w-4 h-4" />
                  <span>{country.flag} {country.name} · Cadeaux LIVE actifs</span>
                </div>
                <h1 className="font-display font-extrabold text-2xl leading-tight">
                  Dans votre pays, le LIVE vous rémunère directement
                </h1>
                <p className="text-sm text-white/80 leading-relaxed">
                  NEXORA est disponible dans tous les pays du monde. La monétisation par vues vidéo (+1 min) est actuellement réservée à 15 pays éligibles, mais vous pouvez déjà recevoir des <strong>cadeaux LIVE</strong> et retirer vos gains à tout moment.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                  {onStartLive && (
                    <button
                      type="button"
                      onClick={onStartLive}
                      className="h-11 rounded-xl bg-[#FE2C55] hover:bg-[#e8244b] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
                    >
                      <Radio className="w-4 h-4" />
                      <span>Lancer un LIVE</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onOpenWithdraw}
                    className="h-11 rounded-xl bg-white hover:bg-neutral-100 text-neutral-950 font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <Wallet className="w-4 h-4" />
                    <span>Voir mes gains LIVE</span>
                  </button>
                </div>
              </div>
            </section>

            <section className="rounded-2xl border border-neutral-200 p-5 space-y-3">
              <div className="flex items-center gap-2">
                <Gift className="w-5 h-5 text-[#FE2C55]" />
                <h2 className="font-display font-bold text-base text-black">
                  Solde de cadeaux LIVE disponible
                </h2>
              </div>
              <div className="font-display font-extrabold text-3xl tabular-nums text-black">
                {formatUsdAsLocal(creatorBalanceUsd, country.code)}{' '}
                <span className="text-sm font-semibold text-neutral-500">
                  ({formatUsdAmount(creatorBalanceUsd)})
                </span>
              </div>
              <p className="text-xs text-neutral-500">
                Vous recevez <strong>50 %</strong> de chaque cadeau envoyé pendant vos LIVE en direct.
              </p>
            </section>

            <CreatorTiersSection
              profile={profile}
              country={country}
              monthlyViewsCount={countedMonthlyViews}
            />

            <section className="rounded-2xl border border-neutral-200 p-5 space-y-3">
              <h2 className="font-display font-bold text-sm text-black">
                Les 15 pays éligibles à la monétisation vidéo
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {ELIGIBLE_COUNTRIES.map((c) => (
                  <div
                    key={c.code}
                    className="px-3 py-2 rounded-xl bg-neutral-50 border border-neutral-200 text-xs font-semibold text-neutral-900 flex items-center gap-2 truncate"
                  >
                    <span>{c.flag}</span>
                    <span className="truncate">{c.name}</span>
                  </div>
                ))}
              </div>
            </section>
          </div>
        ) : !criteriaMet ? (
          /* ÉTAPE 1 : Programme de Récompenses fidèle aux captures */
          <>
            {/* Editorial Creator Program Hero */}
            <section className="space-y-2 pt-1">
              <p className="text-xs font-semibold text-[#FE2C55] tracking-wide">
                NEXORA Créateurs
              </p>
              <h1 className="font-display font-extrabold text-[30px] sm:text-[34px] leading-[1.08] tracking-tight text-neutral-950">
                Programme de Récompenses pour les créateurs
              </h1>
              <p className="text-sm text-neutral-600 leading-relaxed max-w-md">
                Monétisez vos vidéos originales de plus d&apos;une minute et recevez des cadeaux en direct dans {country.flag} {country.name}.
              </p>
            </section>

            {/* 3 Modern Photographic Feature Cards (zero cartoon SVG drawings) */}
            <section className="space-y-3">
              {[
                {
                  img: '/assets/images/creator-filming.jpg',
                  alt: 'Créateur filmant une vidéo verticale en studio',
                  kicker: 'Formats longs',
                  title: 'Des récompenses pour vos vidéos de plus de 1 minute',
                  detail: 'Revenus calculés sur les vues qualifiées depuis le fil Pour toi.',
                },
                {
                  img: '/assets/images/video-quality.jpg',
                  alt: 'Caméra cinéma et smartphone pour vidéo haute qualité',
                  kicker: 'Qualité & originalité',
                  title: 'Un RPM plus élevé pour le contenu soigné',
                  detail: 'La rétention, la netteté et l’engagement boostent vos gains mensuels.',
                },
                {
                  img: '/assets/images/creators-collab.jpg',
                  alt: 'Deux créateurs collaborant sur smartphone',
                  kicker: 'Communauté',
                  title: 'Grandissez et monétisez avec les créateurs tendance',
                  detail: 'Cumulez vos récompenses vidéo avec les cadeaux reçus en LIVE.',
                },
              ].map((card) => (
                <article
                  key={card.title}
                  className="relative h-44 sm:h-48 rounded-2xl overflow-hidden bg-neutral-950 border border-neutral-200/80 shadow-sm"
                >
                  <img
                    src={card.img}
                    alt={card.alt}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className="absolute inset-0 w-full h-full object-cover object-center"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/45 to-black/15" />
                  <div className="relative h-full p-5 flex flex-col justify-end text-white">
                    <span className="text-[11px] font-semibold text-white/80 tracking-wide">
                      {card.kicker}
                    </span>
                    <h3 className="font-display font-bold text-lg leading-snug mt-0.5 max-w-[92%]">
                      {card.title}
                    </h3>
                    <p className="text-xs text-white/75 mt-1 max-w-[90%]">
                      {card.detail}
                    </p>
                  </div>
                </article>
              ))}
            </section>

            {/* Requirements Section matching Screenshot 6 */}
            <section className="space-y-5 pt-2">
              <h2 className="font-display font-bold text-[22px] leading-tight text-black">
                Pour rejoindre le programme, tu dois :
              </h2>

              <ul className="space-y-6">
                <li className="flex items-center gap-3">
                  {profile.is18Plus ? (
                    <Check className="w-5 h-5 text-black stroke-[2.8] shrink-0" />
                  ) : (
                    <X className="w-5 h-5 text-neutral-400 stroke-[2.8] shrink-0" />
                  )}
                  <span className="text-[16px] font-semibold text-neutral-950">
                    Avoir au moins 18 ans
                  </span>
                </li>

                <li className="space-y-2.5">
                  <div className="flex items-center gap-3">
                    {profile.followersCount >= followersTarget ? (
                      <Check className="w-5 h-5 text-black stroke-[2.8] shrink-0" />
                    ) : (
                      <X className="w-5 h-5 text-neutral-400 stroke-[2.8] shrink-0" />
                    )}
                    <span className="text-[16px] font-semibold text-neutral-950">
                      Avoir au moins 10 000 followers
                    </span>
                  </div>
                  <div className="pl-8 flex items-center gap-3">
                    <div className="flex-1 h-2 rounded-full bg-neutral-100 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#FE2C55] transition-all"
                        style={{ width: `${Math.max(followersPct, profile.followersCount > 0 ? 4 : 0)}%` }}
                      />
                    </div>
                    <span className="text-[13px] tabular-nums text-neutral-500 shrink-0">
                      {profile.followersCount.toLocaleString('fr-FR')}
                    </span>
                  </div>
                </li>

                <li className="space-y-2.5">
                  <div className="flex items-start gap-3">
                    {countedMonthlyViews >= viewsTarget ? (
                      <Check className="w-5 h-5 mt-0.5 text-black stroke-[2.8] shrink-0" />
                    ) : (
                      <X className="w-5 h-5 mt-0.5 text-neutral-400 stroke-[2.8] shrink-0" />
                    )}
                    <span className="text-[16px] font-semibold text-neutral-950 leading-snug">
                      Totaliser au moins 100 000 vues de vidéo lors des 30 derniers jours
                    </span>
                  </div>
                  <div className="pl-8 flex items-center gap-3">
                    <div className="flex-1 h-2 rounded-full bg-neutral-100 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#FE2C55] transition-all"
                        style={{ width: `${Math.max(viewsPct, countedMonthlyViews > 0 ? 4 : 0)}%` }}
                      />
                    </div>
                    <span className="text-[13px] tabular-nums text-neutral-500 shrink-0">
                      {countedMonthlyViews.toLocaleString('fr-FR')}
                    </span>
                  </div>
                </li>
              </ul>

              <p className="text-[13px] text-neutral-500 leading-relaxed pt-2">
                Pour plus de détails sur le Programme de Récompenses pour les
                créateurs ou pour signaler un problème, consulte la{' '}
                <strong className="text-neutral-900">FAQ</strong>.
                {eligibleVideos.length > 0 && (
                  <>
                    {' '}
                    ({eligibleVideos.length} vidéo{eligibleVideos.length > 1 ? 's' : ''} &gt; 1 min
                    {shortVideosCount > 0 ? `, ${shortVideosCount} courte(s)` : ''})
                  </>
                )}
              </p>
            </section>

            <CreatorTiersSection
              profile={profile}
              country={country}
              monthlyViewsCount={countedMonthlyViews}
            />

            {/* Sticky bottom action */}
            <div className="fixed inset-x-0 bottom-0 z-30 bg-white border-t border-neutral-100 px-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
              <div className="max-w-xl mx-auto">
                <button
                  type="button"
                  onClick={onToggleNotify}
                  className={`w-full h-12 rounded-xl font-bold text-[15px] flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                    profile.monetizationNotifyEnabled
                      ? 'bg-neutral-900 text-white'
                      : 'bg-[#FE2C55] hover:bg-[#e8244b] text-white'
                  }`}
                >
                  {profile.monetizationNotifyEnabled ? (
                    <>
                      <Check className="w-4 h-4" />
                      <span>Notification activée</span>
                    </>
                  ) : (
                    <span>Me prévenir quand je suis éligible</span>
                  )}
                </button>
              </div>
            </div>
          </>
        ) : !profile.identityVerified ? (
          /* ÉTAPE 2 : Vérification pièce d'identité */
          <form onSubmit={handleConfirmVerification} className="space-y-6">
            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>
                Critères remplis : 10 000 abonnés et 100 000 vues atteints.
                Ajoutez maintenant votre pièce d&apos;identité.
              </span>
            </div>

            <section className="space-y-2">
              <h2 className="font-display font-bold text-2xl leading-tight text-black">
                Vérifiez votre identité pour recevoir vos paiements par vues
              </h2>
              <p className="text-sm text-neutral-500 leading-relaxed">
                Prenez une photo claire dans le cadre ci-dessous (Carte
                d&apos;identité, Visa ou Passeport).
              </p>
            </section>

            <section className="space-y-2.5">
              <label className="block text-xs font-bold text-neutral-900">
                1. Choisissez votre document
              </label>
              <div className="grid grid-cols-3 gap-2.5">
                {DOC_OPTIONS.map((opt) => {
                  const isSelected = docType === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setDocType(opt.id)}
                      className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                        isSelected
                          ? 'border-black bg-neutral-950 text-white'
                          : 'border-neutral-200 bg-neutral-50 text-neutral-900 hover:bg-neutral-100'
                      }`}
                    >
                      {opt.id === 'carte_identite' ? (
                        <IdCard className="w-5 h-5 mb-2" />
                      ) : (
                        <FileBadge2 className="w-5 h-5 mb-2" />
                      )}
                      <div className="text-xs font-bold leading-tight">
                        {opt.label}
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="space-y-2.5">
              <label className="block text-xs font-bold text-neutral-900">
                2. Cadre photo ·{' '}
                {DOC_OPTIONS.find((d) => d.id === docType)?.label}
              </label>

              <div className="relative aspect-[16/10] w-full rounded-2xl border-2 border-dashed border-neutral-300 bg-neutral-50 overflow-hidden flex flex-col items-center justify-center p-4">
                <span className="absolute top-3 left-3 w-5 h-5 border-t-2 border-l-2 border-black rounded-tl-sm pointer-events-none" />
                <span className="absolute top-3 right-3 w-5 h-5 border-t-2 border-r-2 border-black rounded-tr-sm pointer-events-none" />
                <span className="absolute bottom-3 left-3 w-5 h-5 border-b-2 border-l-2 border-black rounded-bl-sm pointer-events-none" />
                <span className="absolute bottom-3 right-3 w-5 h-5 border-b-2 border-r-2 border-black rounded-br-sm pointer-events-none" />

                {photoPreview ? (
                  <img
                    src={photoPreview}
                    alt="Aperçu du document"
                    className="w-full h-full object-contain rounded-lg"
                  />
                ) : (
                  <div className="text-center space-y-2 max-w-xs">
                    <div className="w-12 h-12 rounded-full bg-white border border-neutral-200 flex items-center justify-center mx-auto">
                      <Camera className="w-6 h-6 text-black" />
                    </div>
                    <p className="text-xs font-semibold text-neutral-900">
                      Placez votre {DOC_OPTIONS.find((d) => d.id === docType)?.label} dans le cadre
                    </p>
                    <p className="text-[11px] text-neutral-500">
                      {DOC_OPTIONS.find((d) => d.id === docType)?.subtitle}
                    </p>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <label className="h-11 rounded-xl border border-neutral-300 bg-white hover:bg-neutral-50 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer">
                  <Camera className="w-4 h-4 text-[#FE2C55]" />
                  <span>Prendre une photo</span>
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={handlePhotoSelect}
                    className="hidden"
                  />
                </label>

                <label className="h-11 rounded-xl border border-neutral-300 bg-white hover:bg-neutral-50 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer">
                  <Upload className="w-4 h-4 text-black" />
                  <span>Importer une image</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handlePhotoSelect}
                    className="hidden"
                  />
                </label>
              </div>
            </section>

            {errorMsg && (
              <p className="text-xs font-semibold text-[#FE2C55]">{errorMsg}</p>
            )}

            <button
              type="submit"
              className="w-full h-13 rounded-xl bg-black hover:bg-neutral-900 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>Valider et commencer à être payé par vues</span>
            </button>
          </form>
        ) : (
          /* ÉTAPE 3 : Tableau de bord TikTok Creator Rewards (RPM, Vues qualifiées, Vidéos +1 min) */
          <div className="space-y-5">
            <section className="rounded-2xl bg-neutral-950 text-white p-6 space-y-4">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#25F4EE]">
                  <CheckCircle2 className="w-4 h-4" />
                  Identité vérifiée ({docLabel})
                </span>
                <span className="text-xs text-neutral-400">
                  {profile.identityVerifiedAt || 'Validé'}
                </span>
              </div>

              <div>
                <div className="text-xs text-neutral-400">
                  Solde disponible · Programme de récompenses
                </div>
                <div className="mt-1 font-display font-extrabold text-3xl tabular-nums">
                  {formatUsdAsLocal(creatorBalanceUsd, country.code)}{' '}
                  <span className="text-sm text-[#25F4EE] font-semibold">
                    ({formatUsdAmount(creatorBalanceUsd)})
                  </span>
                </div>
                <div className="text-xs text-neutral-400 mt-1">
                  Récompenses estimées sur 30 jours : {estimatedLocalLabel}
                  {creatorLedger && creatorLedger.videoRewardsUsd > 0
                    ? ` · Déjà crédité : ${formatUsdAmount(creatorLedger.videoRewardsUsd)}`
                    : ''}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3 pt-3 border-t border-neutral-800 text-xs">
                <div>
                  <span className="text-neutral-400 block">
                    Vues qualifiées
                  </span>
                  <span className="tabular-nums font-bold text-sm text-white">
                    {qualifiedTotalViews.toLocaleString('fr-FR')}
                  </span>
                </div>
                <div>
                  <span className="text-neutral-400 block">
                    RPM moyen / 1k
                  </span>
                  <span className="tabular-nums font-bold text-sm text-[#25F4EE]">
                    {ratePer1kLabel}
                  </span>
                </div>
                <div>
                  <span className="text-neutral-400 block">
                    Vidéos +1 min
                  </span>
                  <span className="tabular-nums font-bold text-sm text-white">
                    {eligibleVideos.length}
                  </span>
                </div>
              </div>
            </section>

            <CreatorTiersSection
              profile={profile}
              country={country}
              monthlyViewsCount={countedMonthlyViews}
              compact
            />

            {/* TikTok Eligible Videos (+1 min) Breakdown */}
            <section className="rounded-2xl border border-neutral-200 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display font-bold text-sm text-neutral-950 inline-flex items-center gap-1.5">
                  <TrendingUp className="w-4 h-4 text-[#FE2C55]" />
                  <span>Vidéos éligibles (+1 min)</span>
                </h3>
                <span className="text-xs text-neutral-500 tabular-nums">
                  {eligibleVideos.length} / {myVideos.length} vidéos
                </span>
              </div>

              {eligibleVideos.length === 0 ? (
                <p className="text-xs text-neutral-500 py-2">
                  Publiez des vidéos d&apos;au moins 1 minute (≥ 60s) pour suivre leurs vues qualifiées (&gt;5s sur le fil Pour toi) et leur RPM ici.
                </p>
              ) : (
                <div className="divide-y divide-neutral-100">
                  {eligibleVideos.map((vid) => {
                    const qViews = Math.round(vid.viewsCount * 0.68);
                    const estUsd = Math.round((qViews / 1000) * 0.85 * 100) / 100;
                    return (
                      <div
                        key={vid.id}
                        className="py-2.5 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-neutral-950 truncate flex items-center gap-1.5">
                            <Clapperboard className="w-3.5 h-3.5 text-[#FE2C55] shrink-0" />
                            <span className="truncate">
                              {vid.description || 'Vidéo +1 min'}
                            </span>
                          </div>
                          <div className="text-[11px] text-neutral-500 tabular-nums mt-0.5">
                            {qViews.toLocaleString('fr-FR')} vues qualifiées · RPM {ratePer1kLabel}
                          </div>
                        </div>
                        <div className="text-xs tabular-nums font-bold text-emerald-700 shrink-0">
                          +{formatUsdAsLocal(estUsd, country.code)}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {profile.identityPhotoDataUrl && (
              <section className="rounded-2xl border border-neutral-200 p-4 flex items-center gap-4">
                <img
                  src={profile.identityPhotoDataUrl}
                  alt="Document d'identité vérifié"
                  className="w-20 h-14 object-cover rounded-xl border border-neutral-200 shrink-0"
                />
                <div className="min-w-0">
                  <div className="font-semibold text-sm text-neutral-950">
                    {docLabel} validé
                  </div>
                  <div className="text-xs text-neutral-500 mt-0.5">
                    Votre compte est autorisé à retirer vos gains générés par
                    vos vues.
                  </div>
                </div>
              </section>
            )}

            <button
              type="button"
              onClick={onOpenWithdraw}
              className="w-full h-12 rounded-xl bg-[#FE2C55] hover:bg-[#e8244b] text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Wallet className="w-4 h-4" />
              <span>Retirer mes gains</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
