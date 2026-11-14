#!/usr/bin/env python3
"""Contact sheets for the mock run: reference | before | after per case.
usage: contact_sheet.py CASE_DIR OUT_PREFIX
"""
import sys, os
import numpy as np
from PIL import Image, ImageDraw

d, out = sys.argv[1], sys.argv[2]


def load(path):
    with open(path, "rb") as f:
        assert f.readline().strip() == b"P6"
        w, h = map(int, f.readline().split())
        maxv = int(f.readline())
        a = np.frombuffer(f.read(), dtype=">u2" if maxv > 255 else "u1").reshape(h, w, 3)
    return a.astype(np.float64) / maxv


def cell(img, size=(300, 200)):
    im = Image.fromarray((np.clip(img, 0, 1) * 255 + 0.5).astype(np.uint8))
    im.thumbnail(size)
    canvas = Image.new("RGB", size, (40, 40, 40))
    canvas.paste(im, ((size[0] - im.width) // 2, (size[1] - im.height) // 2))
    return canvas


names = [l.split()[0] for l in open(os.path.join(d, "cases.txt")) if l.strip()]
per_sheet = 5
for s in range(0, len(names), per_sheet):
    group = names[s:s + per_sheet]
    sheet = Image.new("RGB", (3 * 304 + 4, len(group) * 222 + 4), (20, 20, 20))
    draw = ImageDraw.Draw(sheet)
    for r, name in enumerate(group):
        for c, kind in enumerate(["ref", "before", "after"]):
            path = os.path.join(d, "%s.%s.ppm" % (name, kind))
            if os.path.exists(path):
                sheet.paste(cell(load(path)), (4 + c * 304, 22 + r * 222))
        draw.text((6, 6 + r * 222), "%s   (referans | once | sonra)" % name, fill=(230, 230, 230))
    path = "%s_%d.png" % (out, s // per_sheet + 1)
    sheet.save(path)
    print(path)
