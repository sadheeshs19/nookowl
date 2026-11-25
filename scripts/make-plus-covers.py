"""Nooks+ cover pictures (subscribers only): pastel hologram, liquid chrome, aurora night, midnight foil,
and the Nooks+ pattern (the logo repeated) in midnight and lavender.
Writes assets/covers/plus-holo.png, plus-chrome.png, plus-aurora.png, plus-foil.png, plus-monogram.png,
plus-monogram-lavender.png
(1200x450 each; shown with "cover" fit, so they crop to any cover shape).
Usage, from the repo root: python scripts/make-plus-covers.py [out-dir] [font.ttf] [holo-text-small.png]"""
import pathlib
import sys
import numpy as np
from PIL import Image
from scipy.ndimage import map_coordinates, gaussian_filter

W, H = 1200, 450
OUT = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path(__file__).resolve().parent.parent / 'assets/covers'
OUT.mkdir(parents=True, exist_ok=True)

y, x = np.mgrid[0:H, 0:W].astype(np.float32)
px = (x / W - 0.5) * 2 * (W / H) * 0.5   # aspect-correct coords, about -1.33..1.33 by -0.5..0.5
py = (y / H - 0.5) * 2 * 0.5


def make_fbm(seed):
    rng = np.random.default_rng(seed)
    grids = {}

    def fbm(ax, ay, base, octaves=3, res0=2.2, gain=0.45):
        v, amp, tot = 0.0, 1.0, 0.0
        for o in range(octaves):
            key = (base, o, res0)
            if key not in grids:
                grids[key] = rng.standard_normal((int(res0 * 2 ** o) + 3,) * 2).astype(np.float32)
            g = grids[key]
            res = g.shape[0]
            v = v + amp * map_coordinates(g, [(ay + 1.6) / 3.2 * (res - 1), (ax + 1.6) / 3.2 * (res - 1)], order=3, mode='reflect')
            tot += amp
            amp *= gain
        return v / tot
    return fbm, rng


def palette(stops, ph, smooth=True):
    cols = np.array([s[0] for s in stops] + [stops[0][0]], np.float32) / 255
    pos = np.concatenate([[0], np.cumsum([s[1] for s in stops])])
    pos = pos / pos[-1]
    h = np.mod(ph, 1.0)
    idx = np.clip(np.searchsorted(pos, h, side='right') - 1, 0, len(stops) - 1)
    f = ((h - pos[idx]) / (pos[idx + 1] - pos[idx]))[..., None]
    if smooth:
        f = f * f * (3 - 2 * f)
    return cols[idx] * (1 - f) + cols[idx + 1] * f


def save(col, name):
    Image.fromarray((np.clip(col, 0, 1) * 255).astype(np.uint8)).save(OUT / name, optimize=True)
    print('saved', OUT / name)


def stars(rng, n, size_px=1.4, max_y=1.0, glow=False):
    s = np.zeros((H, W), np.float32)
    xs = rng.integers(0, W, n)
    ys = rng.integers(0, int(H * max_y), n)
    s[ys, xs] = rng.uniform(0.4, 1.0, n)
    out = gaussian_filter(s, size_px) * (size_px ** 2) * 6
    if glow:
        out += gaussian_filter(s, size_px * 4) * (size_px ** 2) * 10
    return np.clip(out, 0, 1)


# 1. Pastel hologram: soft aqua / lavender / pink liquid swirls (like a hologram sticker).
fbm, rng = make_fbm(4)
qx, qy = fbm(px, py, 1), fbm(px, py, 2)
F = fbm(px + 1.1 * qx, py + 1.1 * qy, 3)
F = (F - F.mean()) / F.std()
col = palette([((160, 236, 236), .17), ((165, 205, 246), .18), ((163, 172, 240), .15), ((186, 162, 240), .11),
               ((212, 172, 240), .07), ((238, 182, 226), .05), ((242, 206, 202), .04), ((234, 238, 200), .04),
               ((196, 236, 200), .12), ((166, 236, 218), .07)], 0.34 * F + 0.08 * fbm(px, py, 4) + 0.12 * px)
