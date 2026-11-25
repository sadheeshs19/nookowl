import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Modal, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { chatPhotoUrl } from '../lib/api';
import { useTheme } from '../theme/ThemeProvider';
import { Icon } from './icons';
import { T } from './ui';

const MAX_W = 230;
const MAX_H = 300;

/** A photo in a chat bubble. Tap to see it full screen. */
export function ChatPhoto({ path, width, height }: { path: string; width?: number | null; height?: number | null }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let alive = true;
    chatPhotoUrl(path)
      .then((u) => alive && setUrl(u))
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [path]);

  // Keep the photo's shape, within a sensible bubble size.
  const ratio = width && height ? width / height : 4 / 3;
  let w = MAX_W;
  let h = w / ratio;
  if (h > MAX_H) {
    h = MAX_H;
    w = h * ratio;
  }

  return (
    <>
      <Pressable
        accessibilityRole="imagebutton"
        accessibilityLabel="Photo. Tap to open"
        disabled={!url}
        onPress={() => setOpen(true)}
        style={{ width: w, height: h, borderRadius: 14, overflow: 'hidden', backgroundColor: colors.fill, alignItems: 'center', justifyContent: 'center' }}
      >
        {url ? (
          <Image source={{ uri: url }} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
        ) : failed ? (
          <T variant="small" muted>Photo unavailable</T>
        ) : (
          <ActivityIndicator color={colors.muted} />
        )}
      </Pressable>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable accessibilityLabel="Close photo" onPress={() => setOpen(false)} style={{ flex: 1, backgroundColor: '#000000' }}>
          {url ? <Image source={{ uri: url }} style={{ flex: 1 }} resizeMode="contain" /> : null}
          <View style={{ position: 'absolute', top: insets.top + 8, right: 12, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="close" color="#FFFFFF" />
          </View>
        </Pressable>
      </Modal>
    </>
  );
}
