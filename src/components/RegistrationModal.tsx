import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronDown,
  Eye,
  EyeOff,
  HelpCircle,
  Loader2,
  Lock,
  Mail,
  Phone,
  X,
} from 'lucide-react';
import { EligibleCountryCode, IdentityDocType, UserRole } from '../types/nexora';
import { getCountryByCode } from '../data/countriesAndPayments';
import { NexoraAvatarCrest, NexoraWordmark } from './NexoraLogo';
import { BirthdayCakeIllustration, BirthdayWheelPicker } from './BirthdayWheelPicker';
import { CountryPickerSheet } from './CountryPickerSheet';
import { apiFetch, setAuthToken } from '../utils/apiClient';
import { useBackHandler } from '../utils/backNavigation';

interface RegistrationModalProps {
  initialDisplayName: string;
  initialHandle: string;
  initialCountry: EligibleCountryCode;
  allowClose?: boolean;
  onClose?: () => void;
  onComplete: (data: {
    role: UserRole;
    displayName: string;
    handle: string;
    bio?: string;
    avatarUrl?: string;
    countryCode: EligibleCountryCode;
    email?: string;
    phone?: string;
    is18Plus: boolean;
    isProfessional?: boolean;
    proCategory?: string;
    isVerified?: boolean;
    identityVerified?: boolean;
    identityDocType?: IdentityDocType;
    identityVerifiedAt?: string;
    monetizationNotifyEnabled?: boolean;
    token?: string;
  }) => void;
}

type AuthScreen =
  | 'landing'
  | 'phone_login'
  | 'email_login'
  | 'onboard_birthday'
  | 'onboard_name'
  | 'register'
  | 'owner';

const LAST_AUTH_STORAGE_KEY = 'nexora_last_auth_method';
const LAST_EMAIL_STORAGE_KEY = 'nexora_last_login_email_v1';
const LAST_PHONE_STORAGE_KEY = 'nexora_last_login_phone_v1';

const MONTHS_FR_DISPLAY = [
  'janv.',
  'févr.',
  'mars',
  'avr.',
  'mai',
  'juin',
  'juil.',
  'août',
  'sept.',
  'oct.',
  'nov.',
  'déc.',
];

interface PendingGoogleAuth {
  token: string;
  user: {
    role: UserRole;
    displayName: string;
    handle: string;
    bio?: string;
    avatarUrl?: string;
    countryCode: EligibleCountryCode;
    email?: string;
    phone?: string;
    birthDate?: string;
    is18Plus: boolean;
    needsOnboarding?: boolean;
    isProfessional?: boolean;
    proCategory?: string;
    isVerified?: boolean;
    identityVerified?: boolean;
    identityDocType?: IdentityDocType;
    identityVerifiedAt?: string;
    monetizationNotifyEnabled?: boolean;
  };
}

function getDefaultAdultDateParts() {
  const year = Math.min(2000, new Date().getFullYear() - 18);
  return {
    day: '15',
    month: '06',
    year: String(year),
  };
}

function formatFrenchBirthDate(yearStr: string, monthStr: string, dayStr: string): string {
  const monthIdx = Math.max(0, Math.min(11, Number(monthStr) - 1));
  const dayNum = Number(dayStr) || 1;
  return `${dayNum} ${MONTHS_FR_DISPLAY[monthIdx]} ${yearStr}`;
}

function computeAgeFromParts(yearStr: string, monthStr: string, dayStr: string): number {
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);
  if (!year || !month || !day) return 0;
  const now = new Date();
  let age = now.getFullYear() - year;
  const mDiff = now.getMonth() + 1 - month;
  if (mDiff < 0 || (mDiff === 0 && now.getDate() < day)) {
    age -= 1;
  }
  return age;
}

function formatNormalizedPhone(raw: string, dialCode: string): string {
  const trimmed = raw.trim();
  const digits = trimmed.replace(/\D/g, '');
  const dialDigits = dialCode.replace(/\D/g, '');
  if (!digits) return '';
  if (trimmed.startsWith('+')) return `+${digits}`;
  if (digits.startsWith('00') && digits.length > 8) return `+${digits.slice(2)}`;
  if (digits.startsWith(dialDigits) && digits.length > dialDigits.length + 5) {
    return `+${digits}`;
  }
  return `${dialCode}${digits}`;
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = 12000
): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await apiFetch(url, { ...init, signal: controller.signal });
  } finally {
    window.clearTimeout(timer);
  }
}

