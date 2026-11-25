import { useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Animated,
  Image,
  Pressable,
  StyleSheet,
  Switch,
  type PressableProps,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, RadialGradient, Stop } from 'react-native-svg';
import { cardEdge, fonts } from '../theme/colors';
import { useTheme } from '../theme/ThemeProvider';
import { initial } from '../lib/format';
import { profileImageUrl } from '../lib/images';
import { haptic } from '../lib/haptics';

const OUTER_KEYS = new Set([
  'flex', 'flexGrow', 'flexShrink', 'flexBasis', 'alignSelf', 'width', 'minWidth', 'maxWidth',
  'margin', 'marginTop', 'marginBottom', 'marginLeft', 'marginRight', 'marginHorizontal', 'marginVertical',
  'position', 'top', 'bottom', 'left', 'right', 'zIndex',
]);

/**
 * A Pressable that gently shrinks while pressed and springs back, like iOS controls.
 * `feedback` adds a haptic on press ('tap' for buttons, 'select' for choices).
 */
export function PressableScale({
  children,
  style,
  scaleTo = 0.96,
  feedback,
  onPress,
  disabled,
  ...rest
}: Omit<PressableProps, 'style' | 'children'> & {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  scaleTo?: number;
  feedback?: 'tap' | 'select' | 'swipe' | 'success';
}) {
  const [scale] = useState(() => new Animated.Value(1));
  const to = (v: number) =>
    Animated.spring(scale, { toValue: v, useNativeDriver: true, speed: 40, bounciness: v === 1 ? 8 : 0 }).start();
  // Layout that positions the control (flex, margins, width…) belongs on the outer
  // Pressable; the look (colours, padding, radius) goes on the part that scales.
  const flat = (StyleSheet.flatten(style) ?? {}) as ViewStyle;
  const outer: ViewStyle = {};
  const inner: ViewStyle = {};
  for (const [k, v] of Object.entries(flat)) {
    if (OUTER_KEYS.has(k)) (outer as Record<string, unknown>)[k] = v;
    else (inner as Record<string, unknown>)[k] = v;
  }
  if (outer.flex !== undefined || outer.width !== undefined || outer.alignSelf === 'stretch') (inner as Record<string, unknown>).flexGrow = 1;
  return (
    <Pressable
      {...rest}
      style={outer}
      disabled={disabled}
      onPressIn={(e) => {
        to(scaleTo);
        rest.onPressIn?.(e);
      }}
      onPressOut={(e) => {
        to(1);
        rest.onPressOut?.(e);
      }}
      onPress={(e) => {
        if (feedback) haptic[feedback]();
        onPress?.(e);
      }}
    >
      <Animated.View style={[inner, { transform: [{ scale }] }]}>{children}</Animated.View>
    </Pressable>
  );
}

/** iOS-style switch in the app's accent colour, with a selection haptic. */
export function Toggle({
  value,
  onValueChange,
  accessibilityLabel,
  onColor,
}: {
  value: boolean;
  onValueChange: (v: boolean) => void;
  accessibilityLabel?: string;
  /** Track colour when on, if not the usual yellow (e.g. green for Open to calls). */
  onColor?: string;
}) {
  const { colors } = useTheme();
  // A fixed box keeps every switch centred in its row and lined up with the others
  // (Android's switch has uneven built-in spacing).
  return (
    <View style={{ width: 56, height: 36, alignItems: 'center', justifyContent: 'center' }}>
      <Switch
        accessibilityLabel={accessibilityLabel}
        value={value}
        onValueChange={(v) => {
          haptic.select();
          onValueChange(v);
        }}
        trackColor={{ true: onColor ?? colors.toggleOn, false: colors.toggleOff }}
        thumbColor="#FFFFFF"
        ios_backgroundColor={colors.toggleOff}
        style={{ margin: 0 }}
      />
    </View>
  );
}

export function T({
  children,
  style,
  variant = 'body',
  muted,
  numberOfLines,
  selectable,
}: {
  children: ReactNode;
  style?: StyleProp<TextStyle>;
  variant?: 'title' | 'heading' | 'topic' | 'body' | 'label' | 'small' | 'caps';
  muted?: boolean;
  numberOfLines?: number;
  selectable?: boolean;
}) {
  const { colors } = useTheme();
  const v = variants[variant];
  return (
    <Text numberOfLines={numberOfLines} selectable={selectable} style={[v, { color: muted ? colors.muted : colors.text }, style]}>
      {children}
    </Text>
  );
}