col = np.stack([gaussian_filter(col[..., k], 7) for k in range(3)], axis=2)
save(col, 'plus-holo.png')

# 2. Liquid chrome: glossy blue, violet, pink and creamy yellow with cyan rims and white glints.
fbm, rng = make_fbm(21)
qx, qy = fbm(px, py, 1, res0=2.0), fbm(px, py, 2, res0=2.0)
F = fbm(px + qx, py + qy, 5, res0=2.0)
F = (F - F.mean()) / F.std()
col = palette([((62, 110, 238), 1), ((96, 88, 226), 1), ((170, 110, 236), 1), ((246, 150, 214), 1),
               ((255, 214, 178), 1), ((255, 240, 170), 1), ((150, 236, 255), 1), ((80, 160, 250), 1)],
              0.42 * F + 0.15 * fbm(px, py, 6, res0=2.0))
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
save(col, 'plus-chrome.png')

# 3. Aurora night: green / teal / violet curtains of light over a dark starry sky.
fbm, rng = make_fbm(9)
t = y / H
sky = (np.array([8, 12, 34]) * (1 - t)[..., None] + np.array([22, 20, 58]) * t[..., None]) / 255
col = sky.copy()
for k, (base, amp, freq, phase, width, tint) in enumerate([
        (0.50, 0.06, 1.3, 0.3, 0.20, (60, 240, 170)),
        (0.62, 0.05, 2.1, 1.9, 0.14, (70, 210, 230)),
        (0.40, 0.05, 0.9, 4.0, 0.12, (170, 110, 250))]):
    xn = x / W
    curve = base + amp * np.sin(2 * np.pi * freq * xn + phase) + 0.12 * fbm(px * 1.2, py * 0 + k, 10 + k, res0=3)
    d = (t - curve) / width
    # bright lower edge, long fading curtain above it, broken into vertical rays
    curtain = np.where(d < 0, np.exp(d * 0.9), np.exp(-(d * 3) ** 2))
    rays = 0.6 + 0.4 * np.clip(0.5 + 0.9 * fbm(px * 6, py * 0.15 + k, 20 + k, res0=6), 0, 1)
    glow = curtain * rays * (0.65 if k < 2 else 0.5)
    col = col + glow[..., None] * np.array(tint) / 255
col = np.stack([gaussian_filter(col[..., c], 4) for c in range(3)], axis=2)
col = col + stars(rng, 260, 0.9, 0.85)[..., None] * 0.9 + stars(rng, 12, 1.4, 0.6, glow=True)[..., None]
save(col, 'plus-aurora.png')

# 4. Midnight foil: deep indigo with fine hologram foil streaks and a little sparkle.
fbm, rng = make_fbm(31)
base = (np.array([18, 15, 44]) * (1 - t)[..., None] + np.array([34, 26, 78]) * t[..., None]) / 255
diag = (x * 0.62 + y * 1.0) / W
warp = fbm(px, py, 1, res0=2.0)
band = 0.5 + 0.5 * np.sin(2 * np.pi * (diag * 4.5 + 0.45 * warp))
streak = np.clip(band, 0, 1) ** 4 * (0.45 + 0.55 * np.clip(0.5 + fbm(px, py, 2, res0=2.5), 0, 1))  # foil streaks
spectrum = palette([((90, 200, 255), 1), ((150, 120, 255), 1), ((255, 130, 220), 1), ((255, 210, 150), 1),
                    ((140, 255, 210), 1)], diag * 3.0 + 0.4 * warp)
fine = 0.85 + 0.15 * np.sin(2 * np.pi * diag * 60)          # fine diffraction lines along the streaks
col = base + streak[..., None] * spectrum * 0.55 * fine[..., None]
col = col + (gaussian_filter(streak, 18) * 0.25)[..., None] * spectrum
col = col + stars(rng, 140, 0.8)[..., None] * 0.7 + stars(rng, 10, 1.3, glow=True)[..., None] * np.array([1.0, 0.92, 1.0])
save(col, 'plus-foil.png')

