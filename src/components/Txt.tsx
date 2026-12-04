import { Text, type TextProps, type TextStyle } from 'react-native';

import { useTheme } from '@/hooks/useTheme';

type DisplayWeight = 600 | 800;
type BodyWeight = 400 | 500 | 600 | 700 | 800;

type Props = TextProps & {
  size?: number;
  color?: string;
  /** Line height in px (design values). */
  lineHeight?: number;
  letterSpacing?: number;
  align?: TextStyle['textAlign'];
  upper?: boolean;
  tabular?: boolean;
} & ({ display: true; weight?: DisplayWeight } | { display?: false; weight?: BodyWeight });

/**
 * Text in the design's typefaces: Bricolage Grotesque for display numbers and
 * headings, Plus Jakarta Sans for UI. Custom fonts encode weight in the family
 * name, so `fontWeight` is never set (Android would otherwise fall back).
 */
export function Txt({ size = 15, color, lineHeight, letterSpacing, align, upper, tabular, style, ...rest }: Props) {
  const { colors, fonts } = useTheme();
  const fontFamily = rest.display ? fonts.display[(rest.weight as DisplayWeight) ?? 800] : fonts.body[(rest.weight as BodyWeight) ?? 500];
  const { display: _d, weight: _w, ...textProps } = rest as Props & { display?: boolean; weight?: number };
  return (
    <Text
      {...textProps}
      style={[
        {
          fontFamily,
          fontSize: size,
          color: color ?? colors.ink,
          lineHeight,
          letterSpacing,
          textAlign: align,
          textTransform: upper ? 'uppercase' : undefined,
          fontVariant: tabular ? ['tabular-nums'] : undefined,
        },
        style,
      ]}
    />
  );
}