const variants = StyleSheet.create({
  title: { fontFamily: fonts.display, fontSize: 30, lineHeight: 36, letterSpacing: -0.4 },
  heading: { fontFamily: fonts.display, fontSize: 22, lineHeight: 28, letterSpacing: -0.2 },
  topic: { fontFamily: fonts.displaySemi, fontSize: 20, lineHeight: 26 },
  // 16pt with roomy line spacing: easy to read for a long time.
  body: { fontFamily: fonts.body, fontSize: 16, lineHeight: 23 },
  label: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 20 },
  small: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18 },
  caps: { fontFamily: fonts.bodySemi, fontSize: 12, letterSpacing: 0.6, textTransform: 'uppercase' },
});

export function Button({
  title,
  onPress,
  kind = 'primary',
  icon,
  loading,
  disabled,
  style,
  accessibilityLabel,
  color,
}: {
  /** Text colour override (e.g. white on the night call screen). */
  color?: string;
  title?: string;
  onPress?: () => void;
  kind?: 'primary' | 'secondary' | 'ghost' | 'danger';
  icon?: ReactNode;
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}) {
  const { colors } = useTheme();
  const bg =
    kind === 'primary' ? colors.accent : kind === 'danger' ? colors.danger : 'transparent';
  const fg = color ?? (kind === 'primary' ? colors.onAccent : kind === 'danger' ? '#FFFFFF' : colors.text);
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      onPress={onPress}
      feedback="tap"
      disabled={disabled || loading}
      style={[
        {
          minHeight: 50,
          borderRadius: 25,
          paddingHorizontal: 20,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
          backgroundColor: kind === 'secondary' ? colors.fill : bg,
          opacity: disabled ? 0.45 : 1,
        },
        style,
      ]}
    >
      {loading ? <ActivityIndicator color={fg} /> : icon}
      {title ? <Text style={{ fontFamily: fonts.bodySemi, fontSize: 16, color: fg }}>{title}</Text> : null}
    </PressableScale>
  );
}

export function Avatar({
  name,
  path,
  size = 40,
  plus,
}: {
  name: string | null | undefined;
  path?: string | null;
  size?: number;
  /** Nooks Plus member: the yellow "+" sits on the top-right of the photo. */
  plus?: boolean;
}) {
  const { colors } = useTheme();
  if (plus) {
    // Members: a hologram ring around their photo, and the Nooks Plus "+" on the top-right corner.
    return (
      <View style={{ width: size, height: size }}>
        <Avatar name={name} path={path} size={size} />
        <HoloRing size={size} />
        <PlusMark size={Math.max(13, Math.round(size * 0.3))} style={{ position: 'absolute', top: -size * 0.04, right: -size * 0.04 }} />
      </View>
    );
  }
  const uri = profileImageUrl(path);
  if (uri) {
    return (
      <Image
        accessible={false}
        source={{ uri }}
        style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: colors.avatarBg }}
      />
    );
  }
  return (
    <View
      accessible={false}
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: colors.avatarBg,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text style={{ fontFamily: fonts.display, fontSize: size * 0.4, color: colors.avatarFg }}>{initial(name)}</Text>
    </View>
  );
}

export function Field({ label, hint, ...props }: TextInputProps & { label: string; hint?: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ gap: 6 }}>
      <T variant="label">{label}</T>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={colors.muted}
        {...props}
        style={[
          {
            minHeight: 48,
            borderRadius: 14,
            borderWidth: 0.5,
            borderColor: colors.border2,
            backgroundColor: colors.card,
            paddingHorizontal: 14,
            fontFamily: fonts.body,
            fontSize: 16,
            color: colors.text,
          },
          props.style,
        ]}
      />
      {hint ? <T variant="small" muted>{hint}</T> : null}
    </View>
  );
}

export function Chip({ label, selected, onPress }: { label: string; selected?: boolean; onPress?: () => void }) {
  const { colors } = useTheme();
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      onPress={onPress}
      feedback="select"
      scaleTo={0.94}
      style={{
        minHeight: 36,
        paddingHorizontal: 14,
        borderRadius: 999,
        justifyContent: 'center',
        backgroundColor: selected ? colors.accent : colors.fill,
      }}
    >
      <Text style={{ fontFamily: fonts.bodyMedium, fontSize: 14, color: selected ? colors.onAccent : colors.text }}>
        {label}
      </Text>
    </PressableScale>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        { borderRadius: 20, padding: 16, gap: 12, backgroundColor: colors.card, ...cardEdge(colors) },
        style,
      ]}
    >
      {children}
    </View>
  );
}

