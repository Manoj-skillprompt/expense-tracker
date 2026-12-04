/**
 * Design tokens — "Candy Pop" (Design A). The ONLY place hex values live.
 * Light palette = the design handoff exactly. Dark palette = the same accents
 * (violet / sun / pink / candy category tiles) on deep ink surfaces.
 */

export type ColorScheme = 'light' | 'dark';
export type ThemeMode = 'system' | 'light' | 'dark';

export interface Palette {
  // core
  bg: string;
  surface: string;
  ink: string;
  muted: string;
  primary: string;
  primaryDeep: string;
  primaryText: string;
  primarySoft: string;
  primarySoftText: string;
  onPrimary: string;
  sun: string;
  sunDeep: string;
  pink: string;
  pinkSoft: string;
  teal: string;
  expense: string;
  income: string;
  danger: string;
  divider: string;
  // chips & pills
  expenseChipBg: string;
  expenseChipFg: string;
  incomeChipBg: string;
  incomeChipFg: string;
  okPillBg: string;
  okPillFg: string;
  warnPillBg: string;
  warnPillFg: string;
  overPillBg: string;
  overPillFg: string;
  badgeBg: string;
  badgeFg: string;
  // controls
  toggleOff: string;
  toggleThumb: string;
  outline: string;
  dotSoft: string;
  barSoft: string;
  notifDot: string;
  // decorative / specific surfaces
  avatarBg: string;
  avatarFg: string;
  bannerSub: string;
  insightText: string;
  inkCard: string;
  inkCardDeco: string;
  inkCardTrack: string;
  inkCardMuted: string;
  profileCard: string;
  profileSub: string;
  profileName: string;
  welcomeCircle: string;
  voiceRing: string;
  voiceInner: string;
  waveLilac: string;
  chipDotAmount: string;
  chipDotCategory: string;
  glass16: string;
  glass12: string;
  glass18: string;
  overlay: string;
  // Must / Need / Want
  must: string;
  need: string;
  want: string;
}

const light: Palette = {
  bg: '#F5F3FF',
  surface: '#FFFFFF',
  ink: '#1B1530',
  muted: '#625C7A',
  primary: '#6C4CF5',
  primaryDeep: '#4F31E8',
  primaryText: '#5A3DE0',
  primarySoft: '#EFEAFF',
  primarySoftText: '#4B2FC9',
  onPrimary: '#FFFFFF',
  sun: '#FFE27A',
  sunDeep: '#FFC93C',
  pink: '#FF7EB6',
  pinkSoft: '#FF9EC8',
  teal: '#19C2B0',
  expense: '#C2253A',
  income: '#0B7A55',
  danger: '#E5484D',
  divider: '#EEEAF8',
  expenseChipBg: '#FFD0CB',
  expenseChipFg: '#A3241A',
  incomeChipBg: '#B8F2DC',
  incomeChipFg: '#0B6B4A',
  okPillBg: '#D4F6E8',
  okPillFg: '#0B6B4A',
  warnPillBg: '#FFEBD6',
  warnPillFg: '#9A3D00',
  overPillBg: '#FFE0E0',
  overPillFg: '#B4232C',
  badgeBg: '#1B1530',
  badgeFg: '#FFFFFF',
  toggleOff: '#D5D0E5',
  toggleThumb: '#FFFFFF',
  outline: '#E3DAFF',
  dotSoft: '#DCD5FF',
  barSoft: '#DCD5FF',
  notifDot: '#FF5B4A',
  avatarBg: '#FFC93C',
  avatarFg: '#5A3B00',
  bannerSub: '#4A3A00',
  insightText: '#2A2000',
  inkCard: '#1B1530',
  inkCardDeco: '#2C2350',
  inkCardTrack: '#3A3060',
  inkCardMuted: '#C9C2E8',
  profileCard: '#FF7EB6',
  profileSub: '#3A1028',
  profileName: '#1B1530',
  welcomeCircle: '#7F62F7',
  voiceRing: '#7B61FF',
  voiceInner: '#6A4DFB',
  waveLilac: '#B8A9FF',
  chipDotAmount: '#E0A800',
  chipDotCategory: '#E0438A',
  glass16: 'rgba(255,255,255,0.16)',
  glass12: 'rgba(255,255,255,0.12)',
  glass18: 'rgba(255,255,255,0.18)',
  overlay: 'rgba(27,21,48,0.45)',
  must: '#6C4CF5',
  need: '#19C2B0',
  want: '#FF5FA2',
};

const dark: Palette = {
  ...light,
  bg: '#110D20',
  surface: '#1D1834',
  ink: '#F4F1FF',
  muted: '#A9A2C4',
  primary: '#7357FF',
  primaryDeep: '#3D22C9',
  primaryText: '#B4A3FF',
  primarySoft: '#2B2152',
  primarySoftText: '#D2C7FF',
  expense: '#FF7A8A',
  income: '#4FD6A0',
  danger: '#FF6369',
  divider: '#2C2548',
  expenseChipBg: '#4A1E2A',
  expenseChipFg: '#FFB3BB',
  incomeChipBg: '#123D2E',
  incomeChipFg: '#7EE8BF',
  okPillBg: '#123D2E',
  okPillFg: '#7EE8BF',
  warnPillBg: '#47290E',
  warnPillFg: '#FFC48A',
  overPillBg: '#4A1E24',
  overPillFg: '#FFA3A8',
  badgeBg: '#F4F1FF',
  badgeFg: '#1B1530',
  toggleOff: '#3A3358',
  outline: '#3A2F6B',
  dotSoft: '#3A3060',
  barSoft: '#3A3060',
  bannerSub: '#4A3A00',
  inkCard: '#0A0716',
  inkCardDeco: '#211A40',
  inkCardTrack: '#2E2650',
  overlay: 'rgba(0,0,0,0.6)',
  must: '#8B73FF',
};

