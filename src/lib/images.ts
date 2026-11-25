import { supabase } from './supabase';

export type ProfileImageKind = 'avatar' | 'cover';

const BUCKET = 'profile-images';

/** Public web address of a profile picture or cover image. */
export function profileImageUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  return supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
}

const SHAPE: Record<ProfileImageKind, { aspect: [number, number]; width: number }> = {
  avatar: { aspect: [1, 1], width: 512 },
  cover: { aspect: [16, 9], width: 1280 },
};

/**
 * Lets the person pick a photo, crops it to the right shape, shrinks it and
 * uploads it to their own folder. Returns the stored path, or null if they cancelled.
 */
export async function pickAndUploadProfileImage(userId: string, kind: ProfileImageKind): Promise<string | null> {
  const shape = SHAPE[kind];
  // Loaded only when needed, so an older app build without these native parts
  // still opens; it just can't change photos until it's updated.
  let ImagePicker: typeof import('expo-image-picker');
  let Manip: typeof import('expo-image-manipulator');
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    ImagePicker = require('expo-image-picker');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    Manip = require('expo-image-manipulator');
  } catch {
    throw new Error('Update Nooks Owl to the latest version to change photos.');
  }
  const { ImageManipulator, SaveFormat } = Manip;
  const picked = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: true,
    aspect: shape.aspect,
    quality: 1,
  });
  if (picked.canceled || !picked.assets[0]) return null;
  const asset = picked.assets[0];

  // Shrink big photos so uploads are quick and cheap to show.
  const ctx = ImageManipulator.manipulate(asset.uri);
  if ((asset.width ?? 0) > shape.width) ctx.resize({ width: shape.width });
  const rendered = await ctx.renderAsync();
  const saved = await rendered.saveAsync({ compress: 0.8, format: SaveFormat.JPEG });

  const bytes = await (await fetch(saved.uri)).arrayBuffer();
  const path = `${userId}/${kind}-${Date.now()}.jpg`;
  const { error } = await supabase.storage.from(BUCKET).upload(path, bytes, { contentType: 'image/jpeg' });
  if (error) throw new Error(error.message);
  return path;
}

/**
 * Picks a photo for a chat (no cropping) and shrinks it to at most 1280 px wide.
 * Returns the local file and its size, or null if they cancelled.
 */
export async function pickChatPhoto(): Promise<{ uri: string; width: number; height: number } | null> {
  let ImagePicker: typeof import('expo-image-picker');
  let Manip: typeof import('expo-image-manipulator');
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    ImagePicker = require('expo-image-picker');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    Manip = require('expo-image-manipulator');
  } catch {
    throw new Error('Update Nooks Owl to the latest version to send photos.');
  }
  const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
  if (picked.canceled || !picked.assets[0]) return null;
  const asset = picked.assets[0];
  const ctx = Manip.ImageManipulator.manipulate(asset.uri);
  if ((asset.width ?? 0) > 1280) ctx.resize({ width: 1280 });
  const rendered = await ctx.renderAsync();
  const saved = await rendered.saveAsync({ compress: 0.8, format: Manip.SaveFormat.JPEG });
  return { uri: saved.uri, width: saved.width, height: saved.height };
}

/** Removes an old image file. Best effort: a leftover file is harmless. */
export async function deleteProfileImage(path: string | null | undefined) {
  if (!path || coverPreset(path)) return;
  await supabase.storage.from(BUCKET).remove([path]).then(
    () => {},
    () => {},
  );
}

/** The Nooks+ covers: only members can pick them (the server checks too). */
export type PlusCover = 'plus-monogram' | 'plus-monogram-lavender' | 'plus-holo' | 'plus-chrome' | 'plus-aurora' | 'plus-foil';
export const PLUS_COVERS: PlusCover[] = ['plus-monogram', 'plus-monogram-lavender', 'plus-holo', 'plus-chrome', 'plus-aurora', 'plus-foil'];

/**
 * The covers people can pick (there's no uploading your own): the bookshelf (the default), the night sky
 * and plain black for everyone, and the Nooks+ covers for members.
 */
export type CoverPreset = 'shelf' | 'night' | 'black' | PlusCover;

export function isPlusCover(preset: CoverPreset | null | undefined): preset is PlusCover {
  return !!preset && (PLUS_COVERS as string[]).includes(preset);
}

/**
 * Covers are saved as a path in the person's own folder (the database only accepts paths there),
 * e.g. "<id>/preset-night". No file exists at that path; the app draws or bundles the picture.
 */
export function presetCoverPath(userId: string, preset: CoverPreset) {
  return `${userId}/preset-${preset}`;
}

/** Which built-in cover a saved path means, or null for no cover (or an old uploaded photo). */
export function coverPreset(path: string | null | undefined): CoverPreset | null {
  const m = path?.match(/\/preset-(shelf|night|black|plus-monogram|plus-monogram-lavender|plus-holo|plus-chrome|plus-aurora|plus-foil)$/);
  return m ? (m[1] as CoverPreset) : null;
}
