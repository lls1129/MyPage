# The maps of the Earth and the Moon, and the Milky Way behind them:
#   python3 -I scripts/globe/maps.py <sources> <out> [day,night,clouds,moon,relief,milky]
import sys, site; sys.path.append(site.getusersitepackages())
import os, subprocess
import numpy as np
from PIL import Image

Image.MAX_IMAGE_PIXELS = None
SOURCES, OUT = sys.argv[1], sys.argv[2]
ONLY = sys.argv[3].split(",") if len(sys.argv) > 3 else ["day", "night", "clouds", "moon", "relief", "milky"]
os.makedirs(OUT, exist_ok=True)


def picture(a):
    return Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype("uint8"))


def save(im, name, quality, size=None, method=6):
    if isinstance(im, np.ndarray): im = picture(im)
    if size: im = im.resize(size, Image.LANCZOS)
    im.save(f"{OUT}/{name}.webp", quality=quality, method=method)
    print(name, im.size, os.path.getsize(f"{OUT}/{name}.webp") // 1024, "KB", flush=True)


def load(name, mode="RGB"):
    return np.asarray(Image.open(f"{SOURCES}/{name}").convert(mode), "float32") / 255


def ramp(t, stops):
    at = np.array([s[0] for s in stops], "float32")
    colours = np.array([[int(s[1][i:i + 2], 16) for i in (1, 3, 5)] for s in stops], "float32") / 255
    return np.stack([np.interp(t, at, colours[:, i]) for i in range(3)], -1).astype("float32")


def pastel(a):
    """Blue Marble in the site's colours: a softer land, a bluer sea."""
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    water = np.clip(((b - r) / np.maximum(b, 0.12) - 0.22) / 0.2, 0, 1) * np.clip((b - g * 0.98) / 0.03, 0, 1)
    # The deepest trenches are black in the original.
    water = np.maximum(water, np.clip((0.085 - np.max(a, -1)) / 0.02, 0, 1))
    light = 0.3 * r + 0.59 * g + 0.11 * b
    # Sea: from indigo in the deep to a light periwinkle blue on the shelves.
    sea = ramp(np.clip((g - 0.02) / 0.40, 0, 1) ** 0.8, [(0, "#2B3A85"), (0.22, "#3A54A6"), (0.55, "#6288CF"), (1, "#A3CDEE")])
    # Land: lighter and softer than from a satellite.
    grey = light[..., None] ** 0.78
    land = grey + (np.clip(a, 0, 1) ** 0.78 - grey) * 1.12
    land = land * np.array([1.03, 1.02, 1.0], "float32") + np.array([0.02, 0.018, 0.03], "float32")
    return np.clip(land + (sea - land) * water[..., None], 0, 1)


if "day" in ONLY:
    whole = Image.new("RGB", (8192, 4096))
    for col in range(4):
        for row in range(2):
            piece = picture(pastel(load(f"tiles8k/t{col}{row}.jpg")))
            whole.paste(piece, (col * 2048, row * 2048))
            save(piece, f"earth-day-8k-{col}{row}", 72, method=4)
    save(whole, "earth-day-4k", 74, (4096, 2048))
    save(whole, "earth-day-2k", 76, (2048, 1024))
    save(whole, "earth-day-tiny", 60, (320, 160))  # written into app/explore/surfaces.ts

if "night" in ONLY:
    # Only the lights: the land itself is a dark blue in the original.
    a = load("gibs-night/night4k.jpg")
    lights = np.clip((np.clip(a[..., 0] - 0.62 * a[..., 2] - 0.012, 0, 1)) / 0.42, 0, 1) ** 0.8
    save(lights, "earth-night-4k", 70)
    save(lights, "earth-night-2k", 74, (2048, 1024))

if "clouds" in ONLY:
    im = Image.open(f"{SOURCES}/cloud8k/c.tif").convert("L").resize((4096, 2048), Image.LANCZOS)
    a = np.asarray(im, "float32") / 255
    # Near the poles there is only noise from the edge of the satellite's view.
    away = np.abs(np.linspace(90, -90, 2048))[:, None]
    a = np.clip((a - 0.10) / 0.85, 0, 1) * np.clip((78 - away) / 14, 0, 1)
    save(a, "earth-clouds-4k", 55)
    save(a, "earth-clouds-2k", 62, (2048, 1024))

if "moon" in ONLY:
    im = Image.open(f"{SOURCES}/moon1/m.tif").convert("RGB")
    save(im, "moon-4k", 74)
    save(im, "moon-2k", 76, (2048, 1024))
    save(im, "moon-tiny", 60, (320, 160))  # written into app/explore/surfaces.ts

if "relief" in ONLY:
    # How steep the ground is: towards the east (upper half of the picture) and
    # towards the north (lower half). 0.5 is flat, 0 and 1 are slopes of 35 %.
    heights = np.asarray(Image.open(f"{SOURCES}/moonheight/ldem16.tif"), "float32") * 0.5  # metres
    w, h, radius = 2048, 1024, 1737400.0
    s = np.asarray(Image.fromarray(heights).resize((w, h), Image.BOX), "float32")
    lat = np.radians(np.linspace(90, -90, h, endpoint=False) - 90 / h)
    dy = np.pi * radius / h
    dx = 2 * np.pi * radius / w * np.maximum(np.cos(lat), 0.08)[:, None]
    east = (np.roll(s, -1, 1) - np.roll(s, 1, 1)) / (2 * dx)
    north = np.gradient(s, axis=0) / -dy
    save(np.concatenate([east, north], 0) / 0.35 * 0.5 + 0.5, "moon-relief-2k", 60)

if "milky" in ONLY:
    raw = f"{OUT}/milky-way.raw"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", f"{SOURCES}/mw2/a.exr", "-vf", "scale=1024:512:flags=area",
                    "-pix_fmt", "gbrpf32le", "-f", "rawvideo", raw], check=True)
    a = np.fromfile(raw, "float32").reshape(3, 512, 1024)[[2, 0, 1]].transpose(1, 2, 0)
    os.remove(raw)
    light = a @ np.array([0.3, 0.59, 0.11], "float32")
    save(np.clip(light / np.percentile(light, 99.7), 0, 1) ** 0.6, "milky-way", 60)
