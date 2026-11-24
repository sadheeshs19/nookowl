import { useEffect, useRef } from 'react';
import { Animated, Easing, Text, View } from 'react-native';
import Svg, { Defs, LinearGradient, Polygon, Stop } from 'react-native-svg';
import { useReduceMotion } from '../lib/useReduceMotion';
import { fonts } from '../theme/colors';
import { useTheme } from '../theme/ThemeProvider';

/** Nooks Plus colours: gold reads as premium and stays apart from the orange buttons. */
const GOLD = '#FBBF24';
const GOLD_TEXT = '#7C2D12';
const PLUS = '#F59E0B';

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

/**
 * The big "Nooks" wordmark with a raised gold plus, for the top of the Nooks Plus screen.
 * With `animated`, the plus comes out from behind the "s": it starts small, hidden behind the letter,
 * and moves forward into place, growing as it comes towards you with a fading gold tail behind it.
 * Then it stays still. Drawn as two bars, not a text character. Still when Reduce Motion is on.
 */
export function NooksPlusWordmark({ size = 44, animated }: { size?: number; animated?: boolean }) {
  const { colors } = useTheme();
  const reduceMotion = useReduceMotion();
  const still = !animated || reduceMotion;
  const fly = useRef(new Animated.Value(still ? 1 : 0)).current; // 0 behind the "s", 1 in place

  useEffect(() => {
    if (still) return;
    const intro = Animated.timing(fly, { toValue: 1, duration: 1000, delay: 300, easing: Easing.out(Easing.back(1.3)), useNativeDriver: true });
    intro.start();
    return () => intro.stop();
  }, [fly, still]);

  const box = size * 0.5;
  const bar = size * 0.115;
  // Start: behind the middle of the "s", a little lower.
  const dx = -size * 0.55;
  const dy = size * 0.32;
  const angle = (Math.atan2(dy, dx) * 180) / Math.PI; // the tail points back towards the "s"
  const tailLength = size * 1.4;
  const tailWidth = bar * 1.2;
  const translateX = fly.interpolate({ inputRange: [0, 1], outputRange: [dx, 0] });
  const translateY = fly.interpolate({ inputRange: [0, 1], outputRange: [dy, 0] });
  const scale = fly.interpolate({ inputRange: [0, 1], outputRange: [0.15, 1] });

  return (
    <View accessible accessibilityRole="header" accessibilityLabel="Nooks Plus" style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
      {/* The word sits on top, so the plus starts hidden behind the "s". */}
      <Text style={{ zIndex: 1, fontFamily: fonts.display, fontSize: size, lineHeight: size * 1.15, letterSpacing: -0.8, color: colors.text }}>Nooks</Text>
      <View style={{ width: box, height: box, marginLeft: size * 0.1, marginTop: size * 0.06 }}>
        {/* The tail: a gold streak fading out behind the plus, gone once it has arrived. */}
        <Animated.View
          pointerEvents="none"
          style={{
            position: 'absolute', left: box / 2, top: (box - tailWidth) / 2, width: tailLength, height: tailWidth,
            transformOrigin: 'left center',
            opacity: fly.interpolate({ inputRange: [0, 0.1, 0.7, 1], outputRange: [0, 1, 0.8, 0], extrapolate: 'clamp' }),
            transform: [
              { translateX },
              { translateY },
              { rotate: `${angle}deg` },
              { scaleX: fly.interpolate({ inputRange: [0, 0.45, 1], outputRange: [0.3, 1, 0], extrapolate: 'clamp' }) },
            ],
          }}
        >
          <Svg width={tailLength} height={tailWidth}>
            <Defs>
              <LinearGradient id="nooksPlusTail" x1="0" y1="0" x2="1" y2="0">
                <Stop offset="0" stopColor={PLUS} stopOpacity={0.95} />
                <Stop offset="1" stopColor={PLUS} stopOpacity={0} />
              </LinearGradient>
            </Defs>
            <Polygon points={`0,0 ${tailLength},${tailWidth / 2} 0,${tailWidth}`} fill="url(#nooksPlusTail)" />
          </Svg>
        </Animated.View>
        <Animated.View
          style={{
            position: 'absolute', left: 0, top: 0, width: box, height: box,
            transform: [{ translateX }, { translateY }, { scale }],
          }}
        >
          <View style={{ position: 'absolute', left: 0, right: 0, top: (box - bar) / 2, height: bar, backgroundColor: PLUS }} />
          <View style={{ position: 'absolute', top: 0, bottom: 0, left: (box - bar) / 2, width: bar, backgroundColor: PLUS }} />
        </Animated.View>
      </View>
    </View>
  );
}