export function RegistrationModal({
  initialDisplayName,
  initialCountry,
  allowClose = false,
  onClose,
  onComplete,
}: RegistrationModalProps) {
  const [screen, setScreen] = useState<AuthScreen>('landing');
  const [regMethod, setRegMethod] = useState<'email' | 'phone'>('email');
  const [pendingGoogleAuth, setPendingGoogleAuth] = useState<PendingGoogleAuth | null>(null);

  const [selectedCountry, setSelectedCountry] = useState<EligibleCountryCode>(initialCountry);
  const [countryPickerOpen, setCountryPickerOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);

  const [displayName, setDisplayName] = useState(
    initialDisplayName === 'Invité' ? '' : initialDisplayName.slice(0, 30)
  );
  const [email, setEmail] = useState('');
  const [phoneInput, setPhoneInput] = useState(() => {
    try {
      return localStorage.getItem(LAST_PHONE_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });
  const [loginIdentifier, setLoginIdentifier] = useState(() => {
    try {
      return localStorage.getItem(LAST_EMAIL_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });

  const initialDate = useMemo(() => getDefaultAdultDateParts(), []);
  const [birthDay, setBirthDay] = useState(initialDate.day);
  const [birthMonth, setBirthMonth] = useState(initialDate.month);
  const [birthYear, setBirthYear] = useState(initialDate.year);
  const [hasPickedBirthday, setHasPickedBirthday] = useState(true);

  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [ownerEmail, setOwnerEmail] = useState('');
  const [ownerClaimed, setOwnerClaimed] = useState<boolean | null>(null);
  const [googleConfigured, setGoogleConfigured] = useState<boolean | null>(null);
  const [googleRedirectUri, setGoogleRedirectUri] = useState<string>('');
  const [googleBusy, setGoogleBusy] = useState(false);
  const popupRef = useRef<Window | null>(null);
  const closeWatcherRef = useRef<number | null>(null);
  const [lastAuthMethod, setLastAuthMethod] = useState<string>(() => {
    try {
      return localStorage.getItem(LAST_AUTH_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');
  const [showCreateHint, setShowCreateHint] = useState(false);
  const [verifying, setVerifying] = useState(false);

  const handleGoBack = useCallback(() => {
    setErrorMsg('');
    setInfoMsg('');
    if (screen === 'register') {
      setScreen('landing');
    } else if (screen === 'onboard_name') {
      setScreen('onboard_birthday');
    } else if (screen === 'onboard_birthday') {
      setPendingGoogleAuth(null);
      setScreen('landing');
    } else {
      setScreen('landing');
    }
  }, [screen]);

  useBackHandler(countryPickerOpen, () => setCountryPickerOpen(false));
  useBackHandler(helpOpen, () => setHelpOpen(false));
  useBackHandler(screen !== 'landing', handleGoBack);

  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key !== 'Escape') return;
      if (helpOpen) {
        setHelpOpen(false);
      } else if (countryPickerOpen) {
        setCountryPickerOpen(false);
      } else if (screen !== 'landing') {
        handleGoBack();
      } else if (allowClose && onClose) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [helpOpen, countryPickerOpen, screen, allowClose, onClose, handleGoBack]);

  const activeCountry = useMemo(
    () => getCountryByCode(selectedCountry),
    [selectedCountry]
  );

  const computedAge = useMemo(
    () => computeAgeFromParts(birthYear, birthMonth, birthDay),
    [birthYear, birthMonth, birthDay]
  );

  const startSignupFlow = useCallback((method: 'email' | 'phone', prefillEmail?: string) => {
    const defaultDate = getDefaultAdultDateParts();
    setErrorMsg('');
    setInfoMsg('');
    setPassword('');
    setPendingGoogleAuth(null);
    setRegMethod(method);
    if (prefillEmail) setEmail(prefillEmail);
    setDisplayName('');
    setBirthDay(defaultDate.day);
    setBirthMonth(defaultDate.month);
    setBirthYear(defaultDate.year);
    setHasPickedBirthday(true);
    setScreen('register');
  }, []);

  const saveLastMethod = (method: string) => {
    setLastAuthMethod(method);
    try {
      localStorage.setItem(LAST_AUTH_STORAGE_KEY, method);
    } catch {
      // ignore storage errors
    }
  };

  useEffect(() => {
    let active = true;
    apiFetch('/api/auth/status')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { ownerClaimed?: boolean } | null) => {
        if (active && data && typeof data.ownerClaimed === 'boolean') {
          setOwnerClaimed(data.ownerClaimed);
        }
      })
      .catch(() => {});

    apiFetch('/api/auth/google/status')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { configured?: boolean; redirectUri?: string } | null) => {
        if (!active || !data) return;
        if (typeof data.configured === 'boolean') {
          setGoogleConfigured(data.configured);
        }
        if (typeof data.redirectUri === 'string' && data.redirectUri.trim()) {
          setGoogleRedirectUri(data.redirectUri.trim());
        }
      })
      .catch(() => {});

    return () => {
      active = false;
      if (closeWatcherRef.current !== null) {
        window.clearInterval(closeWatcherRef.current);
        closeWatcherRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (screen !== 'owner') return;
    let active = true;
    apiFetch('/api/auth/status')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { ownerClaimed?: boolean } | null) => {
        if (active && data && typeof data.ownerClaimed === 'boolean') {
          setOwnerClaimed(data.ownerClaimed);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [screen]);

  const completeWithSession = useCallback(
    (authData: PendingGoogleAuth) => {
      onComplete({
        role: authData.user.role === 'owner' ? 'owner' : 'creator',
        displayName: authData.user.displayName,
        handle: authData.user.handle,
        bio: authData.user.bio,
        avatarUrl: authData.user.avatarUrl,
        countryCode: authData.user.countryCode,
        email: authData.user.email,
        phone: authData.user.phone,
        is18Plus: authData.user.is18Plus,
        isProfessional: Boolean(authData.user.isProfessional),
        proCategory: authData.user.proCategory,
        isVerified: Boolean(authData.user.isVerified),
        identityVerified: Boolean(authData.user.identityVerified),
        identityDocType: authData.user.identityDocType,
        identityVerifiedAt: authData.user.identityVerifiedAt,
        monetizationNotifyEnabled: Boolean(authData.user.monetizationNotifyEnabled),
        token: authData.token,
      });
    },
    [onComplete]
  );

  const finalizeGoogleSession = useCallback(
    (authData: PendingGoogleAuth) => {
      saveLastMethod('google');
      setAuthToken(authData.token);
      if (authData.user.needsOnboarding) {
        const defaultDate = getDefaultAdultDateParts();
        setErrorMsg('');
        setInfoMsg('');
        setPendingGoogleAuth(authData);
        setDisplayName((authData.user.displayName || '').slice(0, 30));
        setBirthDay(defaultDate.day);
        setBirthMonth(defaultDate.month);
        setBirthYear(defaultDate.year);
        setHasPickedBirthday(true);
        setScreen('onboard_birthday');
        return;
      }
      completeWithSession(authData);
    },
    [completeWithSession]
  );

  const handleBirthdayContinue = () => {
    if (!hasPickedBirthday || computedAge < 18) return;
    setErrorMsg('');
    setInfoMsg('');
    setScreen(pendingGoogleAuth ? 'onboard_name' : 'register');
  };

  const handleNameStepFinish = async (skip: boolean) => {
    setErrorMsg('');
    setInfoMsg('');
    const chosenName = skip ? '' : displayName.trim().slice(0, 30);

    if (pendingGoogleAuth) {
      setVerifying(true);
      try {
        const finalName = chosenName || pendingGoogleAuth.user.displayName || 'Membre NEXORA';
        const res = await apiFetch('/api/auth/profile', {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${pendingGoogleAuth.token}`,
          },
          body: JSON.stringify({
            birthDate: `${birthYear}-${birthMonth}-${birthDay}`,
            displayName: finalName,
            countryCode: selectedCountry,
          }),
        });
        const data = (await res.json().catch(() => null)) as {
          error?: string;
          token?: string;
          user?: PendingGoogleAuth['user'];
        } | null;
        if (!res.ok || !data?.user) {
          setErrorMsg(data?.error || 'Impossible d’enregistrer votre profil. Réessayez.');
          return;
        }
        const nextToken = data.token || pendingGoogleAuth.token;
        setAuthToken(nextToken);
        setPendingGoogleAuth(null);
        completeWithSession({ token: nextToken, user: data.user });
      } catch {
        setErrorMsg('Erreur réseau lors de l’enregistrement du profil.');
      } finally {
        setVerifying(false);
      }
      return;
    }

    if (skip) {
      setDisplayName('');
    } else {
      setDisplayName(chosenName);
    }
    setScreen('register');
  };

  useEffect(() => {
    const onOAuthMessage = async (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (popupRef.current && event.source && event.source !== popupRef.current) return;
      const msg = event.data as {
        type?: string;
        exchangeCode?: string;
        error?: string;
      } | null;
      if (!msg || typeof msg !== 'object') return;

      if (closeWatcherRef.current !== null) {
        window.clearInterval(closeWatcherRef.current);
        closeWatcherRef.current = null;
      }
      popupRef.current = null;

      if (msg.type === 'OAUTH_AUTH_ERROR') {
        setGoogleBusy(false);
        setErrorMsg(msg.error || 'Connexion Google annulée.');
        return;
      }

      if (msg.type === 'OAUTH_AUTH_SUCCESS') {
        try {
          let authData: {
            token?: string;
            user?: Parameters<typeof finalizeGoogleSession>[0]['user'];
          } | null = null;

          if (msg.exchangeCode) {
            const exRes = await apiFetch('/api/auth/google/exchange', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ exchangeCode: msg.exchangeCode }),
            });
            if (exRes.ok) {
              authData = await exRes.json();
            }
          }

          if (!authData?.user || !authData?.token) {
            const statusRes = await apiFetch('/api/auth/status');
            if (statusRes.ok) {
              const sData = await statusRes.json();
              if (sData?.sessionUser && sData?.token) {
                authData = { user: sData.sessionUser, token: sData.token };
              }
            }
          }

          if (!authData?.user || !authData?.token) {
            setErrorMsg('Session Google introuvable. Réessayez.');
            return;
          }

          finalizeGoogleSession({ token: authData.token, user: authData.user });
        } catch {
          setErrorMsg('Erreur lors de la finalisation de la connexion Google.');
        } finally {
          setGoogleBusy(false);
        }
      }
    };

    window.addEventListener('message', onOAuthMessage);
    return () => window.removeEventListener('message', onOAuthMessage);
  }, [finalizeGoogleSession]);

  const handleGoogleAuthClick = async () => {
    setErrorMsg('');
    setInfoMsg('');
    setGoogleBusy(true);
    try {
      const res = await apiFetch(
        `/api/auth/google/url?countryCode=${encodeURIComponent(selectedCountry)}`
      );
      const contentType = res.headers.get('content-type') || '';
      const data = contentType.includes('application/json')
        ? ((await res.json().catch(() => null)) as {
            url?: string;
            redirectUri?: string;
            configured?: boolean;
            error?: string;
          } | null)
        : null;
      if (!res.ok || !data?.url) {
        if (!contentType.includes('application/json') || res.redirected) {
          setErrorMsg(
            'Le serveur NEXORA a été bloqué par une redirection navigateur (ex. cookie de prévisualisation). Rechargez la page dans AI Studio ou ouvrez votre lien Render.'
          );
        } else if (data?.configured === false) {
          setGoogleConfigured(false);
          if (data.redirectUri) setGoogleRedirectUri(data.redirectUri);
          setInfoMsg(
            data.error ||
              'Ajoutez GOOGLE_CLIENT_ID et GOOGLE_CLIENT_SECRET dans Settings > Secrets du serveur pour activer Google. En attendant, utilisez Gmail ou téléphone.'
          );
        } else {
          setErrorMsg(
            data?.error ||
              'Connexion Google indisponible pour le moment. Utilisez votre adresse Gmail ou votre téléphone.'
          );
        }
        setGoogleBusy(false);
        return;
      }
      const popup = window.open(
        data.url,
        'nexora_google_oauth',
        'width=520,height=680,menubar=no,toolbar=no'
      );
      if (!popup) {
        let isTopLevel = false;
        try {
          isTopLevel = window.self === window.top;
        } catch {
          isTopLevel = false;
        }
        if (isTopLevel) {
          window.location.href = data.url;
          return;
        }
        setErrorMsg(
          'Fenêtre Google bloquée par votre navigateur. Autorisez les pop-ups ou utilisez votre Gmail / téléphone.'
        );
        setGoogleBusy(false);
        return;
      }
      popupRef.current = popup;
      if (closeWatcherRef.current !== null) {
        window.clearInterval(closeWatcherRef.current);
      }
      closeWatcherRef.current = window.setInterval(() => {
        if (popup.closed) {
          if (closeWatcherRef.current !== null) {
            window.clearInterval(closeWatcherRef.current);
            closeWatcherRef.current = null;
          }
          popupRef.current = null;
          window.setTimeout(async () => {
            try {
              const statusRes = await apiFetch('/api/auth/status');
              if (statusRes.ok) {
                const sData = await statusRes.json();
                if (sData?.sessionUser && sData?.token) {
                  finalizeGoogleSession({
                    token: sData.token,
                    user: sData.sessionUser,
                  });
                }
              }
            } catch {
              // ignore status poll errors
            } finally {
              setGoogleBusy(false);
            }
          }, 500);
        }
      }, 450);
    } catch {
      setErrorMsg('Impossible d’ouvrir la connexion Google.');
      setGoogleBusy(false);
    }
  };

  const handleLandingPhoneContinue = () => {
    setErrorMsg('');
    setShowCreateHint(false);
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setErrorMsg('Pas de connexion Internet. Vérifiez votre réseau puis réessayez.');
      return;
    }
    const digits = phoneInput.replace(/\D/g, '');
    if (digits.length < 6) {
      setErrorMsg(`Saisissez votre numéro de téléphone (${activeCountry.dialCode}).`);
      return;
    }
    setPassword('');
    setScreen('phone_login');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (verifying) return;
    setErrorMsg('');
    setInfoMsg('');
    setShowCreateHint(false);
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setErrorMsg('Pas de connexion Internet. Vérifiez votre réseau puis réessayez.');
      return;
    }

    if (screen === 'owner') {
      const cleanEmail = ownerEmail
        .replace(/[\u200B-\u200D\uFEFF\u00A0]/g, '')
        .trim()
        .toLowerCase();
      if (!cleanEmail || !cleanEmail.includes('@')) {
        setErrorMsg('Veuillez saisir votre adresse Gmail propriétaire.');
        return;
      }
      if (!password.trim()) {
        setErrorMsg('Veuillez saisir votre mot de passe propriétaire.');
        return;
      }
      if (ownerClaimed === false && password.trim().length < 6) {
        setErrorMsg('Choisissez un mot de passe d’au moins 6 caractères.');
        return;
      }
      setVerifying(true);
      try {
        const res = await fetchWithTimeout('/api/auth/owner-login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: cleanEmail, password }),
        });
        const contentType = res.headers.get('content-type') || '';
        const data = contentType.includes('application/json')
          ? ((await res.json().catch(() => null)) as {
              error?: string;
              ownerEmailMismatch?: boolean;
              token?: string;
              ownerName?: string;
              countryCode?: EligibleCountryCode;
              user?: {
                displayName: string;
                handle: string;
                bio?: string;
                avatarUrl?: string;
                countryCode: EligibleCountryCode;
                proCategory?: string;
              };
            } | null)
          : null;
        if (!res.ok || !data?.token) {
          setErrorMsg(
            data?.error ||
              (!contentType.includes('application/json') || res.redirected
                ? 'Le serveur NEXORA a été bloqué par une redirection navigateur (cookie de prévisualisation). Rechargez la page dans AI Studio ou déployez sur Render (Web Service).'
                : res.status >= 500
                  ? 'Serveur temporairement indisponible. Réessayez dans quelques secondes.'
                  : 'Connexion propriétaire impossible. Vérifiez votre Gmail et mot de passe, ou connectez-vous avec Google.')
          );
          return;
        }
        saveLastMethod('owner');
        setAuthToken(data.token);
        onComplete({
          role: 'owner',
          displayName: data.user?.displayName || data.ownerName || 'NEXORA',
          handle: data.user?.handle || '@nexora',
          bio: data.user?.bio,
          avatarUrl: data.user?.avatarUrl,
          countryCode: data.user?.countryCode || data.countryCode || selectedCountry,
          is18Plus: true,
          isProfessional: true,
          proCategory: data.user?.proCategory || 'Propriétaire & Fondateur',
          isVerified: true,
          token: data.token,
        });
      } catch {
        setErrorMsg('Impossible de contacter le serveur d’authentification.');
      } finally {
        setVerifying(false);
      }
      return;
    }

    if (password.length < 6) {
      setErrorMsg('Le mot de passe doit contenir au moins 6 caractères.');
      return;
    }

    if (screen === 'register') {
      if (computedAge < 18) {
        setErrorMsg('Vous devez avoir au moins 18 ans pour créer un compte NEXORA.');
        return;
      }
      if (regMethod === 'email') {
        const cleanEmail = email.trim().toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
          setErrorMsg('Veuillez saisir une adresse Gmail valide (ex: nom@gmail.com).');
          return;
        }
      } else {
        const digits = phoneInput.replace(/\D/g, '');
        if (digits.length < 6) {
          setErrorMsg(`Veuillez saisir votre numéro de téléphone (${activeCountry.dialCode}).`);
          return;
        }
      }
    } else if (screen === 'phone_login') {
      const digits = phoneInput.replace(/\D/g, '');
      if (digits.length < 6) {
        setErrorMsg(`Entrez votre numéro de téléphone (${activeCountry.dialCode}).`);
        return;
      }
    } else if (screen === 'email_login') {
      if (!loginIdentifier.trim()) {
        setErrorMsg('Entrez votre adresse Gmail ou votre @identifiant.');
        return;
      }
    }

    setVerifying(true);
    try {
      const formattedPhone = formatNormalizedPhone(phoneInput, activeCountry.dialCode);
      const rawPhoneDigits = phoneInput.replace(/\D/g, '');

      const endpoint = screen === 'register' ? '/api/auth/register' : '/api/auth/login';
      const fallbackDisplayName =
        displayName.trim() ||
        (regMethod === 'email'
          ? email.trim().split('@')[0]
          : `Membre ${rawPhoneDigits.slice(-4) || 'NEXORA'}`);

      const payload =
        screen === 'register'
          ? {
              authMethod: regMethod,
              displayName: fallbackDisplayName.slice(0, 30),
              email: regMethod === 'email' ? email.trim().toLowerCase() : undefined,
              phone: regMethod === 'phone' ? formattedPhone : undefined,
              birthDate: `${birthYear}-${birthMonth}-${birthDay}`,
              countryCode: selectedCountry,
              is18Plus: computedAge >= 18,
              password,
            }
          : {
              identifier:
                screen === 'phone_login' ? formattedPhone : loginIdentifier.trim(),
              countryCode: selectedCountry,
              password,
            };

      const doAuthRequest = () =>
        fetchWithTimeout(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
      let res: Response;
      try {
        res = await doAuthRequest();
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          setErrorMsg('La connexion prend trop de temps. Vérifiez votre réseau et réessayez.');
          return;
        }
        // Retry once on brief connection drop ONLY for login (safe/idempotent)
        if (screen === 'register') {
          setErrorMsg('Connexion interrompue. Vérifiez votre réseau puis réessayez.');
          return;
        }
        await new Promise((r) => window.setTimeout(r, 400));
        res = await doAuthRequest();
      }
      const contentType = res.headers.get('content-type') || '';
      const data = contentType.includes('application/json')
        ? ((await res.json().catch(() => null)) as {
        error?: string;
        ownerReserved?: boolean;
        token?: string;
        user?: {
          role: UserRole;
          displayName: string;
          handle: string;
          bio?: string;
          avatarUrl?: string;
          countryCode: EligibleCountryCode;
          email?: string;
          phone?: string;
          is18Plus: boolean;
          isProfessional?: boolean;
          proCategory?: string;
          isVerified?: boolean;
          identityVerified?: boolean;
          identityDocType?: IdentityDocType;
          identityVerifiedAt?: string;
          monetizationNotifyEnabled?: boolean;
        };
      } | null)
        : null;

      if (!res.ok || !data?.user || !data.token) {
        if (data?.ownerReserved && screen === 'register') {
          setOwnerEmail(email.trim().toLowerCase());
          setInfoMsg(
            data.error ||
              'Votre compte Propriétaire NEXORA inclut déjà toutes les fonctionnalités Créateur. Connectez-vous avec votre mot de passe.'
          );
          setScreen('owner');
          return;
        }
        if (
          res.status === 401 &&
          (screen === 'phone_login' || screen === 'email_login')
        ) {
          setShowCreateHint(true);
        }
        setErrorMsg(
          data?.error ||
            (!contentType.includes('application/json') || res.redirected
              ? 'Serveur momentanément inaccessible (redirection détectée). Rechargez la page puis réessayez.'
              : res.status >= 500
                ? 'Serveur temporairement indisponible. Réessayez dans quelques secondes.'
                : screen === 'register'
                  ? 'Impossible de créer ce compte.'
                  : 'Identifiant ou mot de passe incorrect.')
        );
        return;
      }

      const isPhoneAuth =
        screen === 'phone_login' || (screen === 'register' && regMethod === 'phone');
      saveLastMethod(isPhoneAuth ? 'phone' : 'email');
      try {
        if (isPhoneAuth && phoneInput.trim()) {
          localStorage.setItem(LAST_PHONE_STORAGE_KEY, phoneInput.trim());
        } else if (!isPhoneAuth) {
          const usedEmail = (screen === 'register' ? email : loginIdentifier).trim();
          if (usedEmail) localStorage.setItem(LAST_EMAIL_STORAGE_KEY, usedEmail);
        }
      } catch {
        // Ignore storage errors
      }
      setAuthToken(data.token);
      onComplete({
        role: data.user.role === 'owner' ? 'owner' : 'creator',
        displayName: data.user.displayName,
        handle: data.user.handle,
        bio: data.user.bio,
        avatarUrl: data.user.avatarUrl,
        countryCode: data.user.countryCode,
        email: data.user.email,
        phone: data.user.phone,
        is18Plus: data.user.is18Plus,
        isProfessional: Boolean(data.user.isProfessional),
        proCategory: data.user.proCategory,
        isVerified: Boolean(data.user.isVerified),
        identityVerified: Boolean(data.user.identityVerified),
        identityDocType: data.user.identityDocType,
        identityVerifiedAt: data.user.identityVerifiedAt,
        monetizationNotifyEnabled: Boolean(data.user.monetizationNotifyEnabled),
        token: data.token,
      });
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setErrorMsg('Délai dépassé. Vérifiez votre connexion Internet puis réessayez.');
      } else {
        setErrorMsg('Erreur réseau lors de la connexion. Réessayez dans un instant.');
      }
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-white text-neutral-950 flex flex-col">
      {/* Top Bar matching TikTok login screenshot */}
      <header className="shrink-0 h-14 px-4 pt-[env(safe-area-inset-top)] flex items-center justify-between">
        {screen !== 'landing' ? (
          <button
            type="button"
            onClick={handleGoBack}
            aria-label="Retour"
            className="w-10 h-10 -ml-2 rounded-full hover:bg-neutral-100 flex items-center justify-center cursor-pointer"
          >
            <ArrowLeft className="w-6 h-6 text-neutral-900" />
          </button>
        ) : allowClose && onClose ? (
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="w-10 h-10 -ml-2 rounded-full hover:bg-neutral-100 flex items-center justify-center cursor-pointer"
          >
            <X className="w-6 h-6 text-neutral-900" />
          </button>
        ) : (
          <div className="w-10" aria-hidden="true" />
        )}

        {screen === 'onboard_name' ? (
          <button
            type="button"
            disabled={verifying}
            onClick={() => void handleNameStepFinish(true)}
            className="h-10 px-2 text-[15px] font-medium text-neutral-600 hover:text-black disabled:opacity-50 cursor-pointer"
          >
            Ignorer
          </button>
        ) : screen === 'onboard_birthday' ? (
          <button
            type="button"
            onClick={() => {
              const defaultDate = getDefaultAdultDateParts();
              setBirthDay(defaultDate.day);
              setBirthMonth(defaultDate.month);
              setBirthYear(defaultDate.year);
              setHasPickedBirthday(true);
              setScreen('register');
            }}
            className="h-10 px-2 text-[15px] font-medium text-neutral-600 hover:text-black cursor-pointer"
          >
            Ignorer
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setHelpOpen(true)}
            aria-label="Aide connexion"
            className="w-10 h-10 -mr-2 rounded-full hover:bg-neutral-100 flex items-center justify-center cursor-pointer"
          >
            <HelpCircle className="w-6 h-6 text-neutral-900 stroke-[1.75]" />
          </button>
        )}
      </header>

      {/* Main Content */}
      {screen === 'landing' ? (
        <div className="flex-1 overflow-y-auto px-6 flex flex-col justify-between pb-[max(1.5rem,env(safe-area-inset-bottom))]">
          <div className="w-full max-w-sm mx-auto pt-8 sm:pt-14 flex flex-col items-center">
            {/* NEXORA Centered Brand Lockup */}
            <div className="flex items-center justify-center gap-3 mb-10">
              <NexoraAvatarCrest size={42} />
              <span className="font-display font-extrabold text-[34px] tracking-tight text-neutral-950 leading-none">
                NEXORA
              </span>
            </div>

            {/* Rounded Pill Phone Input (CI +225 | Numéro de téléphone) */}
            <div className="w-full h-13 rounded-full bg-neutral-100 flex items-center px-2 mb-3.5">
              <button
                type="button"
                onClick={() => setCountryPickerOpen(true)}
                className="h-9 px-3 flex items-center gap-1 text-sm font-semibold text-neutral-950 shrink-0 cursor-pointer"
              >
                <span>{activeCountry.code}</span>
                <span>{activeCountry.dialCode}</span>
                <ChevronDown className="w-4 h-4 text-neutral-600" />
              </button>
              <span className="w-px h-5 bg-neutral-300 mx-1 shrink-0" />
              <input
                type="tel"
                inputMode="tel"
                autoComplete="tel-national"
                value={phoneInput}
                onChange={(e) => {
                  setPhoneInput(e.target.value);
                  if (errorMsg) setErrorMsg('');
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleLandingPhoneContinue();
                }}
                placeholder="Numéro de téléphone"
                className="flex-1 min-w-0 h-full bg-transparent px-3 text-[15px] text-neutral-950 placeholder:text-neutral-400 focus:outline-none"
              />
            </div>

            {/* Primary Black Pill Button: Connexion */}
            <button
              type="button"
              onClick={handleLandingPhoneContinue}
              className="w-full h-13 rounded-full bg-black hover:bg-neutral-900 active:scale-[0.99] text-white font-bold text-[15px] transition-colors cursor-pointer"
            >
              Connexion
            </button>

            {infoMsg && (
              <p
                role="status"
                className="w-full mt-3 text-xs font-semibold text-cyan-800 bg-[#20D5EC]/15 px-3.5 py-2.5 rounded-2xl text-center break-words"
              >
                {infoMsg}
              </p>
            )}
            {errorMsg && (
              <p
                role="alert"
                className="w-full mt-3 text-xs font-semibold text-[#FE2C55] bg-[#FE2C55]/10 px-3.5 py-2.5 rounded-2xl text-center"
              >
                {errorMsg}
              </p>
            )}

            {/* Divider "ou" */}
            <div className="w-full flex items-center gap-4 my-6">
              <span className="flex-1 h-px bg-neutral-200" />
              <span className="text-xs font-semibold text-neutral-500">ou</span>
              <span className="flex-1 h-px bg-neutral-200" />
            </div>

            {/* Auth Method Pill Buttons */}
            <div className="w-full space-y-3">
              <button
                type="button"
                onClick={() => {
                  setErrorMsg('');
                  setPassword('');
                  setScreen('email_login');
                }}
                className="relative w-full h-13 px-5 rounded-full border border-neutral-200 bg-white hover:bg-neutral-50 text-neutral-950 font-semibold text-[14px] flex items-center justify-center cursor-pointer"
              >
                <Mail className="w-5 h-5 text-neutral-900 absolute left-5 shrink-0" />
                <span className="truncate px-7 whitespace-nowrap">
                  Continuer avec Gmail / @identifiant
                </span>
                {lastAuthMethod === 'email' && (
                  <span className="absolute -top-2.5 right-3 px-2.5 py-0.5 rounded-full bg-[#20D5EC] text-white text-[10px] font-bold shadow-xs">
                    Dernière connexion
                  </span>
                )}
              </button>

              <button
                type="button"
                disabled={googleBusy}
                onClick={() => void handleGoogleAuthClick()}
                className="relative w-full h-13 px-5 rounded-full border border-neutral-200 bg-white hover:bg-neutral-50 text-neutral-950 font-semibold text-[14px] flex items-center justify-center cursor-pointer disabled:opacity-60"
              >
                <svg
                  viewBox="0 0 24 24"
                  className="w-5 h-5 absolute left-5 shrink-0"
                  aria-hidden="true"
                >
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.3 0 6.08-1.09 8.11-2.96l-3.88-3.05c-1.09.74-2.48 1.16-4.23 1.16-3.24 0-5.99-2.18-6.97-5.12H1.04v3.14C3.07 21.2 7.21 24 12 24Z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.03 14.03a7.17 7.17 0 0 1 0-4.06V6.83H1.04a11.98 11.98 0 0 0 0 10.34l3.99-3.14Z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.85c1.84 0 3.49.64 4.78 1.88l3.56-3.56C18.07 1.19 15.3 0 12 0 7.21 0 3.07 2.8 1.04 6.83l3.99 3.14C6.01 7.03 8.76 4.85 12 4.85Z"
                  />
                </svg>
                <span className="truncate px-7 whitespace-nowrap">
                  {googleBusy ? 'Connexion avec Google…' : 'Continuer avec Google'}
                </span>
                {lastAuthMethod === 'google' && (
                  <span className="absolute -top-2.5 right-3 px-2.5 py-0.5 rounded-full bg-[#20D5EC] text-white text-[10px] font-bold shadow-xs">
                    Dernière connexion
                  </span>
                )}
              </button>

              {googleConfigured === false && (
                <p className="text-[11px] text-neutral-500 text-center px-2">
                  Utilisez votre Gmail ou votre numéro de téléphone pour vous connecter immédiatement.
                </p>
              )}

              <button
                type="button"
                onClick={() => {
                  setErrorMsg('');
                  setPassword('');
                  setScreen('owner');
                }}
                className="w-full h-11 px-4 rounded-full text-neutral-600 hover:text-black hover:bg-neutral-50 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>Espace Propriétaire</span>
              </button>
            </div>
          </div>

          {/* Bottom Create Account Link & Legal Copy */}
          <div className="w-full max-w-sm mx-auto pt-8 text-center space-y-4">
            <button
              type="button"
              onClick={() =>
                startSignupFlow(phoneInput.replace(/\D/g, '').length >= 6 ? 'phone' : 'email')
              }
              className="text-[15px] font-bold text-[#FE2C55] hover:underline underline-offset-4 cursor-pointer"
            >
              Créer un compte
            </button>

            <p className="text-[11px] leading-relaxed text-neutral-500">
              En continuant avec un compte situé dans le pays suivant :{' '}
              <button
                type="button"
                onClick={() => setCountryPickerOpen(true)}
                className="font-semibold text-blue-700 hover:underline cursor-pointer"
              >
                {activeCountry.code}
              </button>
              , tu acceptes nos{' '}
              <span className="font-semibold text-neutral-800">
                Conditions d&apos;utilisation
              </span>{' '}
              et notre{' '}
              <span className="font-semibold text-neutral-800">
                politique de confidentialité
              </span>
              .
            </p>
          </div>
        </div>
      ) : screen === 'onboard_birthday' ? (
        <div className="flex-1 min-h-0 flex flex-col justify-between px-6 pt-4 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
          <div className="w-full max-w-md mx-auto space-y-6">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <h1 className="text-[30px] leading-[1.12] font-display font-extrabold tracking-tight text-neutral-950">
                  Quelle est ta date de naissance ?
                </h1>
                <p className="text-[14px] leading-snug text-neutral-500 mt-3">
                  Ta date de naissance ne sera pas affichée publiquement.
                </p>
              </div>
              <BirthdayCakeIllustration />
            </div>

            <button
              type="button"
              onClick={() => setHasPickedBirthday(true)}
              className="w-full h-13 px-4 bg-[#F1F1F2] text-left text-[15px] flex items-center cursor-pointer"
            >
              <span
                className={
                  hasPickedBirthday
                    ? 'text-neutral-950 font-medium'
                    : 'text-neutral-400 font-normal'
                }
              >
                {hasPickedBirthday
                  ? formatFrenchBirthDate(birthYear, birthMonth, birthDay)
                  : 'Date de naissance'}
              </span>
            </button>

            {hasPickedBirthday && computedAge < 18 && (
              <p role="alert" className="text-xs font-semibold text-[#FE2C55] -mt-3">
                Vous devez avoir au moins 18 ans pour créer un compte.
              </p>
            )}
          </div>

          <div className="w-full max-w-md mx-auto space-y-10 pt-6">
            <BirthdayWheelPicker
              day={birthDay}
              month={birthMonth}
              year={birthYear}
              onChange={({ day, month, year }) => {
                setBirthDay(day);
                setBirthMonth(month);
                setBirthYear(year);
                setHasPickedBirthday(true);
                if (errorMsg) setErrorMsg('');
              }}
            />

            <button
              type="button"
              disabled={!hasPickedBirthday || computedAge < 18}
              onClick={handleBirthdayContinue}
              className={`w-full h-13 rounded-full font-bold text-[15px] transition-colors ${
                hasPickedBirthday && computedAge >= 18
                  ? 'bg-black hover:bg-neutral-900 text-white cursor-pointer'
                  : 'bg-[#D1D2D5] text-white cursor-not-allowed'
              }`}
            >
              Continuer
            </button>
          </div>
        </div>
      ) : screen === 'onboard_name' ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleNameStepFinish(false);
          }}
          className="flex-1 min-h-0 flex flex-col px-6 pt-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]"
        >
          <div className="w-full max-w-md mx-auto">
            <h1 className="text-[30px] leading-[1.15] font-display font-extrabold tracking-tight text-neutral-950">
              Crée un nom
            </h1>
            <p className="text-[14px] leading-relaxed text-neutral-500 mt-2.5">
              Tu peux choisir ce que tu veux et le modifier plus tard. Si tu ignores
              cette étape, un nom par défaut te sera attribué.
            </p>

            <div className="mt-7">
              <input
                type="text"
                autoFocus
                maxLength={30}
                autoComplete="name"
                value={displayName}
                onChange={(e) => {
                  setDisplayName(e.target.value.slice(0, 30));
                  if (errorMsg) setErrorMsg('');
                }}
                placeholder="Nom"
                className="w-full h-13 px-5 rounded-full bg-[#F1F1F2] text-[15px] font-medium text-neutral-950 placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-black/15"
              />
              <div className="mt-2 pl-2 text-[13px] font-normal text-neutral-500 tabular-nums">
                {displayName.length}/30
              </div>
            </div>

            {errorMsg && (
              <p
                role="alert"
                className="mt-4 text-xs font-semibold text-[#FE2C55] bg-[#FE2C55]/10 px-3.5 py-2.5 rounded-2xl"
              >
                {errorMsg}
              </p>
            )}

            <button
              type="submit"
              disabled={verifying}
              className="w-full h-13 mt-8 rounded-full bg-black hover:bg-neutral-900 disabled:opacity-50 text-white font-bold text-[15px] transition-colors cursor-pointer"
            >
              {verifying ? 'Enregistrement...' : 'Continuer'}
            </button>
          </div>
        </form>
      ) : (
        <form
          onSubmit={handleSubmit}
          noValidate
          className="flex-1 min-h-0 flex flex-col"
        >
          <div className="flex-1 min-h-0 overflow-y-auto px-6 py-4">
            <div className="w-full max-w-md mx-auto space-y-5">
              <div className="flex items-center justify-between gap-2">
                <NexoraWordmark />
                <button
                  type="button"
                  onClick={() => setCountryPickerOpen(true)}
                  className="h-9 px-3 rounded-full bg-neutral-100 text-xs font-bold text-neutral-900 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <span>{activeCountry.flag}</span>
                  <span>{activeCountry.code} {activeCountry.dialCode}</span>
                  <ChevronDown className="w-3.5 h-3.5 text-neutral-500" />
                </button>
              </div>

              {screen === 'owner' && (
                <div className="space-y-4">
                  <div>
                    <h1 className="text-2xl font-display font-bold tracking-tight text-neutral-950">
                      Connexion Propriétaire
                    </h1>
                    <p className="text-sm text-neutral-600 mt-1">
                      {ownerClaimed === false
                        ? 'Accès strictement réservé à l’adresse Gmail du propriétaire autorisé. Choisissez un mot de passe pour activer cet espace.'
                        : 'Accès strictement réservé à l’adresse Gmail du propriétaire autorisé.'}
                    </p>
                  </div>
                  <div>
                    <label
                      htmlFor="owner-email"
                      className="block text-xs font-semibold text-neutral-700 mb-1.5"
                    >
                      Gmail du propriétaire
                    </label>
                    <input
                      id="owner-email"
                      type="email"
                      autoComplete="email"
                      value={ownerEmail}
                      onChange={(e) => setOwnerEmail(e.target.value)}
                      placeholder="nom@gmail.com"
                      className="w-full h-12 px-4 rounded-2xl bg-neutral-100 text-[15px] text-neutral-950 focus:outline-none focus:ring-2 focus:ring-black"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="owner-password"
                      className="block text-xs font-semibold text-neutral-700 mb-1.5"
                    >
                      {ownerClaimed === false
                        ? 'Créer votre mot de passe (min. 6 caractères)'
                        : 'Mot de passe propriétaire'}
                    </label>
                    <div className="relative">
                      <input
                        id="owner-password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="current-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••"
                        className="w-full h-12 pl-4 pr-12 rounded-2xl bg-neutral-100 text-[15px] text-neutral-950 focus:outline-none focus:ring-2 focus:ring-black"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label="Afficher ou masquer"
                        className="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 flex items-center justify-center text-neutral-500 cursor-pointer"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={googleBusy}
                    onClick={() => void handleGoogleAuthClick()}
                    className="w-full h-11 rounded-full border border-neutral-200 bg-white hover:bg-neutral-50 text-sm font-semibold text-neutral-900 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                  >
                    <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
                      <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z" />
                      <path fill="#34A853" d="M12 24c3.3 0 6.08-1.09 8.11-2.96l-3.88-3.05c-1.09.74-2.48 1.16-4.23 1.16-3.24 0-5.99-2.18-6.97-5.12H1.04v3.14C3.07 21.2 7.21 24 12 24Z" />
                      <path fill="#FBBC05" d="M5.03 14.03a7.17 7.17 0 0 1 0-4.06V6.83H1.04a11.98 11.98 0 0 0 0 10.34l3.99-3.14Z" />
                      <path fill="#EA4335" d="M12 4.85c1.84 0 3.49.64 4.78 1.88l3.56-3.56C18.07 1.19 15.3 0 12 0 7.21 0 3.07 2.8 1.04 6.83l3.99 3.14C6.01 7.03 8.76 4.85 12 4.85Z" />
                    </svg>
                    <span>
                      {googleBusy
                        ? 'Connexion Google...'
                        : 'Mot de passe oublié ? Continuer avec Google'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setErrorMsg('');
                      setInfoMsg('');
                      if (ownerEmail.trim()) {
                        setLoginIdentifier(ownerEmail.trim());
                      }
                      setPassword('');
                      setScreen('email_login');
                    }}
                    className="w-full text-center text-xs font-semibold text-neutral-600 hover:text-black cursor-pointer"
                  >
                    Ce n&apos;est pas le compte propriétaire ? Se connecter en tant que créateur
                  </button>
                </div>
              )}

              {screen === 'phone_login' && (
                <div className="space-y-4">
                  <div>
                    <h1 className="text-2xl font-display font-bold tracking-tight text-neutral-950">
                      Connexion par téléphone
                    </h1>
                    <p className="text-sm text-neutral-600 mt-1">
                      Entrez votre mot de passe pour vous connecter avec{' '}
                      <strong className="text-neutral-950">
                        {formatNormalizedPhone(phoneInput, activeCountry.dialCode)}
                      </strong>
                    </p>
                  </div>
                  <div className="h-12 rounded-2xl bg-neutral-100 flex items-center px-2">
                    <button
                      type="button"
                      onClick={() => setCountryPickerOpen(true)}
                      className="h-8 px-2.5 flex items-center gap-1 text-xs font-bold shrink-0 cursor-pointer"
                    >
                      <span>{activeCountry.code}</span>
                      <span>{activeCountry.dialCode}</span>
                    </button>
                    <span className="w-px h-5 bg-neutral-300 mx-1" />
                    <input
                      type="tel"
                      inputMode="tel"
                      value={phoneInput}
                      onChange={(e) => setPhoneInput(e.target.value)}
                      className="flex-1 min-w-0 bg-transparent px-2 text-[15px] focus:outline-none"
                    />
                  </div>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Mot de passe"
                      className="w-full h-12 pl-4 pr-12 rounded-2xl bg-neutral-100 text-[15px] focus:outline-none focus:ring-2 focus:ring-black"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label="Afficher ou masquer"
                      className="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 flex items-center justify-center text-neutral-500 cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => startSignupFlow('phone')}
                    className="w-full h-11 rounded-full border border-neutral-200 bg-white hover:bg-neutral-50 text-sm font-semibold text-[#FE2C55] cursor-pointer"
                  >
                    Pas encore de compte ? Créer un compte avec ce numéro
                  </button>
                </div>
              )}

              {screen === 'email_login' && (
                <div className="space-y-4">
                  <div>
                    <h1 className="text-2xl font-display font-bold tracking-tight text-neutral-950">
                      Connexion
                    </h1>
                    <p className="text-sm text-neutral-600 mt-1">
                      Utilisez votre adresse Gmail ou votre @nom d&apos;utilisateur.
                    </p>
                  </div>
                  <input
                    type="text"
                    autoComplete="username"
                    value={loginIdentifier}
                    onChange={(e) => setLoginIdentifier(e.target.value)}
                    placeholder="Gmail ou @identifiant"
                    className="w-full h-12 px-4 rounded-2xl bg-neutral-100 text-[15px] focus:outline-none focus:ring-2 focus:ring-black"
                  />
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Mot de passe"
                      className="w-full h-12 pl-4 pr-12 rounded-2xl bg-neutral-100 text-[15px] focus:outline-none focus:ring-2 focus:ring-black"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label="Afficher ou masquer"
                      className="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 flex items-center justify-center text-neutral-500 cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      startSignupFlow(
                        'email',
                        loginIdentifier.includes('@')
                          ? loginIdentifier.trim().toLowerCase()
                          : undefined
                      )
                    }
                    className="w-full h-11 rounded-full border border-neutral-200 bg-white hover:bg-neutral-50 text-sm font-semibold text-[#FE2C55] cursor-pointer"
                  >
                    Pas encore de compte ? Créer un compte avec Gmail
                  </button>
                </div>
              )}

              {screen === 'register' && (
                <div className="space-y-4">
                  <div>
                    <h1 className="text-2xl font-display font-bold tracking-tight text-neutral-950">
                      Gmail ou téléphone
                    </h1>
                    <p className="text-sm text-neutral-500 mt-1">
                      Ajoute ton identifiant et un mot de passe pour finaliser ton compte.
                    </p>
                  </div>

                  {/* Email vs Téléphone tabs */}
                  <div className="grid grid-cols-2 border-b border-neutral-200">
                    <button
                      type="button"
                      onClick={() => {
                        setRegMethod('email');
                        setErrorMsg('');
                      }}
                      className={`py-2.5 text-sm font-bold border-b-2 inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                        regMethod === 'email'
                          ? 'border-black text-black'
                          : 'border-transparent text-neutral-500'
                      }`}
                    >
                      <Mail className="w-4 h-4" />
                      <span>Gmail</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRegMethod('phone');
                        setErrorMsg('');
                      }}
                      className={`py-2.5 text-sm font-bold border-b-2 inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                        regMethod === 'phone'
                          ? 'border-black text-black'
                          : 'border-transparent text-neutral-500'
                      }`}
                    >
                      <Phone className="w-4 h-4" />
                      <span>Téléphone</span>
                    </button>
                  </div>

                  {regMethod === 'email' ? (
                    <input
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="Adresse Gmail (ex: nom@gmail.com)"
                      className="w-full h-13 px-5 rounded-full bg-[#F1F1F2] text-[15px] focus:outline-none focus:ring-2 focus:ring-black/15"
                    />
                  ) : (
                    <div className="h-13 rounded-full bg-[#F1F1F2] flex items-center px-2">
                      <button
                        type="button"
                        onClick={() => setCountryPickerOpen(true)}
                        className="h-8 px-3 flex items-center gap-1 text-xs font-bold shrink-0 cursor-pointer"
                      >
                        <span>{activeCountry.code}</span>
                        <span>{activeCountry.dialCode}</span>
                        <ChevronDown className="w-3.5 h-3.5 text-neutral-500" />
                      </button>
                      <span className="w-px h-5 bg-neutral-300 mx-1" />
                      <input
                        type="tel"
                        inputMode="tel"
                        autoComplete="tel-national"
                        value={phoneInput}
                        onChange={(e) => setPhoneInput(e.target.value)}
                        placeholder="Numéro de téléphone"
                        className="flex-1 min-w-0 bg-transparent px-2 text-[15px] focus:outline-none"
                      />
                    </div>
                  )}

                  {/* Mot de passe */}
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Mot de passe (minimum 6 caractères)"
                      className="w-full h-13 pl-5 pr-12 rounded-full bg-[#F1F1F2] text-[15px] focus:outline-none focus:ring-2 focus:ring-black/15"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label="Afficher ou masquer"
                      className="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 flex items-center justify-center text-neutral-500 cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>

                  {/* Optionnel : nom affiché */}
                  <input
                    type="text"
                    maxLength={30}
                    autoComplete="name"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value.slice(0, 30))}
                    placeholder="Nom affiché (optionnel)"
                    className="w-full h-13 px-5 rounded-full bg-[#F1F1F2] text-[15px] focus:outline-none focus:ring-2 focus:ring-black/15"
                  />

                  <div className="flex items-center justify-between text-xs pt-1 px-1">
                    <button
                      type="button"
                      onClick={() => setScreen('onboard_birthday')}
                      className="text-neutral-500 hover:text-black cursor-pointer"
                    >
                      Date : <strong className="text-neutral-800">{formatFrenchBirthDate(birthYear, birthMonth, birthDay)}</strong>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setErrorMsg('');
                        setInfoMsg('');
                        setScreen(regMethod === 'phone' ? 'phone_login' : 'email_login');
                      }}
                      className="font-semibold text-[#FE2C55] hover:underline cursor-pointer"
                    >
                      Déjà un compte ? Se connecter
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Sticky Submit Footer */}
          <div className="shrink-0 border-t border-neutral-100 bg-white px-6 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))]">
            <div className="w-full max-w-md mx-auto space-y-2.5">
              {infoMsg && (
                <p
                  role="status"
                  className="text-xs font-semibold text-cyan-800 bg-[#20D5EC]/15 px-3.5 py-2.5 rounded-2xl"
                >
                  {infoMsg}
                </p>
              )}
              {errorMsg && (
                <div className="space-y-1.5">
                  <p
                    role="alert"
                    className="text-xs font-semibold text-[#FE2C55] bg-[#FE2C55]/10 px-3.5 py-2.5 rounded-2xl"
                  >
                    {errorMsg}
                  </p>
                  {showCreateHint && (screen === 'phone_login' || screen === 'email_login') && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowCreateHint(false);
                        if (screen === 'phone_login') {
                          startSignupFlow('phone');
                        } else {
                          const candidate = loginIdentifier.trim();
                          startSignupFlow(
                            'email',
                            candidate.includes('@') ? candidate : undefined
                          );
                        }
                      }}
                      className="w-full text-center text-xs font-bold text-neutral-900 hover:underline py-1 cursor-pointer"
                    >
                      Nouveau sur NEXORA ? Créer un compte avec cet identifiant
                    </button>
                  )}
                </div>
              )}
              <button
                type="submit"
                disabled={verifying}
                className="w-full h-13 rounded-full bg-black hover:bg-neutral-900 disabled:opacity-60 text-white font-bold text-[15px] transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                {verifying && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>
                  {verifying
                    ? screen === 'register'
                      ? 'Création du compte...'
                      : 'Connexion...'
                    : screen === 'owner'
                      ? ownerClaimed === false
                        ? 'Activer le compte Propriétaire'
                        : 'Se connecter en tant que Propriétaire'
                      : screen === 'register'
                        ? 'Créer mon compte'
                        : 'Connexion'}
                </span>
              </button>
            </div>
          </div>
        </form>
      )}

      <CountryPickerSheet
        open={countryPickerOpen}
        selectedCode={selectedCountry}
        onSelect={(code) => setSelectedCountry(code)}
        onClose={() => setCountryPickerOpen(false)}
      />

      {/* Help Modal (?) */}
      {helpOpen && (
        <div
          onClick={() => setHelpOpen(false)}
          className="fixed inset-0 z-[60] bg-black/60 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm bg-white rounded-3xl p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display font-bold text-base">Aide à la connexion</h2>
              <button
                type="button"
                onClick={() => setHelpOpen(false)}
                aria-label="Fermer"
                className="w-8 h-8 rounded-full hover:bg-neutral-100 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <ul className="space-y-2 text-xs text-neutral-600 leading-relaxed">
              <li>• Choisissez votre pays (ex : <strong>CI +225</strong>) pour vous inscrire ou vous connecter par téléphone.</li>
              <li>• Utilisez <strong>Continuer avec Gmail / le nom d&apos;utilisateur</strong> ou <strong>Google</strong> pour un accès rapide.</li>
              <li>• Appuyez sur <strong>Créer un compte</strong> pour ouvrir un nouveau compte créateur NEXORA.</li>
              <li>• L&apos;<strong>Espace Propriétaire</strong> est réservé uniquement au Gmail du propriétaire autorisé.</li>
            </ul>
            <button
              type="button"
              onClick={() => setHelpOpen(false)}
              className="w-full h-10 rounded-full bg-black text-white text-xs font-bold cursor-pointer"
            >
              Compris
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
