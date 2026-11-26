"""Six big backgrounds for the store screenshots (iPhone 6.9": 1320 x 2868), mixing the Nooks+
hologram with the owl's bookshelves:
  bg-1-holo.png         pastel hologram, full
  bg-2-chrome.png       deep liquid chrome hologram, full
  bg-3-shelves.png      the owl's library: a wall of bookshelves, dimmed in the middle
  bg-4-holo-shelves.png bookshelves with a hologram sheen across the books
  bg-5-night-shelves.png night sky with a hologram glow, bookshelves along the bottom
  bg-6-holo-to-shelves.png hologram at the top melting into bookshelves at the bottom
Book colours, wood and wall match BookShelfCover.tsx.
Usage: python scripts/make-store-backgrounds.py [out-dir]"""
import pathlib
import random
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy.ndimage import gaussian_filter, map_coordinates

W, H = 1320, 2868
OUT = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path(__file__).resolve().parent.parent / 'store-backgrounds'
OUT.mkdir(parents=True, exist_ok=True)

# Work at half size for the noise fields (smooth anyway), then scale up.
w2, h2 = W // 2, H // 2
y, x = np.mgrid[0:h2, 0:w2].astype(np.float32)
px = (x / w2 - 0.5) * (w2 / h2) * 1.6
py = (y / h2 - 0.5) * 1.6


def make_fbm(seed):
    rng = np.random.default_rng(seed)
    grids = {}

    def fbm(ax, ay, base, octaves=3, res0=2.4, gain=0.45):
        v, amp, tot = 0.0, 1.0, 0.0
        for o in range(octaves):
            key = (base, o)
            if key not in grids:
                grids[key] = rng.standard_normal((int(res0 * 2 ** o) + 3,) * 2).astype(np.float32)
            g = grids[key]
            res = g.shape[0]
            v = v + amp * map_coordinates(g, [(ay + 1.6) / 3.2 * (res - 1), (ax + 1.6) / 3.2 * (res - 1)], order=3, mode='reflect')
            tot += amp
            amp *= gain
        return v / tot
    return fbm


def palette(stops, ph):
    cols = np.array([s[0] for s in stops] + [stops[0][0]], np.float32) / 255
    pos = np.concatenate([[0], np.cumsum([s[1] for s in stops])])
    pos = pos / pos[-1]
    h = np.mod(ph, 1.0)
    idx = np.clip(np.searchsorted(pos, h, side='right') - 1, 0, len(stops) - 1)
    f = ((h - pos[idx]) / (pos[idx + 1] - pos[idx]))[..., None]
    f = f * f * (3 - 2 * f)
    return cols[idx] * (1 - f) + cols[idx + 1] * f


def up(a):
    """Half-size float image (h2, w2, 3) -> full size."""
    im = Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8))
    return np.asarray(im.resize((W, H), Image.BICUBIC), np.float32) / 255


def to_img(a):
    return Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8))


def save(a, name):
    to_img(a).save(OUT / name, optimize=True)
    print('saved', OUT / name)


PASTEL = [((160, 236, 236), .17), ((165, 205, 246), .18), ((163, 172, 240), .15), ((186, 162, 240), .11),
          ((212, 172, 240), .07), ((238, 182, 226), .05), ((242, 206, 202), .04), ((234, 238, 200), .04),
          ((196, 236, 200), .12), ((166, 236, 218), .07)]
CHROME = [((62, 110, 238), 1), ((96, 88, 226), 1), ((170, 110, 236), 1), ((246, 150, 214), 1),
          ((255, 214, 178), 1), ((255, 240, 170), 1), ((150, 236, 255), 1), ((80, 160, 250), 1)]


def pastel_holo(seed):
    fbm = make_fbm(seed)
    qx, qy = fbm(px, py, 1), fbm(px, py, 2)
    F = fbm(px + 1.1 * qx, py + 1.1 * qy, 3)
    F = (F - F.mean()) / F.std()
    col = palette(PASTEL, 0.34 * F + 0.08 * fbm(px, py, 4) + 0.10 * px + 0.06 * py)
    return up(np.stack([gaussian_filter(col[..., k], 5) for k in range(3)], axis=2))


