import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Info,
  Share,
  Share2,
  Smartphone,
  X,
} from 'lucide-react';
import QRCode from 'qrcode';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
  iconOnly?: boolean;
  dark?: boolean;
  label?: string;
}

function buildInstallUrls(usePublicIfDev: boolean) {
  if (typeof window === 'undefined') {
    return {
      currentOrigin: '',
      isDevPreviewHost: false,
      targetInstallUrl: '',
      chromeIntentUrl: '',
      isInIframe: false,
    };
  }

  const origin = window.location.origin;
  const hostname = window.location.hostname;
  const isDevPreviewHost = hostname.startsWith('ais-dev-');
  const activeOrigin =
    isDevPreviewHost && usePublicIfDev
      ? origin.replace('://ais-dev-', '://ais-pre-')
      : origin;

  const targetInstallUrl = `${activeOrigin}/?install=1`;
  const scheme = targetInstallUrl.startsWith('http://') ? 'http' : 'https';
  const withoutScheme = targetInstallUrl.replace(/^https?:\/\//, '');
  const chromeIntentUrl = `intent://${withoutScheme}#Intent;scheme=${scheme};package=com.android.chrome;end`;

  return {
    currentOrigin: origin,
    isDevPreviewHost,
    targetInstallUrl,
    chromeIntentUrl,
    isInIframe: window.self !== window.top,
  };
}

export function PWAInstallButton({
  compact = false,
  iconOnly = false,
  dark = false,
  label,
}: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, isAndroid, install } =
    usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [isPublicPublished, setIsPublicPublished] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const [shareFeedback, setShareFeedback] = useState(false);

  useEffect(() => {
    if (!showGuide) return;
    let active = true;
    fetch('/api/install-target')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { published?: boolean } | null) => {
        if (active && data && typeof data.published === 'boolean') {
          setIsPublicPublished(data.published);
        }
      })
      .catch(() => {
        if (active) setIsPublicPublished(false);
      });
    return () => {
      active = false;
    };
  }, [showGuide]);

  const {
    isDevPreviewHost,
    targetInstallUrl,
    chromeIntentUrl,
    isInIframe,
  } = useMemo(() => buildInstallUrls(isPublicPublished), [isPublicPublished]);

  useEffect(() => {
    if (!showGuide || !targetInstallUrl) return;
    let active = true;
    QRCode.toDataURL(targetInstallUrl, {
      width: 180,
      margin: 1,
      color: { dark: '#000000', light: '#ffffff' },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        // Ignore QR generation error
      });
    return () => {
      active = false;
    };
  }, [showGuide, targetInstallUrl]);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      const ok = await install();
      if (!ok) setShowGuide(true);
      return;
    }
    setShowGuide(true);
  };

  const handleCopyLink = async () => {
    if (!targetInstallUrl) return;
    try {
      await navigator.clipboard.writeText(targetInstallUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      setCopied(false);
    }
  };

  const handleShareLink = async () => {
    if (!targetInstallUrl) return;
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: 'NEXORA — Application Android',
          text: 'Ouvrez ce lien dans Google Chrome pour installer NEXORA gratuitement sur Android :',
          url: targetInstallUrl,
        });
        setShareFeedback(true);
        setTimeout(() => setShareFeedback(false), 2200);
        return;
      } catch {
        // Fallback to clipboard copy
      }
    }
    await handleCopyLink();
  };

  const buttonText =
    label || (compact ? 'Android' : 'Télécharger Android');

  const baseClass = iconOnly
    ? 'min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-white hover:text-[#25F4EE] transition-colors shrink-0 cursor-pointer'
    : compact
      ? `h-9 px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
          dark
            ? 'bg-neutral-900 hover:bg-neutral-800 text-white border border-neutral-700'
            : 'bg-black hover:bg-neutral-800 text-white'
        }`
      : `w-full h-11 px-4 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer ${
          dark
            ? 'bg-white text-black hover:bg-neutral-200'
            : 'bg-black text-white hover:bg-neutral-800'
        }`;

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        aria-label={
          isInstallable
            ? 'Installer NEXORA directement sur Android'
            : "Télécharger l'application sur Android"
        }
        title={
          isInstallable
            ? 'Installer NEXORA directement'
            : 'Télécharger NEXORA sur Android'
        }
        className={baseClass}
      >
        <Download className="w-4 h-4 shrink-0" />
        {!iconOnly && <span>{buttonText}</span>}
      </button>

      {showGuide && (
        <div className="fixed inset-0 z-[60] bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-md bg-white text-black rounded-3xl p-6 space-y-4 shadow-2xl border border-neutral-200 my-auto">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <span className="w-10 h-10 rounded-xl bg-black text-white flex items-center justify-center">
                  <Smartphone className="w-5 h-5" />
                </span>
                <div>
                  <h2 className="font-display font-bold text-base text-black">
                    Télécharger NEXORA (Gratuit)
                  </h2>
                  <p className="text-xs text-neutral-500">
                    Installation directe dans Google Chrome
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Fermer"
                className="w-9 h-9 rounded-full hover:bg-neutral-100 flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {isDevPreviewHost && !isPublicPublished && (
              <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-start gap-2.5 text-xs text-emerald-950">
                <Info className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <div className="space-y-1 leading-relaxed">
                  <div className="font-bold">
                    Méthode 100 % gratuite (sans paiement)
                  </div>
                  <p>
                    Ouvrez ce lien dans <strong>Google Chrome</strong> sur votre
                    téléphone en étant connecté avec votre compte Google
                    (le même que sur AI Studio), puis touchez{' '}
                    <strong>⋮ → Installer l&apos;application</strong>.
                  </p>
                </div>
              </div>
            )}

            <div className="p-3.5 rounded-2xl bg-neutral-100 border border-neutral-200 space-y-2.5">
              <p className="text-xs font-semibold text-black">
                {isInIframe
                  ? "Le téléchargement direct est bloqué dans l'aperçu. Ouvrez ce lien dans Google Chrome sur Android :"
                  : isAndroid
                    ? 'Ouvrez NEXORA dans Google Chrome pour lancer l’installation :'
                    : 'Ouvrez ce lien dans Google Chrome sur votre téléphone Android :'}
              </p>

              <div className="text-[11px] font-mono text-neutral-600 bg-white border border-neutral-200 rounded-xl px-3 py-2 break-all select-all">
                {targetInstallUrl}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <a
                  href={isAndroid ? chromeIntentUrl : targetInstallUrl || '/?install=1'}
                  target={isAndroid ? undefined : '_blank'}
                  rel="noopener noreferrer"
                  className="flex-1 min-w-[160px] h-10 px-3 rounded-xl bg-black hover:bg-neutral-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                >
                  <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                  <span>Ouvrir dans Chrome</span>
                </a>
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="h-10 px-3 rounded-xl bg-white hover:bg-neutral-50 border border-neutral-300 text-black text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Copié</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copier</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleShareLink}
                  aria-label="Partager le lien"
                  className="h-10 px-3 rounded-xl bg-white hover:bg-neutral-50 border border-neutral-300 text-black text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>{shareFeedback ? 'Partagé' : 'Partager'}</span>
                </button>
              </div>
            </div>

            {qrDataUrl && (
              <div className="p-4 rounded-2xl border border-neutral-200 bg-white flex items-center gap-4">
                <img
                  src={qrDataUrl}
                  alt="Code QR pour installer NEXORA sur Android"
                  className="w-24 h-24 rounded-xl border border-neutral-100 shrink-0"
                />
                <div className="space-y-1 text-xs text-neutral-700">
                  <div className="font-bold text-black">
                    Scanner avec votre téléphone Android
                  </div>
                  <p className="leading-relaxed">
                    Scannez ce code QR avec votre téléphone Android pour ouvrir
                    NEXORA dans Chrome et installer l&apos;application.
                  </p>
                </div>
              </div>
            )}

            <div className="space-y-2.5 text-xs text-neutral-700 leading-relaxed">
              <div
                className={`p-3.5 rounded-2xl border space-y-1 ${
                  isAndroid
                    ? 'border-black bg-neutral-50'
                    : 'border-neutral-200'
                }`}
              >
                <div className="font-bold text-black">
                  Installation directe sur Android (Google Chrome)
                </div>
                <p>
                  1. Ouvrez le lien dans <strong>Google Chrome</strong>.
                  <br />
                  2. Touchez les <strong>3 points (⋮)</strong> en haut à droite
                  puis <strong>Installer l&apos;application</strong> (ou{' '}
                  <strong>Ajouter à l&apos;écran d&apos;accueil</strong>).
                  <br />
                  3. L&apos;icône <strong>NEXORA</strong> s&apos;ajoute directement
                  sur votre téléphone gratuitement.
                </p>
              </div>

              <div
                className={`p-3 rounded-2xl border space-y-1 ${
                  isIOS ? 'border-black bg-neutral-50' : 'border-neutral-200'
                }`}
              >
                <div className="font-bold text-black flex items-center gap-1.5">
                  <Share className="w-3.5 h-3.5" />
                  <span>Sur iPhone / iPad (Safari)</span>
                </div>
                <p>
                  Touchez <strong>Partager</strong> puis{' '}
                  <strong>Sur l&apos;écran d&apos;accueil</strong>.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full h-11 rounded-xl bg-black hover:bg-neutral-900 text-white text-xs font-semibold cursor-pointer"
            >
              Compris
            </button>
          </div>
        </div>
      )}
    </>
  );
}

