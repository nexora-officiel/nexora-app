import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  CornerUpRight,
  Flame,
  Gamepad2,
  Heart,
  HelpCircle,
  MessageSquareText,
  Mic,
  PaintRoller,
  RefreshCw,
  Settings,
  Sparkles,
  Target,
  TrendingUp,
  Users,
  Wand2,
  X,
} from 'lucide-react';
import type { LiveLaunchConfig, LiveMode } from '../types/nexora';
import { TTLiveTvIcon } from './TikTokIcons';
import {
  GAME_CATEGORIES,
  LIVE_GOAL_PRESETS,
  LIVE_MODES,
  getLiveModeDef,
} from '../data/livePresets';

interface LiveLaunchStudioProps {
  currentUserAvatar?: string;
  liveTitle: string;
  onChangeTitle: (value: string) => void;
  liveMode: LiveMode;
  onChangeLiveMode: (mode: LiveMode) => void;
  gameCategory: string;
  onChangeGameCategory: (category: string) => void;
  goalUsd: number;
  onChangeGoalUsd: (usd: number) => void;
  goalLabel: string;
  onChangeGoalLabel: (label: string) => void;
  quality: '720p' | '1080p';
  onChangeQuality: (q: '720p' | '1080p') => void;
  beautyEnabled: boolean;
  onToggleBeauty: () => void;
  onFlipCamera: () => void;
  onToggleEffects: () => void;
  activeStream: MediaStream | null;
  onLaunch: (config: LiveLaunchConfig) => void;
  externalGoalTrigger?: number;
}

const SOURCE_CAROUSEL_ORDER: { id: LiveMode; label: string }[] = [
  { id: 'audio', label: 'Chat vocal' },
  { id: 'cam', label: "Appareil photo de l'appareil" },
  { id: 'gaming', label: 'Jeu mobile' },
  { id: 'colive', label: 'Co-LIVE' },
  { id: 'qa', label: 'Q&R' },
];

const SOURCE_ICON_MAP = {
  cam: Camera,
  gaming: Gamepad2,
  colive: Users,
  qa: HelpCircle,
  audio: Mic,
} as const;