export const palettes: Record<ColorScheme, Palette> = { light, dark };

/** Category tile background / icon colour / chart colour (same in both schemes: they are the "candy"). */
export type CategoryColorKey =
  | 'food' | 'shopping' | 'transport' | 'bills' | 'fun' | 'health' | 'home' | 'other'
  | 'salary' | 'freelance' | 'business' | 'gift' | 'interest' | 'refund' | 'rentIn' | 'groceries';

export const categoryColors: Record<CategoryColorKey, { bg: string; fg: string; chart: string }> = {
  food: { bg: '#FFE7A3', fg: '#7A4F00', chart: '#FFC93C' },
  shopping: { bg: '#FFD3E6', fg: '#A3195B', chart: '#FF5FA2' },
  transport: { bg: '#CDE7FF', fg: '#0B5CAD', chart: '#3DA5FF' },
  bills: { bg: '#FFDCC7', fg: '#A6430A', chart: '#FF8A3D' },
  fun: { bg: '#E3DAFF', fg: '#4B2FC9', chart: '#7B61FF' },
  health: { bg: '#C9F3E6', fg: '#0B6B4A', chart: '#19C2B0' },
  home: { bg: '#D7F0FF', fg: '#075985', chart: '#0EA5E9' },
  groceries: { bg: '#E6F7C4', fg: '#3F6212', chart: '#84CC16' },
  other: { bg: '#ECEAF3', fg: '#3D3755', chart: '#9B95B0' },
  salary: { bg: '#B8F2DC', fg: '#0B6B4A', chart: '#19C2B0' },
  freelance: { bg: '#CDE7FF', fg: '#0B5CAD', chart: '#3DA5FF' },
  business: { bg: '#FFE7A3', fg: '#7A4F00', chart: '#FFC93C' },
  gift: { bg: '#FFD3E6', fg: '#A3195B', chart: '#FF5FA2' },
  interest: { bg: '#E3DAFF', fg: '#4B2FC9', chart: '#7B61FF' },
  refund: { bg: '#FFDCC7', fg: '#A6430A', chart: '#FF8A3D' },
  rentIn: { bg: '#D7F0FF', fg: '#075985', chart: '#0EA5E9' },
};

/** Loaded in app/_layout.tsx. Custom fonts carry their weight in the family name. */
export const fonts = {
  display: { 600: 'BricolageGrotesque_600SemiBold', 800: 'BricolageGrotesque_800ExtraBold' },
  body: {
    400: 'PlusJakartaSans_400Regular',
    500: 'PlusJakartaSans_500Medium',
    600: 'PlusJakartaSans_600SemiBold',
    700: 'PlusJakartaSans_700Bold',
    800: 'PlusJakartaSans_800ExtraBold',
  },
} as const;

export const radius = { bigCard: 28, card: 22, row: 20, tile: 18, icon: 14, button: 18, key: 16, pill: 999 } as const;
export const spacing = { xs: 4, sm: 8, md: 12, gap: 14, lg: 16, screen: 20, xl: 24 } as const;

export function shadows(scheme: ColorScheme) {
  const glow = scheme === 'dark' ? 0.21 : 0.35; // violet glow is toned down on dark backgrounds
  return {
    balance: `0 18px 36px rgba(108,76,245,${glow})`,
    primaryButton: `0 12px 24px rgba(108,76,245,${glow})`,
    small: scheme === 'dark' ? '0 4px 14px rgba(0,0,0,0.35)' : '0 4px 14px rgba(60,40,140,0.08)',
    nav: scheme === 'dark' ? '0 -8px 30px rgba(0,0,0,0.45)' : '0 -8px 30px rgba(60,40,140,0.10)',
    floating: '0 18px 30px rgba(20,10,60,0.25)',
    mic: '0 20px 40px rgba(20,10,60,0.35)',
    toggleThumb: '0 2px 4px rgba(0,0,0,0.2)',
    /** Mic FAB: sun halo ring + violet glow. */
    fab: (halo: string) => `0 0 0 6px ${halo}, 0 14px 26px rgba(108,76,245,${scheme === 'dark' ? 0.3 : 0.45})`,
    /** Welcome mic badge glow. */
    micHalo: '0 0 0 10px rgba(255,226,122,0.35)',
  };
}

export interface Theme {
  scheme: ColorScheme;
  colors: Palette;
  fonts: typeof fonts;
  radius: typeof radius;
  spacing: typeof spacing;
  shadow: ReturnType<typeof shadows>;
  touchTarget: number;
}

export function buildTheme(scheme: ColorScheme): Theme {
  return { scheme, colors: palettes[scheme], fonts, radius, spacing, shadow: shadows(scheme), touchTarget: 44 };
}
