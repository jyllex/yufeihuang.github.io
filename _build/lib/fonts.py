"""Self-hosted web fonts, subset at build time.

Latin faces are cut to the standard Latin / Latin Extended ranges, keeping every OpenType
feature (small caps, old-style and tabular figures). Japanese and Chinese faces are cut to
exactly the characters the built pages use, split into small files by how often the
characters occur, so an English page that only shows 黄昱斐 downloads a few kilobytes.

Source files are fetched once from pinned commits into _build/.cache/fonts/ (not committed).
All faces are under the SIL Open Font License; the licences are copied next to the output.
"""
import hashlib
import io
import shutil
import urllib.request
from collections import Counter
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

GF = "https://raw.githubusercontent.com/google/fonts/ba5b6e57f9ba58c967fbe54dafb5eaa12fcc77c9/"
BRAVURA = "https://raw.githubusercontent.com/steinbergmedia/bravura/master/redist/"
SOURCES = {
    "LibreBodoni[wght].ttf": GF + "ofl/librebodoni/LibreBodoni%5Bwght%5D.ttf",
    "LibreBodoni-Italic[wght].ttf": GF + "ofl/librebodoni/LibreBodoni-Italic%5Bwght%5D.ttf",
    "EBGaramond[wght].ttf": GF + "ofl/ebgaramond/EBGaramond%5Bwght%5D.ttf",
    "EBGaramond-Italic[wght].ttf": GF + "ofl/ebgaramond/EBGaramond-Italic%5Bwght%5D.ttf",
    "IBMPlexMono-Regular.ttf": GF + "ofl/ibmplexmono/IBMPlexMono-Regular.ttf",
    "ShipporiMincho-Regular.ttf": GF + "ofl/shipporimincho/ShipporiMincho-Regular.ttf",
    "ShipporiMincho-SemiBold.ttf": GF + "ofl/shipporimincho/ShipporiMincho-SemiBold.ttf",
    "NotoSerifSC[wght].ttf": GF + "ofl/notoserifsc/NotoSerifSC%5Bwght%5D.ttf",
    "BravuraText.otf": BRAVURA + "otf/BravuraText.otf",
    "OFL-librebodoni.txt": GF + "ofl/librebodoni/OFL.txt",
    "OFL-ebgaramond.txt": GF + "ofl/ebgaramond/OFL.txt",
    "OFL-ibmplexmono.txt": GF + "ofl/ibmplexmono/OFL.txt",
    "OFL-shipporimincho.txt": GF + "ofl/shipporimincho/OFL.txt",
    "OFL-notoserifsc.txt": GF + "ofl/notoserifsc/OFL.txt",
    "OFL-bravura.txt": BRAVURA + "OFL.txt",
}

LATIN = "U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2190-2193,U+2212,U+2215,U+2248,U+FEFF,U+FFFD"
LATIN_EXT = "U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF"
MUSIC = "U+266D-266F"

# family, style, weight range, source, subsets
LATIN_FACES = [
    ("YH Bodoni", "normal", (400, 600), "LibreBodoni[wght].ttf", ["latin", "latin-ext"]),
    ("YH Bodoni", "italic", (400, 600), "LibreBodoni-Italic[wght].ttf", ["latin"]),
    ("YH Garamond", "normal", (400, 600), "EBGaramond[wght].ttf", ["latin", "latin-ext"]),
    ("YH Garamond", "italic", (400, 600), "EBGaramond-Italic[wght].ttf", ["latin", "latin-ext"]),
    ("YH Mono", "normal", (400, 400), "IBMPlexMono-Regular.ttf", ["latin"]),
    ("YH Music", "normal", (400, 400), "BravuraText.otf", ["music"]),
]
CJK_FACES = [
    ("YH Mincho", 400, "ShipporiMincho-Regular.ttf", "ja"),
    ("YH Mincho", 600, "ShipporiMincho-SemiBold.ttf", "ja"),
    ("YH Song", 400, "NotoSerifSC[wght].ttf", "zh"),
    ("YH Song", 600, "NotoSerifSC[wght].ttf", "zh"),
]
PRELOAD = [("YH Garamond", "normal", "latin"), ("YH Bodoni", "normal", "latin")]


def fetch(cache: Path):
    cache.mkdir(parents=True, exist_ok=True)
    for name, url in SOURCES.items():
        p = cache / name
        if not p.exists():
            print(f"  fetching {name}")
            with urllib.request.urlopen(url, timeout=300) as r:
                p.write_bytes(r.read())
    return cache