export function LiveLaunchStudio({
  currentUserAvatar,
  liveTitle,
  onChangeTitle,
  liveMode,
  onChangeLiveMode,
  gameCategory,
  onChangeGameCategory,
  goalUsd,
  onChangeGoalUsd,
  goalLabel,
  onChangeGoalLabel,
  quality,
  onChangeQuality,
  beautyEnabled,
  onToggleBeauty,
  onFlipCamera,
  onToggleEffects,
  activeStream,
  onLaunch,
  externalGoalTrigger = 0,
}: LiveLaunchStudioProps) {
  const [micLevel, setMicLevel] = useState(0);
  const [toolsExpanded, setToolsExpanded] = useState(true);
  const [showGoalSetup, setShowGoalSetup] = useState(false);
  const [showSettingsSheet, setShowSettingsSheet] = useState(false);
  const [showServiceSheet, setShowServiceSheet] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);
  const [decorActive, setDecorActive] = useState(false);
  const titleInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (externalGoalTrigger > 0) {
      setShowGoalSetup(true);
      setShowSettingsSheet(false);
      setShowServiceSheet(false);
    }
  }, [externalGoalTrigger]);

  // Real microphone level meter via Web Audio API when a stream with audio is active
  useEffect(() => {
    if (!activeStream || activeStream.getAudioTracks().length === 0) {
      setMicLevel(0);
      return;
    }
    let ctx: AudioContext | null = null;
    let rafId = 0;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      ctx = new AudioCtx();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      const source = ctx.createMediaStreamSource(activeStream);
      source.connect(analyser);
      const buffer = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        analyser.getByteFrequencyData(buffer);
        let sum = 0;
        for (let i = 0; i < buffer.length; i++) sum += buffer[i];
        const avg = sum / buffer.length;
        setMicLevel(Math.min(100, Math.round((avg / 110) * 100)));
        rafId = window.requestAnimationFrame(tick);
      };
      rafId = window.requestAnimationFrame(tick);
    } catch {
      setMicLevel(0);
    }
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      if (ctx) ctx.close().catch(() => {});
    };
  }, [activeStream]);

  const modeDef = getLiveModeDef(liveMode);

  const handleSubmit = () => {
    const cleanTitle = liveTitle.trim() || modeDef.defaultTitle;
    onLaunch({
      title: cleanTitle,
      liveMode,
      gameCategory: liveMode === 'gaming' ? gameCategory : undefined,
      goalUsd: goalUsd > 0 ? goalUsd : undefined,
      goalLabel: goalUsd > 0 ? goalLabel.trim() || 'Objectif de la communauté' : undefined,
      quality,
    });
  };

  const handleSharePreLive = async () => {
    const url = window.location.origin;
    const text = liveTitle.trim()
      ? `Rejoins mon LIVE NEXORA : « ${liveTitle.trim()} »`
      : 'Rejoins mon LIVE en direct sur NEXORA !';
    try {
      if (navigator.share) {
        await navigator.share({ title: 'NEXORA LIVE', text, url });
        return;
      }
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(`${text} ${url}`);
      }
      setShareCopied(true);
      window.setTimeout(() => setShareCopied(false), 2000);
    } catch {
      // User dismissed native share dialog
    }
  };

  const toggleSettings = () => {
    setShowSettingsSheet((v) => !v);
    setShowGoalSetup(false);
    setShowServiceSheet(false);
  };

  const toggleGoal = () => {
    setShowGoalSetup((v) => !v);
    setShowSettingsSheet(false);
    setShowServiceSheet(false);
  };

  const toggleService = () => {
    setShowServiceSheet((v) => !v);
    setShowSettingsSheet(false);
    setShowGoalSetup(false);
  };

  const handleDecorToggle = () => {
    setDecorActive((v) => !v);
    onToggleBeauty();
  };

  const handleInteractTap = () => {
    onChangeLiveMode(liveMode === 'qa' ? 'colive' : 'qa');
  };

  const handlePromoteTap = () => {
    setShowGoalSetup(true);
    setShowSettingsSheet(false);
    setShowServiceSheet(false);
    window.setTimeout(() => titleInputRef.current?.focus(), 60);
  };

  // Validate ordered modes against LIVE_MODES so we stay strictly aligned with real presets
  const orderedSources = SOURCE_CAROUSEL_ORDER.filter((s) =>
    LIVE_MODES.some((m) => m.id === s.id)
  );

  return (
    <div className="space-y-2.5 select-none">
      {/* Subtle ambient tint when "Décor LIVE" is toggled */}
      {decorActive && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-0 bg-gradient-to-b from-[#20D5EC]/10 via-transparent to-[#FE2C55]/15"
        />
      )}

      {/* Compact inline settings popover (quality + real mic level) */}
      {showSettingsSheet && (
        <div className="rounded-2xl bg-black/75 backdrop-blur-xl border border-white/15 p-3.5 space-y-3 text-white shadow-2xl">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold">Paramètres du LIVE</span>
            <button
              type="button"
              onClick={() => setShowSettingsSheet(false)}
              aria-label="Fermer les paramètres"
              className="w-6 h-6 rounded-full bg-white/10 flex items-center justify-center cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="flex items-center justify-between gap-3">
            <span className="text-[11.5px] text-white/80">Qualité de diffusion</span>
            <div className="flex items-center gap-1.5">
              {(['720p', '1080p'] as const).map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => onChangeQuality(q)}
                  className={`h-7 px-3 rounded-full text-[11px] font-bold tabular-nums cursor-pointer ${
                    quality === q
                      ? 'bg-[#FE2C55] text-white'
                      : 'bg-white/10 text-white/75'
                  }`}
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
          <div className="flex items-center justify-between gap-3">
            <span className="text-[11.5px] text-white/80 inline-flex items-center gap-1.5">
              <Mic className="w-3.5 h-3.5 text-[#25F4EE]" />
              Niveau du micro
            </span>
            <div className="w-28 h-1.5 rounded-full bg-white/20 overflow-hidden">
              <div
                className="h-full bg-[#25F4EE] transition-all duration-75"
                style={{ width: `${micLevel}%` }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Compact inline Service+ / Revenus popover */}
      {showServiceSheet && (
        <div className="rounded-2xl bg-black/75 backdrop-blur-xl border border-white/15 p-3.5 space-y-2 text-white shadow-2xl">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold inline-flex items-center gap-1.5">
              <TrendingUp className="w-3.5 h-3.5 text-[#25F4EE]" />
              Service+ NEXORA
            </span>
            <button
              type="button"
              onClick={() => setShowServiceSheet(false)}
              aria-label="Fermer Service+"
              className="w-6 h-6 rounded-full bg-white/10 flex items-center justify-center cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <p className="text-[11.5px] text-white/80 leading-relaxed">
            Reçois des cadeaux pendant ton direct : <span className="font-bold text-[#25F4EE]">50 %</span> sont crédités directement dans ton solde créateur.
          </p>
          <p className="text-[11px] text-white/60">
            Qualité actuelle : <span className="font-semibold text-white">{quality}</span> · Adaptation automatique active.
          </p>
        </div>
      )}

      {/* Collapse / Expand Chevron directly above the 2x5 toolbar */}
      <div className="flex justify-center">
        <button
          type="button"
          onClick={() => setToolsExpanded((v) => !v)}
          aria-label={toolsExpanded ? 'Masquer les outils LIVE' : 'Afficher les outils LIVE'}
          className="w-9 h-5 flex items-center justify-center text-white/85 drop-shadow-[0_1px_4px_rgba(0,0,0,0.75)] cursor-pointer active:scale-90 transition-transform"
        >
          {toolsExpanded ? (
            <ChevronDown className="w-5 h-5" strokeWidth={2.2} />
          ) : (
            <ChevronUp className="w-5 h-5" strokeWidth={2.2} />
          )}
        </button>
      </div>

      {/* Transparent 2x5 LIVE Toolbar Grid (matching screenshot 1) */}
      {toolsExpanded && (
        <div className="grid grid-cols-5 gap-y-3.5 gap-x-1 px-1 pb-1">
          {/* Row 1 */}
          <button
            type="button"
            onClick={onFlipCamera}
            className="flex flex-col items-center gap-1 text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.8)] cursor-pointer active:scale-90 transition-transform"
          >
            <RefreshCw className="w-[26px] h-[26px]" strokeWidth={1.8} />
            <span className="text-[11px] font-medium leading-tight whitespace-nowrap">Retourner</span>
          </button>

          <button
            type="button"
            onClick={onToggleBeauty}
            className={`flex flex-col items-center gap-1 drop-shadow-[0_1px_4px_rgba(0,0,0,0.8)] cursor-pointer active:scale-90 transition-transform ${
              beautyEnabled ? 'text-[#25F4EE]' : 'text-white'
            }`}
          >
            <Wand2 className="w-[26px] h-[26px]" strokeWidth={1.8} />
            <span className="text-[11px] font-medium leading-tight whitespace-nowrap">Embellir</span>
          </button>

          <button
            type="button"
            onClick={onToggleEffects}
            className="flex flex-col items-center gap-1 text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.8)] cursor-pointer active:scale-90 transition-transform"
          >
            <Sparkles className="w-[26px] h-[26px]" strokeWidth={1.8} />
            <span className="text-[11px] font-medium leading-tight whitespace-nowrap">Effets</span>
          </button>

          <button
            type="button"
            onClick={toggleSettings}
            className={`flex flex-col items-center gap-1 drop-shadow-[0_1px_4px_rgba(0,0,0,0.8)] cursor-pointer active:scale-90 transition-transform ${
              showSettingsSheet ? 'text-[#25F4EE]' : 'text-white'
            }`}
          >
            <span className="relative">
              <Settings className="w-[26px] h-[26px]" strokeWidth={1.8} />
              <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-[#FE2C55]" />
            </span>
            <span className="text-[11px] font-medium leading-tight whitespace-nowrap">Paramètres</span>
          </button>

          <button
            type="button"
            onClick={toggleService}
            className={`flex flex-col items-center gap-1 drop-shadow-[0_1px_4px_rgba(0,0,0,0.8)] cursor-pointer active:scale-90 transition-transform ${
              showServiceSheet ? 'text-[#25F4EE]' : 'text-white'
            }`}
          >
            <TrendingUp className="w-[26px] h-[26px]" strokeWidth={1.8} />
            <span className="text-[11px] font-medium leading-tight whitespace-nowrap">Service+</span>
          </button>

          {/* Row 2 */}
          <button
            type="button"
            onClick={handleDecorToggle}
            className={`flex flex-col items-center gap-1 drop-shadow-[0_1px_4px_rgba(0,0,0,0.8)] cursor-pointer active:scale-90 transition-transform ${
              decorActive ? 'text-[#25F4EE]' : 'text-white'
            }`}
          >
            <PaintRoller className="w-[26px] h-[26px]" strokeWidth={1.8} />
            <span className="text-[11px] font-medium leading-tight whitespace-nowrap">Décor LIVE</span>
          </button>

          <button
            type="button"
            onClick={toggleGoal}
            className={`flex flex-col items-center gap-1 drop-shadow-[0_1px_4px_rgba(0,0,0,0.8)] cursor-pointer active:scale-90 transition-transform ${
              goalUsd > 0 || showGoalSetup ? 'text-[#FE2C55]' : 'text-white'
            }`}
          >
            <Heart className={`w-[26px] h-[26px] ${goalUsd > 0 ? 'fill-[#FE2C55]' : ''}`} strokeWidth={1.8} />
            <span className="text-[11px] font-medium leading-tight whitespace-nowrap">Fan Club</span>
          </button>

          <button
            type="button"
            onClick={handleInteractTap}
            className={`flex flex-col items-center gap-1 drop-shadow-[0_1px_4px_rgba(0,0,0,0.8)] cursor-pointer active:scale-90 transition-transform ${
              liveMode === 'qa' || liveMode === 'colive' ? 'text-[#25F4EE]' : 'text-white'
            }`}
          >
            <MessageSquareText className="w-[26px] h-[26px]" strokeWidth={1.8} />
            <span className="text-[11px] font-medium leading-tight whitespace-nowrap">Interagir</span>
          </button>

          <button
            type="button"
            onClick={() => void handleSharePreLive()}
            className="flex flex-col items-center gap-1 text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.8)] cursor-pointer active:scale-90 transition-transform"
          >
            {shareCopied ? (
              <Check className="w-[26px] h-[26px] text-[#25F4EE]" strokeWidth={2.2} />
            ) : (
              <CornerUpRight className="w-[26px] h-[26px]" strokeWidth={1.8} />
            )}
            <span className="text-[11px] font-medium leading-tight whitespace-nowrap">
              {shareCopied ? 'Copié' : 'Partager'}
            </span>
          </button>

          <button
            type="button"
            onClick={handlePromoteTap}
            className="flex flex-col items-center gap-1 text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.8)] cursor-pointer active:scale-90 transition-transform"
          >
            <span className="relative">
              <Flame className="w-[26px] h-[26px]" strokeWidth={1.8} />
              <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-[#FE2C55]" />
            </span>
            <span className="text-[11px] font-medium leading-tight whitespace-nowrap">Promouvoir</span>
          </button>
        </div>
      )}

      {/* Floating Dark Translucent Title & Launch Card (matching screenshot 1) */}
      <div className="rounded-[22px] bg-black/40 backdrop-blur-md border border-white/10 p-3.5 space-y-3 shadow-2xl">
        {/* Avatar thumbnail + Title input + Objectif target button */}
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-[#20D5EC] to-[#FE2C55] shrink-0 flex items-center justify-center overflow-hidden border border-white/20">
            {currentUserAvatar ? (
              <img
                src={currentUserAvatar}
                alt=""
                className="w-full h-full object-cover object-center"
              />
            ) : (
              <TTLiveTvIcon className="w-5 h-5 text-white" />
            )}
          </div>
          <input
            ref={titleInputRef}
            type="text"
            value={liveTitle}
            maxLength={120}
            onChange={(e) => onChangeTitle(e.target.value)}
            placeholder="Ajouter un titre"
            className="flex-1 min-w-0 bg-transparent text-[15px] font-medium text-white placeholder:text-white/70 focus:outline-none"
          />
          <button
            type="button"
            onClick={toggleGoal}
            className={`shrink-0 inline-flex items-center gap-1 text-[12px] font-semibold cursor-pointer active:scale-95 transition-transform whitespace-nowrap ${
              goalUsd > 0 ? 'text-[#25F4EE]' : 'text-white/90 hover:text-white'
            }`}
          >
            <Target className="w-4 h-4 shrink-0" strokeWidth={2} />
            <span>{goalUsd > 0 ? `$${goalUsd}` : 'Objectif de ...'}</span>
          </button>
        </div>

        {/* Gaming Category Selector (only in Jeu mobile mode) */}
        {liveMode === 'gaming' && (
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {GAME_CATEGORIES.map((cat) => {
              const isSel = gameCategory === cat.label;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => onChangeGameCategory(cat.label)}
                  className={`h-7 px-3 rounded-full text-[11px] font-semibold shrink-0 whitespace-nowrap border transition-colors cursor-pointer ${
                    isSel
                      ? 'bg-[#20D5EC]/25 border-[#20D5EC] text-[#25F4EE]'
                      : 'bg-white/[0.08] border-transparent text-white/80 hover:bg-white/[0.14]'
                  }`}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>
        )}

        {/* Community Goal Presets */}
        {showGoalSetup && (
          <div className="space-y-2 pt-1 border-t border-white/10">
            <div className="flex items-center gap-1.5 flex-wrap pt-1.5">
              {LIVE_GOAL_PRESETS.map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => onChangeGoalUsd(val)}
                  className={`h-7 px-3 rounded-full text-[11px] font-semibold border tabular-nums cursor-pointer ${
                    goalUsd === val
                      ? 'bg-[#FE2C55] border-[#FE2C55] text-white'
                      : 'bg-white/[0.08] border-white/10 text-white/85'
                  }`}
                >
                  {val === 0 ? 'Aucun' : `$${val}`}
                </button>
              ))}
            </div>
            {goalUsd > 0 && (
              <input
                type="text"
                value={goalLabel}
                maxLength={60}
                onChange={(e) => onChangeGoalLabel(e.target.value)}
                placeholder="Nom de l'objectif (ex : Nouveau micro)..."
                className="w-full h-9 px-3.5 rounded-full bg-white/[0.1] border border-white/15 text-xs text-white placeholder:text-white/55 focus:outline-none focus:border-[#25F4EE]"
              />
            )}
          </div>
        )}

        {/* Vibrant #FE2C55 Full-Width Rounded CTA */}
        <button
          type="button"
          onClick={handleSubmit}
          className="w-full h-[46px] rounded-full bg-[#FE2C55] hover:bg-[#e52349] text-white text-[15px] font-bold inline-flex items-center justify-center gap-2 transition-transform active:scale-[0.98] cursor-pointer shadow-lg"
        >
          <span>Démarrer le LIVE</span>
        </button>
      </div>

      {/* Horizontal Source Selector Row (Chat vocal · Appareil photo de l'appareil · Jeu mobile · Co-LIVE · Q&R) */}
      <div className="flex items-center gap-4 overflow-x-auto no-scrollbar px-2 pt-0.5 justify-start sm:justify-center">
        {orderedSources.map((src) => {
          const isSel = liveMode === src.id;
          const Icon = SOURCE_ICON_MAP[src.id];
          return (
            <button
              key={src.id}
              type="button"
              onClick={() => onChangeLiveMode(src.id)}
              className={`inline-flex items-center gap-1.5 text-[13px] whitespace-nowrap shrink-0 cursor-pointer transition-colors drop-shadow-[0_1px_4px_rgba(0,0,0,0.85)] ${
                isSel
                  ? 'text-white font-bold'
                  : 'text-white/60 hover:text-white/85 font-medium'
              }`}
            >
              {isSel && <Icon className="w-3.5 h-3.5 shrink-0" strokeWidth={2.2} />}
              <span>{src.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
