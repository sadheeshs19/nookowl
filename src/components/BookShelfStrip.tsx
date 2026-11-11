import Svg, { G, Rect } from 'react-native-svg';

// The same book colours as the owl's library (LibraryBanner).
const COLS = ['#C2410C', '#2F6FB0', '#3E8E5B', '#B83A5B', '#E0A43A', '#6B4FA0', '#2E7F86', '#D9653B', '#45506B', '#8C5A3C'];

const W = 420;
/** Height of the strip: books plus the wooden plank they stand on. */
export const SHELF_STRIP_H = 18;
const PLANK = 15; // y of the plank top
const PLANK_H = 3;

type Book = { x: number; y: number; w: number; h: number; c: string; flat?: boolean };

// Same books every time: a tiny seeded random.
function makeBooks() {
  let s = 23;
  const r = () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
  const books: Book[] = [];
  let x = 0;
  while (x < W) {
    // Now and then, a little stack of books lying flat.
    if (r() < 0.07 && x + 16 < W) {
      const n = 2 + Math.floor(r() * 2);
      for (let i = 0; i < n; i++) {
        const w = 13 + r() * 4;
        books.push({ x: x + r() * 2, y: PLANK - (i + 1) * 3.4, w, h: 3.4, c: COLS[Math.floor(r() * COLS.length)], flat: true });
      }
      x += 18;
      continue;
    }
    const w = 4 + Math.floor(r() * 4);
    const h = 9 + Math.floor(r() * 6);
    books.push({ x, y: PLANK - h, w, h, c: COLS[Math.floor(r() * COLS.length)] });
    x += w + (r() < 0.15 ? 2 : 0.6);
  }
  return books;
}
const BOOKS = makeBooks();

/**
 * One row of colourful book spines on a wooden plank, from the owl's library in the logo.
 * Sits along the bottom edge of the glass logo bar. Stretches to any width by
 * trimming the ends, so the books never squash.
 */
export function BookShelfStrip() {
  return (
    <Svg
      width="100%"
      height={SHELF_STRIP_H}
      viewBox={`0 0 ${W} ${SHELF_STRIP_H}`}
      preserveAspectRatio="xMinYMax slice"
      accessibilityElementsHidden
      importantForAccessibility="no"
    >
      {BOOKS.map((b, i) =>
        b.flat ? (
          <Rect key={i} x={b.x} y={b.y} width={b.w} height={b.h - 0.4} rx={0.8} fill={b.c} />
        ) : (
          <G key={i}>
            <Rect x={b.x} y={b.y} width={b.w} height={b.h} rx={0.8} fill={b.c} />
            <Rect x={b.x + 0.7} y={b.y + 2.5} width={b.w - 1.4} height={0.9} fill="#FFFFFF" opacity={0.4} />
          </G>
        ),
      )}
      <Rect x={0} y={PLANK} width={W} height={PLANK_H} fill="#8F5A2F" />
      <Rect x={0} y={PLANK} width={W} height={0.8} fill="#B67A45" />
    </Svg>
  );
}
