// Shared pure-JS-compatible catalog of world countries & the 15 monetization-eligible countries.
// Safe to import directly from both Node 22 (server.ts) and Vite/React (src/*).

export const MONETIZATION_COUNTRY_CODES = [
  'CI',
  'ML',
  'GH',
  'SN',
  'CM',
  'MA',
  'NG',
  'GN',
  'FR',
  'ES',
  'IT',
  'DE',
  'CA',
  'US',
  'BR',
];

export const MONETIZATION_ELIGIBLE_SET = new Set(MONETIZATION_COUNTRY_CODES);

export interface WorldCountryMeta {
  code: string;
  name: string;
  dialCode: string;
  currency: string;
  currencySymbol: string;
  usdRate: number;
  flag: string;
  region: string;
}

// All countries/territories worldwide (outside the 15 detailed eligible countries).
// Tuple: [code, name, dialCode, currency, currencySymbol, usdRate, flag, region]
const EXTRA_WORLD_TUPLES: Array<[string, string, string, string, string, number, string, string]> = [
  // Afrique
  ['AF', 'Afghanistan', '+93', 'AFN', 'AFN', 70, '🇦🇫', 'Asie'],
  ['ZA', 'Afrique du Sud', '+27', 'ZAR', 'R', 18.2, '🇿🇦', 'Afrique Australe'],
  ['DZ', 'Algérie', '+213', 'DZD', 'DA', 134, '🇩🇿', 'Afrique du Nord'],
  ['AO', 'Angola', '+244', 'AOA', 'Kz', 910, '🇦🇴', 'Afrique Australe'],
  ['BJ', 'Bénin', '+229', 'XOF', 'FCFA', 605, '🇧🇯', 'Afrique de l’Ouest'],
  ['BW', 'Botswana', '+267', 'BWP', 'P', 13.5, '🇧🇼', 'Afrique Australe'],
  ['BF', 'Burkina Faso', '+226', 'XOF', 'FCFA', 605, '🇧🇫', 'Afrique de l’Ouest'],
  ['BI', 'Burundi', '+257', 'BIF', 'FBu', 2900, '🇧🇮', 'Afrique de l’Est'],
  ['CV', 'Cap-Vert', '+238', 'CVE', 'CVE', 102, '🇨🇻', 'Afrique de l’Ouest'],
  ['KM', 'Comores', '+269', 'KMF', 'KMF', 455, '🇰🇲', 'Afrique de l’Est'],
  ['CG', 'Congo-Brazzaville', '+242', 'XAF', 'FCFA', 605, '🇨🇬', 'Afrique Centrale'],
  ['CD', 'Congo-Kinshasa (RDC)', '+243', 'CDF', 'FC', 2850, '🇨🇩', 'Afrique Centrale'],
  ['DJ', 'Djibouti', '+253', 'DJF', 'DJF', 178, '🇩🇯', 'Afrique de l’Est'],
  ['EG', 'Égypte', '+20', 'EGP', 'E£', 49, '🇪🇬', 'Afrique du Nord'],
  ['ER', 'Érythrée', '+291', 'ERN', 'Nkf', 15, '🇪🇷', 'Afrique de l’Est'],
  ['SZ', 'Eswatini', '+268', 'SZL', 'E', 18.2, '🇸🇿', 'Afrique Australe'],
  ['ET', 'Éthiopie', '+251', 'ETB', 'Br', 120, '🇪🇹', 'Afrique de l’Est'],
  ['GA', 'Gabon', '+241', 'XAF', 'FCFA', 605, '🇬🇦', 'Afrique Centrale'],
  ['GM', 'Gambie', '+220', 'GMD', 'D', 70, '🇬🇲', 'Afrique de l’Ouest'],
  ['GW', 'Guinée-Bissau', '+245', 'XOF', 'FCFA', 605, '🇬🇼', 'Afrique de l’Ouest'],
  ['GQ', 'Guinée équatoriale', '+240', 'XAF', 'FCFA', 605, '🇬🇶', 'Afrique Centrale'],
  ['KE', 'Kenya', '+254', 'KES', 'KSh', 129, '🇰🇪', 'Afrique de l’Est'],
  ['LS', 'Lesotho', '+266', 'LSL', 'L', 18.2, '🇱🇸', 'Afrique Australe'],
  ['LR', 'Liberia', '+231', 'LRD', 'L$', 192, '🇱🇷', 'Afrique de l’Ouest'],
  ['LY', 'Libye', '+218', 'LYD', 'LD', 4.85, '🇱🇾', 'Afrique du Nord'],
  ['MG', 'Madagascar', '+261', 'MGA', 'Ar', 4550, '🇲🇬', 'Afrique de l’Est'],
  ['MW', 'Malawi', '+265', 'MWK', 'MK', 1730, '🇲🇼', 'Afrique Australe'],
  ['MU', 'Maurice', '+230', 'MUR', 'MUR', 46, '🇲🇺', 'Afrique de l’Est'],
  ['MR', 'Mauritanie', '+222', 'MRU', 'MRU', 40, '🇲🇷', 'Afrique de l’Ouest'],
  ['MZ', 'Mozambique', '+258', 'MZN', 'MT', 64, '🇲🇿', 'Afrique Australe'],
  ['NA', 'Namibie', '+264', 'NAD', 'N$', 18.2, '🇳🇦', 'Afrique Australe'],
  ['NE', 'Niger', '+227', 'XOF', 'FCFA', 605, '🇳🇪', 'Afrique de l’Ouest'],
  ['UG', 'Ouganda', '+256', 'UGX', 'USh', 3700, '🇺🇬', 'Afrique de l’Est'],
  ['CF', 'République centrafricaine', '+236', 'XAF', 'FCFA', 605, '🇨🇫', 'Afrique Centrale'],
  ['RW', 'Rwanda', '+250', 'RWF', 'RWF', 1360, '🇷🇼', 'Afrique de l’Est'],
  ['ST', 'Sao Tomé-et-Principe', '+239', 'STN', 'Db', 22.6, '🇸🇹', 'Afrique Centrale'],
  ['SC', 'Seychelles', '+248', 'SCR', 'SCR', 13.8, '🇸🇨', 'Afrique de l’Est'],
  ['SL', 'Sierra Leone', '+232', 'SLE', 'Le', 22.6, '🇸🇱', 'Afrique de l’Ouest'],
  ['SO', 'Somalie', '+252', 'SOS', 'Sh', 571, '🇸🇴', 'Afrique de l’Est'],
  ['SD', 'Soudan', '+249', 'SDG', 'SDG', 600, '🇸🇩', 'Afrique du Nord'],
  ['SS', 'Soudan du Sud', '+211', 'SSP', 'SSP', 3200, '🇸🇸', 'Afrique de l’Est'],
  ['TZ', 'Tanzanie', '+255', 'TZS', 'TSh', 2650, '🇹🇿', 'Afrique de l’Est'],
  ['TD', 'Tchad', '+235', 'XAF', 'FCFA', 605, '🇹🇩', 'Afrique Centrale'],
  ['TG', 'Togo', '+228', 'XOF', 'FCFA', 605, '🇹🇬', 'Afrique de l’Ouest'],
  ['TN', 'Tunisie', '+216', 'TND', 'DT', 3.1, '🇹🇳', 'Afrique du Nord'],
  ['ZM', 'Zambie', '+260', 'ZMW', 'ZK', 27, '🇿🇲', 'Afrique Australe'],
  ['ZW', 'Zimbabwe', '+263', 'USD', '$', 1, '🇿🇼', 'Afrique Australe'],

  // Europe
  ['AL', 'Albanie', '+355', 'ALL', 'L', 91, '🇦🇱', 'Europe'],
  ['AD', 'Andorre', '+376', 'EUR', '€', 0.92, '🇦🇩', 'Europe'],
  ['AT', 'Autriche', '+43', 'EUR', '€', 0.92, '🇦🇹', 'Europe'],
  ['BE', 'Belgique', '+32', 'EUR', '€', 0.92, '🇧🇪', 'Europe'],
  ['BY', 'Biélorussie', '+375', 'BYN', 'Br', 3.25, '🇧🇾', 'Europe'],
  ['BA', 'Bosnie-Herzégovine', '+387', 'BAM', 'KM', 1.8, '🇧🇦', 'Europe'],
  ['BG', 'Bulgarie', '+359', 'BGN', 'лв', 1.8, '🇧🇬', 'Europe'],
  ['CY', 'Chypre', '+357', 'EUR', '€', 0.92, '🇨🇾', 'Europe'],
  ['HR', 'Croatie', '+385', 'EUR', '€', 0.92, '🇭🇷', 'Europe'],
  ['DK', 'Danemark', '+45', 'DKK', 'kr', 6.9, '🇩🇰', 'Europe'],
  ['EE', 'Estonie', '+372', 'EUR', '€', 0.92, '🇪🇪', 'Europe'],
  ['FI', 'Finlande', '+358', 'EUR', '€', 0.92, '🇫🇮', 'Europe'],
  ['GR', 'Grèce', '+30', 'EUR', '€', 0.92, '🇬🇷', 'Europe'],
  ['HU', 'Hongrie', '+36', 'HUF', 'Ft', 375, '🇭🇺', 'Europe'],
  ['IE', 'Irlande', '+353', 'EUR', '€', 0.92, '🇮🇪', 'Europe'],
  ['IS', 'Islande', '+354', 'ISK', 'kr', 138, '🇮🇸', 'Europe'],
  ['XK', 'Kosovo', '+383', 'EUR', '€', 0.92, '🇽🇰', 'Europe'],
  ['LV', 'Lettonie', '+371', 'EUR', '€', 0.92, '🇱🇻', 'Europe'],
  ['LI', 'Liechtenstein', '+423', 'CHF', 'CHF', 0.88, '🇱🇮', 'Europe'],
  ['LT', 'Lituanie', '+370', 'EUR', '€', 0.92, '🇱🇹', 'Europe'],
  ['LU', 'Luxembourg', '+352', 'EUR', '€', 0.92, '🇱🇺', 'Europe'],
  ['MK', 'Macédoine du Nord', '+389', 'MKD', 'ден', 56.8, '🇲🇰', 'Europe'],
  ['MT', 'Malte', '+356', 'EUR', '€', 0.92, '🇲🇹', 'Europe'],
  ['MD', 'Moldavie', '+373', 'MDL', 'L', 18, '🇲🇩', 'Europe'],
  ['MC', 'Monaco', '+377', 'EUR', '€', 0.92, '🇲🇨', 'Europe'],
  ['ME', 'Monténégro', '+382', 'EUR', '€', 0.92, '🇲🇪', 'Europe'],
  ['NO', 'Norvège', '+47', 'NOK', 'kr', 10.9, '🇳🇴', 'Europe'],
  ['NL', 'Pays-Bas', '+31', 'EUR', '€', 0.92, '🇳🇱', 'Europe'],
  ['PL', 'Pologne', '+48', 'PLN', 'zł', 4.0, '🇵🇱', 'Europe'],
  ['PT', 'Portugal', '+351', 'EUR', '€', 0.92, '🇵🇹', 'Europe'],
  ['RO', 'Roumanie', '+40', 'RON', 'lei', 4.6, '🇷🇴', 'Europe'],
  ['GB', 'Royaume-Uni', '+44', 'GBP', '£', 0.79, '🇬🇧', 'Europe'],
  ['RU', 'Russie', '+7', 'RUB', '₽', 97, '🇷🇺', 'Europe'],
  ['SM', 'Saint-Marin', '+378', 'EUR', '€', 0.92, '🇸🇲', 'Europe'],
  ['RS', 'Serbie', '+381', 'RSD', 'din', 108, '🇷🇸', 'Europe'],
  ['SK', 'Slovaquie', '+421', 'EUR', '€', 0.92, '🇸🇰', 'Europe'],
  ['SI', 'Slovénie', '+386', 'EUR', '€', 0.92, '🇸🇮', 'Europe'],
  ['SE', 'Suède', '+46', 'SEK', 'kr', 10.6, '🇸🇪', 'Europe'],
  ['CH', 'Suisse', '+41', 'CHF', 'CHF', 0.88, '🇨🇭', 'Europe'],
  ['CZ', 'Tchéquie', '+420', 'CZK', 'Kč', 23.3, '🇨🇿', 'Europe'],
  ['TR', 'Turquie', '+90', 'TRY', '₺', 34.5, '🇹🇷', 'Europe'],
  ['UA', 'Ukraine', '+380', 'UAH', '₴', 41.2, '🇺🇦', 'Europe'],
  ['VA', 'Vatican', '+379', 'EUR', '€', 0.92, '🇻🇦', 'Europe'],

  // Amériques & Caraïbes
  ['AG', 'Antigua-et-Barbuda', '+1', 'XCD', 'EC$', 2.7, '🇦🇬', 'Caraïbes'],
  ['AR', 'Argentine', '+54', 'ARS', '$', 1000, '🇦🇷', 'Amérique du Sud'],
  ['BS', 'Bahamas', '+1', 'BSD', '$', 1, '🇧🇸', 'Caraïbes'],
  ['BB', 'Barbade', '+1', 'BBD', '$', 2, '🇧🇧', 'Caraïbes'],
  ['BZ', 'Belize', '+501', 'BZD', '$', 2, '🇧🇿', 'Amérique Centrale'],
  ['BO', 'Bolivie', '+591', 'BOB', 'Bs', 6.9, '🇧🇴', 'Amérique du Sud'],
  ['CL', 'Chili', '+56', 'CLP', '$', 970, '🇨🇱', 'Amérique du Sud'],
  ['CO', 'Colombie', '+57', 'COP', '$', 4350, '🇨🇴', 'Amérique du Sud'],
  ['CR', 'Costa Rica', '+506', 'CRC', '₡', 515, '🇨🇷', 'Amérique Centrale'],
  ['CU', 'Cuba', '+53', 'CUP', '$', 24, '🇨🇺', 'Caraïbes'],
  ['DM', 'Dominique', '+1', 'XCD', 'EC$', 2.7, '🇩🇲', 'Caraïbes'],
  ['EC', 'Équateur', '+593', 'USD', '$', 1, '🇪🇨', 'Amérique du Sud'],
  ['GD', 'Grenade', '+1', 'XCD', 'EC$', 2.7, '🇬🇩', 'Caraïbes'],
  ['GT', 'Guatemala', '+502', 'GTQ', 'Q', 7.75, '🇬🇹', 'Amérique Centrale'],
  ['GY', 'Guyana', '+592', 'GYD', '$', 209, '🇬🇾', 'Amérique du Sud'],
  ['HT', 'Haïti', '+509', 'HTG', 'G', 132, '🇭🇹', 'Caraïbes'],
  ['HN', 'Honduras', '+504', 'HNL', 'L', 25, '🇭🇳', 'Amérique Centrale'],
  ['JM', 'Jamaïque', '+1', 'JMD', 'J$', 157, '🇯🇲', 'Caraïbes'],
  ['MX', 'Mexique', '+52', 'MXN', '$', 20, '🇲🇽', 'Amérique du Nord'],
  ['NI', 'Nicaragua', '+505', 'NIO', 'C$', 36.8, '🇳🇮', 'Amérique Centrale'],
  ['PA', 'Panama', '+507', 'USD', '$', 1, '🇵🇦', 'Amérique Centrale'],
  ['PY', 'Paraguay', '+595', 'PYG', '₲', 7750, '🇵🇾', 'Amérique du Sud'],
  ['PE', 'Pérou', '+51', 'PEN', 'S/', 3.78, '🇵🇪', 'Amérique du Sud'],
  ['DO', 'République dominicaine', '+1', 'DOP', 'RD$', 60, '🇩🇴', 'Caraïbes'],
  ['KN', 'Saint-Kitts-et-Nevis', '+1', 'XCD', 'EC$', 2.7, '🇰🇳', 'Caraïbes'],
  ['LC', 'Sainte-Lucie', '+1', 'XCD', 'EC$', 2.7, '🇱🇨', 'Caraïbes'],
  ['VC', 'Saint-Vincent-et-les-Grenadines', '+1', 'XCD', 'EC$', 2.7, '🇻🇨', 'Caraïbes'],
  ['SV', 'Salvador', '+503', 'USD', '$', 1, '🇸🇻', 'Amérique Centrale'],
  ['SR', 'Suriname', '+597', 'SRD', '$', 35, '🇸🇷', 'Amérique du Sud'],
  ['TT', 'Trinité-et-Tobago', '+1', 'TTD', 'TT$', 6.78, '🇹🇹', 'Caraïbes'],
  ['UY', 'Uruguay', '+598', 'UYU', '$', 42, '🇺🇾', 'Amérique du Sud'],
  ['VE', 'Venezuela', '+58', 'USD', '$', 1, '🇻🇪', 'Amérique du Sud'],

  // Asie & Moyen-Orient
  ['SA', 'Arabie saoudite', '+966', 'SAR', 'SAR', 3.75, '🇸🇦', 'Moyen-Orient'],
  ['AM', 'Arménie', '+374', 'AMD', '֏', 388, '🇦🇲', 'Asie'],
  ['AZ', 'Azerbaïdjan', '+994', 'AZN', '₼', 1.7, '🇦🇿', 'Asie'],
  ['BH', 'Bahreïn', '+973', 'BHD', 'BD', 0.38, '🇧🇭', 'Moyen-Orient'],
  ['BD', 'Bangladesh', '+880', 'BDT', '৳', 119, '🇧🇩', 'Asie'],
  ['BT', 'Bhoutan', '+975', 'BTN', 'Nu', 84, '🇧🇹', 'Asie'],
  ['MM', 'Birmanie', '+95', 'MMK', 'K', 2100, '🇲🇲', 'Asie'],
  ['BN', 'Brunei', '+673', 'BND', 'B$', 1.33, '🇧🇳', 'Asie'],
  ['KH', 'Cambodge', '+855', 'KHR', '៛', 4050, '🇰🇭', 'Asie'],
  ['CN', 'Chine', '+86', 'CNY', '¥', 7.2, '🇨🇳', 'Asie'],
  ['KR', 'Corée du Sud', '+82', 'KRW', '₩', 1390, '🇰🇷', 'Asie'],
  ['KP', 'Corée du Nord', '+850', 'KPW', '₩', 900, '🇰🇵', 'Asie'],
  ['AE', 'Émirats arabes unis', '+971', 'AED', 'AED', 3.67, '🇦🇪', 'Moyen-Orient'],
  ['GE', 'Géorgie', '+995', 'GEL', '₾', 2.72, '🇬🇪', 'Asie'],
  ['HK', 'Hong Kong', '+852', 'HKD', 'HK$', 7.78, '🇭🇰', 'Asie'],
  ['IN', 'Inde', '+91', 'INR', '₹', 84, '🇮🇳', 'Asie'],
  ['ID', 'Indonésie', '+62', 'IDR', 'Rp', 15800, '🇮🇩', 'Asie'],
  ['IQ', 'Irak', '+964', 'IQD', 'IQD', 1310, '🇮🇶', 'Moyen-Orient'],
  ['IR', 'Iran', '+98', 'IRR', 'IRR', 42000, '🇮🇷', 'Moyen-Orient'],
  ['IL', 'Israël', '+972', 'ILS', '₪', 3.7, '🇮🇱', 'Moyen-Orient'],
  ['JP', 'Japon', '+81', 'JPY', '¥', 152, '🇯🇵', 'Asie'],
  ['JO', 'Jordanie', '+962', 'JOD', 'JD', 0.71, '🇯🇴', 'Moyen-Orient'],
  ['KZ', 'Kazakhstan', '+7', 'KZT', '₸', 495, '🇰🇿', 'Asie'],
  ['KG', 'Kirghizistan', '+996', 'KGS', 'с', 86, '🇰🇬', 'Asie'],
  ['KW', 'Koweït', '+965', 'KWD', 'KD', 0.31, '🇰🇼', 'Moyen-Orient'],
  ['LA', 'Laos', '+856', 'LAK', '₭', 21900, '🇱🇦', 'Asie'],
  ['LB', 'Liban', '+961', 'USD', '$', 1, '🇱🇧', 'Moyen-Orient'],
  ['MY', 'Malaisie', '+60', 'MYR', 'RM', 4.4, '🇲🇾', 'Asie'],
  ['MV', 'Maldives', '+960', 'MVR', 'Rf', 15.4, '🇲🇻', 'Asie'],
  ['MN', 'Mongolie', '+976', 'MNT', '₮', 3400, '🇲🇳', 'Asie'],
  ['NP', 'Népal', '+977', 'NPR', 'Rs', 134, '🇳🇵', 'Asie'],
  ['OM', 'Oman', '+968', 'OMR', 'OMR', 0.38, '🇴🇲', 'Moyen-Orient'],
  ['UZ', 'Ouzbékistan', '+998', 'UZS', 'soʻm', 12800, '🇺🇿', 'Asie'],
  ['PK', 'Pakistan', '+92', 'PKR', 'Rs', 278, '🇵🇰', 'Asie'],
  ['PS', 'Palestine', '+970', 'ILS', '₪', 3.7, '🇵🇸', 'Moyen-Orient'],
  ['PH', 'Philippines', '+63', 'PHP', '₱', 58.5, '🇵🇭', 'Asie'],
  ['QA', 'Qatar', '+974', 'QAR', 'QR', 3.64, '🇶🇦', 'Moyen-Orient'],
  ['SG', 'Singapour', '+65', 'SGD', 'S$', 1.33, '🇸🇬', 'Asie'],
  ['LK', 'Sri Lanka', '+94', 'LKR', 'Rs', 292, '🇱🇰', 'Asie'],
  ['SY', 'Syrie', '+963', 'SYP', 'SYP', 13000, '🇸🇾', 'Moyen-Orient'],
  ['TJ', 'Tadjikistan', '+992', 'TJS', 'SM', 10.6, '🇹🇯', 'Asie'],
  ['TW', 'Taïwan', '+886', 'TWD', 'NT$', 32.3, '🇹🇼', 'Asie'],
  ['TH', 'Thaïlande', '+66', 'THB', '฿', 34.2, '🇹🇭', 'Asie'],
  ['TL', 'Timor oriental', '+670', 'USD', '$', 1, '🇹🇱', 'Asie'],
  ['TM', 'Turkménistan', '+993', 'TMT', 'm', 3.5, '🇹🇲', 'Asie'],
  ['VN', 'Viêt Nam', '+84', 'VND', '₫', 25300, '🇻🇳', 'Asie'],
  ['YE', 'Yémen', '+967', 'YER', 'YER', 250, '🇾🇪', 'Moyen-Orient'],

  // Océanie & DOM-TOM utiles
  ['AU', 'Australie', '+61', 'AUD', 'A$', 1.53, '🇦🇺', 'Océanie'],
  ['FJ', 'Fidji', '+679', 'FJD', 'FJ$', 2.26, '🇫🇯', 'Océanie'],
  ['GP', 'Guadeloupe', '+590', 'EUR', '€', 0.92, '🇬🇵', 'Caraïbes'],
  ['GF', 'Guyane française', '+594', 'EUR', '€', 0.92, '🇬🇫', 'Amérique du Sud'],
  ['MQ', 'Martinique', '+596', 'EUR', '€', 0.92, '🇲🇶', 'Caraïbes'],
  ['YT', 'Mayotte', '+262', 'EUR', '€', 0.92, '🇾🇹', 'Océan Indien'],
  ['NC', 'Nouvelle-Calédonie', '+687', 'XPF', 'XPF', 110, '🇳🇨', 'Océanie'],
  ['NZ', 'Nouvelle-Zélande', '+64', 'NZD', 'NZ$', 1.68, '🇳🇿', 'Océanie'],
  ['PF', 'Polynésie française', '+689', 'XPF', 'XPF', 110, '🇵🇫', 'Océanie'],
  ['PG', 'Papouasie-Nouvelle-Guinée', '+675', 'PGK', 'K', 3.9, '🇵🇬', 'Océanie'],
  ['RE', 'La Réunion', '+262', 'EUR', '€', 0.92, '🇷🇪', 'Océan Indien'],
  ['WS', 'Samoa', '+685', 'WST', 'WS$', 2.74, '🇼🇸', 'Océanie'],
  ['SB', 'Îles Salomon', '+677', 'SBD', 'SI$', 8.4, '🇸🇧', 'Océanie'],
  ['TO', 'Tonga', '+676', 'TOP', 'T$', 2.35, '🇹🇴', 'Océanie'],
  ['VU', 'Vanuatu', '+678', 'VUV', 'VT', 119, '🇻🇺', 'Océanie'],
  ['KI', 'Kiribati', '+686', 'AUD', 'A$', 1.53, '🇰🇮', 'Océanie'],
  ['FM', 'Micronésie', '+691', 'USD', '$', 1, '🇫🇲', 'Océanie'],
  ['MH', 'Îles Marshall', '+692', 'USD', '$', 1, '🇲🇭', 'Océanie'],
  ['NR', 'Nauru', '+674', 'AUD', 'A$', 1.53, '🇳🇷', 'Océanie'],
  ['PW', 'Palaos', '+680', 'USD', '$', 1, '🇵🇼', 'Océanie'],
  ['TV', 'Tuvalu', '+688', 'AUD', 'A$', 1.53, '🇹🇻', 'Océanie'],
];

