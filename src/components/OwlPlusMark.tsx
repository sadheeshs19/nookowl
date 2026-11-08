import { View } from 'react-native';
import { Icon } from './icons';

/** The Owl Plus badge: a white owl-plus on the clay accent, in a soft rounded square. */
export function OwlPlusMark({ size = 28, color = '#C2410C' }: { size?: number; color?: string }) {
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
      <Icon name="owlPlus" size={size * 0.72} color="#FFFFFF" strokeWidth={size < 24 ? 2.2 : 2} />
    </View>
  );
}
