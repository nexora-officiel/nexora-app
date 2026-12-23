import { EligibleCountry, EligibleCountryCode, PaymentMethodDef } from '../types/nexora';
import {
  EXTRA_WORLD_COUNTRIES,
  MONETIZATION_COUNTRY_CODES,
  isMonetizationEligibleCountry,
} from './worldCountries';

export { MONETIZATION_COUNTRY_CODES, isMonetizationEligibleCountry };

export const ELIGIBLE_COUNTRIES: EligibleCountry[] = [
  {
    code: 'CI',
    name: "Côte d'Ivoire",
    dialCode: '+225',
    currency: 'XOF',
    currencySymbol: 'FCFA',
    flag: '🇨🇮',
    region: 'Afrique de l’Ouest',
    paymentMethods: [
      {
        id: 'orange_money',
        name: 'Orange Money',
        type: 'mobile_money',
        inputLabel: "Numéro Orange Money (+225)",
        placeholder: '+225 07 00 00 00 00',
        processingTime: 'Instantané',
        accentColor: '#FF7900',
      },
      {
        id: 'mtn_momo',
        name: 'MTN MoMo',
        type: 'mobile_money',
        inputLabel: 'Numéro MTN MoMo (+225)',
        placeholder: '+225 05 00 00 00 00',
        processingTime: 'Instantané',
        accentColor: '#FFCC00',
      },
      {
        id: 'wave',
        name: 'Wave',
        type: 'mobile_money',
        inputLabel: 'Numéro Wave (+225)',
        placeholder: '+225 01 00 00 00 00',
        processingTime: 'Instantané (0% frais)',
        accentColor: '#1DC3F4',
      },
    ],
  },
  {
    code: 'ML',
    name: 'Mali',
    dialCode: '+223',
    currency: 'XOF',
    currencySymbol: 'FCFA',
    flag: '🇲🇱',
    region: 'Afrique de l’Ouest',
    paymentMethods: [
      {
        id: 'orange_money',
        name: 'Orange Money',
        type: 'mobile_money',
        inputLabel: 'Numéro Orange Money (+223)',
        placeholder: '+223 70 00 00 00',
        processingTime: 'Instantané',
        accentColor: '#FF7900',
      },
      {
        id: 'moov_money',
        name: 'Moov Money',
        type: 'mobile_money',
        inputLabel: 'Numéro Moov Money (+223)',
        placeholder: '+223 60 00 00 00',
        processingTime: 'Instantané',
        accentColor: '#0066CC',
      },
    ],
  },
  {
    code: 'GH',
    name: 'Ghana',
    dialCode: '+233',
    currency: 'GHS',
    currencySymbol: 'GHS',
    flag: '🇬🇭',
    region: 'Afrique de l’Ouest',
    paymentMethods: [
      {
        id: 'mtn_momo',
        name: 'MTN MoMo',
        type: 'mobile_money',
        inputLabel: 'Numéro MTN MoMo (+233)',
        placeholder: '+233 24 000 0000',
        processingTime: 'Instantané',
        accentColor: '#FFCC00',
      },
      {
        id: 'airteltigo_money',
        name: 'AirtelTigo Money',
        type: 'mobile_money',
        inputLabel: 'Numéro AirtelTigo Money (+233)',
        placeholder: '+233 27 000 0000',
        processingTime: 'Instantané',
        accentColor: '#E4002B',
      },
    ],
  },
  {
    code: 'SN',
    name: 'Sénégal',
    dialCode: '+221',
    currency: 'XOF',
    currencySymbol: 'FCFA',
    flag: '🇸🇳',
    region: 'Afrique de l’Ouest',
    paymentMethods: [
      {
        id: 'orange_money',
        name: 'Orange Money',
        type: 'mobile_money',
        inputLabel: 'Numéro Orange Money (+221)',
        placeholder: '+221 77 000 00 00',
        processingTime: 'Instantané',
        accentColor: '#FF7900',
      },
      {
        id: 'wave',
        name: 'Wave',
        type: 'mobile_money',
        inputLabel: 'Numéro Wave (+221)',
        placeholder: '+221 78 000 00 00',
        processingTime: 'Instantané',
        accentColor: '#1DC3F4',
      },
      {
        id: 'free_money',
        name: 'Free Money',
        type: 'mobile_money',
        inputLabel: 'Numéro Free Money (+221)',
        placeholder: '+221 76 000 00 00',
        processingTime: 'Instantané',
        accentColor: '#CD1E25',
      },
    ],
  },
  {
    code: 'CM',
    name: 'Cameroun',
    dialCode: '+237',
    currency: 'XAF',
    currencySymbol: 'FCFA',
    flag: '🇨🇲',
    region: 'Afrique Centrale',
    paymentMethods: [
      {
        id: 'orange_money',
        name: 'Orange Money',
        type: 'mobile_money',
        inputLabel: 'Numéro Orange Money (+237)',
        placeholder: '+237 69 000 00 00',
        processingTime: 'Instantané',
        accentColor: '#FF7900',
      },
      {
        id: 'mtn_momo',
        name: 'MTN MoMo',
        type: 'mobile_money',
        inputLabel: 'Numéro MTN MoMo (+237)',
        placeholder: '+237 67 000 00 00',
        processingTime: 'Instantané',
        accentColor: '#FFCC00',
      },
    ],
  },
  {
    code: 'MA',
    name: 'Maroc',
    dialCode: '+212',
    currency: 'MAD',
    currencySymbol: 'MAD',
    flag: '🇲🇦',
    region: 'Afrique du Nord',
    paymentMethods: [
      {
        id: 'cmi',
        name: 'CMI',
        type: 'card',
        inputLabel: 'Numéro de carte CMI',
        placeholder: '4532 •••• •••• 8890',
        processingTime: 'Sous 24h',
        accentColor: '#0B4F6C',
      },
      {
        id: 'visa',
        name: 'Visa',
        type: 'card',
        inputLabel: 'Carte Visa Internationale',
        placeholder: '4000 •••• •••• 1234',
        processingTime: 'Sous 24h',
        accentColor: '#1A1F71',
      },
      {
        id: 'paypal',
        name: 'PayPal',
        type: 'wallet',
        inputLabel: 'Adresse e-mail PayPal',
        placeholder: 'createur@exemple.ma',
        processingTime: 'Instantané',
        accentColor: '#003087',
      },
    ],
  },
  {
    code: 'NG',
    name: 'Nigeria',
    dialCode: '+234',
    currency: 'NGN',
    currencySymbol: '₦',
    flag: '🇳🇬',
    region: 'Afrique de l’Ouest',
    paymentMethods: [
      {
        id: 'opay',
        name: 'OPay',
        type: 'wallet',
        inputLabel: 'Compte OPay (+234)',
        placeholder: '+234 803 000 0000',
        processingTime: 'Instantané',
        accentColor: '#1DCF9F',
      },
      {
        id: 'palmpay',
        name: 'PalmPay',
        type: 'wallet',
        inputLabel: 'Compte PalmPay (+234)',
        placeholder: '+234 812 000 0000',
        processingTime: 'Instantané',
        accentColor: '#6F3FF5',
      },
      {
        id: 'virement_bancaire',
        name: 'Virement bancaire',
        type: 'bank',
        inputLabel: 'Numéro NUBAN (10 chiffres)',
        placeholder: '0123456789 · GTBank / Zenith',
        processingTime: '1 à 24h',
        accentColor: '#1E293B',
      },
    ],
  },
  {
    code: 'GN',
    name: 'Guinée',
    dialCode: '+224',
    currency: 'GNF',
    currencySymbol: 'GNF',
    flag: '🇬🇳',
    region: 'Afrique de l’Ouest',
    paymentMethods: [
      {
        id: 'orange_money',
        name: 'Orange Money',
        type: 'mobile_money',
        inputLabel: 'Numéro Orange Money (+224)',
        placeholder: '+224 620 00 00 00',
        processingTime: 'Instantané',
        accentColor: '#FF7900',
      },
      {
        id: 'mtn_momo',
        name: 'MTN MoMo',
        type: 'mobile_money',
        inputLabel: 'Numéro MTN MoMo (+224)',
        placeholder: '+224 664 00 00 00',
        processingTime: 'Instantané',
        accentColor: '#FFCC00',
      },
    ],
  },
  {
    code: 'FR',
    name: 'France',
    dialCode: '+33',
    currency: 'EUR',
    currencySymbol: '€',
    flag: '🇫🇷',
    region: 'Europe',
    paymentMethods: [
      {
        id: 'carte_bancaire',
        name: 'Carte bancaire',
        type: 'card',
        inputLabel: 'Numéro de carte (Visa / Mastercard / CB)',
        placeholder: '4970 •••• •••• 4321',
        processingTime: 'Sous 24h',
        accentColor: '#0F172A',
      },
      {
        id: 'paypal',
        name: 'PayPal',
        type: 'wallet',
        inputLabel: 'Adresse e-mail PayPal',
        placeholder: 'createur@exemple.fr',
        processingTime: 'Instantané',
        accentColor: '#003087',
      },
      {
        id: 'apple_pay',
        name: 'Apple Pay',
        type: 'wallet',
        inputLabel: 'Identifiant Apple Pay / Carte liée',
        placeholder: 'Apple Pay · **** 4321',
        processingTime: 'Instantané',
        accentColor: '#111111',
      },
    ],
  },
  {
    code: 'ES',
    name: 'Espagne',
    dialCode: '+34',
    currency: 'EUR',
    currencySymbol: '€',
    flag: '🇪🇸',
    region: 'Europe',
    paymentMethods: [
      {
        id: 'bizum',
        name: 'Bizum',
        type: 'wallet',
        inputLabel: 'Numéro lié à Bizum (+34)',
        placeholder: '+34 600 000 000',
        processingTime: 'Instantané',
        accentColor: '#05C3DD',
      },
      {
        id: 'carte_bancaire',
        name: 'Carte bancaire',
        type: 'card',
        inputLabel: 'Numéro de carte bancaire',
        placeholder: '4507 •••• •••• 9912',
        processingTime: 'Sous 24h',
        accentColor: '#0F172A',
      },
    ],
  },
  {
    code: 'IT',
    name: 'Italie',
    dialCode: '+39',
    currency: 'EUR',
    currencySymbol: '€',
    flag: '🇮🇹',
    region: 'Europe',
    paymentMethods: [
      {
        id: 'satispay',
        name: 'Satispay',
        type: 'wallet',
        inputLabel: 'Numéro Satispay (+39)',
        placeholder: '+39 340 000 0000',
        processingTime: 'Instantané',
        accentColor: '#E52521',
      },
      {
        id: 'carte_bancaire',
        name: 'Carte bancaire',
        type: 'card',
        inputLabel: 'Numéro de carte bancaire',
        placeholder: '5255 •••• •••• 6710',
        processingTime: 'Sous 24h',
        accentColor: '#0F172A',
      },
    ],
  },
  {
    code: 'DE',
    name: 'Allemagne',
    dialCode: '+49',
    currency: 'EUR',
    currencySymbol: '€',
    flag: '🇩🇪',
    region: 'Europe',
    paymentMethods: [
      {
        id: 'paypal',
        name: 'PayPal',
        type: 'wallet',
        inputLabel: 'Adresse e-mail PayPal',
        placeholder: 'creator@beispiel.de',
        processingTime: 'Instantané',
        accentColor: '#003087',
      },
      {
        id: 'klarna',
        name: 'Klarna',
        type: 'wallet',
        inputLabel: 'Compte / IBAN Klarna',
        placeholder: 'DE89 3704 0044 ••••',
        processingTime: 'Sous 24h',
        accentColor: '#FFB3C7',
      },
      {
        id: 'carte_bancaire',
        name: 'Carte bancaire',
        type: 'card',
        inputLabel: 'Numéro de carte bancaire',
        placeholder: '4711 •••• •••• 2201',
        processingTime: 'Sous 24h',
        accentColor: '#0F172A',
      },
    ],
  },
  {
    code: 'CA',
    name: 'Canada',
    dialCode: '+1',
    currency: 'CAD',
    currencySymbol: '$ CA',
    flag: '🇨🇦',
    region: 'Amérique du Nord',
    paymentMethods: [
      {
        id: 'interac',
        name: 'Interac',
        type: 'bank',
        inputLabel: 'Courriel Virement Interac',
        placeholder: 'createur@exemple.ca',
        processingTime: 'Instantané',
        accentColor: '#FDB913',
      },
      {
        id: 'paypal',
        name: 'PayPal',
        type: 'wallet',
        inputLabel: 'Adresse e-mail PayPal',
        placeholder: 'paypal@exemple.ca',
        processingTime: 'Instantané',
        accentColor: '#003087',
      },
    ],
  },
  {
    code: 'US',
    name: 'États-Unis',
    dialCode: '+1',
    currency: 'USD',
    currencySymbol: '$',
    flag: '🇺🇸',
    region: 'Amérique du Nord',
    paymentMethods: [
      {
        id: 'cash_app',
        name: 'Cash App',
        type: 'wallet',
        inputLabel: '$Cashtag Cash App',
        placeholder: '$nexora1234',
        processingTime: 'Instantané',
        accentColor: '#00D632',
      },
      {
        id: 'paypal',
        name: 'PayPal',
        type: 'wallet',
        inputLabel: 'Adresse e-mail PayPal',
        placeholder: 'creator@example.com',
        processingTime: 'Instantané',
        accentColor: '#003087',
      },
      {
        id: 'apple_pay',
        name: 'Apple Pay',
        type: 'wallet',
        inputLabel: 'Identifiant Apple Pay / Apple Cash',
        placeholder: 'Apple Cash · **** 9012',
        processingTime: 'Instantané',
        accentColor: '#111111',
      },
    ],
  },
  {
    code: 'BR',
    name: 'Brésil',
    dialCode: '+55',
    currency: 'BRL',
    currencySymbol: 'R$',
    flag: '🇧🇷',
    region: 'Amérique du Sud',
    paymentMethods: [
      {
        id: 'pix',
        name: 'Pix',
        type: 'bank',
        inputLabel: 'Clé Pix (CPF, e-mail ou téléphone)',
        placeholder: 'pix@exemplo.com.br',
        processingTime: 'Instantané 24/7',
        accentColor: '#32BCAD',
      },
      {
        id: 'carte_bancaire',
        name: 'Carte bancaire',
        type: 'card',
        inputLabel: 'Cartão de Crédito / Débito',
        placeholder: '5447 •••• •••• 3109',
        processingTime: 'Sous 24h',
        accentColor: '#0F172A',
      },
    ],
  },
];