def _ranges(spec):
    out = set()
    for part in spec.split(","):
        part = part.strip()[2:]
        if "-" in part:
            a, b = part.split("-")
            out.update(range(int(a, 16), int(b, 16) + 1))
        else:
            out.add(int(part, 16))
    return out


def _unicode_range(cps):
    cps = sorted(cps)
    out, start, prev = [], None, None
    for c in cps:
        if start is None:
            start = prev = c
        elif c == prev + 1:
            prev = c
        else:
            out.append((start, prev))
            start = prev = c
    if start is not None:
        out.append((start, prev))
    return ",".join(f"U+{a:X}" if a == b else f"U+{a:X}-{b:X}" for a, b in out)


def _subset(src: Path, unicodes, wght=None):
    font = TTFont(src, lazy=False, recalcTimestamp=False)
    opts = subset.Options()
    opts.layout_features = ["*"]
    opts.name_IDs = ["*"]
    opts.notdef_outline = True
    opts.hinting = False
    opts.desubroutinize = True
    sub = subset.Subsetter(opts)
    sub.populate(unicodes=unicodes)
    sub.subset(font)
    if wght is not None and "fvar" in font:
        lo, hi = wght
        font = instancer.instantiateVariableFont(font, {"wght": lo if lo == hi else (lo, hi)})
    font.recalcTimestamp = False          # identical input -> identical file (no churn in git)
    font.flavor = "woff2"
    buf = io.BytesIO()
    font.save(buf)
    return buf.getvalue()


def _write(data, out_dir: Path, stem):
    h = hashlib.sha1(data).hexdigest()[:10]
    name = f"{stem}.{h}.woff2"
    (out_dir / name).write_bytes(data)
    return name


def build(cache: Path, out_dir: Path, cjk_text: dict, url_prefix="../fonts/"):
    """Returns (css, preload_files, report). cjk_text maps 'ja'/'zh' to a Counter of characters."""
    fetch(cache)
    if out_dir.exists():
        shutil.rmtree(out_dir)
    out_dir.mkdir(parents=True)
    css, preload, report = [], [], []
    for family, style, wght, src, subsets in LATIN_FACES:
        for sname in subsets:
            spec = {"latin": LATIN, "latin-ext": LATIN_EXT, "music": MUSIC}[sname]
            data = _subset(cache / src, _ranges(spec), wght)
            stem = f"{family.split()[1].lower()}-{style}-{sname}"
            name = _write(data, out_dir, stem)
            report.append((name, len(data)))
            weight = f"{wght[0]} {wght[1]}" if wght[0] != wght[1] else str(wght[0])
            css.append("@font-face{font-family:\"%s\";font-style:%s;font-weight:%s;font-display:swap;"
                       "src:url(%s%s) format(\"woff2\");unicode-range:%s}" % (family, style, weight, url_prefix, name, spec))
            if (family, style, sname) in PRELOAD:
                preload.append(name)
    for family, weight, src, lang in CJK_FACES:
        counts = cjk_text.get(lang, Counter())
        chars = [c for c, _ in counts.most_common() if ord(c) > 0x2E7F or 0x3000 <= ord(c) <= 0x30FF or 0xFF00 <= ord(c) <= 0xFFEF]
        if not chars:
            continue
        name_chars = [c for c in "黄昱斐" if c in chars]
        rest = [c for c in chars if c not in name_chars]
        chunks = ([name_chars] if name_chars else []) + [rest[i:i + 400] for i in range(0, len(rest), 400)]
        tt = TTFont(cache / src, lazy=True)
        cmap = tt.getBestCmap()
        for k, chunk in enumerate(chunks):
            cps = {ord(c) for c in chunk if ord(c) in cmap}
            if not cps:
                continue
            data = _subset(cache / src, cps, (weight, weight))
            stem = f"{family.split()[1].lower()}-{weight}-{k}"
            name = _write(data, out_dir, stem)
            report.append((name, len(data)))
            css.append("@font-face{font-family:\"%s\";font-style:normal;font-weight:%d;font-display:swap;"
                       "src:url(%s%s) format(\"woff2\");unicode-range:%s}" % (family, weight, url_prefix, name, _unicode_range(cps)))
    for lic in [n for n in SOURCES if n.startswith("OFL-")]:
        shutil.copy(cache / lic, out_dir / lic)
    return "\n".join(css) + "\n", preload, report
