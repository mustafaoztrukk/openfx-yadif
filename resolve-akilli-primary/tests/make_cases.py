#!/usr/bin/env python3
"""Builds test "footage" for the mock Resolve: photos with a known exposure /
contrast / white-balance error, stored the way the grading node would see them.

usage: make_cases.py OUT_DIR
Writes <case>.work.ppm (16 bit, node input), <case>.ref.ppm (what a correct
grade looks like) and cases.txt (name, pipeline, bars per line).
"""
import sys, os
import numpy as np
import skimage.data as skd

out = sys.argv[1]
os.makedirs(out, exist_ok=True)

LOG_A, LOG_B, LOG_C = 0.4375, 20.0, 0.09


def log_encode(lin):
    return LOG_A * np.log10(LOG_B * np.maximum(lin, 0) + 1) + LOG_C


def tonemap_inv(t):  # inverse of t = lin * 1.2 / (1 + lin * 0.2)
    return t / (1.2 - 0.2 * t)


def chart():
    """Grey ramp, colour patches and a soft gradient: has true neutrals."""
    h, w = 360, 640
    img = np.zeros((h, w, 3))
    yy, xx = np.mgrid[0:h, 0:w]
    img[:] = (0.25 + 0.5 * xx / w)[..., None] * np.array([1.0, 1.0, 1.0])
    for i in range(12):                       # grey steps
        img[20:110, 20 + i * 50:65 + i * 50] = 0.04 + 0.9 * i / 11
    cols = [(0.8, 0.2, 0.2), (0.2, 0.7, 0.25), (0.2, 0.3, 0.8), (0.85, 0.8, 0.2), (0.75, 0.3, 0.7),
            (0.2, 0.75, 0.75), (0.85, 0.6, 0.5), (0.45, 0.3, 0.2), (0.3, 0.45, 0.2), (0.3, 0.35, 0.6)]
    for i, c in enumerate(cols):
        img[240:330, 20 + i * 60:70 + i * 60] = c
    rng = np.random.default_rng(1)
    return np.clip(img + rng.normal(0, 0.004, img.shape), 0, 1)


def photo(name):
    return getattr(skd, name)().astype(np.float64) / 255.0


def write_ppm16(path, img):
    h, w, _ = img.shape
    data = (np.clip(img, 0, 1) * 65535 + 0.5).astype(">u2")
    with open(path, "wb") as f:
        f.write(b"P6\n%d %d\n65535\n" % (w, h))
        f.write(data.tobytes())


# name, source, pipeline, linear RGB gains, exposure (stops), display (offset, scale), bars
CASES = [
    ("chart_warm_under",   "chart",     "none",   (1.35, 1.0, 0.70), -0.7, (0.0, 1.0), 0),
    ("chart_cool_flat",    "chart",     "none",   (0.80, 1.0, 1.30),  0.0, (0.09, 0.68), 0),
    ("chart_green_log",    "chart",     "log",    (1.00, 1.22, 1.0), -1.0, (0.0, 1.0), 0),
    ("chart_warm_linear",  "chart",     "linear", (1.30, 1.0, 0.75),  0.5, (0.0, 1.0), 0),
    ("astro_warm_under",   "astronaut", "none",   (1.35, 1.0, 0.70), -0.7, (0.0, 1.0), 0),
    ("astro_cool_log",     "astronaut", "log",    (0.80, 1.0, 1.30),  0.8, (0.0, 1.0), 0),
    ("astro_warm_bars",    "astronaut", "none",   (1.25, 1.0, 0.80),  0.0, (0.06, 0.8), 1),
    ("astro_magenta_lut",  "astronaut", "scurve", (1.12, 0.9, 1.12), -0.4, (0.0, 1.0), 0),
    ("coffee_cool_flat",   "coffee",    "none",   (0.80, 1.0, 1.30),  0.0, (0.09, 0.68), 0),
    ("coffee_clean",       "coffee",    "none",   (1.0, 1.0, 1.0),    0.0, (0.0, 1.0), 0),
    ("cat_green_over",     "chelsea",   "none",   (1.0, 1.2, 1.0),    0.6, (0.0, 1.0), 0),
    ("cat_clean_log",      "chelsea",   "log",    (1.0, 1.0, 1.0),    0.0, (0.0, 1.0), 0),
    ("rocket_clean",       "rocket",    "none",   (1.0, 1.0, 1.0),    0.0, (0.0, 1.0), 0),
    ("rocket_warm",        "rocket",    "none",   (1.3, 1.0, 0.75),   0.0, (0.0, 1.0), 0),
    ("hubble_dark",        "hubble_deep_field", "none", (1.0, 1.0, 1.0), 0.0, (0.0, 1.0), 0),
    ("black_frame",        "black",     "none",   (1.0, 1.0, 1.0),    0.0, (0.0, 1.0), 0),
]

lines = []
for name, src, pipe, gains, stops, (off, scale), bars in CASES:
    if src == "chart":
        ref = chart()
    elif src == "black":
        ref = np.full((180, 320, 3), 0.004)
    else:
        ref = photo(src)
    lin = ref ** 2.4                                   # reference shown with gamma 2.4
    bad = lin * np.array(gains) * (2.0 ** stops)
    if pipe == "none":                                 # node works on display values
        work = off + scale * np.clip(bad, 0, 1) ** (1 / 2.4)
    elif pipe == "scurve":                             # a contrast LUT sits after the node
        work = np.clip(bad, 0, 1) ** (1 / 2.4)
    elif pipe == "linear":                             # node works in linear light
        work = bad
    elif pipe == "log":                                # node works on log footage, display LUT after it
        work = log_encode(tonemap_inv(np.clip(bad, 0, 0.999)))
    write_ppm16(os.path.join(out, name + ".work.ppm"), work)
    write_ppm16(os.path.join(out, name + ".ref.ppm"), ref)
    lines.append("%s %s %d" % (name, pipe, bars))

with open(os.path.join(out, "cases.txt"), "w") as f:
    f.write("\n".join(lines) + "\n")
print("wrote %d cases to %s" % (len(lines), out))
