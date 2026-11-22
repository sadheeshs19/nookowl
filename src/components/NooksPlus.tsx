import { Text, View } from 'react-native';
import { fonts, OWL_YELLOW, OWL_YELLOW_TEXT } from '../theme/colors';
import { useTheme } from '../theme/ThemeProvider';

/** Nooks Plus is owl-eye yellow: premium, and apart from the orange buttons. */
const GOLD = OWL_YELLOW;
const GOLD_TEXT = OWL_YELLOW_TEXT;
/** The raised "+": a deeper yellow on the light page so it doesn't wash out. */
const PLUS_ON_LIGHT = '#D9A400';

/**
 * The Nooks Plus badge: "Nooks+" on a gold pill (same in every theme). `size` is its
 * height. Decorative by default; pass `label` where it carries meaning on its own.
 */
export function NooksPlusBadge({ size = 20, label }: { size?: number; label?: string }) {
  return (
    <View
      accessible={!!label}
      accessibilityLabel={label}
      accessibilityElementsHidden={!label}
      importantForAccessibility={label ? 'yes' : 'no-hide-descendants'}
      style={{
        height: size,
        paddingHorizontal: size * 0.42,
        borderRadius: size / 2,
        backgroundColor: GOLD,
        alignItems: 'center',
        justifyContent: 'center',
        alignSelf: 'center',
      }}
    >
      <Text
        allowFontScaling={false}
        style={{ fontFamily: fonts.display, fontSize: size * 0.6, lineHeight: size * 0.78, color: GOLD_TEXT, letterSpacing: -0.2 }}
      >
        Nooks+
      </Text>
    </View>
  );
}

/** The big "Nooks" wordmark with a raised gold plus, for the top of the Nooks Plus screen. */
export function NooksPlusWordmark({ size = 44 }: { size?: number }) {
  const { colors, isDark } = useTheme();
  return (
    <View accessible accessibilityRole="header" accessibilityLabel="Nooks Plus" style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
      <Text style={{ fontFamily: fonts.display, fontSize: size, lineHeight: size * 1.15, letterSpacing: -0.8, color: colors.text }}>Nooks</Text>
      <Text style={{ fontFamily: fonts.display, fontSize: size * 0.68, lineHeight: size * 0.8, color: isDark ? OWL_YELLOW : PLUS_ON_LIGHT, marginLeft: 2 }}>+</Text>
    </View>
  );
}
