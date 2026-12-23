import type { LiveMode } from '../types/nexora';

export interface LiveModeDef {
  id: LiveMode;
  label: string;
  shortLabel: string;
  description: string;
  defaultTitle: string;
}

export const LIVE_MODES: LiveModeDef[] = [
  {
    id: 'cam',
    label: 'Studio Caméra',
    shortLabel: 'Caméra',
    description: 'Direct plein écran HD avec chat, cadeaux et sondages',
    defaultTitle: 'Direct sur NEXORA',
  },
  {
    id: 'gaming',
    label: 'Jeux LIVE',
    shortLabel: 'Jeux LIVE',
    description: 'Partage d’écran + caméra incrustée et mini-jeux en direct',
    defaultTitle: 'Session Jeux LIVE',
  },
  {
    id: 'colive',
    label: 'Co-LIVE',
    shortLabel: 'Co-LIVE',
    description: 'Rencontre interactive et défis avec votre communauté',
    defaultTitle: 'Session Co-LIVE interactive',
  },
  {
    id: 'qa',
    label: 'Questions / Réponses',
    shortLabel: 'Q&R',
    description: 'Échange structuré avec quiz et sondages temps réel',
    defaultTitle: 'Questions & Réponses en direct',
  },
  {
    id: 'audio',
    label: 'Salon Audio',
    shortLabel: 'Audio',
    description: 'Discussion studio sans caméra, idéale pour faible connexion',
    defaultTitle: 'Salon Audio en direct',
  },
];

export interface GameCategoryDef {
  id: string;
  label: string;
  accent: string;
}

export const GAME_CATEGORIES: GameCategoryDef[] = [
  { id: 'action_fps', label: 'Action & FPS', accent: '#FE2C55' },
  { id: 'football_sport', label: 'Football & Sport', accent: '#20D5EC' },
  { id: 'course', label: 'Course', accent: '#FACC15' },
  { id: 'strategie', label: 'Stratégie & MOBA', accent: '#34D399' },
  { id: 'mobile', label: 'Jeux Mobile', accent: '#A78BFA' },
  { id: 'quiz_soiree', label: 'Quiz & Soirée', accent: '#FB923C' },
  { id: 'creatif', label: 'Créatif & Sandbox', accent: '#38BDF8' },
];

export const LIVE_GOAL_PRESETS = [0, 10, 25, 50, 100] as const;

export interface QuizQuestionDef {
  id: string;
  category: string;
  question: string;
  options: [string, string, string, string];
  correctIndex: 0 | 1 | 2 | 3;
}

export const QUIZ_BANK: QuizQuestionDef[] = [
  {
    id: 'q1',
    category: 'Football',
    question: 'Quel pays a remporté la Coupe d’Afrique des Nations 2023 (jouée en 2024) ?',
    options: ['Nigeria', 'Côte d’Ivoire', 'Sénégal', 'Maroc'],
    correctIndex: 1,
  },
  {
    id: 'q2',
    category: 'Gaming',
    question: 'Combien de joueurs composent une équipe standard dans Valorant ou CS2 ?',
    options: ['4 joueurs', '5 joueurs', '6 joueurs', '7 joueurs'],
    correctIndex: 1,
  },
  {
    id: 'q3',
    category: 'Culture',
    question: 'Quelle est la capitale économique de la Côte d’Ivoire ?',
    options: ['Yamoussoukro', 'Bouaké', 'Abidjan', 'San-Pédro'],
    correctIndex: 2,
  },
  {
    id: 'q4',
    category: 'Tech',
    question: 'Que signifie l’acronyme « FPS » dans les jeux vidéo ?',
    options: [
      'First-Person Shooter',
      'Fast Play System',
      'Full Pixel Screen',
      'Final Player Score',
    ],
    correctIndex: 0,
  },
  {
    id: 'q5',
    category: 'Football',
    question: 'Quel joueur a été sacré meilleur buteur de l’histoire de la Ligue des Champions ?',
    options: ['Lionel Messi', 'Karim Benzema', 'Cristiano Ronaldo', 'Robert Lewandowski'],
    correctIndex: 2,
  },
  {
    id: 'q6',
    category: 'Gaming',
    question: 'Dans Minecraft, quel matériau est indispensable pour fabriquer une pioche capable de miner l’obsidienne ?',
    options: ['Fer', 'Or', 'Diamant', 'Cuivre'],
    correctIndex: 2,
  },
  {
    id: 'q7',
    category: 'Musique',
    question: 'De quel pays est originaire le style musical Afrobeats moderne ?',
    options: ['Nigeria', 'Brésil', 'Jamaïque', 'France'],
    correctIndex: 0,
  },
  {
    id: 'q8',
    category: 'Culture',
    question: 'Quel océan borde la côte ouest de l’Afrique ?',
    options: ['Océan Indien', 'Océan Pacifique', 'Océan Atlantique', 'Océan Arctique'],
    correctIndex: 2,
  },
  {
    id: 'q9',
    category: 'Gaming',
    question: 'Quel studio développe la série Grand Theft Auto (GTA) ?',
    options: ['Ubisoft', 'Rockstar Games', 'EA Sports', 'Activision'],
    correctIndex: 1,
  },
  {
    id: 'q10',
    category: 'Tech',
    question: 'Quelle résolution correspond au format « Full HD » en diffusion vidéo ?',
    options: ['1280 × 720', '1920 × 1080', '2560 × 1440', '3840 × 2160'],
    correctIndex: 1,
  },
];

export function getLiveModeDef(mode?: LiveMode): LiveModeDef {
  return LIVE_MODES.find((m) => m.id === mode) ?? LIVE_MODES[0];
}

export function getGameCategoryDef(idOrLabel?: string): GameCategoryDef | undefined {
  if (!idOrLabel) return undefined;
  return GAME_CATEGORIES.find((c) => c.id === idOrLabel || c.label === idOrLabel);
}
