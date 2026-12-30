import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Ban,
  CheckCircle2,
  Eye,
  EyeOff,
  FileText,
  Radio,
  RefreshCw,
  Save,
  Search,
  Shield,
  ShieldCheck,
  Trash2,
  Users,
  Video,
  Wallet,
} from 'lucide-react';
import {
  AdminOverviewData,
  AdminUserSummary,
  ContentReport,
  PlatformRules,
} from '../types/nexora';
import { apiFetch } from '../utils/apiClient';
import { formatUsdAmount } from '../data/countriesAndPayments';
import { VerifiedBadge } from './NexoraLogo';

interface AdminVideoRow {
  id: string;
  authorName: string;
  authorHandle: string;
  description: string;
  imageUrl?: string;
  videoUrl?: string;
  visibility: string;
  isHiddenByAdmin: boolean;
  likesCount: number;
  commentsCount: number;
  viewsCount: number;
  sharesCount: number;
  createdAt: number;
  openReportsCount: number;
}

interface AdminDashboardViewProps {
  onBack: () => void;
  onOpenOwnerEarnings: () => void;
}

type AdminSection = 'overview' | 'users' | 'videos' | 'reports' | 'rules';

export function AdminDashboardView({
  onBack,
  onOpenOwnerEarnings,
}: AdminDashboardViewProps) {
  const [section, setSection] = useState<AdminSection>('overview');
  const [overview, setOverview] = useState<AdminOverviewData | null>(null);
  const [users, setUsers] = useState<AdminUserSummary[]>([]);
  const [videos, setVideos] = useState<AdminVideoRow[]>([]);
  const [reports, setReports] = useState<ContentReport[]>([]);
  const [rulesDraft, setRulesDraft] = useState<PlatformRules | null>(null);
  const [userSearch, setUserSearch] = useState('');
  const [videoFilter, setVideoFilter] = useState<'all' | 'reported' | 'hidden' | 'private'>('all');
  const [loading, setLoading] = useState(true);
  const [savingRules, setSavingRules] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2600);
  };

  const loadAll = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [ovRes, usersRes, vidsRes, repsRes] = await Promise.all([
        apiFetch('/api/admin/overview'),
        apiFetch(`/api/admin/users?q=${encodeURIComponent(userSearch.trim())}`),
        apiFetch(`/api/admin/videos?filter=${encodeURIComponent(videoFilter)}`),
        apiFetch('/api/admin/reports'),
      ]);

      if (ovRes.status === 401 || ovRes.status === 403) {
        setErrorMsg('Accès administrateur réservé au compte propriétaire NEXORA.');
        return;
      }

      if (ovRes.ok) {
        const data = (await ovRes.json()) as AdminOverviewData;
        setOverview(data);
        setRulesDraft(data.rules);
      }
      if (usersRes.ok) {
        setUsers((await usersRes.json()) as AdminUserSummary[]);
      }
      if (vidsRes.ok) {
        setVideos((await vidsRes.json()) as AdminVideoRow[]);
      }
      if (repsRes.ok) {
        setReports((await repsRes.json()) as ContentReport[]);
      }
    } catch {
      setErrorMsg('Impossible de charger les données d’administration.');
    } finally {
      setLoading(false);
    }
  }, [userSearch, videoFilter]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleUpdateUser = async (
    handle: string,
    patch: Partial<
      Pick<AdminUserSummary, 'isSuspended' | 'isVerified' | 'monetizationEnabled' | 'isAdmin'>
    >
  ) => {
    try {
      const res = await apiFetch(`/api/admin/users/${encodeURIComponent(handle)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      if (!res.ok) {
        showToast('Action impossible pour ce compte.');
        return;
      }
      setUsers((prev) =>
        prev.map((u) => (u.handle === handle ? { ...u, ...patch } : u))
      );
      showToast(`Compte ${handle} mis à jour.`);
      void loadAll();
    } catch {
      showToast('Erreur réseau.');
    }
  };

  const handleToggleHideVideo = async (vid: AdminVideoRow) => {
    try {
      const res = await apiFetch(`/api/admin/videos/${encodeURIComponent(vid.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isHiddenByAdmin: !vid.isHiddenByAdmin }),
      });
      if (res.ok) {
        setVideos((prev) =>
          prev.map((v) =>
            v.id === vid.id ? { ...v, isHiddenByAdmin: !vid.isHiddenByAdmin } : v
          )
        );
        showToast(vid.isHiddenByAdmin ? 'Vidéo restaurée.' : 'Vidéo masquée.');
        void loadAll();
      }
    } catch {
      showToast('Erreur réseau.');
    }
  };

  const handleDeleteVideo = async (id: string) => {
    try {
      const res = await apiFetch(`/api/admin/videos/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        setVideos((prev) => prev.filter((v) => v.id !== id));
        showToast('Publication supprimée définitivement.');
        void loadAll();
      }
    } catch {
      showToast('Erreur réseau.');
    }
  };

  const handleReportAction = async (
    reportId: string,
    status: ContentReport['status'],
    action?: 'hide_video' | 'delete_video' | 'suspend_author'
  ) => {
    try {
      const res = await apiFetch(`/api/admin/reports/${encodeURIComponent(reportId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status, action }),
      });
      if (res.ok) {
        showToast('Signalement traité.');
        void loadAll();
      }
    } catch {
      showToast('Erreur réseau.');
    }
  };

  const handleSaveRules = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rulesDraft) return;
    setSavingRules(true);
    try {
      const res = await apiFetch('/api/admin/rules', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(rulesDraft),
      });
      if (res.ok) {
        const data = (await res.json()) as { rules: PlatformRules };
        setRulesDraft(data.rules);
        showToast('Règles et monétisation enregistrées.');
      } else {
        showToast('Impossible d’enregistrer les règles.');
      }
    } catch {
      showToast('Erreur réseau.');
    } finally {
      setSavingRules(false);
    }
  };

  const openReportsCount = reports.filter((r) => r.status === 'open').length;

  return (
    <div className="min-h-dvh bg-[#F6F6F6] text-neutral-950 pb-24 lg:pb-12">
      <header className="sticky top-0 z-20 bg-white border-b border-neutral-200 pt-[env(safe-area-inset-top)]">
        <div className="max-w-5xl mx-auto h-14 px-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onBack}
              aria-label="Retour"
              className="w-9 h-9 rounded-full hover:bg-neutral-100 flex items-center justify-center cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <Shield className="w-4 h-4 text-[#FE2C55] shrink-0" />
                <h1 className="font-display font-bold text-base truncate">
                  Administration NEXORA
                </h1>
              </div>
              <p className="text-[11px] text-neutral-500 truncate">
                Gestion sécurisée des comptes, vidéos, signalements et règles
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void loadAll()}
            aria-label="Actualiser"
            className="w-9 h-9 rounded-full bg-neutral-100 hover:bg-neutral-200 flex items-center justify-center cursor-pointer shrink-0"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        <div className="max-w-5xl mx-auto px-3 pb-2.5 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {[
            { id: 'overview' as AdminSection, label: 'Aperçu', icon: ShieldCheck },
            { id: 'users' as AdminSection, label: 'Utilisateurs', icon: Users },
            { id: 'videos' as AdminSection, label: 'Publications', icon: Video },
            {
              id: 'reports' as AdminSection,
              label: openReportsCount > 0 ? `Signalements (${openReportsCount})` : 'Signalements',
              icon: AlertTriangle,
            },
            { id: 'rules' as AdminSection, label: 'Règles & Monétisation', icon: FileText },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = section === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSection(tab.id)}
                className={`h-9 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
                  active
                    ? 'bg-neutral-950 text-white'
                    : 'bg-neutral-100 text-neutral-700 hover:bg-neutral-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </header>

      {toast && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-xl bg-neutral-950 text-white text-xs font-semibold shadow-xl">
          {toast}
        </div>
      )}

      <main className="max-w-5xl mx-auto p-4 space-y-4">
        {errorMsg ? (
          <div className="bg-white rounded-2xl border border-neutral-200 p-8 text-center space-y-2">
            <Shield className="w-8 h-8 text-[#FE2C55] mx-auto" />
            <p className="font-semibold text-sm">{errorMsg}</p>
          </div>
        ) : section === 'overview' && overview ? (
          <>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              {[
                { label: 'Utilisateurs', value: overview.usersCount, icon: Users },
                { label: 'Publications', value: overview.videosCount, icon: Video },
                {
                  label: 'Signalements ouverts',
                  value: overview.openReportsCount,
                  icon: AlertTriangle,
                  accent: overview.openReportsCount > 0,
                },
                { label: 'LIVE actifs', value: overview.liveRoomsCount, icon: Radio },
              ].map((stat) => {
                const Icon = stat.icon;
                return (
                  <div
                    key={stat.label}
                    className="bg-white rounded-2xl border border-neutral-200 p-4 space-y-1.5"
                  >
                    <div className="flex items-center justify-between text-xs font-medium text-neutral-500">
                      <span>{stat.label}</span>
                      <Icon
                        className={`w-4 h-4 ${
                          stat.accent ? 'text-[#FE2C55]' : 'text-neutral-700'
                        }`}
                      />
                    </div>
                    <div className="font-display font-bold text-2xl tabular-nums">
                      {stat.value}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="grid sm:grid-cols-3 gap-3">
              <div className="bg-white rounded-2xl border border-neutral-200 p-4">
                <div className="text-xs font-medium text-neutral-500">Vues totales</div>
                <div className="font-display font-bold text-xl tabular-nums mt-1">
                  {overview.totalViews.toLocaleString('fr-FR')}
                </div>
              </div>
              <div className="bg-white rounded-2xl border border-neutral-200 p-4">
                <div className="text-xs font-medium text-neutral-500">
                  Créateurs monétisés / Comptes suspendus
                </div>
                <div className="font-display font-bold text-xl tabular-nums mt-1">
                  {overview.monetizedCreatorsCount} · {overview.suspendedUsersCount}
                </div>
              </div>
              <div className="bg-white rounded-2xl border border-neutral-200 p-4 flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-medium text-neutral-500">Solde Propriétaire</div>
                  <div className="font-display font-bold text-xl tabular-nums mt-1">
                    {formatUsdAmount(overview.ownerBalanceUsd)}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onOpenOwnerEarnings}
                  className="h-9 px-3 rounded-lg bg-neutral-950 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Wallet className="w-3.5 h-3.5" />
                  <span>Gains</span>
                </button>
              </div>
            </div>
          </>
        ) : section === 'users' ? (
          <div className="space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Rechercher un compte (@pseudo, nom, email)..."
                className="w-full h-11 pl-10 pr-4 rounded-xl bg-white border border-neutral-200 text-sm focus:outline-none focus:ring-2 focus:ring-neutral-950"
              />
            </div>

            <div className="space-y-2">
              {users.map((u) => (
                <div
                  key={u.handle}
                  className="bg-white rounded-2xl border border-neutral-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-display font-bold text-sm truncate">
                        {u.displayName}
                      </span>
                      {u.isVerified && <VerifiedBadge size={14} />}
                      <span className="text-xs text-neutral-500">{u.handle}</span>
                      {u.role === 'owner' && (
                        <span className="text-[11px] font-semibold text-[#FE2C55]">
                          Propriétaire
                        </span>
                      )}
                      {u.role !== 'owner' && u.isAdmin && (
                        <span className="text-[11px] font-semibold text-indigo-600">
                          Admin
                        </span>
                      )}
                      {u.isSuspended && (
                        <span className="text-[11px] font-semibold text-red-600">
                          Suspendu
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-neutral-500 mt-0.5 truncate">
                      {[u.email, `${u.videosCount} vidéos`, `${u.followersCount} abonnés`, u.countryCode]
                        .filter(Boolean)
                        .join(' · ')}
                    </div>
                  </div>

                  {u.role !== 'owner' && (
                    <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          void handleUpdateUser(u.handle, { isVerified: !u.isVerified })
                        }
                        className={`h-8 px-2.5 rounded-lg text-[11px] font-semibold cursor-pointer ${
                          u.isVerified
                            ? 'bg-[#20D5EC]/20 text-[#0e7490]'
                            : 'bg-neutral-100 text-neutral-700 hover:bg-neutral-200'
                        }`}
                      >
                        {u.isVerified ? 'Certifié' : 'Certifier'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void handleUpdateUser(u.handle, {
                            monetizationEnabled: !u.monetizationEnabled,
                          })
                        }
                        className={`h-8 px-2.5 rounded-lg text-[11px] font-semibold cursor-pointer ${
                          u.monetizationEnabled
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-neutral-100 text-neutral-700 hover:bg-neutral-200'
                        }`}
                      >
                        {u.monetizationEnabled ? 'Monétisé' : 'Monét. off'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void handleUpdateUser(u.handle, { isAdmin: !u.isAdmin })
                        }
                        className={`h-8 px-2.5 rounded-lg text-[11px] font-semibold cursor-pointer ${
                          u.isAdmin
                            ? 'bg-indigo-100 text-indigo-700'
                            : 'bg-neutral-100 text-neutral-700 hover:bg-neutral-200'
                        }`}
                      >
                        {u.isAdmin ? 'Admin ✓' : 'Nommer Admin'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void handleUpdateUser(u.handle, { isSuspended: !u.isSuspended })
                        }
                        className={`h-8 px-2.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer ${
                          u.isSuspended
                            ? 'bg-neutral-950 text-white'
                            : 'bg-red-50 text-red-700 hover:bg-red-100'
                        }`}
                      >
                        <Ban className="w-3 h-3" />
                        <span>{u.isSuspended ? 'Réactiver' : 'Suspendre'}</span>
                      </button>
                    </div>
                  )}
                </div>
              ))}
              {users.length === 0 && (
                <div className="bg-white rounded-2xl border border-neutral-200 p-8 text-center text-sm text-neutral-500">
                  Aucun utilisateur trouvé.
                </div>
              )}
            </div>
          </div>
        ) : section === 'videos' ? (
          <div className="space-y-3">
            <div className="flex items-center gap-1.5 flex-wrap">
              {[
                { id: 'all' as const, label: 'Toutes' },
                { id: 'reported' as const, label: 'Signalées' },
                { id: 'hidden' as const, label: 'Masquées' },
                { id: 'private' as const, label: 'Privées' },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setVideoFilter(f.id)}
                  className={`h-8 px-3 rounded-lg text-xs font-semibold cursor-pointer ${
                    videoFilter === f.id
                      ? 'bg-[#FE2C55] text-white'
                      : 'bg-white border border-neutral-200 text-neutral-700'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="space-y-2">
              {videos.map((v) => (
                <div
                  key={v.id}
                  className="bg-white rounded-2xl border border-neutral-200 p-3.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 text-xs font-semibold">
                      <span className="truncate">{v.authorHandle}</span>
                      <span className="text-neutral-400">·</span>
                      <span className="text-neutral-500">{v.visibility}</span>
                      {v.isHiddenByAdmin && (
                        <span className="text-red-600">Masquée</span>
                      )}
                      {v.openReportsCount > 0 && (
                        <span className="text-[#FE2C55]">
                          {v.openReportsCount} signalement(s)
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-neutral-800 truncate mt-0.5">
                      {v.description || 'Publication sans description'}
                    </p>
                    <p className="text-[11px] text-neutral-500 mt-0.5 tabular-nums">
                      {v.viewsCount} vues · {v.likesCount} j’aime · {v.commentsCount} comm.
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleToggleHideVideo(v)}
                      title={v.isHiddenByAdmin ? 'Restaurer' : 'Masquer'}
                      className="w-9 h-9 rounded-lg bg-neutral-100 hover:bg-neutral-200 flex items-center justify-center cursor-pointer"
                    >
                      {v.isHiddenByAdmin ? (
                        <Eye className="w-4 h-4 text-emerald-700" />
                      ) : (
                        <EyeOff className="w-4 h-4 text-neutral-700" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteVideo(v.id)}
                      title="Supprimer définitivement"
                      className="w-9 h-9 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
              {videos.length === 0 && (
                <div className="bg-white rounded-2xl border border-neutral-200 p-8 text-center text-sm text-neutral-500">
                  Aucune publication dans cette catégorie.
                </div>
              )}
            </div>
          </div>
        ) : section === 'reports' ? (
          <div className="space-y-2.5">
            {reports.map((r) => (
              <div
                key={r.id}
                className="bg-white rounded-2xl border border-neutral-200 p-4 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-xs font-bold flex-wrap">
                      <span className="text-[#FE2C55]">{r.reason}</span>
                      <span className="text-neutral-400">·</span>
                      <span className="text-neutral-700">
                        {r.targetType} ({r.targetHandle})
                      </span>
                    </div>
                    {r.targetPreview && (
                      <p className="text-sm text-neutral-800 mt-1 line-clamp-2">
                        {r.targetPreview}
                      </p>
                    )}
                    <p className="text-[11px] text-neutral-500 mt-1">
                      Signalé par {r.reporterHandle}
                      {r.details ? ` · « ${r.details} »` : ''}
                      {r.actionTaken ? ` · Action : ${r.actionTaken}` : ''}
                    </p>
                  </div>
                  <span
                    className={`text-[11px] font-bold shrink-0 ${
                      r.status === 'open' ? 'text-[#FE2C55]' : 'text-emerald-700'
                    }`}
                  >
                    {r.status === 'open' ? 'Ouvert' : r.status === 'dismissed' ? 'Rejeté' : 'Traité'}
                  </span>
                </div>

                {r.status === 'open' && (
                  <div className="flex items-center gap-1.5 flex-wrap pt-1 border-t border-neutral-100">
                    {r.targetType === 'video' && (
                      <>
                        <button
                          type="button"
                          onClick={() => void handleReportAction(r.id, 'resolved', 'hide_video')}
                          className="h-8 px-3 rounded-lg bg-neutral-950 text-white text-[11px] font-semibold cursor-pointer"
                        >
                          Masquer la vidéo
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleReportAction(r.id, 'resolved', 'delete_video')}
                          className="h-8 px-3 rounded-lg bg-red-600 text-white text-[11px] font-semibold cursor-pointer"
                        >
                          Supprimer
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleReportAction(r.id, 'resolved', 'suspend_author')}
                      className="h-8 px-3 rounded-lg bg-amber-100 text-amber-900 text-[11px] font-semibold cursor-pointer"
                    >
                      Suspendre l’auteur
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleReportAction(r.id, 'dismissed')}
                      className="h-8 px-3 rounded-lg bg-neutral-100 text-neutral-700 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3 h-3" />
                      <span>Ignorer</span>
                    </button>
                  </div>
                )}
              </div>
            ))}
            {reports.length === 0 && (
              <div className="bg-white rounded-2xl border border-neutral-200 p-8 text-center text-sm text-neutral-500">
                Aucun signalement en attente.
              </div>
            )}
          </div>
        ) : section === 'rules' && rulesDraft ? (
          <form
            onSubmit={handleSaveRules}
            className="bg-white rounded-2xl border border-neutral-200 p-5 space-y-4"
          >
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-neutral-800 block">
                Règles de la communauté NEXORA
              </label>
              <textarea
                rows={5}
                value={rulesDraft.communityRules}
                onChange={(e) =>
                  setRulesDraft((prev) =>
                    prev ? { ...prev, communityRules: e.target.value } : prev
                  )
                }
                className="w-full p-3 rounded-xl border border-neutral-300 text-sm focus:outline-none focus:ring-2 focus:ring-neutral-950"
              />
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <label className="flex items-center justify-between gap-3 p-3 rounded-xl bg-neutral-50 border border-neutral-200 cursor-pointer">
                <span className="text-xs font-semibold">Autoriser les inscriptions</span>
                <input
                  type="checkbox"
                  checked={rulesDraft.allowRegistrations}
                  onChange={(e) =>
                    setRulesDraft((prev) =>
                      prev ? { ...prev, allowRegistrations: e.target.checked } : prev
                    )
                  }
                  className="w-4 h-4 accent-[#FE2C55]"
                />
              </label>
              <label className="flex items-center justify-between gap-3 p-3 rounded-xl bg-neutral-50 border border-neutral-200 cursor-pointer">
                <span className="text-xs font-semibold">Autoriser les LIVE</span>
                <input
                  type="checkbox"
                  checked={rulesDraft.allowLiveStreaming}
                  onChange={(e) =>
                    setRulesDraft((prev) =>
                      prev ? { ...prev, allowLiveStreaming: e.target.checked } : prev
                    )
                  }
                  className="w-4 h-4 accent-[#FE2C55]"
                />
              </label>
            </div>

            <div className="grid sm:grid-cols-3 gap-3">
              <div>
                <label className="text-[11px] font-semibold text-neutral-600 block mb-1">
                  Part créateur (%)
                </label>
                <input
                  type="number"
                  min={10}
                  max={95}
                  value={rulesDraft.creatorRevenueSharePct}
                  onChange={(e) =>
                    setRulesDraft((prev) =>
                      prev
                        ? { ...prev, creatorRevenueSharePct: Number(e.target.value) }
                        : prev
                    )
                  }
                  className="w-full h-10 px-3 rounded-xl border border-neutral-300 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="text-[11px] font-semibold text-neutral-600 block mb-1">
                  Min. abonnés (monétisation)
                </label>
                <input
                  type="number"
                  min={0}
                  value={rulesDraft.monetizationMinFollowers}
                  onChange={(e) =>
                    setRulesDraft((prev) =>
                      prev
                        ? { ...prev, monetizationMinFollowers: Number(e.target.value) }
                        : prev
                    )
                  }
                  className="w-full h-10 px-3 rounded-xl border border-neutral-300 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="text-[11px] font-semibold text-neutral-600 block mb-1">
                  Min. vues (monétisation)
                </label>
                <input
                  type="number"
                  min={0}
                  value={rulesDraft.monetizationMinViews}
                  onChange={(e) =>
                    setRulesDraft((prev) =>
                      prev
                        ? { ...prev, monetizationMinViews: Number(e.target.value) }
                        : prev
                    )
                  }
                  className="w-full h-10 px-3 rounded-xl border border-neutral-300 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="text-[11px] font-semibold text-neutral-600 block mb-1">
                  Seuil masquage auto (signalements)
                </label>
                <input
                  type="number"
                  min={0}
                  max={50}
                  value={rulesDraft.autoHideReportThreshold}
                  onChange={(e) =>
                    setRulesDraft((prev) =>
                      prev
                        ? { ...prev, autoHideReportThreshold: Number(e.target.value) }
                        : prev
                    )
                  }
                  className="w-full h-10 px-3 rounded-xl border border-neutral-300 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="text-[11px] font-semibold text-neutral-600 block mb-1">
                  Durée max. vidéo (s)
                </label>
                <input
                  type="number"
                  min={15}
                  max={600}
                  value={rulesDraft.maxVideoDurationSec}
                  onChange={(e) =>
                    setRulesDraft((prev) =>
                      prev ? { ...prev, maxVideoDurationSec: Number(e.target.value) } : prev
                    )
                  }
                  className="w-full h-10 px-3 rounded-xl border border-neutral-300 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="text-[11px] font-semibold text-neutral-600 block mb-1">
                  Taille max. fichier (Mo)
                </label>
                <input
                  type="number"
                  min={10}
                  max={200}
                  value={rulesDraft.maxUploadMb}
                  onChange={(e) =>
                    setRulesDraft((prev) =>
                      prev ? { ...prev, maxUploadMb: Number(e.target.value) } : prev
                    )
                  }
                  className="w-full h-10 px-3 rounded-xl border border-neutral-300 text-sm tabular-nums"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={savingRules}
              className="h-11 px-5 rounded-xl bg-neutral-950 hover:bg-neutral-800 disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>{savingRules ? 'Enregistrement...' : 'Enregistrer les règles'}</span>
            </button>
          </form>
        ) : (
          <div className="bg-white rounded-2xl border border-neutral-200 p-8 text-center text-sm text-neutral-500">
            Chargement de l’administration NEXORA...
          </div>
        )}
      </main>
    </div>
  );
}