function buildDefaultMethodsForCountry(
  dialCode: string,
  currency: string
): PaymentMethodDef[] {
  const methods: PaymentMethodDef[] = [];
  if (currency === 'XOF' || currency === 'XAF') {
    methods.push({
      id: 'mobile_money',
      name: 'Mobile Money',
      type: 'mobile_money',
      inputLabel: `Numéro Mobile Money (${dialCode})`,
      placeholder: `${dialCode} 00 00 00 00`,
      processingTime: 'Instantané',
      accentColor: '#FF7900',
    });
  }
  methods.push(
    {
      id: 'paypal',
      name: 'PayPal',
      type: 'wallet',
      inputLabel: 'Adresse Gmail / e-mail PayPal',
      placeholder: 'createur@gmail.com',
      processingTime: 'Instantané',
      accentColor: '#003087',
    },
    {
      id: 'carte_bancaire',
      name: 'Visa / Mastercard',
      type: 'card',
      inputLabel: 'Numéro de carte bancaire',
      placeholder: '4000 •••• •••• 1234',
      processingTime: 'Sous 24h',
      accentColor: '#0F172A',
    },
    {
      id: 'virement_bancaire',
      name: 'Virement bancaire',
      type: 'bank',
      inputLabel: 'IBAN / Compte bancaire',
      placeholder: 'Compte / SWIFT / IBAN',
      processingTime: '1 à 3 jours',
      accentColor: '#1E293B',
    }
  );
  return methods;
}

