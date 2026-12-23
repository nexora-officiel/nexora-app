import React, { useEffect, useRef, useState } from 'react';
import { Check, Film, Loader2 } from 'lucide-react';

export const COVER_STYLES = ['Classique', 'Cinéma', 'Néon', 'Titre centré'] as const;

interface StudioCoverPickerProps {
  videoUrl?: string;
  imageUrl?: string;
  filterCss?: string;
  durationSec: number;
  selectedStyle: string;
  coverTimeSec: number;
  onSelectStyle: (style: string) => void;
  onSelectTime: (sec: number, frameDataUrl?: string) => void;
  onDone: () => void;
}

function fmtSec(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function StudioCoverPicker({
  videoUrl,
  imageUrl,
  filterCss,
  durationSec,
  selectedStyle,
  coverTimeSec,
  onSelectStyle,
  onSelectTime,
  onDone,
}: StudioCoverPickerProps) {
  const [frames, setFrames] = useState<Array<{ sec: number; dataUrl: string }>>([]);
  const [extracting, setExtracting] = useState(false);
  const [activeDataUrl, setActiveDataUrl] = useState<string | undefined>(undefined);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!videoUrl) {
      setFrames([]);
      return;
    }

    let cancelled = false;
    setExtracting(true);
    setFrames([]);

    const vid = document.createElement('video');
    vid.crossOrigin = 'anonymous';
    vid.muted = true;
    vid.playsInline = true;
    vid.preload = 'metadata';
    vid.src = videoUrl;

    const captureFrame = (targetSec: number): Promise<string | null> =>
      new Promise((resolve) => {
        const onSeeked = () => {
          vid.removeEventListener('seeked', onSeeked);
          try {
            const canvas = canvasRef.current || document.createElement('canvas');
            const w = 180;
            const ratio = vid.videoWidth > 0 && vid.videoHeight > 0 ? vid.videoHeight / vid.videoWidth : 16 / 9;
            canvas.width = w;
            canvas.height = Math.round(w * ratio);
            const ctx = canvas.getContext('2d');
            if (!ctx) return resolve(null);
            ctx.drawImage(vid, 0, 0, canvas.width, canvas.height);
            resolve(canvas.toDataURL('image/jpeg', 0.72));
          } catch {
            resolve(null);
          }
        };
        vid.addEventListener('seeked', onSeeked, { once: true });
        try {
          vid.currentTime = Math.max(0, Math.min(targetSec, Math.max(0.1, (vid.duration || durationSec) - 0.05)));
        } catch {
          resolve(null);
        }
      });

    const onLoaded = async () => {
      const dur = Number.isFinite(vid.duration) && vid.duration > 0 ? vid.duration : durationSec;
      const count = 6;
      const collected: Array<{ sec: number; dataUrl: string }> = [];
      for (let i = 0; i < count; i++) {
        if (cancelled) break;
        const t = dur <= 1 ? 0 : (dur * i) / (count - 1);
        const snap = await captureFrame(t);
        if (snap && !cancelled) {
          collected.push({ sec: t, dataUrl: snap });
        }
      }
      if (!cancelled) {
        setFrames(collected);
        if (collected.length > 0 && !activeDataUrl) {
          setActiveDataUrl(collected[0].dataUrl);
        }
        setExtracting(false);
      }
    };

    const onError = () => {
      if (!cancelled) setExtracting(false);
    };

    vid.addEventListener('loadeddata', () => {
      void onLoaded();
    }, { once: true });
    vid.addEventListener('error', onError, { once: true });

    return () => {
      cancelled = true;
      vid.pause();
      vid.removeAttribute('src');
      vid.load();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [videoUrl]);

  return (
    <div className="rounded-2xl bg-neutral-50 border border-neutral-200 p-4 space-y-4">
      <canvas ref={canvasRef} className="hidden" aria-hidden="true" />

      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-neutral-900">
          <Film className="w-4 h-4 text-[#FE2C55]" />
          <span>Couverture de la vidéo</span>
        </div>
        <button
          type="button"
          onClick={onDone}
          className="h-7 px-3 rounded-lg bg-neutral-950 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
        >
          <Check className="w-3.5 h-3.5" />
          <span>Valider</span>
        </button>
      </div>

      {/* Real Video Frame Filmstrip */}
      {videoUrl && (
        <div className="space-y-2">
          <div className="flex items-center justify-between text-[11px] text-neutral-500">
            <span>Choisissez une image clé</span>
            <span className="tabular-nums font-semibold text-neutral-800">
              {fmtSec(coverTimeSec)} / {fmtSec(durationSec)}
            </span>
          </div>

          {extracting ? (
            <div className="h-16 rounded-xl bg-neutral-200/70 flex items-center justify-center gap-2 text-xs text-neutral-600">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Extraction des images...</span>
            </div>
          ) : frames.length > 0 ? (
            <div className="grid grid-cols-6 gap-1 rounded-xl overflow-hidden bg-neutral-950 p-1">
              {frames.map((frame, idx) => {
                const isSelected = Math.abs(frame.sec - coverTimeSec) < Math.max(0.5, durationSec / 12);
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      setActiveDataUrl(frame.dataUrl);
                      onSelectTime(frame.sec, frame.dataUrl);
                    }}
                    className={`relative aspect-[9/16] rounded-md overflow-hidden cursor-pointer transition-transform ${
                      isSelected ? 'ring-2 ring-[#FE2C55] scale-[1.03] z-10' : 'opacity-75 hover:opacity-100'
                    }`}
                  >
                    <img
                      src={frame.dataUrl}
                      alt={`Image ${fmtSec(frame.sec)}`}
                      style={{ filter: filterCss }}
                      className="w-full h-full object-cover"
                    />
                    <span className="absolute inset-x-0 bottom-0 bg-black/70 text-[9px] font-semibold text-white text-center tabular-nums">
                      {fmtSec(frame.sec)}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            <p className="text-[11px] text-neutral-500">
              Ajustez l’instant de la couverture avec le curseur ci-dessous.
            </p>
          )}

          <input
            type="range"
            min={0}
            max={Math.max(1, durationSec)}
            step={0.1}
            value={Math.min(coverTimeSec, Math.max(1, durationSec))}
            onChange={(e) => onSelectTime(Number(e.target.value), activeDataUrl)}
            aria-label="Position temporelle de la couverture"
            className="w-full accent-[#FE2C55] cursor-pointer"
          />
        </div>
      )}

      {/* Style selector */}
      <div className="space-y-1.5">
        <div className="text-[11px] text-neutral-500">Style d’habillage</div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
          {COVER_STYLES.map((cStyle) => {
            const active = selectedStyle === cStyle;
            return (
              <button
                key={cStyle}
                type="button"
                onClick={() => onSelectStyle(cStyle)}
                className={`h-9 px-2.5 rounded-xl text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                  active
                    ? 'bg-neutral-950 text-white'
                    : 'bg-white text-neutral-700 border border-neutral-200 hover:bg-neutral-100'
                }`}
              >
                {cStyle}
              </button>
            );
          })}
        </div>
      </div>

      {/* Preview line for image-only mode */}
      {!videoUrl && imageUrl && (
        <div className="flex items-center gap-3 pt-1">
          <div className="w-11 aspect-[9/16] rounded-lg overflow-hidden border border-neutral-200 shrink-0 bg-neutral-950">
            <img
              src={imageUrl}
              alt="Aperçu couverture"
              style={{ filter: filterCss }}
              className="w-full h-full object-cover"
            />
          </div>
          <p className="text-[11px] text-neutral-500 leading-snug">
            Style sélectionné : <strong className="text-neutral-900">{selectedStyle}</strong>. Affiché sur votre grille de profil 3:4.
          </p>
        </div>
      )}
    </div>
  );
}
