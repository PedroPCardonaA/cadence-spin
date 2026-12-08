import { Text as RNText, type TextProps, type TextStyle } from 'react-native';
import { fonts, useTheme } from './theme';

type Variant = 'largeTitle' | 'title' | 'title2' | 'headline' | 'body' | 'callout' | 'subhead' | 'footnote' | 'caption';

const variants: Record<Variant, TextStyle> = {
  largeTitle: { fontFamily: fonts.bold, fontSize: 34, letterSpacing: -0.8, lineHeight: 41 },
  title: { fontFamily: fonts.bold, fontSize: 28, letterSpacing: -0.6, lineHeight: 34 },
  title2: { fontFamily: fonts.semibold, fontSize: 22, letterSpacing: -0.4, lineHeight: 28 },
  headline: { fontFamily: fonts.semibold, fontSize: 17, letterSpacing: -0.3, lineHeight: 22 },
  body: { fontFamily: fonts.regular, fontSize: 17, letterSpacing: -0.3, lineHeight: 22 },
  callout: { fontFamily: fonts.regular, fontSize: 16, letterSpacing: -0.2, lineHeight: 21 },
  subhead: { fontFamily: fonts.regular, fontSize: 15, letterSpacing: -0.2, lineHeight: 20 },
  footnote: { fontFamily: fonts.regular, fontSize: 13, letterSpacing: -0.1, lineHeight: 18 },
  caption: { fontFamily: fonts.medium, fontSize: 12, letterSpacing: 0, lineHeight: 16 },
};

type Props = TextProps & {
  variant?: Variant;
  color?: 'text' | 'secondary' | 'tertiary' | 'accent' | 'danger' | 'onAccent';
  weight?: keyof typeof fonts;
  tabular?: boolean;
  center?: boolean;
};

export function Text({ variant = 'body', color = 'text', weight, tabular, center, style, ...rest }: Props) {
  const { c } = useTheme();
  return (
    <RNText
      {...rest}
      style={[
        variants[variant],
        { color: c[color] },
        weight && { fontFamily: fonts[weight] },
        tabular && { fontVariant: ['tabular-nums'] },
        center && { textAlign: 'center' },
        style,
      ]}
    />
  );
}
