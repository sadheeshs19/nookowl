import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

// The owl's library: the same book colours as the shelf strip and the logo.
// Soft Nest: the same books in softer, dustier colours, so the cover stays calm behind the photo.
const COLS = [
  '#C98A5A',
  '#6F8FBF',
  '#7FA88A',
  '#C7848F',
  '#E2B868',
  '#9787C2',
  '#6FA3A8',
  '#D9A07A',
  '#7C86A3',
  '#A9805F',
];

const W = 360;
const H = 150;
const SHELF_GAP = 50; // three shelves, at y = 50, 100, 150
const PLANK_H = 5;

type Book = {
  x: number;
  y: number;
  w: number;
  h: number;
  c: string;
  band: boolean;
  lean?: number;
};

function makeShelves(seed: number) {
  let s = seed % 233280 || 11;
  const r = () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
  const books: Book[] = [];
  for (let row = 0; row < 3; row++) {
    const base = (row + 1) * SHELF_GAP - PLANK_H; // top of this shelf's plank
    let x = 4 + r() * 10;
    while (x < W - 6) {
      // Now and then a gap, or a little stack lying flat.
      const roll = r();
      if (roll < 0.05) {
        x += 14 + r() * 18;
        continue;
      }
      if (roll < 0.1 && x + 30 < W) {
        const n = 2 + Math.floor(r() * 3);
        for (let i = 0; i < n; i++) {
          const w = 24 + r() * 6;
          books.push({
            x: x + r() * 3,
            y: base - (i + 1) * 6,
            w,
            h: 5.4,
            c: COLS[Math.floor(r() * COLS.length)],
            band: false,
          });
        }
        x += 34;
        continue;
      }
      const w = 7 + Math.floor(r() * 6);
      const h = 28 + Math.floor(r() * 13);
      const lean = r() < 0.06 ? 8 + r() * 6 : 0;
      books.push({
        x,
        y: base - h,
        w,
        h,
        c: COLS[Math.floor(r() * COLS.length)],
        band: r() < 0.7,
        lean,
      });
      x += w + (lean ? 6 : 1) + (r() < 0.12 ? 3 : 0);
    }
  }
  return books;
}

// A rounded-ish rectangle as path data, optionally rotated about its bottom-left corner (a leaning book).
function rectPath(x: number, y: number, w: number, h: number, lean = 0) {
  if (!lean) return `M${x} ${y}h${w}v${h}h${-w}z`;
  const a = (lean * Math.PI) / 180;
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  const ox = x;
  const oy = y + h;
  const pt = (px: number, py: number) => {
    const dx = px - ox;
    const dy = py - oy;
    return `${(ox + dx * cos - dy * sin).toFixed(1)} ${(oy + dx * sin + dy * cos).toFixed(1)}`;
  };
  return `M${pt(x, y)}L${pt(x + w, y)}L${pt(x + w, y + h)}L${pt(x, y + h)}z`;
}

/**
 * Everything merged into a handful of paths (one per book colour, one for the spine bands,
 * one for the shadows), so the phone draws ~15 shapes instead of hundreds. Keeps swiping smooth.
 */
function buildPaths(books: Book[]) {
  const byColour: Record<string, string> = {};
  let bands = '';
  let shade = '';
  for (const b of books) {
    byColour[b.c] = (byColour[b.c] ?? '') + rectPath(b.x, b.y, b.w, b.h, b.lean);
    if (b.band) {
      bands += rectPath(b.x + 1.2, b.y + 5, b.w - 2.4, 1.6, b.lean);
      bands += rectPath(b.x + 1.2, b.y + b.h - 8, b.w - 2.4, 1.6, b.lean);
    }
    shade += rectPath(b.x + b.w - 2, b.y, 2, b.h, b.lean);
  }
  return { byColour, bands, shade };
}

/**
 * The default cover photo: a warm wooden bookcase, three shelves of colourful books,
 * from the owl's library. The same picture for everyone.
 */
// `seed` is kept so callers don't change; every cover now uses the same shelf.
export const BookShelfCover = memo(function BookShelfCover(_props: { seed?: string }) {
  // One shelf for everyone (the one in the preview), so every default cover is the same picture.
  const paths = SHARED;
  return (
    <View
      style={StyleSheet.absoluteFill}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no"
      // Drawn once and reused as a picture while the card moves.
      shouldRasterizeIOS
      renderToHardwareTextureAndroid
    >
      <Svg width="100%" height="100%" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice">
        <Defs>
          <LinearGradient id="shelfWall" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#4A3222" />
            <Stop offset="1" stopColor="#2E1F15" />
          </LinearGradient>
        </Defs>
        <Rect x={0} y={0} width={W} height={H} fill="url(#shelfWall)" />
        {Object.entries(paths.byColour).map(([c, d]) => (
          <Path key={c} d={d} fill={c} />
        ))}
        <Path d={paths.bands} fill="#FFFFFF" opacity={0.3} />
        <Path d={paths.shade} fill="#000000" opacity={0.15} />
        <Path d={PLANKS} fill="#8F5A2F" />
        <Path d={PLANK_EDGES} fill="#B67A45" />
      </Svg>
    </View>
  );
});

const SHARED = buildPaths(makeShelves(123456789));

const PLANKS = [1, 2, 3].map((row) => rectPath(0, row * SHELF_GAP - PLANK_H, W, PLANK_H)).join('');
const PLANK_EDGES = [1, 2, 3].map((row) => rectPath(0, row * SHELF_GAP - PLANK_H, W, 1.2)).join('');
