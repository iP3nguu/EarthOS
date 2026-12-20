# Prepara la texture del cielo da eso0932a (ESO/S. Brunier, CC BY 4.0):
# toglie le stelle senza sfocare le polveri, poi applica la palette.
# Uso: python -I scripts/prep-milkyway.py   (scrive public/textures/milkyway.webp)
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

Image.MAX_IMAGE_PIXELS = None
SRC, OUT = 'assets-src/milkyway-eso.jpg', 'public/textures/milkyway.webp'
W, H = 4096, 2048

img = np.asarray(Image.open(SRC).convert('RGB').resize((W, H), Image.LANCZOS), np.float32) / 255
LUMA = np.array([0.2126, 0.7152, 0.0722], np.float32)


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


# 1. Stelle: due passate (piccole, poi medie) solo sui picchi, il resto resta intatto.
for sigma, size, thr in ((1.8, 5, 0.03), (3.5, 11, 0.055)):
    y = img @ LUMA
    mask = np.clip((y - ndi.gaussian_filter(y, sigma) - thr) / 0.05, 0, 1)
    mask = ndi.grey_dilation(mask, size=(3, 3))
    med = np.stack([ndi.median_filter(img[..., i], size=size) for i in range(3)], -1)
    img = img + (med - img) * mask[..., None]

# Nel nucleo chiaro chiude i puntini scuri lasciati tra le stelle (le corsie larghe restano).
bright = smooth(0.20, 0.34, ndi.gaussian_filter(img @ LUMA, 9))
closed = np.stack([ndi.grey_closing(img[..., i], size=(7, 7)) for i in range(3)], -1)
closed = np.stack([ndi.gaussian_filter(closed[..., i], 1.1) for i in range(3)], -1)
img = img + (closed - img) * (bright * 0.7)[..., None]

y = img @ LUMA
# 2. Micro-contrasto sulle venature (toni medi).
mid = smooth(0.02, 0.09, y) * (1 - smooth(0.40, 0.60, y))
y = np.clip(y + 0.85 * (y - ndi.gaussian_filter(y, 3.5)) * mid, 0, 1)
y_wide = ndi.gaussian_filter(y, 24)

lon = (np.arange(W, dtype=np.float32) / W - 0.5) * 2 * np.pi
lat = (0.5 - np.arange(H, dtype=np.float32) / H) * np.pi
L, B = np.meshgrid(lon, lat)

# Luce liscia per i gas (niente grana), dettaglio pieno per le venature.
lg = np.clip((ndi.gaussian_filter(y, 1.1) - 0.032) / 0.968, 0, 1) ** 1.02


def ramp(stops):
    xs = [s for s, _ in stops]
    cols = [[int(c[i:i + 2], 16) / 255 for i in (0, 2, 4)] for _, c in stops]
    return np.stack([np.interp(lg, xs, [c[i] for c in cols]) for i in range(3)], -1).astype(np.float32)


cold = ramp([(0, '000000'), (0.035, '040914'), (0.09, '0B1A33'), (0.19, '1E3A63'),
             (0.34, '426C9F'), (0.55, '7BA5CF'), (0.85, 'D3E3F4')])
core = ramp([(0, '000000'), (0.05, '100B0B'), (0.13, '2B1F1A'), (0.26, '8E6B5C'),
             (0.42, 'C9A798'), (0.62, 'EEDBD1'), (0.85, 'FAF6F4')])
dust = ramp([(0, '000000'), (0.035, '070505'), (0.10, '1F130F'), (0.20, '4A2E22'),
             (0.36, '7A5240'), (0.65, 'A98474')])

near = np.exp(-((L / 0.62) ** 2 + (B / 0.22) ** 2))
core_w = np.exp(-((L / 0.34) ** 2 + ((B + 0.03) / 0.12) ** 2))
col = cold + (core - cold) * core_w[..., None]

# Corsie di polvere: dove la luce è molto sotto la media locale, dentro la banda.
lane = ndi.gaussian_filter(smooth(1.05, 0.50, y / (y_wide + 0.015)), 1.2) * np.exp(-(B / 0.20) ** 2)
lane_col = dust * near[..., None] + cold * 0.42 * (1 - near[..., None])
col = col + (lane_col - col) * (lane * 0.80)[..., None]

# Nubi ruggine attorno al nucleo, dove la foto stessa è calda.
warmth = ndi.gaussian_filter(img[..., 0] - img[..., 2], 3)
rust = smooth(0.008, 0.06, warmth) * near * (1 - core_w * 0.6)
rust_col = ramp([(0, '000000'), (0.05, '140A07'), (0.14, '3A1E12'), (0.28, '6B3A22'),
                 (0.45, '9A6342'), (0.70, 'C89C7C')])
col = col + (rust_col - col) * (rust * 0.80)[..., None]

# Alone blu diffuso attorno alla banda.
glow = ndi.gaussian_filter(y, 38)
halo = np.clip((glow - 0.035) * 2.6, 0, 1) * np.exp(-(B / 0.30) ** 2)
col = col + np.array([0x1C, 0x3E, 0x6E], np.float32) / 255 * (halo * 0.8)[..., None] * (1 - col)

# Un filo del colore vero della foto, desaturato.
src_y = (img @ LUMA)[..., None]
chroma = np.clip(img / np.maximum(src_y, 0.04), 0.75, 1.3)
col *= 1 + (chroma - 1) * 0.30

# Nodi ionizzati: le emissioni rosa della foto diventano zaffiro tenue.
knot = smooth(0.012, 0.07, np.minimum(img[..., 0], img[..., 2]) - img[..., 1])
knot = ndi.gaussian_filter(knot, 1.0) * np.exp(-(B / 0.12) ** 2)
col = col + (np.array([0x5E, 0x62, 0xB8], np.float32) / 255 - col) * (knot * 0.75)[..., None]

# Fuori dalla banda il cielo va a zero: il nero lo mette lo shader.
env = np.clip((np.exp(-B * B / 0.13) - 0.05) / 0.95, 0, 1)
col = np.clip(col * env[..., None], 0, 1)

rng = np.random.default_rng(7)
col = col + (rng.random((H, W, 1)) - 0.5) / 255
Image.fromarray((np.clip(col, 0, 1) * 255 + 0.5).astype(np.uint8)).save(OUT, quality=93, method=6)
print('ok', OUT)
