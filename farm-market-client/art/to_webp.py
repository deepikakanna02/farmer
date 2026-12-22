"""PNG renders -> webp in the web app. Spin frames of one crop share one crop box so the vegetable does not jump."""

from concurrent.futures import ThreadPoolExecutor
import os, glob
from PIL import Image

A = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "public")
POOL = ThreadPoolExecutor(4)


def save(im, p, q):
    os.makedirs(os.path.dirname(p), exist_ok=True)

    def go():
        im.save(p + ".part", "WEBP", quality=q, method=5)
        os.replace(p + ".part", p)

    POOL.submit(go)


def new(src, dst):
    return not os.path.exists(dst) or os.path.getmtime(dst) < os.path.getmtime(src)


for d in glob.glob("out/spin/*"):
    c = os.path.basename(d)
    fs = sorted(glob.glob(d + "/*.png"))
    for f in fs:
        n = os.path.basename(f)[:-4]
        l = f"{A}/spin/{c}/l/{n}.webp"
        if not new(f, l):
            continue
        try:
            im = Image.open(f)
            im.load()
        except Exception:
            continue
        save(im, l, 80)
        save(im.resize((440, 528), Image.LANCZOS), f"{A}/spin/{c}/s/{n}.webp", 76)
for f in glob.glob("out/pour/*.png"):
    n = os.path.basename(f)[:-4]
    l = f"{A}/pour/l/{n}.webp"
    if new(f, l):
        try:
            im = Image.open(f)
            im.load()
        except Exception:
            continue
        save(im, l, 78)
        save(im.resize((540, 660), Image.LANCZOS), f"{A}/pour/s/{n}.webp", 74)
for f in glob.glob("out/tiles/*.png"):
    l = f"{A}/tiles/{os.path.basename(f)[:-4]}.webp"
    if new(f, l):
        save(Image.open(f).convert("RGB"), l, 84)
for f in glob.glob("out/crops/*.png"):
    n = os.path.basename(f)[:-4]
    l = f"{A}/crops/{n}.webp"
    if new(f, l):
        im = Image.open(f).convert("RGB")
        save(im, l, 78)
        save(im.resize((420, 525), Image.LANCZOS), f"{A}/crops/{n}-s.webp", 76)
if os.path.exists("out/stall.png") and new("out/stall.png", A + "/stall.webp"):
    im = Image.open("out/stall.png").convert("RGB")
    save(im, A + "/stall.webp", 80)
    save(im.resize((900, 540), Image.LANCZOS), A + "/stall-s.webp", 78)

POOL.shutdown()