# 5. Nooks+ pattern: the "Nooks+" logo repeated in angled rows like a monogram, in two colourways.
from PIL import ImageDraw, ImageFont
FONT = pathlib.Path(__file__).resolve().parent.parent / 'node_modules/@expo-google-fonts/bricolage-grotesque/700Bold/BricolageGrotesque_700Bold.ttf'
font_path = sys.argv[2] if len(sys.argv) > 2 else str(FONT)
Q = 2                                            # draw at 2x for crisp edges
fsize = 46 * Q
font = ImageFont.truetype(font_path, fsize)
big = (int(np.hypot(W, H)) + 200) * Q                   # draw on a big square, rotate, then crop the middle
mask = Image.new('L', (big, big), 0)
md = ImageDraw.Draw(mask)
word_w = md.textlength('Nooks', font=font)
p, sw = fsize * 0.62, fsize * 0.17               # the "+" (same shape as the small label)
logo_w = word_w + fsize * 0.12 + p + sw
step_x, step_y = logo_w + 70 * Q, 78 * Q
for r, yy in enumerate(np.arange(0, big, step_y)):
    off = (step_x / 2) if r % 2 else 0
    for xx in np.arange(-step_x, big, step_x):
        x0 = xx + off
        base = yy + fsize * 0.9
        md.text((x0, base), 'Nooks', font=font, fill=255, anchor='ls')
        cx_ = x0 + word_w + fsize * 0.12 + sw / 2 + p / 2
        cy_ = base - fsize * 0.66 + p / 2 - fsize * 0.06
        md.line([(cx_, cy_ - p / 2), (cx_, cy_ + p / 2)], fill=255, width=int(sw))
        md.line([(cx_ - p / 2, cy_), (cx_ + p / 2, cy_)], fill=255, width=int(sw))
        for ex, ey in ((cx_, cy_ - p / 2), (cx_, cy_ + p / 2), (cx_ - p / 2, cy_), (cx_ + p / 2, cy_)):
            md.ellipse([ex - sw / 2, ey - sw / 2, ex + sw / 2, ey + sw / 2], fill=255)
mask = mask.rotate(18, resample=Image.BICUBIC)
l, t0 = (big - W * Q) // 2, (big - H * Q) // 2
m = np.asarray(mask.crop((l, t0, l + W * Q, t0 + H * Q)).resize((W, H), Image.LANCZOS), np.float32) / 255
# 5a. Midnight: the liquid chrome of the Nooks Plus page, glowing on deep indigo.
chrome = np.asarray(Image.open(OUT / 'plus-chrome.png').convert('RGB'), np.float32) / 255
bg = (np.array([16, 13, 40]) * (1 - t)[..., None] + np.array([36, 27, 82]) * t[..., None]) / 255
col = bg + gaussian_filter(m, 6)[..., None] * chrome * 0.35   # a soft hologram glow around the letters
col = col * (1 - m[..., None]) + chrome * m[..., None]
save(col, 'plus-monogram.png')

# 5b. Lavender: tone-on-tone, soft lavender logos on lavender with a faint hologram sheen.
small = pathlib.Path(__file__).resolve().parent.parent / 'assets/plus/holo-text-small.png'
small = pathlib.Path(sys.argv[3]) if len(sys.argv) > 3 else small
sheen = np.asarray(Image.open(small).convert('RGB').resize((W, H), Image.BICUBIC), np.float32) / 255
bg = (np.array([233, 228, 252]) * (1 - t)[..., None] + np.array([222, 214, 250]) * t[..., None]) / 255
letters = np.clip(np.array([196, 182, 246]) / 255 + 0.10 * (sheen - sheen.mean(axis=2, keepdims=True)), 0, 1)
col = bg * (1 - m[..., None]) + letters * m[..., None]
save(col, 'plus-monogram-lavender.png')

