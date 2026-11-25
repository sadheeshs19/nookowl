import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Text, View } from 'react-native';
import Svg, { Defs, Image as SvgImage, LinearGradient, Path, Pattern, Stop, Text as SvgText } from 'react-native-svg';
import { HoloPlus } from './ui';
import { useReduceMotion } from '../lib/useReduceMotion';
import { fonts } from '../theme/colors';
import { useTheme } from '../theme/ThemeProvider';

/** Nooks Plus colours: gold reads as premium and stays apart from the orange buttons. */
const GOLD = '#FBBF24';
const GOLD_TEXT = '#7C2D12';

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
 * The big "Nooks" wordmark with the hologram "+" shooting in, for the top of the Nooks Plus screen.
 * The "+" has a curved gold swoosh tail sweeping back towards the "s", so it always looks like it's
 * shooting forward. With `animated`, it comes out from behind the "s": small and hidden at first, then it
 * moves forward into place, growing, while the tail stretches out behind it. Then it stays there.
 * Drawn with shapes, not a text character. Still when Reduce Motion is on.
 */
export function NooksPlusWordmark({ size = 44, animated }: { size?: number; animated?: boolean }) {
  const reduceMotion = useReduceMotion();
  const still = !animated || reduceMotion;
  const fly = useRef(new Animated.Value(still ? 1 : 0)).current; // 0 behind the "s", 1 in place

  useEffect(() => {
    if (still) return;
    const intro = Animated.timing(fly, { toValue: 1, duration: 1000, delay: 300, easing: Easing.out(Easing.back(1.3)), useNativeDriver: true });
    intro.start();
    return () => intro.stop();
  }, [fly, still]);

  const box = size * 0.5; // the plus
  const half = box / 2;
  // The tail lives in its own drawing; the plus centre sits at (headX, headY) in it.
  const tailW = size * 1.25;
  const tailH = size * 0.95;
  const headX = tailW - half;
  const headY = half;
  const tailPath = [
    `M ${headX - box * 0.12} ${headY - box * 0.42}`, // top edge where it meets the plus
    `Q ${tailW * 0.3} ${headY - box * 0.15} ${tailW * 0.02} ${tailH}`, // sweeping out to the tip
    `Q ${tailW * 0.45} ${tailH * 0.72} ${headX + box * 0.08} ${headY + box * 0.34}`, // and back along the inside
    'Z',
  ].join(' ');

  // Start: behind the middle of the "s", a little lower.
  const translateX = fly.interpolate({ inputRange: [0, 1], outputRange: [-size * 0.55, 0] });
  const translateY = fly.interpolate({ inputRange: [0, 1], outputRange: [size * 0.32, 0] });
  const scale = fly.interpolate({ inputRange: [0, 1], outputRange: [0.15, 1] });

  return (
    <View accessible accessibilityRole="header" accessibilityLabel="Nooks Plus" style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
      {/* The word sits on top, so the plus and its tail start hidden behind the "s". */}
      <HoloWord text="Nooks" size={size} />
      <View style={{ width: box, height: box, marginLeft: size * 0.12, marginTop: size * 0.04 }}>
        <Animated.View
          pointerEvents="none"
          style={{
            position: 'absolute', left: half - headX, top: 0, width: tailW, height: tailH,
            transformOrigin: `${(headX / tailW) * 100}% ${(headY / tailH) * 100}%`,
            opacity: fly.interpolate({ inputRange: [0, 0.15, 1], outputRange: [0, 1, 1], extrapolate: 'clamp' }),
            transform: [{ translateX }, { translateY }, { scale: fly.interpolate({ inputRange: [0, 1], outputRange: [0.05, 1] }) }],
          }}
        >
          <Svg width={tailW} height={tailH}>
            <Defs>
              <LinearGradient id="nooksPlusTail" x1="0" y1="1" x2="1" y2="0">
                <Stop offset="0" stopColor="#FDE047" stopOpacity={0.1} />
                <Stop offset="0.6" stopColor="#FDE047" stopOpacity={0.55} />
                <Stop offset="1" stopColor="#FEF08A" stopOpacity={0.5} />
              </LinearGradient>
            </Defs>
            <Path d={tailPath} fill="url(#nooksPlusTail)" />
          </Svg>
        </Animated.View>
        <Animated.View style={{ position: 'absolute', left: 0, top: 0, width: box, height: box, transform: [{ translateX }, { translateY }, { scale }] }}>
          <HoloPlus size={box} />
        </Animated.View>
      </View>
    </View>
  );
}

