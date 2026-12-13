// Design tokens for Ninefold Legends — colors, typography, spacing, radii, shadows, motion.
import type { Element } from '../engine';

export interface ElementTokens {
  primary: string;
  bright: string;
  deep: string;
  glow: string;
  tint: string;
}

export const ELEMENT_TOKENS: Record<Element, ElementTokens> = {
  fire: { primary: '#EA580C', bright: '#FB923C', deep: '#7C2D12', glow: 'rgba(234, 88, 12, 0.55)', tint: 'rgba(234, 88, 12, 0.16)' },
  water: { primary: '#2563EB', bright: '#60A5FA', deep: '#1E3A8A', glow: 'rgba(37, 99, 235, 0.55)', tint: 'rgba(37, 99, 235, 0.16)' },
  grass: { primary: '#16A34A', bright: '#4ADE80', deep: '#14532D', glow: 'rgba(22, 163, 74, 0.55)', tint: 'rgba(22, 163, 74, 0.16)' },
  earth: { primary: '#A16207', bright: '#EAB308', deep: '#422006', glow: 'rgba(161, 98, 7, 0.55)', tint: 'rgba(161, 98, 7, 0.16)' },
  lightning: { primary: '#CA8A04', bright: '#FDE047', deep: '#713F12', glow: 'rgba(202, 138, 4, 0.55)', tint: 'rgba(202, 138, 4, 0.16)' },
  ice: { primary: '#0891B2', bright: '#22D3EE', deep: '#164E63', glow: 'rgba(8, 145, 178, 0.55)', tint: 'rgba(8, 145, 178, 0.16)' },
  wind: { primary: '#64748B', bright: '#CBD5E1', deep: '#1E293B', glow: 'rgba(100, 116, 139, 0.55)', tint: 'rgba(100, 116, 139, 0.16)' },
  light: { primary: '#D4A017', bright: '#FEF08A', deep: '#78350F', glow: 'rgba(212, 160, 23, 0.6)', tint: 'rgba(212, 160, 23, 0.18)' },
  dark: { primary: '#6D28D9', bright: '#C084FC', deep: '#3B0764', glow: 'rgba(109, 40, 217, 0.6)', tint: 'rgba(109, 40, 217, 0.18)' },
};

export const SURFACE = {
  void: '#07070c',
  obsidian: '#0c0c14',
  panel: 'rgba(14, 14, 22, 0.88)',
  panelStrong: 'rgba(11, 11, 18, 0.96)',
  border: 'rgba(255, 255, 255, 0.12)',
  borderGold: 'rgba(212, 160, 23, 0.42)',
  gold: '#F5B82E',
  goldSoft: '#FDE68A',
  ink: '#F8FAFC',
  inkMuted: '#A1A1AA',
  danger: '#EF4444',
  heal: '#34D399',
  guard: '#38BDF8',
} as const;

export const FONTS = {
  display: '"Cinzel", Georgia, "Times New Roman", serif',
  sans: '"Inter", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
} as const;

export const TYPE_SCALE = {
  micro: '11px',
  caption: '12px',
  body: '14px',
  title: '18px',
  hero: '28px',
} as const;

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
} as const;

export const RADII = {
  cardMini: 8,
  cardHand: 10,
  cardBattle: 14,
  cardFull: 20,
  panel: 16,
  button: 14,
  pill: 9999,
} as const;

export const SHADOWS = {
  card: '0 8px 20px rgba(0, 0, 0, 0.65), 0 2px 6px rgba(0, 0, 0, 0.5)',
  cardElevated: '0 16px 32px rgba(0, 0, 0, 0.78), 0 0 22px rgba(245, 184, 46, 0.28)',
  battleCard: '0 18px 34px rgba(0, 0, 0, 0.82), 0 4px 10px rgba(0, 0, 0, 0.65)',
  panel: '0 10px 30px rgba(0, 0, 0, 0.6)',
} as const;

export const MOTION = {
  fast: 0.16,
  normal: 0.28,
  slow: 0.45,
  spring: { type: 'spring' as const, stiffness: 360, damping: 28 },
  springSnappy: { type: 'spring' as const, stiffness: 460, damping: 30 },
  clashStepNormalMs: 1700,
  clashStepFastMs: 900,
  clashEndNormalMs: 2000,
  clashEndFastMs: 1100,
} as const;
