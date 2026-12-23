import React from 'react';
import {
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Scissors,
  SlidersHorizontal,
  Volume2,
  VolumeX,
} from 'lucide-react';

export interface ColorGradingState {
  brightness: number; // 70 - 130
  contrast: number; // 70 - 140
  saturation: number; // 0 - 180
  warmth: number; // 0 - 40 (sepia %)
}

export const DEFAULT_GRADING: ColorGradingState = {
  brightness: 100,
  contrast: 100,
  saturation: 100,
  warmth: 0,
};

export function buildGradingCss(g: ColorGradingState): string {
  const parts: string[] = [];
  if (g.brightness !== 100) parts.push(`brightness(${(g.brightness / 100).toFixed(2)})`);
  if (g.contrast !== 100) parts.push(`contrast(${(g.contrast / 100).toFixed(2)})`);
  if (g.saturation !== 100) parts.push(`saturate(${(g.saturation / 100).toFixed(2)})`);
  if (g.warmth > 0) parts.push(`sepia(${(g.warmth / 100).toFixed(2)})`);
  return parts.join(' ');
}

function fmtTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

interface StudioTrimBarProps {
  duration: number;
  currentTime: number;
  trimStart: number;
  trimEnd: number;
  isPlaying: boolean;
  isMuted: boolean;
  fitMode: 'cover' | 'contain';
  onTogglePlay: () => void;
  onToggleMute: () => void;
  onToggleFit: () => void;
  onSeek: (sec: number) => void;
  onChangeTrimStart: (sec: number) => void;
  onChangeTrimEnd: (sec: number) => void;
  onResetTrim: () => void;
}

