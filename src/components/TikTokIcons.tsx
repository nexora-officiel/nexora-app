import React from 'react';

interface IconProps {
  className?: string;
  active?: boolean;
}

/** Authentic TikTok-style top-left profile edit icon (thick pencil on underline) */
export function TTPencilEditIcon({ className = 'w-6 h-6' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path
        d="M4.5 20h14.5"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
      <path
        d="M14.3 4.3a1.9 1.9 0 0 1 2.7 0l1.7 1.7a1.9 1.9 0 0 1 0 2.7L9.3 18.1 5 19l.9-4.3 8.4-10.4Z"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Authentic TikTok-style calendar / schedule icon (top-right of profile header) */
export function TTCalendarIcon({ className = 'w-6 h-6' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <rect
        x="3.2"
        y="5"
        width="17.6"
        height="15.8"
        rx="2.6"
        stroke="currentColor"
        strokeWidth="2"
      />
      <path
        d="M8 3.2v3.6M16 3.2v3.6M3.5 9.6h17"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path
        d="M12 12.2l.85 1.7 1.9.28-1.38 1.34.33 1.88L12 16.5l-1.7.9.33-1.88-1.38-1.34 1.9-.28L12 12.2Z"
        fill="currentColor"
      />
    </svg>
  );
}

/** Authentic TikTok-style add friend icon */
export function TTUserPlusIcon({ className = 'w-6 h-6' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <circle cx="10.2" cy="7.6" r="3.6" stroke="currentColor" strokeWidth="2" />
      <path
        d="M3.8 19.6c.4-3.7 3.1-5.8 6.4-5.8 1.4 0 2.7.4 3.8 1.1"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path
        d="M18 13.8v6M15 16.8h6"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Authentic TikTok-style 3-bar hamburger menu icon */
export function TTMenuLinesIcon({ className = 'w-6 h-6' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path
        d="M4 6.5h16M4 12h16M4 17.5h16"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Pink creator + star badge icon inside the NEXORA Studio pill */
export function TTStudioBadgeIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <circle cx="10" cy="7.8" r="3.8" fill="#FE2C55" />
      <path
        d="M3.2 19.8c.5-4.1 3.3-6.6 6.8-6.6 1.5 0 2.9.4 4.1 1.2"
        fill="#FE2C55"
      />
      <path
        d="M18 11.4l1.1 2.3 2.5.36-1.8 1.75.43 2.5L18 17.1l-2.23 1.2.43-2.5-1.8-1.75 2.5-.36L18 11.4Z"
        fill="#FE2C55"
      />
    </svg>
  );
}

/** Authentic TikTok staggered vertical bars icon + optional dropdown arrow */
export function TTVideosSortIcon({ className = 'w-6 h-6', active }: IconProps) {
  return (
    <svg viewBox="0 0 28 24" fill="none" className={className} aria-hidden="true">
      <path
        d="M4.5 5.5v6.5M9.5 5.5v3.5M14.5 5.5v6.5M4.5 15.2v3.3M9.5 12.2v6.3M14.5 15.2v3.3"
        stroke="currentColor"
        strokeWidth={active ? '2.2' : '1.9'}
        strokeLinecap="round"
      />
      <path
        d="M20.2 11.4h4.6l-2.3 3.1-2.3-3.1Z"
        fill="currentColor"
        opacity={active ? 1 : 0.7}
      />
    </svg>
  );
}

/** Authentic TikTok padlock icon */
export function TTLockIcon({ className = 'w-[22px] h-[22px]', active }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <rect
        x="4.8"
        y="10.2"
        width="14.4"
        height="10.6"
        rx="2.3"
        stroke="currentColor"
        strokeWidth={active ? '2.1' : '1.8'}
        fill={active ? 'currentColor' : 'none'}
      />
      <path
        d="M8.2 10.2V7.6a3.8 3.8 0 0 1 7.6 0v2.6"
        stroke="currentColor"
        strokeWidth={active ? '2.1' : '1.8'}
        strokeLinecap="round"
      />
      {active && <circle cx="12" cy="15.5" r="1.4" fill="white" />}
    </svg>
  );
}

/** Authentic TikTok double vertical arrow repost icon */
export function TTRepostIcon({ className = 'w-[22px] h-[22px]', active }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path
        d="M7.5 18.8V5.8M7.5 5.8 4.4 8.9M7.5 5.8l3.1 3.1"
        stroke="currentColor"
        strokeWidth={active ? '2.15' : '1.8'}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M16.5 5.2v13M16.5 18.2l-3.1-3.1M16.5 18.2l3.1-3.1"
        stroke="currentColor"
        strokeWidth={active ? '2.15' : '1.8'}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Authentic TikTok bookmark ribbon icon */
export function TTBookmarkIcon({ className = 'w-[22px] h-[22px]', active }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path
        d="M6.2 4.6A1.6 1.6 0 0 1 7.8 3h8.4a1.6 1.6 0 0 1 1.6 1.6v15.8L12 16.4l-5.8 4V4.6Z"
        stroke="currentColor"
        strokeWidth={active ? '2.1' : '1.8'}
        strokeLinejoin="round"
        fill={active ? 'currentColor' : 'none'}
      />
    </svg>
  );
}

/** Authentic TikTok heart icon */
export function TTHeartIcon({ className = 'w-[22px] h-[22px]', active }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path
        d="M12 20.1s-7.4-4.7-9.1-9.1C1.8 8 3.6 4.8 7 4.8c1.9 0 3.5 1 5 2.7 1.5-1.7 3.1-2.7 5-2.7 3.4 0 5.2 3.2 4.1 6.2-1.7 4.4-9.1 9.1-9.1 9.1Z"
        stroke="currentColor"
        strokeWidth={active ? '2.1' : '1.8'}
        strokeLinejoin="round"
        fill={active ? 'currentColor' : 'none'}
      />
    </svg>
  );
}

/** Authentic TikTok hollow play triangle for video grid view counts */
export function TTPlayOutlineIcon({ className = 'w-3.5 h-3.5' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path
        d="M6.8 4.8c0-.9 1-1.5 1.8-1l11.2 7.2c.7.45.7 1.55 0 2L8.6 20.2c-.8.5-1.8-.1-1.8-1V4.8Z"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Authentic TikTok carousel / multi-image corner icon on grid thumbnails */
export function TTCarouselStackIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <rect x="4" y="4" width="12.5" height="12.5" rx="2.4" fill="currentColor" opacity="0.95" />
      <path
        d="M9.5 19.6h7.2a2.6 2.6 0 0 0 2.6-2.6V9.8"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Authentic TikTok draft folder/stack icon shown beside draft size */
export function TTDraftStackIcon({ className = 'w-3.5 h-3.5' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path
        d="M6.5 6h11"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <rect
        x="4"
        y="9.2"
        width="16"
        height="10.8"
        rx="2.2"
        stroke="currentColor"
        strokeWidth="2"
      />
    </svg>
  );
}

/** Authentic TikTok bottom-nav Home icon */
export function TTHomeIcon({ className = 'w-[24px] h-[24px]', active }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      {active ? (
        <>
          <path
            d="M11.1 3.3a1.5 1.5 0 0 1 1.8 0l7.4 6.2c.45.38.7.93.7 1.52V19a2.2 2.2 0 0 1-2.2 2.2h-4.1v-5.3a1.4 1.4 0 0 0-1.4-1.4h-2.6a1.4 1.4 0 0 0-1.4 1.4v5.3H5.2A2.2 2.2 0 0 1 3 19v-7.98c0-.59.25-1.14.7-1.52l7.4-6.2Z"
            fill="currentColor"
          />
        </>
      ) : (
        <>
          <path
            d="M11.1 3.6a1.5 1.5 0 0 1 1.8 0l7 5.85c.45.38.7.93.7 1.52v7.83a2 2 0 0 1-2 2H5.4a2 2 0 0 1-2-2v-7.83c0-.59.25-1.14.7-1.52l7-5.85Z"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path
            d="M12 12.2v4.3"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
        </>
      )}
    </svg>
  );
}

/** Authentic TikTok bottom-nav Friends (double person) icon */
export function TTFriendsIcon({ className = 'w-[24px] h-[24px]', active }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <circle
        cx="9.2"
        cy="7.8"
        r="3.4"
        fill={active ? 'currentColor' : 'none'}
        stroke="currentColor"
        strokeWidth="2"
      />
      <path
        d="M3 19.3c.35-3.4 2.8-5.4 6.2-5.4s5.85 2 6.2 5.4"
        fill={active ? 'currentColor' : 'none'}
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <circle
        cx="16.8"
        cy="9"
        r="2.6"
        fill={active ? 'currentColor' : 'none'}
        stroke="currentColor"
        strokeWidth="1.9"
      />
      <path
        d="M17.2 14.3c2.2.3 3.7 1.8 4.1 4.4"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Authentic TikTok bottom-nav Messages (chat box with lines) icon */
export function TTMessagesIcon({
  className = 'w-[24px] h-[24px]',
  active,
  dark = false,
}: IconProps & { dark?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path
        d="M5.2 4.5h13.6A2.2 2.2 0 0 1 21 6.7v8.2a2.2 2.2 0 0 1-2.2 2.2H11l-4.5 3.6c-.5.4-1.2.05-1.2-.6v-3h-.1A2.2 2.2 0 0 1 3 14.9V6.7a2.2 2.2 0 0 1 2.2-2.2Z"
        fill={active ? 'currentColor' : 'none'}
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path
        d="M7.6 9.3h8.8M7.6 12.6h5.8"
        stroke={active ? (dark ? '#000000' : '#ffffff') : 'currentColor'}
        strokeWidth="1.9"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Authentic TikTok bottom-nav Profile icon (solid silhouette when active) */
export function TTProfileIcon({ className = 'w-[24px] h-[24px]', active }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <circle
        cx="12"
        cy="7.8"
        r="3.9"
        fill={active ? 'currentColor' : 'none'}
        stroke="currentColor"
        strokeWidth="2"
      />
      <path
        d="M4.6 19.6c.45-3.85 3.35-6 7.4-6s6.95 2.15 7.4 6c.07.6-.4 1.1-1 1.1H5.6c-.6 0-1.07-.5-1-1.1Z"
        fill={active ? 'currentColor' : 'none'}
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Authentic filled right-rail Heart icon */
export function TTFeedHeartIcon({ className = 'w-[34px] h-[34px]' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M12 20.6c-.28 0-.56-.09-.8-.27C6.8 17.05 3 13.72 3 9.48 3 6.22 5.52 3.8 8.62 3.8c1.48 0 2.86.65 3.38 1.54.52-.89 1.9-1.54 3.38-1.54C18.48 3.8 21 6.22 21 9.48c0 4.24-3.8 7.57-8.2 10.85-.24.18-.52.27-.8.27Z" />
    </svg>
  );
}

/** Authentic filled right-rail Comment bubble icon with 3 subtle dots */
export function TTFeedCommentIcon({ className = 'w-[34px] h-[34px]' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path
        d="M12 3.4c-5.1 0-9.2 3.65-9.2 8.15 0 2.2 1 4.2 2.65 5.65-.15 1.1-.6 2.15-1.25 3-.2.26.02.63.34.58 1.55-.25 3.05-.8 4.2-1.55 1.02.3 2.12.47 3.26.47 5.1 0 9.2-3.65 9.2-8.15S17.1 3.4 12 3.4Z"
        fill="currentColor"
      />
      <circle cx="8.3" cy="11.55" r="1.25" fill="rgba(0,0,0,0.45)" />
      <circle cx="12" cy="11.55" r="1.25" fill="rgba(0,0,0,0.45)" />
      <circle cx="15.7" cy="11.55" r="1.25" fill="rgba(0,0,0,0.45)" />
    </svg>
  );
}

/** Authentic filled right-rail Bookmark ribbon icon */
export function TTFeedBookmarkIcon({ className = 'w-[33px] h-[33px]' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M6.4 3.2h11.2c1.1 0 2 .9 2 2v15.4c0 .78-.88 1.24-1.52.8L12 17.15l-6.08 4.25c-.64.44-1.52-.02-1.52-.8V5.2c0-1.1.9-2 2-2Z" />
    </svg>
  );
}

/** Authentic filled right-rail curved Share arrow icon */
export function TTFeedShareIcon({ className = 'w-[34px] h-[34px]' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M13.5 4.8c0-.8.94-1.24 1.56-.73l7 5.75c.46.38.46 1.08 0 1.46l-7 5.75c-.62.51-1.56.07-1.56-.73v-2.75c-4.35 0-7.72 1.32-10.1 4.1-.45.53-1.32.16-1.22-.52C3 11.4 7.05 7.55 13.5 7.55V4.8Z" />
    </svg>
  );
}

/** Authentic TikTok-style LIVE TV box with V-antennas + bold LIVE lettering */
export function TTLiveTvIcon({ className = 'w-[28px] h-[28px]' }: IconProps) {
  return (
    <svg viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
      <path
        d="M9.6 4.4 14 8.4l4.4-4"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect
        x="3.2"
        y="8.4"
        width="21.6"
        height="15.2"
        rx="4"
        stroke="currentColor"
        strokeWidth="2.1"
      />
      <text
        x="14"
        y="18.8"
        textAnchor="middle"
        fill="currentColor"
        fontSize="7.4"
        fontWeight="900"
        letterSpacing="0.2"
        fontFamily="system-ui, -apple-system, sans-serif"
      >
        LIVE
      </text>
    </svg>
  );
}

/** Authentic thick rounded center Create (+) symbol */
export function TTCreatePlusIcon({ className = 'w-[18px] h-[18px]' }: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
      <path
        d="M10 3.2v13.6M3.2 10h13.6"
        stroke="currentColor"
        strokeWidth="2.9"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Authentic Publish upward arrow symbol */
export function TTPublishArrowIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path
        d="M12 19V5.5M12 5.5 6.8 10.7M12 5.5l5.2 5.2"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M5 19.5h14"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
    </svg>
  );
}
