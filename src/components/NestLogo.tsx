import { Text, View } from 'react-native';
import Svg, { Circle, Ellipse, Path } from 'react-native-svg';
import { fonts } from '../theme/colors';
import { OWL } from '../theme/owl';
import { useTheme } from '../theme/ThemeProvider';

/** The Nooks owl (the app icon's owl) peeking out of a little woven nest, with an egg on each side. */
export function NestIcon({ size = 36 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 48 48" accessibilityElementsHidden importantForAccessibility="no">
      <Ellipse cx={10.5} cy={21.5} rx={4} ry={5} fill="#9BD3E8" />
      <Ellipse cx={9.4} cy={19.6} rx={1.1} ry={0.8} fill="#FFFFFF" opacity={0.85} />
      <Circle cx={11.6} cy={23} r={0.6} fill="#5FA8C4" />
      <Ellipse cx={37.5} cy={21.5} rx={4} ry={5} fill="#B7E2F0" />
      <Ellipse cx={36.4} cy={19.6} rx={1.1} ry={0.8} fill="#FFFFFF" opacity={0.85} />
      <Circle cx={38.6} cy={23.2} r={0.6} fill="#5FA8C4" />
      <Path d="M15.2 10l1.4-6.2 4.6 4.9zM32.8 10l-1.4-6.2-4.6 4.9z" fill={OWL.ear} stroke={OWL.outline} strokeWidth={0.9} strokeLinejoin="round" />
      <Ellipse cx={24} cy={17.5} rx={11} ry={11} fill={OWL.body} stroke={OWL.outline} strokeWidth={0.9} />
      <Ellipse cx={24} cy={21.5} rx={7} ry={6} fill={OWL.belly} />
      {/* thick round glasses */}
      <Circle cx={19.6} cy={15} r={4} fill={OWL.eyeWhite} stroke={OWL.ink} strokeWidth={1.7} />
      <Circle cx={28.4} cy={15} r={4} fill={OWL.eyeWhite} stroke={OWL.ink} strokeWidth={1.7} />
      <Circle cx={19.9} cy={15.4} r={1.7} fill={OWL.ink} />
      <Circle cx={28.1} cy={15.4} r={1.7} fill={OWL.ink} />
      <Path d="M22.5 18.8h3L24 21.2z" fill={OWL.beak} />
      <Path d="M4.5 24.5c0 8.5 8.8 14.5 19.5 14.5s19.5-6 19.5-14.5c-5 2.4-12 3.4-19.5 3.4S9.5 26.9 4.5 24.5z" fill={OWL.nest} />
      <Path d="M3 24.2c6 3 13 4 21 4s15-1 21-4" fill="none" stroke={OWL.nestLight} strokeWidth={3.4} strokeLinecap="round" />
      <Path d="M2.5 22.5l5 3.2M45.5 22.5l-5 3.2M6 21.5l3.5 4.2M42 21.5l-3.5 4.2" stroke={OWL.nestLight} strokeWidth={1.6} strokeLinecap="round" />
      <Path d="M7 31c5 2.6 11 3.6 17 3.6S36 33.6 41 31" fill="none" stroke={OWL.nestDark} strokeWidth={1.7} strokeLinecap="round" />
      <Path d="M11 36c4 1.6 8.5 2 13 2s9-.4 13-2" fill="none" stroke={OWL.nestDark} strokeWidth={1.5} strokeLinecap="round" />
      <Path d="M9 27.5l6.5 5.5M18 28.5l5 5.5M30 28.5l-5 5.5M39 27.5l-6.5 5.5M14 34l4 3M34 34l-4 3" stroke={OWL.nestDark} strokeWidth={1.3} strokeLinecap="round" />
    </Svg>
  );
}

/**
 * The home-screen logo mark: a warm brown owl in an orange nest. It stays darker than the
 * cream owl used elsewhere so it shows up on the white top bar.
 */
function HomeNestIcon({ size = 36 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 48 48" accessibilityElementsHidden importantForAccessibility="no">
      <Ellipse cx={10.5} cy={21.5} rx={4} ry={5} fill="#9BD3E8" />
      <Ellipse cx={9.4} cy={19.6} rx={1.1} ry={0.8} fill="#FFFFFF" opacity={0.85} />
      <Circle cx={11.6} cy={23} r={0.6} fill="#5FA8C4" />
      <Ellipse cx={37.5} cy={21.5} rx={4} ry={5} fill="#B7E2F0" />
      <Ellipse cx={36.4} cy={19.6} rx={1.1} ry={0.8} fill="#FFFFFF" opacity={0.85} />
      <Circle cx={38.6} cy={23.2} r={0.6} fill="#5FA8C4" />
      <Path d="M15.5 9.5l1.6-5.5 4 4.6zM32.5 9.5l-1.6-5.5-4 4.6z" fill="#7C2D12" />
      <Ellipse cx={24} cy={17.5} rx={11} ry={11} fill="#9A3412" />
      <Ellipse cx={24} cy={21} rx={7} ry={6} fill="#FDEBE2" />
      <Circle cx={19.6} cy={15} r={4.3} fill="#FFF7ED" />
      <Circle cx={28.4} cy={15} r={4.3} fill="#FFF7ED" />
      <Circle cx={19.9} cy={15.3} r={2.3} fill="#1F1308" />
      <Circle cx={28.1} cy={15.3} r={2.3} fill="#1F1308" />
      <Circle cx={20.6} cy={14.5} r={0.8} fill="#FFFFFF" />
      <Circle cx={28.8} cy={14.5} r={0.8} fill="#FFFFFF" />
      <Path d="M22.4 18.5h3.2L24 21.3z" fill="#F59E0B" />
      <Path d="M4.5 24.5c0 8.5 8.8 14.5 19.5 14.5s19.5-6 19.5-14.5c-5 2.4-12 3.4-19.5 3.4S9.5 26.9 4.5 24.5z" fill="#C2410C" />
      <Path d="M3 24.2c6 3 13 4 21 4s15-1 21-4" fill="none" stroke="#9A3412" strokeWidth={3.4} strokeLinecap="round" />
      <Path d="M2.5 22.5l5 3.2M45.5 22.5l-5 3.2M6 21.5l3.5 4.2M42 21.5l-3.5 4.2" stroke="#9A3412" strokeWidth={1.6} strokeLinecap="round" />
      <Path d="M7 31c5 2.6 11 3.6 17 3.6S36 33.6 41 31" fill="none" stroke="#F4A27A" strokeWidth={1.7} strokeLinecap="round" />
      <Path d="M11 36c4 1.6 8.5 2 13 2s9-.4 13-2" fill="none" stroke="#F4A27A" strokeWidth={1.5} strokeLinecap="round" />
      <Path d="M9 27.5l6.5 5.5M18 28.5l5 5.5M30 28.5l-5 5.5M39 27.5l-6.5 5.5M14 34l4 3M34 34l-4 3" stroke="#7C2D12" strokeWidth={1.3} strokeLinecap="round" />
    </Svg>
  );
}

/** "Nooks" with the nest, for the top of the home screen. */
export function NestLogo({ size = 34, color }: { size?: number; color?: string }) {
  const { colors } = useTheme();
  return (
    <View accessible accessibilityRole="header" accessibilityLabel="Nooks" style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <HomeNestIcon size={size} />
      <Text style={{ fontFamily: fonts.display, fontSize: size * 0.8, letterSpacing: -0.5, color: color ?? colors.text }}>Nooks</Text>
    </View>
  );
}
