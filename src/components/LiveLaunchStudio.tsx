import React, { useEffect, useState } from 'react';
import {
  Camera,
  Gamepad2,
  HelpCircle,
  Mic,
  Radio,
  RefreshCw,
  Sparkles,
  Target,
  Users,
  Wand2,
} from 'lucide-react';
import type { LiveLaunchConfig, LiveMode } from '../types/nexora';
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
}

const MODE_ICON_MAP = {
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
}: LiveLaunchStudioProps) {
  const [micLevel, setMicLevel] = useState(0);
  const [showGoalSetup, setShowGoalSetup] = useState(false);

  // Real microphone level meter via Web Audio API when a stream with audio is active
  useEffect(() => {
    if (!activeStream || activeStream.getAudioTracks().length === 0) {
      setMicLevel(0);
      return;
    }
    let ctx: AudioContext | null = null;
    let rafId = 0;
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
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

  return (
    <div className="space-y-2.5">
      {/* Compact Broadcast Quick Controls */}
      <div className="flex items-center justify-between gap-2 px-0.5">
        <div className="flex items-center gap-1.5">
          {liveMode !== 'audio' && (
            <>
              <button
                type="button"
                onClick={onFlipCamera}
                className="h-8 px-3 rounded-full bg-black/45 hover:bg-black/60 backdrop-blur-md border border-white/12 text-[11.5px] font-medium text-white inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer active:scale-95 transition-transform"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Caméra</span>
              </button>
              <button
                type="button"
                onClick={onToggleBeauty}
                className={`h-8 px-3 rounded-full backdrop-blur-md border text-[11.5px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer active:scale-95 transition-transform ${
                  beautyEnabled
                    ? 'bg-[#FE2C55]/25 border-[#FE2C55]/60 text-white'
                    : 'bg-black/45 hover:bg-black/60 border-white/12 text-white'
                }`}
              >
                <Wand2 className={`w-3.5 h-3.5 ${beautyEnabled ? 'text-[#FE2C55]' : ''}`} />
                <span>Lumière</span>
              </button>
              <button
                type="button"
                onClick={onToggleEffects}
                className="h-8 px-3 rounded-full bg-black/45 hover:bg-black/60 backdrop-blur-md border border-white/12 text-[11.5px] font-medium text-white inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer active:scale-95 transition-transform"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Effets</span>
              </button>
            </>
          )}
        </div>

        {/* Quality Switch & Real Mic Level */}
        <div className="flex items-center gap-2 shrink-0">
          <div
            className="h-8 px-2.5 rounded-full bg-black/45 backdrop-blur-md border border-white/12 flex items-center gap-1.5"
            title="Niveau du micro"
          >
            <Mic className="w-3 h-3 text-[#25F4EE]" />
            <div className="w-7 h-1 rounded-full bg-white/20 overflow-hidden">
              <div
                className="h-full bg-[#25F4EE] transition-all duration-75"
                style={{ width: `${micLevel}%` }}
              />
            </div>
          </div>
          {liveMode !== 'audio' && (
            <button
              type="button"
              onClick={() => onChangeQuality(quality === '1080p' ? '720p' : '1080p')}
              className="h-8 px-2.5 rounded-full bg-black/45 hover:bg-black/60 backdrop-blur-md border border-white/12 text-[10.5px] font-bold text-white tabular-nums cursor-pointer"
            >
              {quality === '1080p' ? '1080p' : '720p'}
            </button>
          )}
        </div>
      </div>

      {/* Main Broadcast Deck */}
      <div className="rounded-3xl bg-black/65 backdrop-blur-xl border border-white/12 p-4 space-y-3 shadow-2xl">
        {/* Format Selector */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {LIVE_MODES.map((m) => {
            const Icon = MODE_ICON_MAP[m.id];
            const isSel = liveMode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => onChangeLiveMode(m.id)}
                className={`h-8 px-3 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap border transition-colors cursor-pointer ${
                  isSel
                    ? m.id === 'gaming'
                      ? 'bg-[#20D5EC] border-[#20D5EC] text-black'
                      : 'bg-white border-white text-black'
                    : 'bg-white/[0.06] border-transparent text-white/80 hover:bg-white/[0.12]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{m.shortLabel}</span>
              </button>
            );
          })}
        </div>

        {/* Title Row */}
        <div className="flex items-center gap-3 pb-3 border-b border-white/10">
          <div className="w-10 h-10 rounded-full bg-neutral-800 shrink-0 flex items-center justify-center overflow-hidden ring-2 ring-[#FE2C55]/80">
            {currentUserAvatar ? (
              <img
                src={currentUserAvatar}
                alt=""
                className="w-full h-full object-cover object-center"
              />
            ) : (
              <Radio className="w-4 h-4 text-[#FE2C55]" />
            )}
          </div>
          <div className="flex-1 min-w-0">
            <input
              type="text"
              value={liveTitle}
              maxLength={120}
              onChange={(e) => onChangeTitle(e.target.value)}
              placeholder={
                liveMode === 'gaming'
                  ? 'Titre du stream (ex : Ranked FC 25)...'
                  : 'Ajoute un titre à ton LIVE...'
              }
              className="w-full bg-transparent text-sm font-semibold text-white placeholder:text-white/50 focus:outline-none"
            />
            <p className="text-[11px] text-white/55 truncate mt-0.5">
              {modeDef.description}
            </p>
          </div>
        </div>

        {/* Gaming Category Selector (only in Jeux LIVE mode) */}
        {liveMode === 'gaming' && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] text-white/60">
              <span className="font-semibold text-[#25F4EE]">Catégorie de jeu</span>
              <span>Partage d’écran inclus</span>
            </div>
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
                        ? 'bg-[#20D5EC]/20 border-[#20D5EC] text-[#25F4EE]'
                        : 'bg-white/[0.06] border-transparent text-white/75 hover:bg-white/[0.12]'
                    }`}
                  >
                    {cat.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Community Goal Toggle & Presets */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setShowGoalSetup((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-white/85 hover:text-white cursor-pointer"
            >
              <Target className={`w-3.5 h-3.5 ${goalUsd > 0 ? 'text-[#25F4EE]' : 'text-white/55'}`} />
              <span>
                {goalUsd > 0 ? `Objectif : $${goalUsd}` : 'Ajouter un objectif'}
              </span>
            </button>
            <span className="text-[11px] text-white/50 tabular-nums whitespace-nowrap">
              50 % créateur
            </span>
          </div>

          {showGoalSetup && (
            <div className="space-y-2 pt-1">
              <div className="flex items-center gap-1.5 flex-wrap">
                {LIVE_GOAL_PRESETS.map((val) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => onChangeGoalUsd(val)}
                    className={`h-7 px-3 rounded-full text-[11px] font-semibold border tabular-nums cursor-pointer ${
                      goalUsd === val
                        ? 'bg-[#FE2C55] border-[#FE2C55] text-white'
                        : 'bg-white/[0.06] border-white/10 text-white/75'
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
                  placeholder="Nom de l’objectif (ex : Nouveau micro)..."
                  className="w-full h-9 px-3.5 rounded-full bg-white/[0.08] border border-white/12 text-xs text-white placeholder:text-white/45 focus:outline-none focus:border-[#25F4EE]"
                />
              )}
            </div>
          )}
        </div>

        {/* Primary Launch CTA */}
        <button
          type="button"
          onClick={handleSubmit}
          className={`w-full h-12 rounded-full text-sm font-bold inline-flex items-center justify-center gap-2 transition-transform active:scale-[0.98] cursor-pointer shadow-lg ${
            liveMode === 'gaming'
              ? 'bg-[#20D5EC] hover:bg-[#19c0d5] text-black'
              : 'bg-[#FE2C55] hover:bg-[#e52349] text-white'
          }`}
        >
          {liveMode === 'gaming' ? (
            <Gamepad2 className="w-4 h-4" />
          ) : liveMode === 'audio' ? (
            <Mic className="w-4 h-4" />
          ) : (
            <Radio className="w-4 h-4" />
          )}
          <span>
            {liveMode === 'gaming'
              ? 'Lancer le LIVE Jeux'
              : liveMode === 'audio'
                ? 'Ouvrir le salon audio'
                : 'Passer en LIVE'}
          </span>
        </button>
      </div>
    </div>
  );
}