export const EXTRA_WORLD_COUNTRIES: WorldCountryMeta[] = EXTRA_WORLD_TUPLES.map(
  ([code, name, dialCode, currency, currencySymbol, usdRate, flag, region]) => ({
    code,
    name,
    dialCode,
    currency,
    currencySymbol,
    usdRate,
    flag,
    region,
  })
);

const ELIGIBLE_COUNTRY_META: WorldCountryMeta[] = [
  { code: 'CI', name: "Côte d'Ivoire", dialCode: '+225', currency: 'XOF', currencySymbol: 'FCFA', usdRate: 605, flag: '🇨🇮', region: 'Afrique de l’Ouest' },
  { code: 'ML', name: 'Mali', dialCode: '+223', currency: 'XOF', currencySymbol: 'FCFA', usdRate: 605, flag: '🇲🇱', region: 'Afrique de l’Ouest' },
  { code: 'GH', name: 'Ghana', dialCode: '+233', currency: 'GHS', currencySymbol: 'GHS', usdRate: 15, flag: '🇬🇭', region: 'Afrique de l’Ouest' },
  { code: 'SN', name: 'Sénégal', dialCode: '+221', currency: 'XOF', currencySymbol: 'FCFA', usdRate: 605, flag: '🇸🇳', region: 'Afrique de l’Ouest' },
  { code: 'CM', name: 'Cameroun', dialCode: '+237', currency: 'XAF', currencySymbol: 'FCFA', usdRate: 605, flag: '🇨🇲', region: 'Afrique Centrale' },
  { code: 'MA', name: 'Maroc', dialCode: '+212', currency: 'MAD', currencySymbol: 'MAD', usdRate: 10, flag: '🇲🇦', region: 'Afrique du Nord' },
  { code: 'NG', name: 'Nigeria', dialCode: '+234', currency: 'NGN', currencySymbol: '₦', usdRate: 1550, flag: '🇳🇬', region: 'Afrique de l’Ouest' },
  { code: 'GN', name: 'Guinée', dialCode: '+224', currency: 'GNF', currencySymbol: 'GNF', usdRate: 8600, flag: '🇬🇳', region: 'Afrique de l’Ouest' },
  { code: 'FR', name: 'France', dialCode: '+33', currency: 'EUR', currencySymbol: '€', usdRate: 0.92, flag: '🇫🇷', region: 'Europe' },
  { code: 'ES', name: 'Espagne', dialCode: '+34', currency: 'EUR', currencySymbol: '€', usdRate: 0.92, flag: '🇪🇸', region: 'Europe' },
  { code: 'IT', name: 'Italie', dialCode: '+39', currency: 'EUR', currencySymbol: '€', usdRate: 0.92, flag: '🇮🇹', region: 'Europe' },
  { code: 'DE', name: 'Allemagne', dialCode: '+49', currency: 'EUR', currencySymbol: '€', usdRate: 0.92, flag: '🇩🇪', region: 'Europe' },
  { code: 'CA', name: 'Canada', dialCode: '+1', currency: 'CAD', currencySymbol: '$ CA', usdRate: 1.39, flag: '🇨🇦', region: 'Amérique du Nord' },
  { code: 'US', name: 'États-Unis', dialCode: '+1', currency: 'USD', currencySymbol: '$', usdRate: 1, flag: '🇺🇸', region: 'Amérique du Nord' },
  { code: 'BR', name: 'Brésil', dialCode: '+55', currency: 'BRL', currencySymbol: 'R$', usdRate: 5.65, flag: '🇧🇷', region: 'Amérique du Sud' },
];

export const ALL_WORLD_COUNTRY_META: WorldCountryMeta[] = [
  ...ELIGIBLE_COUNTRY_META,
  ...EXTRA_WORLD_COUNTRIES,
];

export const WORLD_COUNTRY_META_MAP: Record<string, WorldCountryMeta> = Object.fromEntries(
  ALL_WORLD_COUNTRY_META.map((c) => [c.code, c])
);

export const ALL_COUNTRY_CODES_SET = new Set(ALL_WORLD_COUNTRY_META.map((c) => c.code));

export function isValidWorldCountryCode(code: unknown): code is string {
  return typeof code === 'string' && ALL_COUNTRY_CODES_SET.has(code.toUpperCase());
}

export function isMonetizationEligibleCountry(code: unknown): boolean {
  return typeof code === 'string' && MONETIZATION_ELIGIBLE_SET.has(code.toUpperCase());
}
