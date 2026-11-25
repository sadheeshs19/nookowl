import { Modal, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { coverPreset, type CoverPreset } from '../lib/images';
import { fonts } from '../theme/colors';
import { useTheme } from '../theme/ThemeProvider';
import { BookShelfCover } from './BookShelfCover';
import { Icon } from './icons';
import { NightCover } from './NightCover';
import { T } from './ui';

/**
 * Bottom sheet for choosing a cover: upload your own photo, or pick the night sky or the bookshelf.
 * The two built-in pictures are shown as previews; the one in use has a yellow ring.
 */
export function CoverSheet({
  visible,
  current,
  seed,
  onClose,
  onUpload,
  onPreset,
}: {
  visible: boolean;
  /** The profile's cover_path now, to mark which option is in use. */
  current: string | null | undefined;
  seed: string;
  onClose: () => void;
  onUpload: () => void;
  onPreset: (preset: CoverPreset) => void;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const preset = coverPreset(current);
  const inUse: 'upload' | CoverPreset = !current ? 'shelf' : preset ?? 'upload';

  const tile = (key: 'upload' | CoverPreset, label: string, picture: React.ReactNode, onPress: () => void) => {
    const on = inUse === key;
    return (
      <Pressable
        key={key}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ selected: on }}
        onPress={onPress}
        style={({ pressed }) => ({ flex: 1, gap: 8, opacity: pressed ? 0.75 : 1 })}
      >
        <View style={{ borderRadius: 16, padding: 3, borderWidth: 2.5, borderColor: on ? colors.call : 'transparent' }}>
          <View style={{ height: 78, borderRadius: 12, overflow: 'hidden', backgroundColor: colors.fill }}>{picture}</View>
        </View>
        <Text style={{ textAlign: 'center', fontFamily: fonts.bodySemi, fontSize: 13, color: colors.text }}>{label}</Text>
      </Pressable>
    );
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable accessibilityLabel="Close" onPress={onClose} style={{ flex: 1, backgroundColor: colors.overlay }} />
      <View
        style={{
          backgroundColor: colors.card, borderTopLeftRadius: 26, borderTopRightRadius: 26,
          paddingHorizontal: 20, paddingTop: 10, paddingBottom: Math.max(insets.bottom, 16) + 8, gap: 16,
        }}
      >
        <View style={{ alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: colors.border2 }} />
        <T variant="heading">Cover image</T>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {tile(
            'upload',
            'Upload a photo',
            <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 4 }}>
              <Icon name="camera" size={24} color={colors.text} />
            </View>,
            () => {
              onClose();
              // Let the sheet slide away before the photo picker opens.
              setTimeout(onUpload, 350);
            },
          )}
          {tile('night', 'Night sky', <NightCover seed={seed} />, () => {
            onPreset('night');
            onClose();
          })}
          {tile('shelf', 'Bookshelf', <BookShelfCover />, () => {
            onPreset('shelf');
            onClose();
          })}
        </View>
      </View>
    </Modal>
  );
}
