export type FilterCategory = 'all' | 'cinema' | 'portrait' | 'nuit' | 'chaud' | 'bw';

export interface StudioFilterPreset {
  id: string;
  label: string;
  category: Exclude<FilterCategory, 'all'>;
  /** Neutral defaults: brightness=1, contrast=1, saturate=1, sepia=0, hueRotate=0 */
  brightness?: number;
  contrast?: number;
  saturate?: number;
  sepia?: number;
  hueRotate?: number;
  grayscale?: number;
  swatch: string;
}

export const FILTER_CATEGORIES: Array<{ id: FilterCategory; label: string }> = [
  { id: 'all', label: 'Tous' },
  { id: 'cinema', label: 'Cinéma' },
  { id: 'portrait', label: 'Portrait' },
  { id: 'nuit', label: 'Nuit' },
  { id: 'chaud', label: 'Chaud' },
  { id: 'bw', label: 'Noir & Blanc' },
];

export const STUDIO_FILTERS: StudioFilterPreset[] = [
  {
    id: 'none',
    label: 'Original',
    category: 'cinema',
    swatch: 'linear-gradient(135deg, #27272a 0%, #52525b 100%)',
  },
  {
    id: 'cinema-35mm',
    label: 'Cinéma 35mm',
    category: 'cinema',
    contrast: 1.16,
    saturate: 1.14,
    sepia: 0.14,
    brightness: 0.98,
    swatch: 'linear-gradient(135deg, #1c1917 0%, #78350f 55%, #0f172a 100%)',
  },
  {
    id: 'teal-amber',
    label: 'Teal & Or',
    category: 'cinema',
    contrast: 1.2,
    saturate: 1.28,
    hueRotate: -6,
    sepia: 0.12,
    swatch: 'linear-gradient(135deg, #083344 0%, #0e7490 48%, #d97706 100%)',
  },
  {
    id: 'editorial',
    label: 'Éditorial',
    category: 'cinema',
    contrast: 1.1,
    saturate: 0.88,
    brightness: 1.05,
    swatch: 'linear-gradient(135deg, #18181b 0%, #71717a 60%, #e4e4e7 100%)',
  },
  {
    id: 'velours',
    label: 'Velours',
    category: 'portrait',
    brightness: 1.06,
    contrast: 1.04,
    saturate: 1.12,
    sepia: 0.08,
    swatch: 'linear-gradient(135deg, #4c1d3d 0%, #be185d 55%, #fbcfe8 100%)',
  },
  {
    id: 'eclat-peau',
    label: 'Éclat Doux',
    category: 'portrait',
    brightness: 1.1,
    contrast: 1.02,
    saturate: 1.08,
    sepia: 0.05,
    swatch: 'linear-gradient(135deg, #7c2d12 0%, #fdba74 60%, #fff7ed 100%)',
  },
  {
    id: 'studio-pro',
    label: 'Studio Pro',
    category: 'portrait',
    brightness: 1.07,
    contrast: 1.14,
    saturate: 1.04,
    swatch: 'linear-gradient(135deg, #0f172a 0%, #334155 55%, #e2e8f0 100%)',
  },
  {
    id: 'neon-abidjan',
    label: 'Néon Nuit',
    category: 'nuit',
    contrast: 1.22,
    saturate: 1.48,
    hueRotate: -10,
    brightness: 0.96,
    swatch: 'linear-gradient(135deg, #0f0728 0%, #06b6d4 52%, #ec4899 100%)',
  },
  {
    id: 'minuit-bleu',
    label: 'Minuit',
    category: 'nuit',
    brightness: 0.93,
    contrast: 1.24,
    saturate: 1.2,
    hueRotate: 8,
    swatch: 'linear-gradient(135deg, #020617 0%, #1d4ed8 60%, #38bdf8 100%)',
  },
  {
    id: 'afro-luxe',
    label: 'Or Solaire',
    category: 'chaud',
    sepia: 0.24,
    contrast: 1.15,
    saturate: 1.26,
    brightness: 1.05,
    swatch: 'linear-gradient(135deg, #451a03 0%, #b45309 50%, #fbbf24 100%)',
  },
  {
    id: 'coucher-soleil',
    label: 'Crépuscule',
    category: 'chaud',
    sepia: 0.18,
    saturate: 1.38,
    contrast: 1.12,
    brightness: 1.03,
    hueRotate: -5,
    swatch: 'linear-gradient(135deg, #7f1d1d 0%, #ea580c 52%, #fde047 100%)',
  },
  {
    id: 'argentique-bw',
    label: 'Argentique',
    category: 'bw',
    grayscale: 1,
    contrast: 1.28,
    brightness: 1.02,
    swatch: 'linear-gradient(135deg, #09090b 0%, #52525b 55%, #f4f4f5 100%)',
  },
  {
    id: 'noir-luxe',
    label: 'Noir Luxe',
    category: 'bw',
    grayscale: 1,
    contrast: 1.42,
    brightness: 0.94,
    swatch: 'linear-gradient(135deg, #000000 0%, #27272a 60%, #a1a1aa 100%)',
  },
];

