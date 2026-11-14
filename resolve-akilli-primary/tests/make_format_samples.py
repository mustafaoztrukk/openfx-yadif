#!/usr/bin/env python3
"""Writes one small test picture in every still format the script can read,
plus the expected pixel values, to check the readers against files made by
other software (Pillow, tifffile, ffmpeg).

usage: make_format_samples.py OUT_DIR
"""
import sys, os, subprocess
import numpy as np
from PIL import Image
import tifffile

out = sys.argv[1]
os.makedirs(out, exist_ok=True)
h, w = 37, 53                       # odd sizes exercise row padding
yy, xx = np.mgrid[0:h, 0:w]
img = np.stack([xx / (w - 1), yy / (h - 1), ((xx * 7 + yy * 13) % 32) / 31], axis=-1)
u8 = (img * 255 + 0.5).astype(np.uint8)
u16 = (img * 65535 + 0.5).astype(np.uint16)

Image.fromarray(u8).save(os.path.join(out, "pil8.ppm"))
with open(os.path.join(out, "raw16.ppm"), "wb") as f:
    f.write(b"P6\n# comment line\n%d %d\n65535\n" % (w, h))
    f.write(u16.astype(">u2").tobytes())
Image.fromarray(u8).save(os.path.join(out, "pil24.bmp"))
Image.fromarray(np.dstack([u8, np.full((h, w), 255, np.uint8)])).save(os.path.join(out, "pil32.bmp"))
Image.fromarray(u8).save(os.path.join(out, "pil8.tif"))
tifffile.imwrite(os.path.join(out, "tf16le.tif"), u16, photometric="rgb", rowsperstrip=5)
tifffile.imwrite(os.path.join(out, "tf16be.tif"), u16, photometric="rgb", byteorder=">")
Image.fromarray(u8).save(os.path.join(out, "pil8lzw.tif"), compression="tiff_lzw")   # must be refused

tifffile.imwrite(os.path.join(out, "src16.tif"), u16, photometric="rgb")
for name, pix in [("ff10.dpx", "gbrp10le"), ("ff8.dpx", "rgb24"), ("ff16.dpx", "rgb48le"), ("ff12.dpx", "gbrp12le")]:
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", os.path.join(out, "src16.tif"),
                    "-pix_fmt", pix, os.path.join(out, name)], check=True)

with open(os.path.join(out, "expected.txt"), "w") as f:
    f.write("%d %d\n" % (w, h))
    for (x, y) in [(0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1), (17, 9), (30, 22), (5, 31)]:
        f.write("%d %d %.6f %.6f %.6f\n" % (x, y, *img[y, x]))
print("format samples written to", out)
