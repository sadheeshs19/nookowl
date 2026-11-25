import { Image, Modal, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { coverPreset, isPlusCover, PLUS_COVERS, type CoverPreset, type PlusCover } from '../lib/images';
import { fonts } from '../theme/colors';
import { useTheme } from '../theme/ThemeProvider';
import { BookShelfCover } from './BookShelfCover';
import { Icon } from './icons';
import { NightCover } from './NightCover';
import { NooksPlusLabel } from './NooksPlus';
import { PLUS_COVER_IMAGES } from './ProfileCover';
import { T } from './ui';

const PLUS_NAMES: Record<PlusCover, string> = {
  'plus-monogram': 'Nooks+ midnight',
  'plus-monogram-lavender': 'Nooks+ lavender',
  'plus-holo': 'Hologram',
  'plus-chrome': 'Liquid chrome',
  'plus-aurora': 'Aurora',
  'plus-foil': 'Midnight foil',
};

/**
 * Bottom sheet for choosing a cover. Everyone: the bookshelf, the night sky or plain black. Below them,
 * the Nooks+ covers: members pick them like the others; for everyone else they show a lock and open the
 * Nooks Plus page. The cover in use has a yellow ring.
 */
export function CoverSheet({
  visible,
  current,
  seed,
  hasPlus,
  onClose,
  onPreset,
  onGetPlus,
}: {
  visible: boolean;
  /** The profile's cover_path now, to mark which option is in use. */
  current: string | null | undefined;
  seed: string;
  hasPlus: boolean;
  onClose: () => void;
  onPreset: (preset: CoverPreset) => void;
  /** Tapped a locked Nooks+ cover. */
  onGetPlus: () => void;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const preset = coverPreset(current);
  // What's showing: no cover, an old uploaded photo, or a Nooks+ cover without Plus all show the bookshelf.
  const inUse: CoverPreset = !preset || (isPlusCover(preset) && !hasPlus) ? 'shelf' : preset;

  const tile = (key: CoverPreset, label: string, picture: React.ReactNode, locked = false) => {
    const on = inUse === key;
    return (
      <Pressable
        key={key}
        accessibilityRole="button"
        accessibilityLabel={locked ? `${label}, for Nooks Plus members` : label}
        accessibilityState={{ selected: on }}
        onPress={() => {
          onClose();
          if (locked) setTimeout(onGetPlus, 300);
          else onPreset(key);
        }}
        style={({ pressed }) => ({ flex: 1, gap: 8, opacity: pressed ? 0.75 : 1 })}
      >
        <View style={{ borderRadius: 16, padding: 3, borderWidth: 2.5, borderColor: on ? colors.call : 'transparent' }}>
          <View style={{ height: 70, borderRadius: 12, overflow: 'hidden', backgroundColor: colors.fill }}>
            {picture}
            {locked ? (
              <View
                style={{
                  position: 'absolute', right: 6, top: 6, width: 24, height: 24, borderRadius: 12,
                  alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.55)',
                }}
              >
                <Icon name="lock" size={13} color="#FFFFFF" />
              </View>
            ) : null}
          </View>
        </View>
        <Text style={{ textAlign: 'center', fontFamily: fonts.bodySemi, fontSize: 13, color: colors.text }}>{label}</Text>
      </Pressable>
    );
  };

  const plusTile = (key: PlusCover) =>
    tile(
      key,
      PLUS_NAMES[key],
      <Image source={PLUS_COVER_IMAGES[key]} style={{ width: '100%', height: '100%' }} resizeMode="cover" />,
      !hasPlus,
    );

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
          {tile('shelf', 'Bookshelf', <BookShelfCover />)}
          {tile('night', 'Night sky', <NightCover seed={seed} />)}
          {tile('black', 'Plain black', <View style={{ flex: 1, backgroundColor: '#000000' }} />)}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 }}>
          <NooksPlusLabel size={16} />
          <T variant="small" muted>{hasPlus ? 'covers, just for members' : 'covers'}</T>
        </View>
        {/* Three to a row, like the covers above. */}
        <View style={{ flexDirection: 'row', gap: 10 }}>{PLUS_COVERS.slice(0, 3).map(plusTile)}</View>
        <View style={{ flexDirection: 'row', gap: 10 }}>{PLUS_COVERS.slice(3).map(plusTile)}</View>
      </View>
    </Modal>
  );
}