/**
 * A word filled with liquid-chrome hologram colours (blue, violet, pink, creamy yellow, glossy cyan):
 * assets/plus/holo-text.png, made by scripts/make-holo-text.py. An invisible copy of the word sets the
 * size; an SVG on top fills the letters with the hologram picture. In light mode a faint blue-violet
 * outline keeps the pale parts of the letters crisp on the white page.
 */
function HoloWord({ text, size }: { text: string; size: number }) {
  const { isDark } = useTheme();
  const [width, setWidth] = useState(0);
  const lineHeight = size * 1.15;
  const letterSpacing = -0.8;
  const w = width + size * 0.12; // a little room in case the SVG text runs slightly wider
  return (
    <View style={{ zIndex: 1 }}>
      <Text
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        style={{ fontFamily: fonts.display, fontSize: size, lineHeight, letterSpacing, opacity: 0 }}
      >
        {text}
      </Text>
      {width > 0 && (
        <Svg width={w} height={lineHeight} style={{ position: 'absolute', left: 0, top: 0 }} pointerEvents="none">
          <Defs>
            <Pattern id="holoWord" patternUnits="userSpaceOnUse" x={0} y={0} width={w} height={lineHeight}>
              <SvgImage href={HOLO_TEXT} x={0} y={0} width={w} height={lineHeight} preserveAspectRatio="xMidYMid slice" />
            </Pattern>
          </Defs>
          <SvgText
            x={0}
            y={size * 0.905}
            fill="url(#holoWord)"
            stroke={isDark ? 'none' : '#4F46E5'}
            strokeOpacity={0.28}
            strokeWidth={size * 0.02}
            fontFamily={fonts.display}
            fontSize={size}
            letterSpacing={letterSpacing}
          >
            {text}
          </SvgText>
        </Svg>
      )}
    </View>
  );
}

const HOLO_TEXT = require('../../assets/plus/holo-text.png');

/**
 * A small "Nooks+" label for under a Plus member's name: "Nooks" and a raised "+" filled with one hologram
 * picture that runs across the whole label. It uses assets/plus/holo-text-small.png (scripts/make-holo-text-small.py):
 * the big wordmark's colours with fewer white glints, so the letters stay readable this small.
 * `size` is the text size. Announced as "Nooks Plus member".
 */
export function NooksPlusLabel({ size = 15 }: { size?: number }) {
  const [textW, setTextW] = useState(0);
  const lineHeight = Math.round(size * 1.25);
  const baseline = lineHeight / 2 + size * 0.33; // caps centred in the line
  const p = size * 0.62; // the "+"
  const sw = size * 0.17; // its stroke
  const px = textW + size * 0.12 + sw / 2 + p / 2; // its centre, raised to the top of the letters
  const py = baseline - size * 0.66 + p / 2 - size * 0.06;
  const total = px + p / 2 + sw / 2 + 1;
  const texW = total / 0.45;
  const texH = texW * (288 / 768); // the picture's shape
  return (
    <View accessible accessibilityLabel="Nooks Plus member" style={{ alignSelf: 'center' }}>
      {/* Invisible copy: measures "Nooks" in the real font, and keeps the label's height. */}
      <Text
        onLayout={(e) => setTextW(e.nativeEvent.layout.width)}
        style={{ fontFamily: fonts.display, fontSize: size, lineHeight, opacity: 0, position: textW ? 'absolute' : 'relative' }}
      >
        Nooks
      </Text>
      {textW > 0 && (
        <Svg width={total} height={lineHeight} pointerEvents="none">
          <Defs>
            {/* The label covers the middle ~45% of the picture, so a few colour bands show across it. */}
            <Pattern id="nooksPlusLabel" patternUnits="userSpaceOnUse" x={0} y={0} width={total} height={lineHeight}>
              <SvgImage
                href={HOLO_TEXT_SMALL}
                x={-(texW - total) / 2}
                y={-(texH - lineHeight) / 2}
                width={texW}
                height={texH}
                preserveAspectRatio="none"
              />
            </Pattern>
          </Defs>
          <SvgText x={0} y={baseline} fill="url(#nooksPlusLabel)" fontFamily={fonts.display} fontSize={size}>
            Nooks
          </SvgText>
          <Path
            d={`M ${px} ${py - p / 2} V ${py + p / 2} M ${px - p / 2} ${py} H ${px + p / 2}`}
            stroke="url(#nooksPlusLabel)"
            strokeWidth={sw}
            strokeLinecap="round"
            fill="none"
          />
        </Svg>
      )}
    </View>
  );
}

const HOLO_TEXT_SMALL = require('../../assets/plus/holo-text-small.png');
