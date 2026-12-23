import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowUp,
  Check,
  ChevronRight,
  Gift,
  HelpCircle,
  Info,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import {
  CreatorEarningsState,
  OwnerRevenueCategory,
  UserProfile,
  VideoPost,
} from '../types/nexora';
import { formatUsdAmount } from '../data/countriesAndPayments';
import { NexoraAvatarCrest } from './NexoraLogo';

type AnalyticsTab = 'inspiration' | 'overview' | 'content' | 'viewers';
type AnalyticsPeriod = '7j' | '28j' | '60j' | '365j' | 'custom';
type AnalyticsMetric = 'views' | 'profileViews' | 'likes' | 'comments' | 'shares' | 'rewards';

const STUDIO_SETTINGS_KEY = 'nexora_studio_settings_v1';

interface StudioPrefs {
  adSettings: boolean;
  creativeInspiration: boolean;
  copyrightCheck: boolean;
  announcements: boolean;
  currency: 'USD' | 'EUR' | 'XOF';
  featuredCreators: boolean;
  weeklyReport: boolean;
  postAnalyticsNotify: boolean;
}

const DEFAULT_STUDIO_PREFS: StudioPrefs = {
  adSettings: true,
  creativeInspiration: true,
  copyrightCheck: true,
  announcements: true,
  currency: 'USD',
  featuredCreators: true,
  weeklyReport: false,
  postAnalyticsNotify: false,
};

function loadStudioPrefs(): StudioPrefs {
  try {
    const raw = localStorage.getItem(STUDIO_SETTINGS_KEY);
    if (!raw) return DEFAULT_STUDIO_PREFS;
    return { ...DEFAULT_STUDIO_PREFS, ...(JSON.parse(raw) as Partial<StudioPrefs>) };
  } catch {
    return DEFAULT_STUDIO_PREFS;
  }
}

