import { View } from 'react-native';
import { T } from './ui';
import { activeLabel } from '../lib/format';
import type { Profile } from '../lib/types';
import { useTheme } from '../theme/ThemeProvider';

/** A green dot and "Online", or a grey dot and "Active 12 min ago". Renders nothing if unknown. */
export function PresenceLine({ person, center }: { person: Pick<Profile, 'last_seen_at'>; center?: boolean }) {
  const { colors } = useTheme();
  const active = activeLabel(person.last_seen_at);
  if (!active) return null;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: center ? 'center' : 'flex-start' }}>
      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: active.online ? colors.online : colors.muted }} accessibilityElementsHidden />
      <T variant="small" style={{ color: active.online ? colors.online : colors.muted }}>{active.text}</T>
    </View>
  );
}