const ELIGIBLE_WITH_FLAG: EligibleCountry[] = ELIGIBLE_COUNTRIES.map((c) => ({
  ...c,
  monetizationEligible: true,
}));

export const ALL_COUNTRIES: EligibleCountry[] = [
  ...ELIGIBLE_WITH_FLAG,
  ...EXTRA_WORLD_COUNTRIES.map((meta) => ({
    code: meta.code,
    name: meta.name,
    dialCode: meta.dialCode,
    currency: meta.currency,
    currencySymbol: meta.currencySymbol,
    flag: meta.flag,
    region: meta.region,
    monetizationEligible: false,
    paymentMethods: buildDefaultMethodsForCountry(meta.dialCode, meta.currency),
  })),
];

export const USD_EXCHANGE_RATES: Record<string, number> = {
  CI: 605,
  ML: 605,
  SN: 605,
  CM: 605,
  GH: 15,
  MA: 10,
  NG: 1550,
  GN: 8600,
  FR: 0.92,
  ES: 0.92,
  IT: 0.92,
  DE: 0.92,
  CA: 1.39,
  US: 1,
  BR: 5.65,
  ...Object.fromEntries(EXTRA_WORLD_COUNTRIES.map((c) => [c.code, c.usdRate])),
};

export function getCountryByCode(code: EligibleCountryCode): EligibleCountry {
  const upper = (code || 'CI').toUpperCase();
  return (
    ALL_COUNTRIES.find((c) => c.code === upper) ?? ELIGIBLE_WITH_FLAG[0]
  );
}

