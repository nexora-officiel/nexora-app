import React, { useState } from 'react';
import { Check, RotateCcw, Sparkles, X } from 'lucide-react';
import {
  buildScaledFilterCss,
  FILTER_CATEGORIES,
  STUDIO_FILTERS,
  STUDIO_TEMPLATES,
  type FilterCategory,
  type StudioTemplatePreset,
} from '../data/videoStudioPresets';

interface StudioTemplatesGalleryProps {
  selectedTemplateId: string | null;
  previewImageUrl?: string;
  previewVideoUrl?: string;
  onSelectTemplate: (tpl: StudioTemplatePreset) => void;
  onReset?: () => void;
  onClose?: () => void;
}

export function StudioTemplatesGallery({
  selectedTemplateId,
  previewImageUrl,
  previewVideoUrl,
  onSelectTemplate,
  onReset,
  onClose,
}: StudioTemplatesGalleryProps) {
  return (
    <div className="rounded-2xl bg-neutral-950/94 backdrop-blur-xl border border-white/12 p-3 space-y-2.5 shadow-2xl">
      <div className="flex items-center justify-between gap-2 px-0.5">
        <div className="flex items-center gap-1.5 min-w-0">
          <Sparkles className="w-3.5 h-3.5 text-[#25F4EE] shrink-0" />
          <span className="text-xs font-bold text-white truncate">
            Modèles de vidéos
          </span>
          <span className="text-[10px] text-neutral-400 shrink-0">
            · {STUDIO_TEMPLATES.length} looks
          </span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {selectedTemplateId && onReset && (
            <button
              type="button"
              onClick={onReset}
              className="h-6 px-2 rounded-md bg-white/10 hover:bg-white/15 text-[10px] font-semibold text-neutral-200 inline-flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Brut</span>
            </button>
          )}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Fermer les modèles"
              className="w-6 h-6 rounded-md bg-white/10 hover:bg-white/20 flex items-center justify-center text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      <div className="flex items-stretch gap-2 overflow-x-auto no-scrollbar pb-0.5">
        {STUDIO_TEMPLATES.map((tpl) => {
          const isSel = selectedTemplateId === tpl.id;
          const filterPreset = STUDIO_FILTERS.find((f) => f.id === tpl.filterId);
          const filterCss = buildScaledFilterCss(filterPreset, tpl.filterIntensity);

          return (
            <button
              key={tpl.id}
              type="button"
              onClick={() => onSelectTemplate(tpl)}
              className={`group relative w-[108px] shrink-0 rounded-xl overflow-hidden text-left border transition-all active:scale-[0.98] cursor-pointer ${
                isSel
                  ? 'border-[#25F4EE] ring-1 ring-[#25F4EE]/50'
                  : 'border-white/12 hover:border-white/30'
              }`}
            >
              <div
                className="relative h-[126px] w-full overflow-hidden"
                style={{ background: tpl.swatch }}
              >
                {previewImageUrl ? (
                  <img
                    src={previewImageUrl}
                    alt={tpl.label}
                    style={{ filter: filterCss }}
                    className="w-full h-full object-cover"
                  />
                ) : previewVideoUrl ? (
                  <video
                    src={previewVideoUrl}
                    muted
                    playsInline
                    style={{ filter: filterCss }}
                    className="w-full h-full object-cover"
                  />
                ) : null}

                <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-black/30" />

                <div className="absolute top-1.5 left-1.5 right-1.5 flex items-center justify-between gap-1">
                  <span
                    className="px-1.5 py-0.5 rounded bg-black/65 backdrop-blur-xs text-[9px] font-bold uppercase tracking-wider"
                    style={{ color: tpl.accentColor }}
                  >
                    {tpl.badge}
                  </span>
                  {isSel && (
                    <span className="w-4 h-4 rounded-full bg-[#25F4EE] text-black flex items-center justify-center">
                      <Check className="w-2.5 h-2.5" strokeWidth={3} />
                    </span>
                  )}
                </div>

                <div className="absolute inset-x-2 bottom-1.5 space-y-0.5">
                  <p className="text-[11px] font-bold text-white leading-tight truncate">
                    {tpl.label}
                  </p>
                  <p className="text-[9.5px] text-white/70 font-mono-num">
                    {tpl.durationSec}s · {tpl.speed}x
                  </p>
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

interface StudioFiltersGalleryProps {
  selectedFilterId: string;
  filterIntensity: number;
  previewImageUrl?: string;
  previewVideoUrl?: string;
  onSelectFilter: (filterId: string) => void;
  onChangeIntensity: (value: number) => void;
  onClose?: () => void;
}

export function StudioFiltersGallery({
  selectedFilterId,
  filterIntensity,
  previewImageUrl,
  previewVideoUrl,
  onSelectFilter,
  onChangeIntensity,
  onClose,
}: StudioFiltersGalleryProps) {
  const [category, setCategory] = useState<FilterCategory>('all');
  const filtered =
    category === 'all'
      ? STUDIO_FILTERS
      : STUDIO_FILTERS.filter((f) => f.category === category || f.id === 'none');

  const activePreset = STUDIO_FILTERS.find((f) => f.id === selectedFilterId);

  return (
    <div className="rounded-2xl bg-neutral-950/94 backdrop-blur-xl border border-white/12 p-3 space-y-2.5 shadow-2xl">
      {/* Header + Category Filter Tabs */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
          {FILTER_CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategory(cat.id)}
              className={`h-6 px-2.5 rounded-md text-[10.5px] font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                category === cat.id
                  ? 'bg-white text-black'
                  : 'bg-white/[0.06] text-neutral-300 hover:bg-white/[0.12]'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer les filtres"
            className="w-6 h-6 rounded-md bg-white/10 hover:bg-white/20 flex items-center justify-center text-white shrink-0 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Intensity Slider (real live interpolation!) */}
      {selectedFilterId !== 'none' && (
        <div className="flex items-center gap-2.5 px-1">
          <span className="text-[10.5px] font-semibold text-neutral-300 shrink-0">
            {activePreset?.label}
          </span>
          <input
            type="range"
            min={0}
            max={100}
            step={1}
            value={filterIntensity}
            onChange={(e) => onChangeIntensity(Number(e.target.value))}
            aria-label="Intensité du filtre"
            className="flex-1 h-1 accent-[#25F4EE] cursor-pointer"
          />
          <span className="text-[10.5px] font-mono-num font-bold text-[#25F4EE] w-8 text-right shrink-0">
            {filterIntensity}%
          </span>
        </div>
      )}

      {/* Visual Filter Strip */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
        {filtered.map((flt) => {
          const isSel = flt.id === selectedFilterId;
          const thumbCss = buildScaledFilterCss(flt, isSel ? filterIntensity : 95);
          return (
            <button
              key={flt.id}
              type="button"
              onClick={() => onSelectFilter(flt.id)}
              className="flex flex-col items-center gap-1 shrink-0 cursor-pointer group"
            >
              <div
                style={{ background: flt.swatch }}
                className={`relative w-14 h-16 rounded-xl overflow-hidden border-2 transition-all ${
                  isSel
                    ? 'border-[#25F4EE] scale-[1.03]'
                    : 'border-white/12 group-hover:border-white/35'
                }`}
              >
                {previewImageUrl ? (
                  <img
                    src={previewImageUrl}
                    alt={flt.label}
                    style={{ filter: thumbCss }}
                    className="w-full h-full object-cover"
                  />
                ) : previewVideoUrl ? (
                  <video
                    src={previewVideoUrl}
                    muted
                    playsInline
                    style={{ filter: thumbCss }}
                    className="w-full h-full object-cover"
                  />
                ) : null}
                {isSel && (
                  <span className="absolute top-1 right-1 w-4 h-4 rounded-full bg-[#25F4EE] text-black flex items-center justify-center shadow">
                    <Check className="w-2.5 h-2.5" strokeWidth={3} />
                  </span>
                )}
              </div>
              <span
                className={`text-[10px] font-semibold whitespace-nowrap ${
                  isSel ? 'text-[#25F4EE]' : 'text-neutral-300'
                }`}
              >
                {flt.label}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
