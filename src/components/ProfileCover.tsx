import { Image, View } from 'react-native';
import { coverPreset, isPlusCover, type PlusCover } from '../lib/images';
import { BookShelfCover } from './BookShelfCover';
import { NightCover } from './NightCover';

/** The Nooks+ cover pictures (made by scripts/make-plus-covers.py). */
export const PLUS_COVER_IMAGES: Record<PlusCover, number> = {
  'plus-monogram': require('../../assets/covers/plus-monogram.png'),
  'plus-monogram-lavender': require('../../assets/covers/plus-monogram-lavender.png'),
  'plus-holo': require('../../assets/covers/plus-holo.png'),
  'plus-chrome': require('../../assets/covers/plus-chrome.png'),
  'plus-aurora': require('../../assets/covers/plus-aurora.png'),
  'plus-foil': require('../../assets/covers/plus-foil.png'),
};

/**
 * A profile's cover, always one of ours: the bookshelf (the default), the night sky, plain black, or a
 * Nooks+ cover. A Nooks+ cover only shows while the person is a member (`plus`); otherwise, and for an
 * old uploaded photo, it's the bookshelf. Fills its parent.
 */
export function ProfileCover({ path, seed, plus }: { path: string | null | undefined; seed: string; plus?: boolean }) {
  const preset = coverPreset(path);
  if (preset === 'night') return <NightCover seed={seed} />;
  if (preset === 'black') return <View style={{ width: '100%', height: '100%', backgroundColor: '#000000' }} />;
  if (isPlusCover(preset) && plus) {
    return <Image source={PLUS_COVER_IMAGES[preset]} style={{ width: '100%', height: '100%' }} resizeMode="cover" />;
  }
  return <BookShelfCover />;
}