function saveStudioPrefs(next: StudioPrefs) {
  try {
    localStorage.setItem(STUDIO_SETTINGS_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
}

function CyanSwitch({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative w-12 h-7 rounded-full transition-colors shrink-0 cursor-pointer ${
        checked ? 'bg-[#20D5EC]' : 'bg-neutral-200'
      }`}
    >
      <span
        className={`absolute top-0.5 w-6 h-6 rounded-full bg-white shadow-sm transition-transform ${
          checked ? 'translate-x-5.5 left-0' : 'translate-x-0.5 left-0'
        }`}
      />
    </button>
  );
}

interface StudioAnalyticsScreenProps {
  profile: UserProfile;
  myVideos: VideoPost[];
  creatorLedger?: CreatorEarningsState;
  initialTab?: AnalyticsTab;
  onBack: () => void;
  onSelectVideo?: (videoId: string) => void;
}

const MONTHS_SHORT = [
  'janv.',
  'févr.',
  'mars',
  'avr.',
  'mai',
  'juin',
  'juil.',
  'août',
  'sept.',
  'oct.',
  'nov.',
  'déc.',
];

function formatShortDate(d: Date): string {
  return `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]}`;
}

export function StudioAnalyticsScreen({
  profile,
  myVideos,
  creatorLedger,
  initialTab = 'overview',
  onBack,
  onSelectVideo,
}: StudioAnalyticsScreenProps) {
  const [tab, setTab] = useState<AnalyticsTab>(initialTab);
  const [period, setPeriod] = useState<AnalyticsPeriod>('7j');
  const [selectedMetric, setSelectedMetric] = useState<AnalyticsMetric>('views');

  const daysCount =
    period === '7j' ? 7 : period === '28j' ? 28 : period === '60j' ? 60 : period === '365j' ? 365 : 14;

  const dateRangeLabel = useMemo(() => {
    const end = new Date();
    const start = new Date();
    start.setDate(end.getDate() - Math.max(1, daysCount - 1));
    return `${formatShortDate(start)} - ${formatShortDate(end)}`;
  }, [daysCount]);

  const totals = useMemo(() => {
    const views = myVideos.reduce((s, v) => s + Math.max(0, v.viewsCount), 0);
    const likes = myVideos.reduce((s, v) => s + Math.max(0, v.likesCount), 0);
    const comments = myVideos.reduce((s, v) => s + Math.max(0, v.commentsCount), 0);
    const shares = myVideos.reduce((s, v) => s + Math.max(0, v.sharesCount), 0);
    const profileViews = Math.max(0, Math.round(views * 0.025));
    const rewards = creatorLedger?.balanceUsd ?? 0;
    return { views, profileViews, likes, comments, shares, rewards };
  }, [myVideos, creatorLedger]);

  // Distribute real video counts across the chart buckets deterministically
  const seriesPoints = useMemo(() => {
    const buckets = 7;
    const totalVal = totals[selectedMetric];
    const vals = Array.from({ length: buckets }, () => 0);

    if (selectedMetric === 'rewards') {
      vals[buckets - 1] = totalVal;
      return vals;
    }

    if (myVideos.length === 0) return vals;

    myVideos.forEach((v, i) => {
      const idx = i % buckets;
      const add =
        selectedMetric === 'views'
          ? v.viewsCount
          : selectedMetric === 'profileViews'
            ? Math.round(v.viewsCount * 0.025)
            : selectedMetric === 'likes'
              ? v.likesCount
              : selectedMetric === 'comments'
                ? v.commentsCount
                : v.sharesCount;
      vals[idx] += Math.max(0, add);
    });

    return vals;
  }, [myVideos, selectedMetric, totals]);

  const chartMax = useMemo(() => {
    const m = Math.max(0, ...seriesPoints);
    if (m === 0) return 3;
    return Math.ceil((m * 1.18) / 3) * 3;
  }, [seriesPoints]);

  const chartW = 300;
  const chartH = 150;
  const stepX = chartW / Math.max(1, seriesPoints.length - 1);
  const coords = seriesPoints.map((val, i) => ({
    x: i * stepX,
    y: chartH - (val / chartMax) * (chartH - 16) - 6,
    val,
  }));
  const linePath = coords
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');
  const areaPath = `${linePath} L ${chartW} ${chartH} L 0 ${chartH} Z`;

  const startLabel = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() - Math.max(1, daysCount - 1));
    return formatShortDate(d);
  }, [daysCount]);
  const endLabel = formatShortDate(new Date());

  const kpiCards: Array<{
    id: AnalyticsMetric;
    label: string;
    value: string;
    delta: string;
    positive: boolean;
  }> = [
    {
      id: 'views',
      label: 'Vues de publication',
      value: totals.views.toLocaleString('fr-FR'),
      delta: myVideos.length > 0 ? `${myVideos.length} pub.` : '0',
      positive: totals.views > 0,
    },
    {
      id: 'profileViews',
      label: 'Vues du profil',
      value: totals.profileViews.toLocaleString('fr-FR'),
      delta: totals.profileViews > 0 ? `estim.` : '0',
      positive: totals.profileViews > 0,
    },
    {
      id: 'likes',
      label: "J'aime",
      value: totals.likes.toLocaleString('fr-FR'),
      delta: totals.likes > 0 ? `+${totals.likes}` : '0',
      positive: totals.likes > 0,
    },
    {
      id: 'comments',
      label: 'Commentaires',
      value: totals.comments > 0 ? totals.comments.toLocaleString('fr-FR') : '-',
      delta: totals.comments > 0 ? `+${totals.comments}` : '-',
      positive: totals.comments > 0,
    },
    {
      id: 'shares',
      label: 'Partages',
      value: totals.shares.toLocaleString('fr-FR'),
      delta: String(totals.shares),
      positive: totals.shares > 0,
    },
    {
      id: 'rewards',
      label: 'Récompenses estim...',
      value: formatUsdAmount(totals.rewards),
      delta: `+${formatUsdAmount(totals.rewards)}`,
      positive: totals.rewards > 0,
    },
  ];

  const trafficSources = useMemo(() => {
    const total = Math.max(1, totals.views);
    const hasHash = myVideos.filter((v) => v.description.includes('#')).reduce((s, v) => s + v.viewsCount, 0);
    const searchPct = totals.views > 0 ? Math.min(24, Math.round((hasHash / total) * 18)) : 0;
    const forYouPct = totals.views > 0 ? Math.max(55, 82 - searchPct) : 0;
    const profilePct = totals.views > 0 ? Math.max(5, 100 - forYouPct - searchPct - 6) : 0;
    const followsPct = totals.views > 0 ? Math.max(0, 100 - forYouPct - searchPct - profilePct) : 0;
    return [
      { label: 'Pour toi', pct: forYouPct },
      { label: 'Recherche', pct: searchPct },
      { label: 'Profil personnel', pct: profilePct },
      { label: 'Abonnements', pct: followsPct },
    ];
  }, [myVideos, totals.views]);

  return (
    <div className="min-h-[calc(100dvh-64px)] bg-[#F5F5F5] text-neutral-950 pb-24">
      <header className="sticky top-0 z-20 bg-white pt-[env(safe-area-inset-top)]">
        <div className="max-w-xl mx-auto h-14 px-4 flex items-center justify-between">
          <button
            type="button"
            onClick={onBack}
            aria-label="Retour"
            className="w-10 h-10 -ml-2 rounded-full hover:bg-neutral-100 flex items-center justify-center cursor-pointer"
          >
            <ArrowLeft className="w-6 h-6 text-neutral-950" />
          </button>
          <h1 className="font-display font-bold text-[18px] text-neutral-950">
            Analytique
          </h1>
          <div className="w-10" aria-hidden="true" />
        </div>

        {/* Underline Tabs */}
        <div className="max-w-xl mx-auto flex items-center overflow-x-auto no-scrollbar border-b border-neutral-100 px-2">
          {(
            [
              { id: 'inspiration', label: 'Inspiration' },
              { id: 'overview', label: "Vue d'ensemble" },
              { id: 'content', label: 'Contenu' },
              { id: 'viewers', label: 'Spectateurs' },
            ] as Array<{ id: AnalyticsTab; label: string }>
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3.5 py-2.5 text-[15px] font-semibold whitespace-nowrap border-b-2 transition-colors cursor-pointer ${
                tab === t.id
                  ? 'border-black text-black'
                  : 'border-transparent text-neutral-500'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Period Pills */}
        {tab === 'overview' && (
          <div className="max-w-xl mx-auto px-4 py-3 flex items-center gap-2 overflow-x-auto no-scrollbar bg-[#F5F5F5]">
            {(
              [
                { id: '7j', label: '7 jours' },
                { id: '28j', label: '28 jours' },
                { id: '60j', label: '60 jours' },
                { id: '365j', label: '365 jours' },
                { id: 'custom', label: 'Perso.' },
              ] as Array<{ id: AnalyticsPeriod; label: string }>
            ).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setPeriod(p.id)}
                className={`h-9 px-4 rounded-full text-[13px] font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                  period === p.id
                    ? 'bg-black text-white'
                    : 'bg-[#EBEBEC] text-neutral-700 hover:bg-neutral-200'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        )}
      </header>

      <div className="max-w-xl mx-auto px-3.5 pt-2 space-y-3.5">
        {tab === 'overview' && (
          <>
            <section className="bg-white rounded-3xl p-4 space-y-4">
              <div>
                <div className="flex items-center gap-1.5">
                  <h2 className="font-display font-bold text-[19px] text-neutral-950">
                    Indicateurs clés
                  </h2>
                  <Info className="w-4 h-4 text-neutral-400" />
                </div>
                <p className="text-[13px] text-neutral-500 mt-0.5">{dateRangeLabel}</p>
              </div>

              {/* 2x3 Metric Cards Grid matching Screenshot 1 */}
              <div className="grid grid-cols-2 gap-2.5">
                {kpiCards.map((card) => {
                  const active = selectedMetric === card.id;
                  return (
                    <button
                      key={card.id}
                      type="button"
                      onClick={() => setSelectedMetric(card.id)}
                      className={`p-3.5 rounded-2xl border text-left transition-colors cursor-pointer ${
                        active
                          ? 'border-[#0B73B8] bg-[#F4FAFE]'
                          : 'border-neutral-200/80 bg-white hover:bg-neutral-50'
                      }`}
                    >
                      <div className="text-[13px] font-semibold text-neutral-900 truncate">
                        {card.label}
                      </div>
                      <div className="mt-1.5 font-display font-extrabold text-[22px] font-mono-num text-neutral-950 leading-tight">
                        {card.value}
                      </div>
                      <div className="mt-1.5 flex items-center gap-1 text-[12px] font-semibold">
                        {card.positive ? (
                          <>
                            <span className="w-4 h-4 rounded-full bg-[#0B73B8] text-white inline-flex items-center justify-center shrink-0">
                              <ArrowUp className="w-2.5 h-2.5 stroke-[3]" />
                            </span>
                            <span className="text-[#0B73B8]">{card.delta}</span>
                          </>
                        ) : (
                          <span className="text-neutral-400">{card.delta}</span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Blue Area Line Chart */}
              <div className="pt-3">
                <div className="relative flex items-end gap-2">
                  <svg
                    viewBox={`0 0 ${chartW} ${chartH}`}
                    className="flex-1 h-44 overflow-visible"
                    role="img"
                    aria-label="Graphique des indicateurs clés"
                  >
                    <defs>
                      <linearGradient id="nexoraAnalyticsBlue" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#2B8ED9" stopOpacity="0.24" />
                        <stop offset="100%" stopColor="#2B8ED9" stopOpacity="0.01" />
                      </linearGradient>
                    </defs>
                    {[0.1, 0.4, 0.7, 1].map((r, i) => (
                      <line
                        key={i}
                        x1="0"
                        x2={chartW}
                        y1={chartH * r}
                        y2={chartH * r}
                        stroke="#E5E7EB"
                        strokeWidth="1"
                        strokeDasharray="4 4"
                      />
                    ))}
                    <path d={areaPath} fill="url(#nexoraAnalyticsBlue)" />
                    <path
                      d={linePath}
                      fill="none"
                      stroke="#0B73B8"
                      strokeWidth="2"
                      strokeLinejoin="round"
                    />
                    {coords.map((p, idx) => (
                      <circle
                        key={idx}
                        cx={p.x}
                        cy={p.y}
                        r="3"
                        fill="#FFFFFF"
                        stroke="#0B73B8"
                        strokeWidth="1.8"
                      />
                    ))}
                  </svg>
                  <div className="flex flex-col justify-between h-44 text-[11px] font-mono-num text-neutral-400 text-right shrink-0">
                    <span>{chartMax}</span>
                    <span>{Math.round((chartMax * 2) / 3)}</span>
                    <span>{Math.round(chartMax / 3)}</span>
                    <span>0</span>
                  </div>
                </div>
                <div className="flex items-center justify-between text-[12px] text-neutral-500 mt-1.5 pr-7">
                  <span>{startLabel}</span>
                  <span>{endLabel}</span>
                </div>
              </div>
            </section>

            {/* Sources de trafic card */}
            <section className="bg-white rounded-3xl p-4 space-y-3">
              <div className="flex items-center gap-1.5">
                <h2 className="font-display font-bold text-[18px] text-neutral-950">
                  Sources de trafic
                </h2>
                <Info className="w-4 h-4 text-neutral-400" />
              </div>
              {totals.views === 0 ? (
                <p className="text-xs text-neutral-500 py-3">
                  Publiez des vidéos pour voir la répartition réelle de vos sources de trafic.
                </p>
              ) : (
                <div className="space-y-3">
                  {trafficSources.map((src) => (
                    <div key={src.label} className="space-y-1">
                      <div className="flex items-center justify-between text-sm">
                        <span className="text-neutral-800 font-medium">{src.label}</span>
                        <span className="font-mono-num font-bold text-neutral-950">
                          {src.pct}%
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-neutral-100 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#0B73B8]"
                          style={{ width: `${src.pct}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        )}

        {tab === 'inspiration' && (
          <section className="bg-white rounded-3xl p-4 space-y-4">
            <h2 className="font-display font-bold text-lg text-neutral-950">
              Idées de contenu tendance
            </h2>
            <div className="space-y-2.5">
              {[
                {
                  title: 'Format +1 min éligible aux récompenses',
                  desc: 'Raconte une histoire complète ou un tuto en 65 à 90 secondes pour qualifier tes vues.',
                },
                {
                  title: 'Accroche dès les 2 premières secondes',
                  desc: 'Commence par un résultat visuel ou une question directe pour augmenter la rétention.',
                },
                {
                  title: 'Réponds aux commentaires en vidéo',
                  desc: 'Les réponses aux fans renforcent ta communauté et doublent les interactions.',
                },
              ].map((tip) => (
                <div key={tip.title} className="p-4 rounded-2xl bg-[#F5F5F5] space-y-1">
                  <div className="text-sm font-bold text-neutral-950">{tip.title}</div>
                  <p className="text-xs text-neutral-600 leading-relaxed">{tip.desc}</p>
                </div>
              ))}
            </div>
          </section>
        )}

        {tab === 'content' && (
          <section className="bg-white rounded-3xl p-4 space-y-3">
            <h2 className="font-display font-bold text-lg text-neutral-950">
              Tes publications ({myVideos.length})
            </h2>
            {myVideos.length === 0 ? (
              <p className="text-sm text-neutral-500 py-6 text-center">
                Aucune publication pour le moment.
              </p>
            ) : (
              <div className="divide-y divide-neutral-100">
                {myVideos.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => onSelectVideo?.(v.id)}
                    className="w-full py-3 flex items-center justify-between gap-3 text-left hover:bg-neutral-50 rounded-xl cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-neutral-950 truncate">
                        {v.description || 'Vidéo sans description'}
                      </div>
                      <div className="text-xs text-neutral-500 font-mono-num">
                        {v.viewsCount.toLocaleString('fr-FR')} vues · {v.likesCount.toLocaleString('fr-FR')} j&apos;aime · {v.durationSec}s
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-neutral-400 shrink-0" />
                  </button>
                ))}
              </div>
            )}
          </section>
        )}

        {tab === 'viewers' && (
          <section className="bg-white rounded-3xl p-4 space-y-3">
            <h2 className="font-display font-bold text-lg text-neutral-950">
              Audience ({profile.followersCount.toLocaleString('fr-FR')} abonnés)
            </h2>
            <p className="text-sm text-neutral-600 leading-relaxed">
              Continue à publier régulièrement pour débloquer les statistiques
              démographiques détaillées de tes spectateurs (tranches d&apos;âge, pays
              et heures d&apos;activité).
            </p>
          </section>
        )}
      </div>
    </div>
  );
}

interface StudioSubscriptionScreenProps {
  profile: UserProfile;
  countedMonthlyViews: number;
  onBack: () => void;
  onOpenUserPayModal: (category: OwnerRevenueCategory) => void;
}

export function StudioSubscriptionScreen({
  profile,
  countedMonthlyViews,
  onBack,
  onOpenUserPayModal,
}: StudioSubscriptionScreenProps) {
  const defaultEstimateSubs = Math.max(50, Math.min(5000, Math.round(profile.followersCount * 0.1) || 120));
  const [estimatedSubs, setEstimatedSubs] = useState(defaultEstimateSubs);
  const [helpOpen, setHelpOpen] = useState(false);

  const estimatedMonthlyUsd = Math.round(estimatedSubs * 2.1);
  const meetsFollowers = profile.followersCount >= 10_000;
  const meetsViews = countedMonthlyViews >= 100_000;
  const isEligible = profile.is18Plus && meetsFollowers && meetsViews;

  return (
    <div className="min-h-[calc(100dvh-64px)] bg-[#F5F5F5] text-neutral-950 pb-40">
      {/* Header matching Screenshots 4 & 7 */}
      <header className="sticky top-0 z-20 bg-[#F5F5F5] pt-[env(safe-area-inset-top)]">
        <div className="max-w-xl mx-auto h-14 px-4 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onBack}
            aria-label="Retour"
            className="w-10 h-10 -ml-2 rounded-full hover:bg-neutral-200/70 flex items-center justify-center cursor-pointer"
          >
            <ArrowLeft className="w-6 h-6 text-neutral-950" />
          </button>

          <div className="flex items-center gap-2 font-display font-bold text-[15px]">
            <span className="inline-flex items-center gap-1.5">
              <NexoraAvatarCrest size={20} />
              <span>NEXORA</span>
            </span>
            <span className="text-neutral-300">|</span>
            <span>Abonnement</span>
          </div>

          <button
            type="button"
            onClick={() => setHelpOpen(true)}
            aria-label="Aide"
            className="w-10 h-10 -mr-2 rounded-full hover:bg-neutral-200/70 flex items-center justify-center cursor-pointer"
          >
            <HelpCircle className="w-5.5 h-5.5 text-neutral-900" />
          </button>
        </div>
      </header>

      <div className="max-w-xl mx-auto px-4 pt-3 space-y-4">
        <h1 className="font-display font-extrabold text-[28px] leading-[1.15] text-center text-neutral-950 px-2">
          Rejoins la fonctionnalité Abonnements pour monétiser ton contenu
        </h1>

        {/* Interactive Estimator Card */}
        <section className="bg-white rounded-3xl p-5 space-y-4 text-center">
          <p className="text-[15px] font-medium text-neutral-900">
            Nous avons estimé que tu pourrais recevoir
          </p>
          <div className="font-display font-extrabold text-[34px] font-mono-num text-neutral-950 leading-none">
            ${estimatedMonthlyUsd.toLocaleString('en-US')}{' '}
            <span className="text-[20px] font-bold text-neutral-700">/mois</span>
          </div>
          <p className="text-[13px] text-neutral-600">
            En estimant une communauté de{' '}
            <strong className="text-[#FE2C55] font-mono-num">
              {estimatedSubs.toLocaleString('fr-FR')}
            </strong>{' '}
            abonnés
          </p>
          <input
            type="range"
            min={10}
            max={10000}
            step={10}
            value={estimatedSubs}
            onChange={(e) => setEstimatedSubs(Number(e.target.value))}
            aria-label="Estimation du nombre d'abonnés"
            className="w-full accent-[#FE2C55] cursor-pointer"
          />
        </section>

        {/* Benefits Card */}
        <section className="bg-white rounded-3xl p-5 space-y-4">
          <h2 className="font-display font-bold text-[15px] text-neutral-950">
            Rejoins la fonctionnalité Abonnement pour :
          </h2>
          <div className="space-y-4">
            <div className="flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-full bg-[#F5F5F5] flex items-center justify-center shrink-0">
                <Gift className="w-5 h-5 text-neutral-950" />
              </div>
              <p className="text-[14.5px] font-semibold text-neutral-950 leading-snug">
                Proposer des avantages exclusifs réservés aux abonnés
              </p>
            </div>
            <div className="flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-full bg-[#F5F5F5] flex items-center justify-center shrink-0">
                <Users className="w-5 h-5 text-neutral-950" />
              </div>
              <p className="text-[14.5px] font-semibold text-neutral-950 leading-snug">
                Bâtir une communauté pour resserrer le lien avec les abonnés
              </p>
            </div>
            <div className="flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-full bg-[#F5F5F5] flex items-center justify-center shrink-0">
                <TrendingUp className="w-5 h-5 text-neutral-950" />
              </div>
              <p className="text-[14.5px] font-semibold text-neutral-950 leading-snug">
                Gagne de l&apos;argent à mesure que ta communauté d&apos;abonnés se développe
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setHelpOpen(true)}
            className="w-full pt-2 text-center text-[13.5px] font-semibold text-neutral-500 hover:text-neutral-900 inline-flex items-center justify-center gap-0.5 cursor-pointer"
          >
            <span>En savoir plus</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </section>

        {/* Eligibility Card */}
        <section className="bg-white rounded-3xl p-5 space-y-4">
          <div className="flex items-center gap-2 text-[15px] font-bold text-neutral-950">
            <Info className="w-4.5 h-4.5 text-neutral-900" />
            <span>{isEligible ? 'Tu es éligible !' : "Tu n'es pas éligible."}</span>
          </div>

          <ul className="space-y-4 bg-[#FAFAFA] rounded-2xl p-4">
            <li className="flex items-center gap-3">
              {profile.is18Plus ? (
                <Check className="w-4.5 h-4.5 text-teal-500 stroke-[2.6] shrink-0" />
              ) : (
                <X className="w-4.5 h-4.5 text-neutral-400 stroke-[2.6] shrink-0" />
              )}
              <span className="text-[14.5px] text-neutral-900 font-medium">
                Avoir au moins 18 ans
              </span>
            </li>
            <li className="flex items-center gap-3">
              {meetsFollowers ? (
                <Check className="w-4.5 h-4.5 text-teal-500 stroke-[2.6] shrink-0" />
              ) : (
                <X className="w-4.5 h-4.5 text-neutral-400 stroke-[2.6] shrink-0" />
              )}
              <span className={`text-[14.5px] ${meetsFollowers ? 'text-neutral-900 font-medium' : 'text-neutral-500'}`}>
                Avoir au moins 10 000 followers
              </span>
            </li>
            <li className="flex items-start gap-3">
              {meetsViews ? (
                <Check className="w-4.5 h-4.5 mt-0.5 text-teal-500 stroke-[2.6] shrink-0" />
              ) : (
                <X className="w-4.5 h-4.5 mt-0.5 text-neutral-400 stroke-[2.6] shrink-0" />
              )}
              <span className={`text-[14.5px] leading-snug ${meetsViews ? 'text-neutral-900 font-medium' : 'text-neutral-500'}`}>
                Totaliser au moins 100 000 vues de vidéo sur le dernier mois calendaire
              </span>
            </li>
            <li className="flex items-start gap-3">
              <Check className="w-4.5 h-4.5 mt-0.5 text-teal-500 stroke-[2.6] shrink-0" />
              <span className="text-[14.5px] text-neutral-900 leading-snug">
                Respecter nos{' '}
                <strong className="font-bold">Règles de la communauté</strong> et
                notre <strong className="font-bold">Code de conduite des créateurs</strong>
              </span>
            </li>
          </ul>
        </section>
      </div>

      {/* Sticky bottom CTA */}
      <div className="fixed inset-x-0 bottom-0 z-30 bg-white border-t border-neutral-100 px-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <div className="max-w-xl mx-auto space-y-3 text-center">
          <p className="text-[12px] text-neutral-600 leading-snug">
            En participant, tu acceptes le{' '}
            <strong className="text-neutral-950">Contrat de service d&apos;abonnement NEXORA</strong>.
          </p>
          <button
            type="button"
            disabled={!isEligible}
            onClick={() => onOpenUserPayModal('subscriptions')}
            className={`w-full h-13 rounded-xl font-bold text-[15px] transition-colors ${
              isEligible
                ? 'bg-[#FE2C55] hover:bg-[#e8244b] text-white cursor-pointer'
                : 'bg-[#FE2C55]/40 text-white cursor-not-allowed'
            }`}
          >
            Rejoindre la fonctionnalité Abonnement
          </button>
        </div>
      </div>

      {helpOpen && (
        <div
          onClick={() => setHelpOpen(false)}
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm bg-white rounded-3xl p-5 space-y-3"
          >
            <h3 className="font-display font-bold text-base">
              À propos des Abonnements
            </h3>
            <p className="text-xs text-neutral-600 leading-relaxed">
              Une fois les 10 000 abonnés et 100 000 vues mensuelles atteints,
              tes fans peuvent souscrire un abonnement mensuel pour obtenir des
              badges exclusifs, des directs réservés et des émoticônes.
            </p>
            <button
              type="button"
              onClick={() => setHelpOpen(false)}
              className="w-full h-10 rounded-full bg-black text-white text-xs font-bold cursor-pointer"
            >
              Compris
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

interface StudioSettingsScreenProps {
  onBack: () => void;
  onOpenFullSettings?: () => void;
}

export function StudioSettingsScreen({
  onBack,
  onOpenFullSettings,
}: StudioSettingsScreenProps) {
  const [prefs, setPrefs] = useState<StudioPrefs>(() => loadStudioPrefs());
  const [savedNotice, setSavedNotice] = useState('');

  const updatePref = <K extends keyof StudioPrefs>(key: K, value: StudioPrefs[K]) => {
    setPrefs((prev) => {
      const next = { ...prev, [key]: value };
      saveStudioPrefs(next);
      return next;
    });
  };

  const cycleCurrency = () => {
    const order: StudioPrefs['currency'][] = ['USD', 'EUR', 'XOF'];
    const idx = order.indexOf(prefs.currency);
    updatePref('currency', order[(idx + 1) % order.length]);
  };

  return (
    <div className="min-h-[calc(100dvh-64px)] bg-[#F5F5F5] text-neutral-950 pb-24">
      <header className="sticky top-0 z-20 bg-[#F5F5F5] pt-[env(safe-area-inset-top)]">
        <div className="max-w-xl mx-auto h-14 px-4 flex items-center justify-between">
          <button
            type="button"
            onClick={onBack}
            aria-label="Retour"
            className="w-10 h-10 -ml-2 rounded-full hover:bg-neutral-200/70 flex items-center justify-center cursor-pointer"
          >
            <ArrowLeft className="w-6 h-6 text-neutral-950" />
          </button>
          <h1 className="font-display font-bold text-[18px] text-neutral-950">
            Paramètres
          </h1>
          <div className="w-10" aria-hidden="true" />
        </div>
      </header>

      <div className="max-w-xl mx-auto px-4 pt-2 space-y-5">
        {/* Card 1: Publicités & Outils */}
        <section className="bg-white rounded-3xl px-5 py-2 divide-y divide-neutral-100">
          <div className="py-4 flex items-start justify-between gap-4">
            <div className="space-y-1">
              <div className="font-bold text-[16px] text-neutral-950">
                Paramètres publicitaires
              </div>
              <p className="text-[13px] text-neutral-500 leading-snug">
                En activant ce paramètre, tu pourras autoriser les annonceurs à
                utiliser ta publication dans leurs publicités.
              </p>
            </div>
            <CyanSwitch
              checked={prefs.adSettings}
              onChange={(v) => updatePref('adSettings', v)}
              label="Paramètres publicitaires"
            />
          </div>

          <div className="py-4 flex items-start justify-between gap-4">
            <div className="space-y-1">
              <div className="font-bold text-[16px] text-neutral-950">
                Paramètres de la section Inspiration créative
              </div>
              <p className="text-[13px] text-neutral-500 leading-snug">
                Lorsque ce paramètre est activé, tes vidéos peuvent apparaître
                dans la section Inspiration créative de NEXORA Studio.
              </p>
            </div>
            <CyanSwitch
              checked={prefs.creativeInspiration}
              onChange={(v) => updatePref('creativeInspiration', v)}
              label="Inspiration créative"
            />
          </div>

          <div className="py-4 flex items-start justify-between gap-4">
            <div className="space-y-1">
              <div className="font-bold text-[16px] text-neutral-950">
                Vérification des droits d&apos;auteur du son de la vidéo
              </div>
              <p className="text-[13px] text-neutral-500 leading-snug">
                Tes publications seront vérifiées pour éviter que le son ne soit
                mis en sourdine.
              </p>
            </div>
            <CyanSwitch
              checked={prefs.copyrightCheck}
              onChange={(v) => updatePref('copyrightCheck', v)}
              label="Vérification des droits d'auteur"
            />
          </div>

          <div className="py-4 flex items-start justify-between gap-4">
            <div className="space-y-1">
              <div className="font-bold text-[16px] text-neutral-950">
                Paramètres d&apos;annonce
              </div>
              <p className="text-[13px] text-neutral-500 leading-snug">
                En activant ce paramètre, tu verras les principales annonces et
                mises à jour dans NEXORA Studio.
              </p>
            </div>
            <CyanSwitch
              checked={prefs.announcements}
              onChange={(v) => updatePref('announcements', v)}
              label="Paramètres d'annonce"
            />
          </div>
        </section>

        {/* Section 2: Monétisation */}
        <div className="space-y-2">
          <h2 className="px-2 text-[14px] font-semibold text-neutral-500">
            Monétisation
          </h2>
          <section className="bg-white rounded-3xl px-5 py-2 divide-y divide-neutral-100">
            <button
              type="button"
              onClick={cycleCurrency}
              className="w-full py-4 flex items-center justify-between text-left cursor-pointer"
            >
              <span className="font-bold text-[16px] text-neutral-950">Devise</span>
              <span className="text-[15px] text-neutral-500 inline-flex items-center gap-1">
                <span>{prefs.currency}</span>
                <ChevronRight className="w-4 h-4 text-neutral-400" />
              </span>
            </button>

            <div className="py-4 flex items-start justify-between gap-4">
              <div className="space-y-1">
                <div className="font-bold text-[16px] text-neutral-950">
                  Apparaître dans Créateurs à la une
                </div>
                <p className="text-[13px] text-neutral-500 leading-snug">
                  Autorise NEXORA à t&apos;afficher dans la section « Monétisation »
                  &gt; « Créateurs à la une ».
                </p>
              </div>
              <CyanSwitch
                checked={prefs.featuredCreators}
                onChange={(v) => updatePref('featuredCreators', v)}
                label="Créateurs à la une"
              />
            </div>

            <button
              type="button"
              onClick={() => {
                setSavedNotice('Paramètres Studio enregistrés.');
                window.setTimeout(() => setSavedNotice(''), 2200);
              }}
              className="w-full py-4 flex items-center justify-between text-left cursor-pointer"
            >
              <span className="font-bold text-[16px] text-neutral-950">Envoyer</span>
              <ChevronRight className="w-4 h-4 text-neutral-400" />
            </button>
          </section>
        </div>

        {/* Section 3: Notifications de la boîte de réception */}
        <div className="space-y-2">
          <h2 className="px-2 text-[14px] font-semibold text-neutral-500">
            Notifications de la boîte de réception
          </h2>
          <section className="bg-white rounded-3xl px-5 py-2 divide-y divide-neutral-100">
            <div className="py-4 flex items-start justify-between gap-4">
              <div className="space-y-1">
                <div className="font-bold text-[16px] text-neutral-950">
                  Rapport hebdomadaire de créateur(trice)
                </div>
                <p className="text-[13px] text-neutral-500 leading-snug">
                  Tiens-toi au courant de tes performances grâce aux données
                  régulières fournies chaque semaine.
                </p>
              </div>
              <CyanSwitch
                checked={prefs.weeklyReport}
                onChange={(v) => updatePref('weeklyReport', v)}
                label="Rapport hebdomadaire"
              />
            </div>

            <div className="py-4 flex items-start justify-between gap-4">
              <div className="space-y-1">
                <div className="font-bold text-[16px] text-neutral-950">
                  Données analytiques des publications
                </div>
                <p className="text-[13px] text-neutral-500 leading-snug">
                  Tiens-toi au courant des données analytiques de tes dernières
                  publications.
                </p>
              </div>
              <CyanSwitch
                checked={prefs.postAnalyticsNotify}
                onChange={(v) => updatePref('postAnalyticsNotify', v)}
                label="Données analytiques des publications"
              />
            </div>
          </section>
        </div>

        {savedNotice && (
          <p role="status" className="text-center text-xs font-semibold text-emerald-700">
            {savedNotice}
          </p>
        )}

        {onOpenFullSettings && (
          <button
            type="button"
            onClick={onOpenFullSettings}
            className="w-full h-12 rounded-2xl bg-white border border-neutral-200 text-sm font-semibold text-neutral-800 hover:bg-neutral-50 cursor-pointer"
          >
            Ouvrir tous les paramètres du compte
          </button>
        )}
      </div>
    </div>
  );
}
