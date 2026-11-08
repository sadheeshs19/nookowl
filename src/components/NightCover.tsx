import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, G, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { NIGHT } from './NightSky';

const W = 360;
const H = 150;

// Turns a user id into a number, so each person gets their own (but stable) sky.
function hash(text: string) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function makeSky(seed: number) {
  let s = seed % 233280 || 7;
  const rand = () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
  const stars = Array.from({ length: 46 }, () => ({
    x: rand() * W,
    y: rand() * H * 0.82,
    r: 0.45 + rand() * 1.05,
    o: 0.45 + rand() * 0.5,
  }));
  // A few brighter stars with a little sparkle.
  const bright = Array.from({ length: 3 }, () => ({ x: 20 + rand() * (W - 40), y: 12 + rand() * H * 0.55, r: 1.6 + rand() * 0.8 }));
  const moonLeft = rand() < 0.5;
  const moon = { x: moonLeft ? 40 + rand() * 60 : W - 40 - rand() * 60, y: 26 + rand() * 30 };
  return { stars, bright, moon };
}

/**
 * The default cover image: a quiet night sky with stars and a crescent moon.
 * Pass the user's id so everyone gets their own star pattern.
 */
export function NightCover({ seed }: { seed: string }) {
  const sky = useMemo(() => makeSky(hash(seed || 'nooks')), [seed]);
  const id = useMemo(() => `nc${hash(seed || 'nooks').toString(36)}`, [seed]);

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no">
      <Svg width="100%" height="100%" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice">
        <Defs>
          <LinearGradient id={`${id}s`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={NIGHT.top} />
            <Stop offset="0.6" stopColor={NIGHT.mid} />
            <Stop offset="1" stopColor={NIGHT.bottom} />
          </LinearGradient>
          <RadialGradient id={`${id}g`} cx="50%" cy="100%" r="70%">
            <Stop offset="0" stopColor={NIGHT.glowA} stopOpacity="0.45" />
            <Stop offset="1" stopColor={NIGHT.glowA} stopOpacity="0" />
          </RadialGradient>
          <RadialGradient id={`${id}w`} cx="85%" cy="100%" r="45%">
            <Stop offset="0" stopColor={NIGHT.glowB} stopOpacity="0.28" />
            <Stop offset="1" stopColor={NIGHT.glowB} stopOpacity="0" />
          </RadialGradient>
          <RadialGradient id={`${id}m`} cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={NIGHT.moon} stopOpacity="0.32" />
            <Stop offset="1" stopColor={NIGHT.moon} stopOpacity="0" />
          </RadialGradient>
        </Defs>

        <Rect x={0} y={0} width={W} height={H} fill={`url(#${id}s)`} />
        <Rect x={0} y={0} width={W} height={H} fill={`url(#${id}g)`} />
        <Rect x={0} y={0} width={W} height={H} fill={`url(#${id}w)`} />

        {sky.stars.map((st, i) => (
          <Circle key={i} cx={st.x} cy={st.y} r={st.r} fill="#FFFFFF" opacity={st.o} />
        ))}
        {sky.bright.map((b, i) => (
          <G key={`b${i}`} opacity={0.95}>
            <Circle cx={b.x} cy={b.y} r={b.r} fill="#FFFFFF" />
            <Path d={`M${b.x - b.r * 3.2} ${b.y}H${b.x + b.r * 3.2}M${b.x} ${b.y - b.r * 3.2}V${b.y + b.r * 3.2}`} stroke="#FFFFFF" strokeWidth={0.6} opacity={0.6} />
          </G>
        ))}

        {/* Crescent moon with a soft glow. */}
        <Circle cx={sky.moon.x} cy={sky.moon.y} r={34} fill={`url(#${id}m)`} />
        <Path
          d={`M${sky.moon.x + 2} ${sky.moon.y - 11}A11 11 0 1 0 ${sky.moon.x + 9} ${sky.moon.y + 6.5}A9 9 0 1 1 ${sky.moon.x + 2} ${sky.moon.y - 11}Z`}
          fill={NIGHT.moon}
        />
      </Svg>
    </View>
  );
}
