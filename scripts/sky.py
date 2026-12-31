"""The sky behind the black holes: the real one, in galactic coordinates (x towards the centre of the
Milky Way, z towards its north pole). Writes src/look/sky/glow.webp and src/look/sky/stars.bin.

    python3 scripts/sky.py eso0932a.jpg bsc5.dat.gz

Glow: panorama of the Milky Way by ESO/S. Brunier (eso.org/public/images/eso0932a, CC BY 4.0), without
its images of stars. Stars: Bright Star Catalogue, 5th edition (Hoffleit and Warren 1991).
"""
import gzip
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage

OUT = Path(__file__).parent.parent / "src/look/sky"
WIDTH = 2048


def glow(path):
    image = Image.open(path).convert("RGB").resize((2 * WIDTH, WIDTH), Image.BOX)
    # Stars are small: a median removes them. Bright ones need a wide one, away from the band.
    fine = np.asarray(image.filter(ImageFilter.MedianFilter(5)).resize((WIDTH, WIDTH // 2), Image.BOX), float) / 255
    linear = np.where(fine < 0.04045, fine / 12.92, ((fine + 0.055) / 1.055) ** 2.4)
    coarse = linear.reshape(WIDTH // 8, 4, WIDTH // 4, 4, 3).mean((1, 3))
    coarse = np.stack([ndimage.median_filter(coarse[..., k], size=9, mode="wrap") for k in range(3)], -1)
    wide = np.clip(ndimage.zoom(coarse, (4, 4, 1), order=1, mode="grid-wrap", grid_mode=True), 0, None)
    latitude = 90 - (np.arange(WIDTH // 2) + 0.5) * 360 / WIDTH
    longitude = 180 - (np.arange(WIDTH) + 0.5) * 360 / WIDTH
    # The Magellanic Clouds and Andromeda are glow too.
    keep = np.zeros(linear.shape[:2])
    for l, b, size in ((-79.5, -32.9, 7), (-57.2, -44.3, 5), (121.2, -21.6, 3)):
        d = np.hypot((longitude[None] - l) * np.cos(np.radians(b)), latitude[:, None] - b)
        keep = np.maximum(keep, np.clip(2 - d / size, 0, 1))
    band = np.clip((22 - abs(latitude[:, None])) / 8, 0, 1)
    share = np.maximum(keep, band)[..., None]
    # Inside the band only what sticks out of its close neighbourhood is a star: the dust lanes stay.
    near = np.stack([ndimage.median_filter(linear[..., k], size=7, mode="wrap") for k in range(3)], -1)
    smooth = np.where(linear > 1.2 * near, near, linear) * share + ndimage.gaussian_filter(wide, (3, 3, 0), mode=("nearest", "wrap", "nearest")) * (1 - share)
    # The background of the photograph is not light of the sky.
    floor = np.percentile(smooth[abs(latitude) > 45], 20, axis=(0, 1))
    smooth = np.clip(smooth - floor, 0, None)
    # At the poles of the map all longitudes meet.
    polar = np.clip((abs(latitude) - 78) / 8, 0, 1)[:, None, None]
    smooth = smooth * (1 - polar) + smooth.mean(1, keepdims=True) * polar
    smooth /= np.percentile(smooth, 99.95)
    # Stored as a square root, so that 8 bits suffice for the dark parts.
    Image.fromarray((255 * np.sqrt(np.clip(smooth, 0, 1)) + 0.5).astype(np.uint8)).save(OUT / "glow.webp", quality=88, method=6)


def stars(path):
    rows = []
    for line in gzip.open(path, "rt", encoding="latin1"):
        if not line[75:77].strip():
            continue  # novae and other objects that are not stars
        ra = (float(line[75:77]) + float(line[77:79]) / 60 + float(line[79:83]) / 3600) * 15
        dec = (float(line[84:86]) + float(line[86:88]) / 60 + float(line[88:90]) / 3600) * (-1 if line[83] == "-" else 1)
        colour = line[109:114].strip()
        rows.append((np.radians(ra), np.radians(dec), float(line[102:107]), float(colour) if colour else 0.4))
    ra, dec, mag, bv = np.array(rows).T
    v = np.stack([np.cos(dec) * np.cos(ra), np.cos(dec) * np.sin(ra), np.sin(dec)], 1)
    # Equatorial (J2000) to galactic coordinates, IAU 1958 as in the Hipparcos catalogue.
    to = np.array([[-0.0548755604, -0.8734370902, -0.4838350155], [0.4941094279, -0.4448296300, 0.7469822445], [-0.8676661490, -0.1980763734, 0.4559837762]])
    v = v @ to.T
    # Six bytes a star: two of each component of the octahedral map, magnitude, colour index.
    o = v[:, :2] / abs(v).sum(1, keepdims=True)
    o = np.where(v[:, 2:] < 0, (1 - abs(o[:, ::-1])) * np.where(o >= 0, 1, -1), o)
    order = np.argsort(mag, kind="stable")
    data = np.zeros(len(mag), dtype=[("o", "<i2", 2), ("m", "u1"), ("c", "u1")])
    data["o"] = np.round(o * 32767)
    data["m"] = np.round((mag + 1.5) * 25).clip(0, 255)
    data["c"] = np.round((bv + 0.4) * 100).clip(0, 255)
    (OUT / "stars.bin").write_bytes(data[order].tobytes())
    print(len(mag), "stars; the brightest at galactic", [(round(float(np.degrees(np.arctan2(v[i, 1], v[i, 0])) % 360), 2), round(float(np.degrees(np.arcsin(v[i, 2]))), 2), float(mag[i])) for i in order[:3]])


glow(sys.argv[1])
stars(sys.argv[2])
