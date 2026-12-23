import React from 'react';

export const NEXORA_LOGO_URL =
  '/assets/aistudio/file_000000007c2481f48df8e536afc7f08b_9d5634d2.png';

export function NexoraAvatarCrest({ size = 84 }: { size?: number }) {
  return (
    <div
      style={{ width: size, height: size }}
      className="rounded-full bg-black border border-neutral-800 flex items-center justify-center overflow-hidden shrink-0 shadow-sm"
      aria-label="Logo NEXORA"
    >
      <img
        src={NEXORA_LOGO_URL}
        alt="NEXORA"
        draggable={false}
        className="w-full h-full object-cover"
      />
    </div>
  );
}

export function NexoraWordmark({ dark = false }: { dark?: boolean }) {
  return (
    <span
      className={`font-display font-extrabold tracking-tight text-xl inline-flex items-center gap-2 whitespace-nowrap shrink-0 ${
        dark ? 'text-white' : 'text-black'
      }`}
    >
      <img
        src={NEXORA_LOGO_URL}
        alt=""
        aria-hidden="true"
        draggable={false}
        className="w-7 h-7 rounded-lg object-cover bg-black shrink-0"
      />
      <span>NEXORA</span>
    </span>
  );
}

export function VerifiedBadge({
  size = 16,
  className = '',
}: {
  size?: number;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      role="img"
      aria-label="Compte certifié"
      className={`inline-block shrink-0 ${className}`}
    >
      <title>Compte certifié NEXORA</title>
      <circle cx="12" cy="12" r="10.5" fill="#20D5EC" />
      <path
        d="M7.8 12.4l2.7 2.7 5.7-6.1"
        stroke="#FFFFFF"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