export function formatLocalAmount(
  eurEquivalent: number,
  country: EligibleCountry
): string {
  const usdEquiv = eurEquivalent * 1.08;
  const rate = USD_EXCHANGE_RATES[country.code] ?? 1;
  const converted =
    rate >= 50
      ? Math.round(usdEquiv * rate)
      : Math.round(usdEquiv * rate * 100) / 100;
  const formatted = converted.toLocaleString('fr-FR', {
    maximumFractionDigits: rate >= 50 ? 0 : 2,
  });
  return `${formatted} ${country.currencySymbol}`;
}

export function convertUsdToLocal(
  amountUsd: number,
  countryCode: EligibleCountryCode
): number {
  const rate = USD_EXCHANGE_RATES[(countryCode || 'CI').toUpperCase()] ?? 1;
  const val = amountUsd * rate;
  if (rate >= 50) return Math.round(val);
  return Math.round(val * 100) / 100;
}

export function formatUsdAsLocal(
  amountUsd: number,
  countryCode: EligibleCountryCode
): string {
  const country = getCountryByCode(countryCode);
  const rate = USD_EXCHANGE_RATES[country.code] ?? 1;
  const localVal = convertUsdToLocal(amountUsd, country.code);
  const formatted = localVal.toLocaleString('fr-FR', {
    maximumFractionDigits: rate >= 50 ? 0 : 2,
  });
  return `${formatted} ${country.currencySymbol}`;
}

export function formatUsdAmount(amountUsd: number): string {
  return `$${amountUsd.toLocaleString('fr-FR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatFcfaAmount(amountUsd: number): string {
  const fcfa = Math.round(amountUsd * 605);
  return `${fcfa.toLocaleString('fr-FR')} FCFA`;
}

