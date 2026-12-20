#!/usr/bin/env python3
"""Cut a fragment of real notation out of a published score PDF.

    python3 _build/tools/score_fragment.py SCORE.pdf PAGE X0 Y0 X1 Y1 OUT.png [--dpi 300] [--width 2000]

PAGE counts from 1 (PDF page, not the printed page number). X0 Y0 X1 Y1 are fractions
of the page (0–1, from the top left). The result is a greyscale PNG with the paper left
white, so the site can print it onto its own paper colour with mix-blend-mode: multiply.

Only ever use this on the owner's own engraved scores: the site never draws imitation
notation. Needs pdftoppm (poppler) and Pillow.
"""
import argparse
import subprocess
import tempfile
from pathlib import Path

from PIL import Image, ImageOps


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("pdf")
    ap.add_argument("page", type=int)
    ap.add_argument("x0", type=float)
    ap.add_argument("y0", type=float)
    ap.add_argument("x1", type=float)
    ap.add_argument("y1", type=float)
    ap.add_argument("out")
    ap.add_argument("--dpi", type=int, default=300)
    ap.add_argument("--width", type=int, default=2000, help="maximum output width in pixels")
    a = ap.parse_args()
    with tempfile.TemporaryDirectory() as tmp:
        stem = Path(tmp) / "p"
        subprocess.run(["pdftoppm", "-r", str(a.dpi), "-gray", "-png", "-f", str(a.page), "-l", str(a.page),
                        "-singlefile", a.pdf, str(stem)], check=True)
        im = Image.open(str(stem) + ".png").convert("L")
    w, h = im.size
    im = im.crop((round(a.x0 * w), round(a.y0 * h), round(a.x1 * w), round(a.y1 * h)))
    if im.width > a.width:
        im = im.resize((a.width, round(im.height * a.width / im.width)), Image.LANCZOS)
    # Lift near-white paper to pure white so the multiply blend shows the site's paper.
    im = im.point(lambda v: 255 if v > 238 else v)
    im = ImageOps.autocontrast(im, cutoff=0)
    Path(a.out).parent.mkdir(parents=True, exist_ok=True)
    im.save(a.out, optimize=False)
    print(a.out, im.size)


if __name__ == "__main__":
    main()