def chrome_holo(seed):
    fbm = make_fbm(seed)
    qx, qy = fbm(px, py, 1, res0=2.0), fbm(px, py, 2, res0=2.0)
    F = fbm(px + qx, py + qy, 5, res0=2.0)
    F = (F - F.mean()) / F.std()
    col = palette(CHROME, 0.42 * F + 0.15 * fbm(px, py, 6, res0=2.0))
    gy_, gx_ = np.gradient(gaussian_filter(F, 3))
    nx, ny = -gx_ * 55, -gy_ * 55
    nn = np.sqrt(nx ** 2 + ny ** 2 + 1)
    nx, ny, nz = nx / nn, ny / nn, 1 / nn
    L = np.array([-0.4, -0.7, 0.6]); L /= np.linalg.norm(L)
    lam = np.clip(nx * L[0] + ny * L[1] + nz * L[2], 0, 1)
    Hh = L + np.array([0, 0, 1]); Hh /= np.linalg.norm(Hh)
    spec = np.clip(nx * Hh[0] + ny * Hh[1] + nz * Hh[2], 0, 1)
    col = col * (0.72 + 0.45 * lam[..., None])
    col = col + (np.clip(1 - nz, 0, 1) ** 1.5)[..., None] * np.array([0.25, 0.75, 0.95]) * 0.5
    col = col + (spec ** 80)[..., None] * 0.55
    return up(col)


# --- Bookshelves (same colours as BookShelfCover.tsx) ---------------------------------------
BOOKS = ['#C2410C', '#2F6FB0', '#3E8E5B', '#B83A5B', '#E0A43A', '#6B4FA0', '#2E7F86', '#D9653B', '#45506B', '#8C5A3C']
WALL_TOP, WALL_BOT = (0x4A, 0x32, 0x22), (0x2E, 0x1F, 0x15)
PLANK, PLANK_EDGE = (0x8F, 0x5A, 0x2F), (0xB6, 0x7A, 0x45)


def hexrgb(h):
    return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))


def shelves(seed, s=6.0, top=0, bottom=H):
    """A wall of bookshelves from y=top to y=bottom, drawn at scale s (BookShelfCover units x s).
    Returns (rgb float image, mask of where books are)."""
    rnd = random.Random(seed)
    img = Image.new('RGB', (W, H))
    d = ImageDraw.Draw(img)
    for yy in range(top, bottom):
        t = (yy - top) / max(1, bottom - top)
        d.line((0, yy, W, yy), fill=tuple(int(WALL_TOP[i] + (WALL_BOT[i] - WALL_TOP[i]) * t) for i in range(3)))
    books = Image.new('L', (W, H), 0)
    db = ImageDraw.Draw(books)
    gap, plank_h = 50 * s, 5 * s
    base = top + gap - plank_h
    while base - gap < bottom:
        xx = 4 * s + rnd.random() * 10 * s
        while xx < W - 6 * s:
            roll = rnd.random()
            if roll < 0.05:
                xx += (14 + rnd.random() * 18) * s
                continue
            if roll < 0.1:  # a little stack lying flat
                for i in range(2 + int(rnd.random() * 3)):
                    bw = (24 + rnd.random() * 6) * s
                    x0, y1 = xx + rnd.random() * 3 * s, base - i * 6 * s
                    box = (x0, y1 - 5.4 * s, x0 + bw, y1 - 0.4 * s)
                    d.rectangle(box, fill=hexrgb(rnd.choice(BOOKS)))
                    db.rectangle(box, fill=255)
                xx += 34 * s
                continue
            bw = (7 + int(rnd.random() * 6)) * s
            bh = (28 + int(rnd.random() * 13)) * s
            c = hexrgb(rnd.choice(BOOKS))
            box = (xx, base - bh, xx + bw - 1, base)
            d.rectangle(box, fill=c)
            db.rectangle(box, fill=255)
            # shade on the right edge, light bands near top and bottom
            d.rectangle((xx + bw * 0.78, base - bh, xx + bw - 1, base), fill=tuple(int(v * 0.85) for v in c))
            if rnd.random() < 0.7:
                band = tuple(int(v + (255 - v) * 0.3) for v in c)
                for by in (base - bh + 5 * s, base - 9 * s):
                    d.rectangle((xx, by, xx + bw * 0.78, by + 1.6 * s), fill=band)
            xx += bw + 1 * s + (3 * s if rnd.random() < 0.12 else 0)
        d.rectangle((0, base, W, base + plank_h), fill=PLANK)
        d.rectangle((0, base, W, base + 1.2 * s), fill=PLANK_EDGE)
        base += gap
    # soft shadow under each plank onto the wall
    arr = np.asarray(img, np.float32) / 255
    return arr, np.asarray(books, np.float32) / 255


