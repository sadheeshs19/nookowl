import { View } from 'react-native';
import { T } from './ui';
import { activeLabel, openSinceLabel } from '../lib/format';
import type { Profile } from '../lib/types';
import { useTheme } from '../theme/ThemeProvider';

/**
 * A green dot and "Online", or a grey dot and "Active 12 min ago", plus when they opened up
 * for calls: "Online · Open to calls since 9:30 AM". Renders nothing if neither is known.
 */
export function PresenceLine({ person, center }: { person: Pick<Profile, 'last_seen_at' | 'open_since' | 'open_to_calls'>; center?: boolean }) {
  const { colors } = useTheme();
  const active = activeLabel(person.last_seen_at);
  const open = person.open_to_calls ? openSinceLabel(person.open_since) : null;
  if (!active && !open) return null;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: center ? 'center' : 'flex-start' }}>
      {active ? (
        <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: active.online ? colors.online : colors.muted }} accessibilityElementsHidden />
      ) : null}
      <T variant="small" style={{ color: active?.online ? colors.online : colors.muted }}>
        {[active?.text, open].filter(Boolean).join(' · ')}
      </T>
    </View>
  );
}