export function AndroidDirectInstallBanner() {
  const { isInstallable, isInstalled, isAndroid, hasInstallParam, install } =
    usePWAInstall();
  const [dismissed, setDismissed] = useState(false);

  const { targetInstallUrl, chromeIntentUrl, isInIframe } = useMemo(
    () => buildInstallUrls(false),
    []
  );

  if (isInstalled || dismissed) {
    return null;
  }

  const showChromeFallback = !isInstallable && hasInstallParam && !isInIframe;
  if (!isInstallable && !showChromeFallback) {
    return null;
  }

  return (
    <div
      className={`fixed left-4 right-4 z-50 max-w-md mx-auto rounded-2xl bg-black text-white border border-white/20 p-3.5 shadow-2xl flex items-center justify-between gap-3 ${
        hasInstallParam ? 'top-4' : 'bottom-20'
      }`}
    >
      <div className="min-w-0">
        <p className="text-xs font-bold truncate">
          Installer NEXORA sur Android
        </p>
        <p className="text-[11px] text-neutral-300 truncate">
          {isInstallable
            ? 'Téléchargement direct prêt'
            : 'Ouvrez dans Google Chrome pour installer'}
        </p>
      </div>
      <div className="flex items-center gap-1.5 shrink-0">
        {isInstallable ? (
          <button
            type="button"
            onClick={() => install()}
            className="h-9 px-3.5 rounded-xl bg-white text-black text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Installer</span>
          </button>
        ) : (
          <a
            href={isAndroid ? chromeIntentUrl : targetInstallUrl}
            target={isAndroid ? undefined : '_blank'}
            rel="noopener noreferrer"
            className="h-9 px-3.5 rounded-xl bg-white text-black text-xs font-bold inline-flex items-center gap-1.5"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Chrome</span>
          </a>
        )}
        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label="Fermer"
          className="w-8 h-8 rounded-lg hover:bg-white/10 flex items-center justify-center cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
