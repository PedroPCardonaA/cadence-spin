import { useColorScheme } from 'react-native';

const light = {
  bg: '#F2F2F7',
  card: '#FFFFFF',
  elevated: '#FFFFFF',
  text: '#000000',
  secondary: 'rgba(60,60,67,0.6)',
  tertiary: 'rgba(60,60,67,0.3)',
  separator: 'rgba(60,60,67,0.18)',
  fill: 'rgba(120,120,128,0.12)',
  fillStrong: 'rgba(120,120,128,0.2)',
  accent: '#007AFF',
  accentSoft: 'rgba(0,122,255,0.14)',
  danger: '#FF3B30',
  dangerSoft: 'rgba(255,59,48,0.12)',
  onAccent: '#FFFFFF',
  /** Resistance going up (change alert). */
  warn: '#FF9500',
  warnSoft: 'rgba(255,149,0,0.14)',
  /** Resistance going down (change alert). */
  ease: '#34C759',
  easeSoft: 'rgba(52,199,89,0.14)',
};

const dark: typeof light = {
  bg: '#000000',
  card: '#1C1C1E',
  elevated: '#2C2C2E',
  text: '#FFFFFF',
  secondary: 'rgba(235,235,245,0.6)',
  tertiary: 'rgba(235,235,245,0.3)',
  separator: 'rgba(84,84,88,0.6)',
  fill: 'rgba(118,118,128,0.24)',
  fillStrong: 'rgba(118,118,128,0.36)',
  accent: '#0A84FF',
  accentSoft: 'rgba(10,132,255,0.22)',
  danger: '#FF453A',
  dangerSoft: 'rgba(255,69,58,0.2)',
  onAccent: '#FFFFFF',
  warn: '#FF9F0A',
  warnSoft: 'rgba(255,159,10,0.2)',
  ease: '#30D158',
  easeSoft: 'rgba(48,209,88,0.2)',
};

export type Colors = typeof light;

export const fonts = {
  light: 'Inter_300Light',
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
};

export const radius = { card: 16, pill: 999, control: 10 };
export const space = (n: number) => n * 4;

export function useTheme() {
  const scheme = useColorScheme();
  const isDark = scheme === 'dark';
  return { c: isDark ? dark : light, isDark };
}
