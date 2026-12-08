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
  onAccent: '#FFFFFF',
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
  onAccent: '#FFFFFF',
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
