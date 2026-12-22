"""Watermarked preview pages of an original score (owner's rule, Dec 2026: the full PDFs of
original works are not published; the site shows a few pages with a watermark).

    python3 _build/tools/score_preview.py <score.pdf> <slug> <page> [<page> ...]

Writes media/score-previews/<slug>/pNN.jpg (1600 px wide) for the chosen 1-based pages and
prints the JSON to put in the work's "scores" entry. The source PDF is NOT copied anywhere:
keep it off the public repository.
"""
import json, math, sys
from pathlib import Path
import pymupdf
from PIL import Image, ImageDraw, ImageFont

REPO = Path(__file__).resolve().parents[2]
FONTS = REPO / "_build" / ".cache" / "fonts"
WIDTH = 1600
INK = (120, 59, 56)          # burgundy from the site palette
EMAIL = json.loads((REPO / "_build" / "content" / "site.json").read_text())["email"]


def font(name, size, wght=None):
    f = ImageFont.truetype(str(FONTS / name), size)
    if wght:
        try:
            f.set_variation_by_axes([wght])
        except Exception:
            pass
    return f


def mark(page_img, page_no, total):
    w, h = page_img.size
    layer = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    # diagonal repeated words, light enough to read the music through
    big = font("LibreBodoni[wght].ttf", int(w * .045), 500)
    word = "PREVIEW  ·  Yufei Huang  ·  "
    tile = Image.new("RGBA", (int(w * 2.2), int(w * .075)), (0, 0, 0, 0))
    ImageDraw.Draw(tile).text((0, 0), word * 6, font=big, fill=INK + (30,))
    tile = tile.rotate(32, expand=True, resample=Image.BICUBIC)
    step = int(h * .19)
    for k in range(-3, 8):
        layer.alpha_composite(tile, (int(-w * .55), int(k * step - tile.height * .35)))
    # a quiet line at the foot of the page
    small = font("IBMPlexMono-Regular.ttf", int(w * .0125))
    note = f"Preview — page {page_no} of {total}   ·   full score on request: {EMAIL}"
    tw = d.textlength(note, font=small)
    d.rectangle([0, h - int(w * .032), w, h], fill=(245, 241, 232, 235))
    d.text(((w - tw) / 2, h - int(w * .026)), note, font=small, fill=INK + (255,))
    out = page_img.convert("RGBA")
    out.alpha_composite(layer)
    return out.convert("RGB")


def main():
    pymupdf.TOOLS.mupdf_display_errors(False)
    src, slug, pages = Path(sys.argv[1]), sys.argv[2], [int(x) for x in sys.argv[3:]]
    doc = pymupdf.open(src)
    out = REPO / "media" / "score-previews" / slug
    out.mkdir(parents=True, exist_ok=True)
    for old in out.glob("p*.jpg"):
        old.unlink()
    files = []
    for n in pages:
        pg = doc[n - 1]
        zoom = WIDTH / pg.rect.width
        pix = pg.get_pixmap(matrix=pymupdf.Matrix(zoom, zoom), alpha=False)
        img = Image.frombytes("RGB", (pix.width, pix.height), pix.samples)
        f = out / f"p{n:02d}.jpg"
        mark(img, n, doc.page_count).save(f, quality=82, optimize=False, progressive=True)
        files.append(str(f.relative_to(REPO)))
    print(json.dumps({"kind": "preview", "pages": doc.page_count, "previewPages": pages, "images": files}))


if __name__ == "__main__":
    main()