def vgrad(c0, c1, y0=0.0, y1=1.0):
    t = np.clip((np.arange(H, dtype=np.float32) / (H - 1) - y0) / (y1 - y0), 0, 1)[:, None, None]
    return np.array(c0, np.float32) / 255 * (1 - t) + np.array(c1, np.float32) / 255 * t * np.ones((1, W, 3), np.float32)


def stars(seed, n, max_y):
    rng = np.random.default_rng(seed)
    s = np.zeros((H, W), np.float32)
    xs, ys = rng.integers(0, W, n), rng.integers(0, int(H * max_y), n)
    s[ys, xs] = rng.uniform(0.4, 1.0, n)
    return np.clip(gaussian_filter(s, 2.0) * 30 + gaussian_filter(s, 8) * 60, 0, 1)[..., None]


def centre_dim(a, amount=0.35):
    """Darken the middle a little, so the framed phone and white captions stand out."""
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    r = np.sqrt(((xx / W - 0.5) / 0.55) ** 2 + ((yy / H - 0.52) / 0.45) ** 2)
    return a * (1 - amount * np.clip(1 - r, 0, 1) ** 1.5)[..., None]


def screen(a, b):
    return 1 - (1 - a) * (1 - b)


def blur(a, r):
    return np.stack([gaussian_filter(a[..., k], r) for k in range(3)], axis=2)


def ramp(y0, y1):
    t = np.clip((np.arange(H, dtype=np.float32) / (H - 1) - y0) / (y1 - y0), 0, 1)
    return (t * t * (3 - 2 * t))[:, None, None]


# 1. Pastel hologram, full.
save(pastel_holo(4), 'bg-1-holo.png')

# 2. Deep liquid chrome, a little darker so white captions read on it.
save(chrome_holo(21) * 0.82, 'bg-2-chrome.png')

# 3. The owl's library: a full wall of shelves, softly out of focus and dimmed in the middle.
sh, _ = shelves(7)
save(centre_dim(blur(sh, 2.2) * 0.9, 0.45), 'bg-3-shelves.png')

# 4. Bookshelves with a hologram sheen running across the books (not the wood).
sh, bk = shelves(12)
holo = pastel_holo(33)
sheen = 0.55 * ramp(0.0, 1.0) * 0 + 0.55
books_holo = sh * (1 - sheen) + screen(sh, holo) * sheen
col = sh * (1 - bk[..., None]) + books_holo * bk[..., None]
col = col + blur(holo, 40) * 0.10  # faint hologram light in the room
save(centre_dim(blur(col, 1.6), 0.4), 'bg-4-holo-shelves.png')

# 5. Night library: midnight sky with stars and a hologram glow at the top, shelves along the bottom.
sky = vgrad((8, 10, 30), (30, 22, 64), 0.0, 0.7)
glow = chrome_holo(9)
glow_mask = np.exp(-(((np.mgrid[0:H, 0:W][1] / W - 0.5) / 0.6) ** 2 + ((np.mgrid[0:H, 0:W][0] / H - 0.12) / 0.22) ** 2))[..., None]
col = screen(sky, blur(glow, 60) * glow_mask * 0.55) + stars(5, 650, 0.62) * 0.9
sh, _ = shelves(3, s=5.0, top=int(H * 0.70))
m = ramp(0.69, 0.75)
col = col * (1 - m) + blur(sh, 1.2) * 0.85 * m
save(col, 'bg-5-night-shelves.png')

# 6. Hologram at the top, melting down into the bookshelves.
holo = pastel_holo(57)
sh, bk = shelves(21, s=5.5, top=int(H * 0.40))
m = ramp(0.38, 0.62)
lower = sh * (1 - 0.35 * (1 - m)) + screen(sh, holo) * 0.25 * bk[..., None]
col = holo * (1 - m) + blur(lower, 1.4) * m
save(col, 'bg-6-holo-to-shelves.png')
