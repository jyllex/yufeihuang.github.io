"""Image derivatives, link-preview (Open Graph) images and QR codes."""
import hashlib
import re
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont, ImageOps

PAPER = (245, 241, 232)
INK = (37, 36, 32)
INK2 = (111, 106, 97)
RULE = (203, 196, 182)
ACCENT = (120, 59, 56)


class Images:
    """Responsive copies of the originals in media/. Originals are never modified."""

    def __init__(self, repo: Path, out_root: Path):
        self.repo, self.out = repo, out_root
        self.cache = {}

    def get(self, rel, widths=(480, 960, 1600), keep_png=False):
        key = (rel, tuple(widths))
        if key in self.cache:
            return self.cache[key]
        src = self.repo / rel
        im = Image.open(src)
        im = ImageOps.exif_transpose(im)
        w0, h0 = im.size
        stem = re.sub(r"[^a-z0-9-]+", "-", Path(rel).stem.lower()).strip("-")
        digest = hashlib.sha1(src.read_bytes()).hexdigest()[:8]
        out_dir = self.out / "assets" / "img"
        out_dir.mkdir(parents=True, exist_ok=True)
        variants = []
        fallback_ext = "png" if (keep_png or im.mode in ("L", "LA", "P") and src.suffix.lower() == ".png") else "jpg"
        for w in sorted({min(w, w0) for w in widths}):
            h = round(h0 * w / w0)
            base = f"{stem}-{w}.{digest}"
            webp, fb = out_dir / f"{base}.webp", out_dir / f"{base}.{fallback_ext}"
            if not webp.exists() or not fb.exists():
                r = im.resize((w, h), Image.LANCZOS) if w != w0 else im.copy()
                if fallback_ext == "png":
                    r = r.convert("L")
                    r.save(webp, "WEBP", lossless=True, method=4)
                    r.save(fb, "PNG")
                else:
                    r = r.convert("RGB")
                    r.save(webp, "WEBP", quality=80, method=4)
                    r.save(fb, "JPEG", quality=84, progressive=True)
            variants.append((w, f"assets/img/{base}.webp", f"assets/img/{base}.{fallback_ext}"))
        info = {"w": w0, "h": h0, "variants": variants, "fallback": variants[-1][2], "small": variants[0][2],
                "ratio": f"{w0} / {h0}"}
        self.cache[key] = info
        return info


# ------------------------------------------------------------------ link previews

def _font(cache: Path, name, size):
    return ImageFont.truetype(str(cache / name), size)


def _has_cjk(s):
    return any(ord(c) > 0x2E7F for c in s)


def _wrap(draw, text, font, width):
    lines, line = [], ""
    tokens = list(text) if _has_cjk(text) else text.split(" ")
    joiner = "" if _has_cjk(text) else " "
    for tok in tokens:
        trial = (line + joiner + tok) if line else tok
        if draw.textlength(trial, font=font) <= width:
            line = trial
        else:
            if line:
                lines.append(line)
            line = tok
    if line:
        lines.append(line)
    return lines


def og_image(cache: Path, out: Path, *, title, kicker="Yufei Huang", lines=(), side=None, side_kind=None):
    """1200×630 typographic card. `side` is an image path (a flyer or a notation fragment)."""
    W, H, M = 1200, 630, 72
    im = Image.new("RGB", (W, H), PAPER)
    d = ImageDraw.Draw(im)
    text_w = W - 2 * M
    if side is not None:
        s = Image.open(side)
        s = ImageOps.exif_transpose(s)
        if side_kind == "flyer":
            s = s.convert("RGB")
            sh = H - 2 * 48
            sw = round(s.width * sh / s.height)
            s = s.resize((sw, sh), Image.LANCZOS)
            im.paste(s, (W - 48 - sw, 48))
            d.rectangle([W - 48 - sw, 48, W - 48 - 1, 48 + sh - 1], outline=RULE)
            text_w = W - M - sw - 48 - 56
        else:  # notation fragment: printed onto the paper with a multiply blend
            s = s.convert("L")
            fw = W - 2 * M
            fh = round(s.height * fw / s.width)
            s = s.resize((fw, fh), Image.LANCZOS)
            band = Image.new("RGB", (fw, fh), PAPER)
            ink = Image.new("RGB", (fw, fh), INK)
            band = Image.composite(band, ink, s)
            y = H - M - fh
            im.paste(band, (M, y))
    f_kick = _font(cache, "LibreBodoni[wght].ttf", 30)
    d.text((M, M - 6), kicker, font=f_kick, fill=INK)
    d.line([(M, M + 44), (M + 64, M + 44)], fill=ACCENT, width=2)
    size = 70
    while True:
        f_title = _font(cache, "ShipporiMincho-Regular.ttf" if _has_cjk(title) else "LibreBodoni[wght].ttf", size)
        tl = _wrap(d, title, f_title, text_w)
        if len(tl) <= 3 or size <= 40:
            break
        size -= 6
    y = M + 90
    for l in tl[:3]:
        d.text((M, y), l, font=f_title, fill=INK)
        y += round(size * 1.12)
    y += 14
    for i, l in enumerate(lines):
        if not l:
            continue
        cjk = _has_cjk(l)
        f = _font(cache, "ShipporiMincho-Regular.ttf" if cjk else ("EBGaramond-Italic[wght].ttf" if i == 0 else "EBGaramond[wght].ttf"), 31)
        for wl in _wrap(d, l, f, text_w)[:2]:
            d.text((M, y), wl, font=f, fill=INK2 if i else INK)
            y += 42
    d.text((M, H - 58), "yufeihuang.art", font=_font(cache, "EBGaramond[wght].ttf", 24), fill=INK2) if side_kind != "fragment" else None
    out.parent.mkdir(parents=True, exist_ok=True)
    im.save(out, "JPEG", quality=86)


def qr(url, out_stem: Path):
    import segno
    q = segno.make(url, error="m")
    out_stem.parent.mkdir(parents=True, exist_ok=True)
    q.save(str(out_stem) + ".svg", scale=10, border=4, dark="#252420", light="#ffffff", xmldecl=False, svgclass=None, lineclass=None)
    q.save(str(out_stem) + ".png", scale=24, border=4, dark="#252420", light="#ffffff")
