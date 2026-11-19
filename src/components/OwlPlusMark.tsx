import { View } from 'react-native';
import { Icon } from './icons';

/** The Nooks Plus badge: a white owl-plus on Nooks orange, in a soft rounded square (same in every theme). */
export function OwlPlusMark({ size = 28, color = '#C2410C', iconColor = '#FFFFFF' }: { size?: number; color?: string; iconColor?: string }) {
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no"
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.3,
        backgroundColor: color,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Icon name="owlPlus" size={size * 0.72} color={iconColor} strokeWidth={size < 24 ? 2.2 : 2} />
    </View>
  );
}
