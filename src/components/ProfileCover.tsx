import { Image } from 'react-native';
import { coverPreset, profileImageUrl } from '../lib/images';
import { BookShelfCover } from './BookShelfCover';
import { NightCover } from './NightCover';

/**
 * A profile's cover: their uploaded photo, or one of the built-in pictures
 * (the night sky, or the bookshelf, which is also the default when there's no cover).
 * Fills its parent.
 */
export function ProfileCover({ path, seed }: { path: string | null | undefined; seed: string }) {
  const preset = coverPreset(path);
  if (preset === 'night') return <NightCover seed={seed} />;
  if (!path || preset === 'shelf') return <BookShelfCover />;
  return <Image source={{ uri: profileImageUrl(path)! }} style={{ width: '100%', height: '100%' }} resizeMode="cover" />;
}
