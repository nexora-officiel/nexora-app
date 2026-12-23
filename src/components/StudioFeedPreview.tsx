import React from 'react';
import {
  Bookmark,
  Heart,
  MessageCircle,
  Music,
  Share2,
} from 'lucide-react';
import { NexoraAvatarCrest, VerifiedBadge } from './NexoraLogo';

interface StudioFeedPreviewProps {
  videoUrl?: string;
  imageUrl?: string;
  svgMarkup?: string;
  filterCss?: string;
  fitMode: 'cover' | 'contain';
  coverFrameUrl?: string;
  coverLabel?: string;
  authorName: string;
  authorHandle: string;
  authorAvatar?: string;
  authorVerified?: boolean;
  description: string;
  musicTitle: string;
  textOverlay?: string;
  textPosition?: 'top' | 'center' | 'bottom';
  textStyle?: 'box' | 'plain' | 'accent';
  textColor?: string;
  stickers?: string[];
  durationSec: number;
  resolutionLabel?: string;
  isStory?: boolean;
}

function fmtDur(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function StudioFeedPreview({
  videoUrl,
  imageUrl,
  svgMarkup,
  filterCss,
  fitMode,
  coverFrameUrl,
  coverLabel,
  authorName,
  authorHandle,
  authorAvatar,
  authorVerified,
  description,
  musicTitle,
  textOverlay,
  textPosition = 'center',
  textStyle = 'box',
  textColor = '#FFFFFF',
  stickers = [],
  durationSec,
  resolutionLabel,
  isStory = false,
}: StudioFeedPreviewProps) {
  const posClass =
    textPosition === 'top'
      ? 'top-[18%]'
      : textPosition === 'bottom'
        ? 'bottom-[34%]'
        : 'top-[38%]';

  const mediaNode = videoUrl ? (
    <>
      {fitMode === 'contain' && (
        <video
          src={videoUrl}
          poster={coverFrameUrl}
          autoPlay
          loop
          muted
          playsInline
          aria-hidden="true"
          className="absolute inset-0 w-full h-full object-cover scale-125 blur-2xl brightness-75 opacity-75 pointer-events-none"
        />
      )}
      <video
        src={videoUrl}
        poster={coverFrameUrl}
        autoPlay
        loop
        muted
        playsInline
        style={{ filter: filterCss }}
        className="relative z-0 w-full h-full object-cover object-center"
      />
    </>
  ) : imageUrl ? (
    <>
      {fitMode === 'contain' && (
        <img
          src={imageUrl}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 w-full h-full object-cover scale-125 blur-2xl brightness-75 opacity-75 pointer-events-none"
        />
      )}
      <img
        src={imageUrl}
        alt="Aperçu publication"
        referrerPolicy="no-referrer"
        style={{ filter: filterCss }}
        className="relative z-0 w-full h-full object-cover object-center"
      />
    </>
  ) : svgMarkup ? (
    <div
      className="w-full h-full flex items-center justify-center bg-neutral-950 p-4"
      dangerouslySetInnerHTML={{ __html: svgMarkup }}
    />
  ) : (
    <div className="w-full h-full bg-gradient-to-br from-neutral-900 via-black to-[#FE2C55]/25 flex items-center justify-center p-6 text-center">
      <p className="font-display font-extrabold text-xl text-white leading-snug">
        {textOverlay || description || 'Aperçu NEXORA'}
      </p>
    </div>
  );

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between text-xs text-neutral-500 px-0.5">
        <span className="font-semibold text-neutral-900">
          {isStory ? 'Aperçu Story 24 h' : 'Aperçu dans le fil Pour toi'}
        </span>
        <span className="tabular-nums">
          9:16{resolutionLabel ? ` · ${resolutionLabel}` : ''} · {fmtDur(durationSec)}
        </span>
      </div>

      <div className="relative aspect-[9/16] w-full max-w-[330px] mx-auto rounded-2xl overflow-hidden bg-black text-white shadow-xl border border-neutral-200 select-none">
        {mediaNode}

        {/* Subtle cover style label when not plain */}
        {coverLabel && coverLabel !== 'Classique' && !isStory && (
          <div
            className={`absolute inset-x-4 top-12 z-10 pointer-events-none text-center ${
              coverLabel === 'Néon'
                ? 'font-display font-extrabold text-xs tracking-wider text-[#25F4EE] drop-shadow-[0_0_8px_rgba(37,244,238,0.65)]'
                : coverLabel === 'Cinéma'
                  ? 'font-display font-semibold text-[11px] tracking-[0.2em] uppercase text-white/90 border-y border-white/30 py-1'
                  : 'font-display font-extrabold text-sm text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.85)]'
            }`}
          >
            {coverLabel}
          </div>
        )}

        {/* Live Text Overlay */}
        {textOverlay && textOverlay.trim() && (videoUrl || imageUrl) && (
          <div className={`absolute inset-x-4 ${posClass} z-10 flex justify-center pointer-events-none`}>
            <span
              style={{ color: textStyle === 'accent' ? '#FFFFFF' : textColor }}
              className={`px-3 py-1.5 rounded-lg font-display font-extrabold text-sm text-center max-w-full break-words ${
                textStyle === 'box'
                  ? 'bg-black/65 backdrop-blur-xs'
                  : textStyle === 'accent'
                    ? 'bg-[#FE2C55]'
                    : 'drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)]'
              }`}
            >
              {textOverlay}
            </span>
          </div>
        )}

        {/* Stickers */}
        {stickers.length > 0 && (
          <div className="absolute top-14 left-3 z-10 flex flex-wrap gap-1.5 max-w-[160px] pointer-events-none">
            {stickers.map((stk, i) => (
              <span key={`${stk}-${i}`} className="text-xl drop-shadow-md">
                {stk}
              </span>
            ))}
          </div>
        )}

        {/* Contrast scrims */}
        <div className="absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-black/60 to-transparent pointer-events-none z-10" />
        <div className="absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-black/90 via-black/45 to-transparent pointer-events-none z-10" />

        {/* Top Header Mirror */}
        <div className="absolute inset-x-0 top-3 px-4 z-20 flex items-center justify-center gap-4 text-[11px] font-semibold pointer-events-none">
          {isStory ? (
            <div className="w-full flex items-center gap-2">
              <span className="w-6 h-6 rounded-full overflow-hidden border border-white/70 bg-black flex items-center justify-center shrink-0">
                {authorAvatar ? (
                  <img src={authorAvatar} alt="" className="w-full h-full object-cover" />
                ) : (
                  <NexoraAvatarCrest size={22} />
                )}
              </span>
              <span className="text-white font-semibold truncate">{authorHandle}</span>
              <span className="text-white/60">· Maintenant</span>
            </div>
          ) : (
            <>
              <span className="text-white/60">Suivis</span>
              <span className="text-white relative after:content-[''] after:absolute after:-bottom-1 after:left-1/2 after:-translate-x-1/2 after:w-5 after:h-0.5 after:rounded-full after:bg-white">
                Pour toi
              </span>
            </>
          )}
        </div>

        {/* Right Action Rail Mirror */}
        {!isStory && (
          <div className="absolute right-2.5 bottom-4 z-20 flex flex-col items-center gap-3.5 text-white/95 pointer-events-none">
            <div className="w-9 h-9 rounded-full overflow-hidden border-[1.5px] border-white bg-black flex items-center justify-center">
              {authorAvatar ? (
                <img src={authorAvatar} alt="" className="w-full h-full object-cover" />
              ) : (
                <NexoraAvatarCrest size={34} />
              )}
            </div>
            <div className="flex flex-col items-center gap-0.5">
              <Heart className="w-5 h-5" strokeWidth={2} />
              <span className="text-[9px] font-medium tabular-nums">J’aime</span>
            </div>
            <div className="flex flex-col items-center gap-0.5">
              <MessageCircle className="w-5 h-5" strokeWidth={2} />
              <span className="text-[9px] font-medium tabular-nums">Avis</span>
            </div>
            <div className="flex flex-col items-center gap-0.5">
              <Bookmark className="w-5 h-5" strokeWidth={2} />
              <span className="text-[9px] font-medium tabular-nums">Favoris</span>
            </div>
            <div className="flex flex-col items-center gap-0.5">
              <Share2 className="w-5 h-5" strokeWidth={2} />
              <span className="text-[9px] font-medium tabular-nums">Partager</span>
            </div>
          </div>
        )}

        {/* Bottom Caption & Music Mirror */}
        <div className={`absolute left-3.5 bottom-4 z-20 space-y-1.5 pointer-events-none ${isStory ? 'right-3.5' : 'right-14'}`}>
          <div className="flex items-center gap-1">
            <span className="font-display font-bold text-xs text-white truncate">
              {authorHandle || authorName}
            </span>
            {authorVerified && <VerifiedBadge size={12} />}
          </div>
          <p className="text-[11px] leading-snug text-white/90 line-clamp-3">
            {description.trim() || (isStory ? 'Votre légende de Story...' : 'Votre description apparaîtra ici...')}
          </p>
          {!isStory && (
            <div className="flex items-center gap-1.5 text-[10px] text-white/85 pt-0.5">
              <Music className="w-3 h-3 shrink-0" />
              <span className="truncate">{musicTitle}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