export function Empty({ title, body, action }: { title: string; body?: string; action?: ReactNode }) {
  return (
    <View style={{ alignItems: 'center', gap: 10, paddingVertical: 48, paddingHorizontal: 24 }}>
      <T variant="heading" style={{ textAlign: 'center' }}>{title}</T>
      {body ? <T muted style={{ textAlign: 'center' }}>{body}</T> : null}
      {action}
    </View>
  );
}

export function Segmented<K extends string>({
  options,
  value,
  onChange,
}: {
  options: { key: K; label: string }[];
  value: K;
  onChange: (k: K) => void;
}) {
  const { colors } = useTheme();
  return (
    <View
      accessibilityRole="tablist"
      style={{ flexDirection: 'row', gap: 2, padding: 3, borderRadius: 13, backgroundColor: colors.fill }}
    >
      {options.map((o) => {
        const on = o.key === value;
        return (
          <Pressable
            key={o.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => {
              if (!on) haptic.select();
              onChange(o.key);
            }}
            style={{
              flex: 1,
              minHeight: 36,
              borderRadius: 10,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: on ? colors.segmentOn : 'transparent',
              shadowColor: '#000',
              shadowOpacity: on ? 0.12 : 0,
              shadowRadius: 4,
              shadowOffset: { width: 0, height: 1 },
              elevation: on ? 1 : 0,
            }}
          >
            <Text style={{ fontFamily: fonts.bodySemi, fontSize: 14, color: on ? colors.text : colors.muted }}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}


/**
 * The Nooks Plus member mark on photos: just the gem-cut platinum and opal "+" (the same one as on the Nooks Plus
 * page), sitting on the corner of the photo. Its own soft shadow keeps it readable on any picture.
 */
export function PlusMark({ size = 16, style }: { size?: number; style?: object }) {
  return (
    <View accessibilityLabel="Nooks Plus member" style={style}>
      <GoldPlus size={size} />
    </View>
  );
}

/** A glint of light: a soft white glow with a thin four-point flare, like sun catching polished metal. */
export function glintPaths(x: number, y: number, r: number) {
  const v = `M ${x} ${y - r * 1.6} Q ${x} ${y} ${x + r * 0.18} ${y} Q ${x} ${y} ${x} ${y + r * 1.6} Q ${x} ${y} ${x - r * 0.18} ${y} Q ${x} ${y} ${x} ${y - r * 1.6} Z`;
  const h = `M ${x - r * 1.6} ${y} Q ${x} ${y} ${x} ${y + r * 0.18} Q ${x} ${y} ${x + r * 1.6} ${y} Q ${x} ${y} ${x} ${y - r * 0.18} Q ${x} ${y} ${x - r * 1.6} ${y} Z`;
  return { glow: { cx: x, cy: y, r: r * 0.9 }, flares: [v, h] };
}

/**
 * The Nooks Plus "+": a gem-cut "+" like a stone set in platinum — a pearly opal face with a band of light
 * across it, high-polish platinum facets (lit from the top-left), a soft shadow and a glint of light.
 * The same "+" on the Nooks Plus page and on members' photos.
 */
export function GoldPlus({ size }: { size: number }) {
  const box = size;
  const half = box / 2;
  const pb = box * 0.3; // arm width
  const pt = box * 0.075; // bevel depth
  const p0 = half - pb / 2;
  const p1 = half + pb / 2;
  // Gem-cut: each arm's tip has its corners clipped at an angle, like a cut jewel.
  const k = pb * 0.32;
  const shape = (lo: number, hi: number, a0: number, a1: number, cut: number): [number, number][] => [
    [a0, lo + cut], [a0 + cut, lo], [a1 - cut, lo], [a1, lo + cut], [a1, a0],
    [hi - cut, a0], [hi, a0 + cut], [hi, a1 - cut], [hi - cut, a1], [a1, a1],
    [a1, hi - cut], [a1 - cut, hi], [a0 + cut, hi], [a0, hi - cut], [a0, a1],
    [lo + cut, a1], [lo, a1 - cut], [lo, a0 + cut], [lo + cut, a0], [a0, a0],
  ];
  const outerPts = shape(0, box, p0, p1, k);
  const facePts = shape(pt, box - pt, p0 + pt, p1 - pt, k * 0.7);
  const toPath = (pts: [number, number][]) => `M ${pts.map(([x, y]) => `${x.toFixed(2)} ${y.toFixed(2)}`).join(' L ')} Z`;
  const outer = toPath(outerPts);
  const face = toPath(facePts);
  // The bevel facets between the edge and the face, shaded by which way each one faces (light from the top-left).
  const facets = outerPts.map(([ax, ay], i) => {
    const [bx, by] = outerPts[(i + 1) % outerPts.length];
    const [cx2, cy2] = facePts[(i + 1) % facePts.length];
    const [dx2, dy2] = facePts[i];
    const len = Math.hypot(bx - ax, by - ay) || 1;
    const facing = ((by - ay) / len) * -0.7071 + (-(bx - ax) / len) * -0.7071; // outward normal · light
    const fill = facing > 0.3 ? 'url(#gpLit)' : facing > -0.3 ? 'url(#gpMid)' : 'url(#gpShade)';
    return { d: `M ${ax.toFixed(2)} ${ay.toFixed(2)} L ${bx.toFixed(2)} ${by.toFixed(2)} L ${cx2.toFixed(2)} ${cy2.toFixed(2)} L ${dx2.toFixed(2)} ${dy2.toFixed(2)} Z`, fill };
  });
  const glint = glintPaths(p1 - pt * 1.2, pt * 2.2, box * 0.09);
  return (
    <Svg width={box} height={box * 1.06}>
      <Defs>
        {/* High-polish platinum facets: bright where the light hits, deep steel where it doesn't */}
        <LinearGradient id="gpLit" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#FFFFFF" />
          <Stop offset="1" stopColor="#E3E7ED" />
        </LinearGradient>
        <LinearGradient id="gpMid" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#C3C9D2" />
          <Stop offset="1" stopColor="#8D95A1" />
        </LinearGradient>
        <LinearGradient id="gpShade" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#4B525D" />
          <Stop offset="1" stopColor="#1E2228" />
        </LinearGradient>
        {/* An opal face: soft pearly colours that shift from lilac to ice blue, mint and peach */}
        <LinearGradient id="gpFace" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#FBF7FF" />
          <Stop offset="0.25" stopColor="#E4D9FF" />
          <Stop offset="0.45" stopColor="#D3ECFF" />
          <Stop offset="0.62" stopColor="#DDFBEF" />
          <Stop offset="0.8" stopColor="#FFEBD9" />
          <Stop offset="1" stopColor="#F2D8F2" />
        </LinearGradient>
        <LinearGradient id="gpDepth" x1="1" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#B9C2D6" />
          <Stop offset="0.5" stopColor="#FFFFFF" stopOpacity={0} />
          <Stop offset="1" stopColor="#9AA6BC" />
        </LinearGradient>
        <LinearGradient id="gpSheen" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0.32" stopColor="#FFFFFF" stopOpacity={0} />
          <Stop offset="0.44" stopColor="#FFFFFF" stopOpacity={0.85} />
          <Stop offset="0.56" stopColor="#FFFFFF" stopOpacity={0} />
        </LinearGradient>
        <RadialGradient id="gpGlint" cx="0.5" cy="0.5" r="0.5">
          <Stop offset="0" stopColor="#FFFFFF" stopOpacity={1} />
          <Stop offset="0.4" stopColor="#FFFFFF" stopOpacity={0.6} />
          <Stop offset="1" stopColor="#FFFFFF" stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Path d={outer} fill="#000000" opacity={0.25} transform={`translate(0 ${box * 0.05})`} />
      {facets.map((f, i) => (
        <Path key={i} d={f.d} fill={f.fill} />
      ))}
      <Path d={face} fill="url(#gpFace)" />
      <Path d={face} fill="url(#gpDepth)" opacity={0.55} />
      <Path d={face} fill="url(#gpSheen)" />
      {/* A fine bright line where the stone meets its platinum setting */}
      <Path d={face} fill="none" stroke="#FFFFFF" strokeOpacity={0.7} strokeWidth={Math.max(0.4, box * 0.008)} />
      <Circle cx={glint.glow.cx} cy={glint.glow.cy} r={glint.glow.r} fill="url(#gpGlint)" />
      {glint.flares.map((d, i) => (
        <Path key={`g${i}`} d={d} fill="#FFFFFF" />
      ))}
    </Svg>
  );
}

/**
 * A thick hologram ring around a Nooks Plus member's photo. It's a real foil texture (an image, not
 * flat colours): a silver base with soft iridescent colour shifts, a rounded metal edge, sharp glare
 * where the light hits, and fine diffraction lines, so it looks like real holographic foil.
 * The ring's inner edge sits on the edge of the photo (the image's hole is 80% of its width).
 */
export function HoloRing({ size }: { size: number }) {
  const w = size / 0.8;
  const pad = (w - size) / 2;
  return (
    <Image
      accessible={false}
      source={HOLO_RING}
      style={{ position: 'absolute', left: -pad, top: -pad, width: w, height: w }}
      resizeMode="contain"
    />
  );
}

// eslint-disable-next-line @typescript-eslint/no-require-imports
const HOLO_RING = require('../../assets/plus/holo-ring.png');
