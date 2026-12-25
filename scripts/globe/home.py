# The Earth on the home page, once for every hour of the day (UTC), lit as it is
# at that hour. Made from the finished maps:
#   python3 -I scripts/globe/home.py public/globe/1 public/globe/1/home [hours…]
import sys, site; sys.path.append(site.getusersitepackages())
import os
import numpy as np
from PIL import Image

MAPS, OUT = sys.argv[1], sys.argv[2]
HOURS = [int(h) for h in sys.argv[3:]] or range(24)
os.makedirs(OUT, exist_ok=True)

SIZE, FINE = 840, 2  # worked out twice as fine, then made smaller
N = SIZE * FINE
R = 0.43 * N  # the rest is room for the glow
LAT, LON = np.radians(20), np.radians(-104)  # the middle of the picture


def load(name, mode):
    return np.asarray(Image.open(f"{MAPS}/{name}.webp").convert(mode), np.float32) / 255


def smooth(a, b, v):
    t = np.clip((v - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


# Every point of the picture, and which place on Earth is seen there.
y, x = np.mgrid[0:N, 0:N].astype(np.float32)
X, Y = (x - N / 2 + 0.5) / R, -(y - N / 2 + 0.5) / R
r2 = X * X + Y * Y
r = np.sqrt(r2)
Z = np.sqrt(np.clip(1 - r2, 0, 1))
up = Y * np.cos(LAT) + Z * np.sin(LAT)
forward = -Y * np.sin(LAT) + Z * np.cos(LAT)
lat, lon = np.arcsin(np.clip(up, -1, 1)), LON + np.arctan2(X, forward)


def look(m):
    h, w = m.shape[:2]
    u, v = (lon / (2 * np.pi) + 0.5) % 1 * w - 0.5, (0.5 - lat / np.pi) * h - 0.5
    u0, v0 = np.floor(u).astype(int), np.floor(v).astype(int)
    fu, fv = u - u0, v - v0
    if m.ndim == 3: fu, fv = fu[..., None], fv[..., None]
    at = lambda i, j: m[np.clip(v0 + j, 0, h - 1), (u0 + i) % w]
    return (at(0, 0) * (1 - fu) + at(1, 0) * fu) * (1 - fv) + (at(0, 1) * (1 - fu) + at(1, 1) * fu) * fv


day, clouds, night = look(load("earth-day-4k", "RGB")), look(load("earth-clouds-4k", "L")), look(load("earth-night-4k", "RGB"))
ground = np.clip(day, 0, 1) ** 0.88 * np.array([1.0, 1.0, 1.04])
white = np.clip(clouds * 1.05, 0, 1)[..., None] ** 1.1
surface = ground * (1 - 0.92 * white) + white * 0.97
rim = ((1 - Z) ** 3.2)[..., None]
edge = np.clip((1 - r) * R / FINE + 0.5, 0, 1)[..., None]
away = np.clip(r - 1, 0, None)

for hour in HOURS:
    # Where the Sun stands, seen from the front of the picture.
    sun = np.radians(-15 * (hour + 0.5 - 12))
    s = np.array([np.sin(sun - LON), 0, np.cos(sun - LON)], np.float32)
    s = np.array([s[0], s[1] * np.cos(LAT) - s[2] * np.sin(LAT), s[1] * np.sin(LAT) + s[2] * np.cos(LAT)], np.float32)
    lit = np.stack([X, Y, Z], -1) @ s

    sunny = smooth(-0.08, 0.3, lit)[..., None]
    light = (0.16 + 0.95 * np.clip(lit, 0, 1) ** 0.75)[..., None]
    dusk = np.exp(-(((lit - 0.04) / 0.1) ** 2))[..., None]
    colour = surface * light * sunny * (1 - dusk * np.array([0.0, 0.28, 0.34]))
    dark = np.array([0.052, 0.045, 0.16]) * (0.6 + 1.1 * day.mean(-1, keepdims=True)) + white * np.array([0.05, 0.05, 0.11])
    colour = colour + (1 - sunny) * (dark + night ** 0.85 * np.array([1.35, 1.02, 0.62]) * (1 - 0.55 * white))
    day_rim = smooth(-0.25, 0.35, lit)[..., None]
    colour = colour * (1 - 0.55 * rim) + rim * (day_rim * np.array([0.62, 0.74, 1.12]) + (1 - day_rim) * np.array([0.20, 0.17, 0.46]))

    # The glow of the air around it.
    toward = (X * s[0] + Y * s[1]) / np.maximum(r, 1e-6)
    glow = (np.exp(-away / 0.035) * 0.75 + np.exp(-away / 0.09) * 0.22) * (0.12 + 0.88 * smooth(-0.35, 0.75, toward + s[2] * 0.5))
    glow *= np.clip((1.16 - r) / 0.14, 0, 1)
    air = np.array([0.56, 0.62, 1.0]) * np.ones((N, N, 1))

    rgb = np.clip(colour, 0, 1) * edge + air * (1 - edge)
    alpha = edge[..., 0] + (1 - edge[..., 0]) * np.clip(glow, 0, 1)
    small = np.dstack([rgb * alpha[..., None], alpha]).reshape(SIZE, FINE, SIZE, FINE, 4).mean((1, 3))
    a = small[..., 3:]
    small[..., :3] = np.where(a > 0, small[..., :3] / np.maximum(a, 1e-6), 0)
    out = Image.fromarray((np.clip(small, 0, 1) * 255 + 0.5).astype(np.uint8))
    out.save(f"{OUT}/earth-{hour:02d}.webp", quality=74, alpha_quality=96, method=6)
    print(f"earth-{hour:02d}", os.path.getsize(f"{OUT}/earth-{hour:02d}.webp") // 1024, "KB", flush=True)