export function StudioTrimBar({
  duration,
  currentTime,
  trimStart,
  trimEnd,
  isPlaying,
  isMuted,
  fitMode,
  onTogglePlay,
  onToggleMute,
  onToggleFit,
  onSeek,
  onChangeTrimStart,
  onChangeTrimEnd,
  onResetTrim,
}: StudioTrimBarProps) {
  const safeDur = Math.max(1, duration);
  const startPct = Math.min(100, (trimStart / safeDur) * 100);
  const endPct = Math.min(100, (trimEnd / safeDur) * 100);
  const curPct = Math.min(100, (currentTime / safeDur) * 100);
  const trimmedLen = Math.max(1, trimEnd - trimStart);

  return (
    <div className="bg-black/85 backdrop-blur-md border border-white/15 rounded-2xl p-3 space-y-2.5 text-white">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={isPlaying ? 'Mettre en pause' : 'Lire'}
            className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
          >
            {isPlaying ? <Pause className="w-4 h-4 fill-white" /> : <Play className="w-4 h-4 fill-white ml-0.5" />}
          </button>
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={isMuted ? 'Activer le son' : 'Couper le son'}
            className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
          >
            {isMuted ? <VolumeX className="w-4 h-4 text-white/75" /> : <Volume2 className="w-4 h-4 text-[#25F4EE]" />}
          </button>
          <button
            type="button"
            onClick={onToggleFit}
            aria-label={fitMode === 'cover' ? 'Adapter la vidéo entière' : 'Remplir le cadre 9:16'}
            title={fitMode === 'cover' ? 'Ajuster (Complet)' : 'Remplir 9:16'}
            className="h-8 px-2.5 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
          >
            {fitMode === 'cover' ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            <span>{fitMode === 'cover' ? 'Remplir' : 'Complet'}</span>
          </button>
        </div>

        <div className="flex items-center gap-2 text-[11px] tabular-nums text-white/85">
          <span>
            {fmtTime(currentTime)} / {fmtTime(trimmedLen)}
          </span>
          {(trimStart > 0.2 || trimEnd < safeDur - 0.2) && (
            <button
              type="button"
              onClick={onResetTrim}
              aria-label="Réinitialiser la coupe"
              className="w-7 h-7 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Interactive Timeline with active Trim Window */}
      <div className="space-y-1.5">
        <div
          className="relative h-7 rounded-lg bg-white/10 overflow-hidden cursor-pointer flex items-center"
          onClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
            onSeek(ratio * safeDur);
          }}
        >
          {/* Dimmed outside regions */}
          <div
            className="absolute inset-y-0 left-0 bg-black/60 pointer-events-none"
            style={{ width: `${startPct}%` }}
          />
          <div
            className="absolute inset-y-0 right-0 bg-black/60 pointer-events-none"
            style={{ width: `${Math.max(0, 100 - endPct)}%` }}
          />
          {/* Active trimmed clip bar */}
          <div
            className="absolute inset-y-0 border-y-2 border-[#FE2C55] bg-[#FE2C55]/20 pointer-events-none"
            style={{ left: `${startPct}%`, width: `${Math.max(2, endPct - startPct)}%` }}
          />
          {/* Playhead */}
          <div
            className="absolute inset-y-0 w-0.5 bg-white shadow pointer-events-none"
            style={{ left: `${curPct}%` }}
          />
          <div className="relative z-10 w-full px-2 flex items-center justify-between text-[10px] font-semibold text-white/70 tabular-nums pointer-events-none">
            <span className="inline-flex items-center gap-1">
              <Scissors className="w-3 h-3 text-[#FE2C55]" />
              {fmtTime(trimStart)}
            </span>
            <span>{fmtTime(trimEnd)}</span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 text-[10px] text-white/65">
          <label className="flex items-center gap-2">
            <span className="shrink-0">Début</span>
            <input
              type="range"
              min={0}
              max={Math.max(0, trimEnd - 1)}
              step={0.5}
              value={trimStart}
              onChange={(e) => onChangeTrimStart(Number(e.target.value))}
              className="flex-1 accent-[#FE2C55] cursor-pointer"
            />
          </label>
          <label className="flex items-center gap-2">
            <span className="shrink-0">Fin</span>
            <input
              type="range"
              min={Math.min(safeDur, trimStart + 1)}
              max={safeDur}
              step={0.5}
              value={trimEnd}
              onChange={(e) => onChangeTrimEnd(Number(e.target.value))}
              className="flex-1 accent-[#FE2C55] cursor-pointer"
            />
          </label>
        </div>
      </div>
    </div>
  );
}

interface StudioGradingTrayProps {
  grading: ColorGradingState;
  onChange: (next: ColorGradingState) => void;
  onReset: () => void;
}

export function StudioGradingTray({
  grading,
  onChange,
  onReset,
}: StudioGradingTrayProps) {
  const sliders: Array<{
    key: keyof ColorGradingState;
    label: string;
    min: number;
    max: number;
    unit: string;
  }> = [
    { key: 'brightness', label: 'Luminosité', min: 70, max: 130, unit: '%' },
    { key: 'contrast', label: 'Contraste', min: 70, max: 140, unit: '%' },
    { key: 'saturation', label: 'Saturation', min: 0, max: 180, unit: '%' },
    { key: 'warmth', label: 'Chaleur', min: 0, max: 40, unit: '%' },
  ];

  return (
    <div className="bg-black/90 backdrop-blur-md border border-white/15 rounded-2xl p-3 space-y-2.5 text-white">
      <div className="flex items-center justify-between">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-white">
          <SlidersHorizontal className="w-3.5 h-3.5 text-[#25F4EE]" />
          <span>Étalonnage couleur</span>
        </span>
        <button
          type="button"
          onClick={onReset}
          className="text-[11px] font-medium text-white/70 hover:text-white inline-flex items-center gap-1 cursor-pointer"
        >
          <RotateCcw className="w-3 h-3" />
          <span>Réinitialiser</span>
        </button>
      </div>

      <div className="grid grid-cols-2 gap-x-4 gap-y-2">
        {sliders.map((sl) => (
          <label key={sl.key} className="space-y-1">
            <div className="flex items-center justify-between text-[10px]">
              <span className="text-white/75">{sl.label}</span>
              <span className="tabular-nums font-semibold text-white">
                {grading[sl.key]}
                {sl.unit}
              </span>
            </div>
            <input
              type="range"
              min={sl.min}
              max={sl.max}
              value={grading[sl.key]}
              onChange={(e) =>
                onChange({ ...grading, [sl.key]: Number(e.target.value) })
              }
              className="w-full accent-[#25F4EE] cursor-pointer"
            />
          </label>
        ))}
      </div>
    </div>
  );
}