export const STUDIO_EFFECTS = [
  { id: 'none', label: 'Aucun', css: '' },
  { id: 'golden-halo', label: 'Halo Doré', css: 'brightness(1.08) sepia(0.12) contrast(1.06)' },
  { id: 'retro-grain', label: 'Grain Rétro', css: 'sepia(0.18) contrast(1.2) saturate(0.92)' },
  { id: 'studio-glow', label: 'Éclat Studio', css: 'brightness(1.12) contrast(1.08) saturate(1.1)' },
  { id: 'prism-cyan', label: 'Prisme Cyan', css: 'hue-rotate(12deg) saturate(1.42) contrast(1.12)' },
  { id: 'matte-film', label: 'Cinéma Matte', css: 'contrast(0.94) brightness(1.05) saturate(0.88)' },
] as const;

export interface StudioTemplatePreset {
  id: string;
  label: string;
  subtitle: string;
  badge: string;
  filterId: string;
  filterIntensity: number;
  effectId: string;
  coverLabel: string;
  speed: 0.5 | 1 | 1.5 | 2;
  durationSec: number;
  soundIndex: number;
  grading: {
    brightness: number;
    contrast: number;
    saturation: number;
    warmth: number;
  };
  swatch: string;
  accentColor: string;
}

export const STUDIO_TEMPLATES: StudioTemplatePreset[] = [
  {
    id: 'tpl-afro-luxe',
    label: 'Afro Luxe',
    subtitle: 'Tons dorés, contraste soigné et rythme fluide',
    badge: 'Tendance',
    filterId: 'afro-luxe',
    filterIntensity: 90,
    effectId: 'golden-halo',
    coverLabel: 'Cinéma',
    speed: 1,
    durationSec: 68,
    soundIndex: 0,
    grading: { brightness: 103, contrast: 108, saturation: 112, warmth: 18 },
    swatch: 'linear-gradient(155deg, #1c1008 0%, #92400e 52%, #f59e0b 100%)',
    accentColor: '#F59E0B',
  },
  {
    id: 'tpl-cinema-35',
    label: 'Cinéma 35mm',
    subtitle: 'Look grand écran profond avec ambiance feutrée',
    badge: 'Pro',
    filterId: 'cinema-35mm',
    filterIntensity: 95,
    effectId: 'matte-film',
    coverLabel: 'Cinéma',
    speed: 1,
    durationSec: 72,
    soundIndex: 0,
    grading: { brightness: 98, contrast: 114, saturation: 102, warmth: 10 },
    swatch: 'linear-gradient(155deg, #0c0a09 0%, #44403c 55%, #b45309 100%)',
    accentColor: '#E5E7EB',
  },
  {
    id: 'tpl-neon-abidjan',
    label: 'Néon Nuit',
    subtitle: 'Cyan électrique & reflets nocturnes haute énergie',
    badge: 'Nuit',
    filterId: 'neon-abidjan',
    filterIntensity: 90,
    effectId: 'prism-cyan',
    coverLabel: 'Néon',
    speed: 1,
    durationSec: 66,
    soundIndex: 2,
    grading: { brightness: 98, contrast: 112, saturation: 118, warmth: -10 },
    swatch: 'linear-gradient(155deg, #09061a 0%, #0891b2 50%, #ec4899 100%)',
    accentColor: '#25F4EE',
  },
  {
    id: 'tpl-editorial',
    label: 'Éditorial Mode',
    subtitle: 'Minimalisme chic, couleurs sobres et lumière pure',
    badge: 'Chic',
    filterId: 'editorial',
    filterIntensity: 85,
    effectId: 'studio-glow',
    coverLabel: 'Titre centré',
    speed: 1,
    durationSec: 64,
    soundIndex: 1,
    grading: { brightness: 105, contrast: 106, saturation: 94, warmth: 4 },
    swatch: 'linear-gradient(155deg, #18181b 0%, #52525b 58%, #f4f4f5 100%)',
    accentColor: '#FFFFFF',
  },
  {
    id: 'tpl-action-loop',
    label: 'Action en boucle',
    subtitle: 'Rendu nerveux et montage dynamique +1 min',
    badge: 'Boucle',
    filterId: 'teal-amber',
    filterIntensity: 95,
    effectId: 'none',
    coverLabel: 'Classique',
    speed: 1.5,
    durationSec: 65,
    soundIndex: 1,
    grading: { brightness: 101, contrast: 116, saturation: 115, warmth: 6 },
    swatch: 'linear-gradient(155deg, #042f2e 0%, #0284c7 52%, #f97316 100%)',
    accentColor: '#20D5EC',
  },
  {
    id: 'tpl-velours',
    label: 'Portrait Velours',
    subtitle: 'Peau lumineuse et teinte satinée élégante',
    badge: 'Portrait',
    filterId: 'velours',
    filterIntensity: 80,
    effectId: 'studio-glow',
    coverLabel: 'Classique',
    speed: 1,
    durationSec: 62,
    soundIndex: 3,
    grading: { brightness: 106, contrast: 104, saturation: 106, warmth: 12 },
    swatch: 'linear-gradient(155deg, #2e1065 0%, #9d174d 55%, #f9a8d4 100%)',
    accentColor: '#F472B6',
  },
  {
    id: 'tpl-argentique',
    label: 'Argentique N&B',
    subtitle: 'Contraste galerie noir et blanc intemporel',
    badge: 'Art',
    filterId: 'argentique-bw',
    filterIntensity: 100,
    effectId: 'retro-grain',
    coverLabel: 'Cinéma',
    speed: 1,
    durationSec: 62,
    soundIndex: 3,
    grading: { brightness: 100, contrast: 115, saturation: 100, warmth: 0 },
    swatch: 'linear-gradient(155deg, #000000 0%, #3f3f46 58%, #e4e4e7 100%)',
    accentColor: '#D4D4D8',
  },
  {
    id: 'tpl-soleil',
    label: 'Vlog Soleil',
    subtitle: 'Chaleur estivale naturelle pour voyages & lifestyle',
    badge: 'Vlog',
    filterId: 'coucher-soleil',
    filterIntensity: 85,
    effectId: 'golden-halo',
    coverLabel: 'Titre centré',
    speed: 1,
    durationSec: 70,
    soundIndex: 2,
    grading: { brightness: 104, contrast: 105, saturation: 112, warmth: 20 },
    swatch: 'linear-gradient(155deg, #431407 0%, #ea580c 52%, #facc15 100%)',
    accentColor: '#FACC15',
  },
];

