"""Hologram texture for SMALL text (the "Nooks+" label under names): the same liquid-chrome colours as the
big wordmark (electric blue, violet, pink, creamy yellow) with far fewer white glints and a little more depth,
so letters stay readable at 13-16pt.
Usage: python make-holo-text-small.py [out.png] [seed]"""
import sys
import numpy as np
from PIL import Image
from scipy.ndimage import map_coordinates, gaussian_filter

W, H = 768, 288          # wide, for a word
SS = 2
rng = np.random.default_rng(int(sys.argv[2]) if len(sys.argv) > 2 else 21)
y, x = np.mgrid[0:H * SS, 0:W * SS].astype(np.float32)
px = (x / (W * SS) - 0.5) * 2.0 * (W / H) * 0.5
py = (y / (H * SS) - 0.5) * 2.0 * 0.5

grids = {}


def fbm(ax, ay, base, octaves=3, res0=2.0):
    v, amp, tot = 0.0, 1.0, 0.0
    for o in range(octaves):
        key = (base, o)
        if key not in grids:
            grids[key] = rng.standard_normal((int(res0 * 2 ** o) + 3,) * 2).astype(np.float32)
        g = grids[key]
        res = g.shape[0]
        gx = (ax + 1.6) / 3.2 * (res - 1)
        gy = (ay + 1.6) / 3.2 * (res - 1)
        v = v + amp * map_coordinates(g, [gy, gx], order=3, mode='reflect')
        tot += amp
        amp *= 0.5
    return v / tot


# liquid marbling: domain warp twice
qx = fbm(px, py, 1); qy = fbm(px, py, 2)
F = fbm(px + 1.0 * qx, py + 1.0 * qy, 5)
F = (F - F.mean()) / F.std()

STOPS = np.array([
    [ 62, 110, 238],   # electric blue
    [ 96,  88, 226],   # indigo-violet
    [170, 110, 236],   # violet
    [246, 150, 214],   # pink
    [255, 214, 178],   # peach
    [255, 240, 170],   # creamy yellow
    [150, 236, 255],   # ice cyan
    [ 80, 160, 250],   # sky blue
    [ 62, 110, 238],
], np.float32) / 255
ph = np.mod(0.30 * F + 0.15 * fbm(px, py, 6), 1.0) * (len(STOPS) - 1)
i0 = np.floor(ph).astype(int); f = (ph - i0)[..., None]; f = f * f * (3 - 2 * f)
col = STOPS[i0] * (1 - f) + STOPS[np.minimum(i0 + 1, len(STOPS) - 1)] * f

# glossy chrome shading from the field's slope
Fs = gaussian_filter(F, 3)
gy_, gx_ = np.gradient(Fs)
k = 40.0
nx, ny, nz = -gx_ * k, -gy_ * k, np.ones_like(F)
nn = np.sqrt(nx ** 2 + ny ** 2 + 1); nx, ny, nz = nx / nn, ny / nn, nz / nn
L = np.array([-0.4, -0.7, 0.6]); L /= np.linalg.norm(L)
lam = np.clip(nx * L[0] + ny * L[1] + nz * L[2], 0, 1)
Hh = L + np.array([0, 0, 1]); Hh /= np.linalg.norm(Hh)
spec = np.clip(nx * Hh[0] + ny * Hh[1] + nz * Hh[2], 0, 1)
col = col * (0.62 + 0.42 * lam[..., None])
# cyan rim light on the steep sides of the folds, white glints on top
rim = np.clip(1 - nz, 0, 1) ** 1.5
col = col + rim[..., None] * np.array([0.25, 0.75, 0.95]) * 0.22
col = col + (spec ** 80)[..., None] * 0.12

m = col.mean(axis=2, keepdims=True)
col = m + (col - m) * 1.25
col = np.clip(col, 0, 1)
img = Image.fromarray((col * 255).astype(np.uint8), 'RGB').resize((W, H), Image.LANCZOS)
img.save(sys.argv[1] if len(sys.argv) > 1 else 'holo-text.png', optimize=True)
print('saved')