export function buildScaledFilterCss(
  preset: StudioFilterPreset | undefined,
  intensityPct: number
): string {
  if (!preset || preset.id === 'none' || intensityPct <= 0) return '';
  const t = Math.max(0, Math.min(1, intensityPct / 100));
  const lerp = (target: number | undefined, base: number) =>
    target === undefined ? base : base + (target - base) * t;

  const parts: string[] = [];
  const brightness = lerp(preset.brightness, 1);
  const contrast = lerp(preset.contrast, 1);
  const saturate = lerp(preset.saturate, 1);
  const sepia = lerp(preset.sepia, 0);
  const hueRotate = lerp(preset.hueRotate, 0);
  const grayscale = lerp(preset.grayscale, 0);

  if (Math.abs(brightness - 1) > 0.005) parts.push(`brightness(${brightness.toFixed(2)})`);
  if (Math.abs(contrast - 1) > 0.005) parts.push(`contrast(${contrast.toFixed(2)})`);
  if (Math.abs(saturate - 1) > 0.005) parts.push(`saturate(${saturate.toFixed(2)})`);
  if (sepia > 0.005) parts.push(`sepia(${sepia.toFixed(2)})`);
  if (grayscale > 0.005) parts.push(`grayscale(${grayscale.toFixed(2)})`);
  if (Math.abs(hueRotate) > 0.2) parts.push(`hue-rotate(${hueRotate.toFixed(1)}deg)`);

  return parts.join(' ');
}
