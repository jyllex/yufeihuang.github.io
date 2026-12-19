#!/usr/bin/env python3
"""Builds yufeihuang.art from the files in _build/ into the repository root.

    python3 _build/build.py

Standard library only. See README.md for how the content is organised.
"""
import html
import json
import re
import sys
from pathlib import Path

BUILD = Path(__file__).resolve().parent
ROOT = BUILD.parent
SITE = json.loads((BUILD / "site.json").read_text(encoding="utf-8"))
esc = html.escape


def front_matter(text):
    """Splits '<!--\\nkey: value\\n-->' at the top of a fragment from its body."""
    m = re.match(r"\s*<!--\n(.*?)\n-->\n?", text, re.S)
    meta = {}
    if m:
        for line in m.group(1).splitlines():
            if ":" in line:
                k, v = line.split(":", 1)
                meta[k.strip()] = v.strip()
        text = text[m.end():]
    return meta, text


missing_assets = []


def asset(key):
    a = SITE["assets"][key]
    if (ROOT / a["file"]).exists():
        return "/" + a["file"]
    if key not in missing_assets:
        missing_assets.append(key)
    return a["remote"]  # temporary: still served by the old Squarespace site


def img(key, alt="", cls="", lazy=True):
    a = SITE["assets"][key]
    attrs = f'src="{esc(asset(key))}" alt="{esc(alt)}" width="{a["w"]}" height="{a["h"]}"'
    if lazy:
        attrs += ' loading="lazy" decoding="async"'
    if cls:
        attrs += f' class="{cls}"'
    return f"<img {attrs}>"


def events_html():
    out = ['<ul class="events">']
    for e in SITE["events"]:
        out.append('<li class="event">')
        if e.get("image"):
            out.append(img(e["image"], e.get("image_alt", "")))
        out.append(f'<h3 lang="ja">{esc(e["title"])}</h3>')
        out.append(f'<p lang="ja">{esc(e["date"])}</p>')
        out.append(f'<p lang="ja">{esc(e["venue"])}</p>')
        if e.get("tag"):
            out.append(f'<p><strong>{esc(e["tag"])}</strong></p>')
        out.append(f'<p>{esc(e["piece"])}</p>')
        if e.get("info"):
            out.append(f'<a class="info" href="{esc(e["info"])}">Info</a>')
        out.append("</li>")
    out.append("</ul>")
    return "\n".join(out)


def posts():
    items = []
    for f in sorted((BUILD / "diary").glob("*.html"), reverse=True):
        meta, body = front_matter(f.read_text(encoding="utf-8"))
        meta["body"] = body
        meta["path"] = f'/blog/{meta["slug"]}/'
        items.append(meta)
    return items


def posts_html(items):
    out = ['<ul class="posts">']
    for p in items:
        out.append('<li class="post-card">')
        if p.get("thumb"):
            out.append(f'<a class="thumb" href="{p["path"]}" tabindex="-1" aria-hidden="true">{img(p["thumb"], "")}</a>')
        out.append(f'<div><time datetime="{p["date"]}">{esc(p["date_label"])}</time>')
        out.append(f'<h2><a href="{p["path"]}">{esc(p["title"])}</a></h2>')
        out.append(f'<a href="{p["path"]}">Read More</a></div></li>')
    out.append("</ul>")
    return "\n".join(out)


def expand(body, extra=None):
    """Replaces {{asset:key}}, {{img:key|alt}}, {{events}}, {{posts}} tokens."""
    extra = extra or {}
    body = re.sub(r"\{\{asset:([\w-]+)\}\}", lambda m: esc(asset(m.group(1))), body)
    body = re.sub(r"\{\{img:([\w-]+)\|([^}]*)\}\}", lambda m: img(m.group(1), m.group(2)), body)
    body = re.sub(r"\{\{heroimg:([\w-]+)\|([^}]*)\}\}", lambda m: img(m.group(1), m.group(2), lazy=False), body)
    for k, v in extra.items():
        body = body.replace("{{" + k + "}}", v)
    return body


def layout(path, title, body, section="", description=""):
    full_title = SITE["title"] if path == "/" else f'{title} — {SITE["title"]}'
    nav = "".join(
        f'<a href="{n["href"]}"{" aria-current=\"page\"" if n["href"] == section else ""}>{esc(n["label"])}</a>'
        for n in SITE["nav"])
    social = "".join(f'<a href="{s["href"]}" rel="me">{esc(s["label"])}</a>' for s in SITE["social"])
    desc = description or SITE["description"]
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{esc(full_title)}</title>
<meta name="description" content="{esc(desc)}">
<link rel="canonical" href="{SITE["url"]}{path}">
<meta property="og:title" content="{esc(full_title)}">
<meta property="og:type" content="website">
<meta property="og:url" content="{SITE["url"]}{path}">
<link rel="preload" href="/assets/fonts/work-sans-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/assets/css/site.css">
</head>
<body>
<a class="skip" href="#content">Skip to content</a>
<header class="site-header">
<div class="social">{social}</div>
<div class="brand"><a class="site-title" href="/">{esc(SITE["title"])}</a>
<nav class="site-nav" aria-label="Main">{nav}</nav></div>
<div class="spacer"></div>
</header>
<main id="content">
{body.strip()}
</main>
<footer class="site-footer">
<p><strong>Contact:</strong> <a href="mailto:{SITE["email"]}">{SITE["email"]}</a></p>
<div class="social">{social}</div>
</footer>
</body>
</html>
"""


def write(path, text):
    """path is a site path like '/works/' -> works/index.html"""
    target = ROOT / path.strip("/") / "index.html" if path.endswith("/") else ROOT / path.strip("/")
    target.parent.mkdir(parents=True, exist_ok=True)
    base = SITE.get("base", "")
    if base and target.suffix == ".html":
        # While the site is previewed at <user>.github.io/<repo>/, every root-relative
        # link needs the repository name in front. Set "base" to "" for the real domain.
        text = re.sub(r'(href|src)="/(?!/)', lambda m: m.group(1) + '="' + base + "/", text)
        text = text.replace('content="0; url=/"', 'content="0; url=' + base + '/"')
    target.write_text(text, encoding="utf-8")
    return target


def main():
    written = []
    all_posts = posts()
    extra = {"events": events_html(), "posts": posts_html(all_posts)}

    for f in sorted((BUILD / "pages").glob("*.html")):
        meta, body = front_matter(f.read_text(encoding="utf-8"))
        path = meta["path"]
        page = layout(path, meta.get("title", ""), expand(body, extra),
                      section=meta.get("section", ""), description=meta.get("description", ""))
        if path == "/404.html":
            page = page.replace(f'<link rel="canonical" href="{SITE["url"]}/404.html">\n', '<meta name="robots" content="noindex">\n')
        write(path, page)
        if path != "/404.html":
            written.append(path)

    for p in all_posts:
        body = (f'<article class="post prose"><time datetime="{p["date"]}">{esc(p["date_label"])}</time>\n'
                f'<h1>{esc(p["title"])}</h1>\n{expand(p["body"]).strip()}\n'
                f'<a class="back" href="/blog/">← Diary</a></article>')
        write(p["path"], layout(p["path"], p["title"], body, section="/blog/", description=p.get("description", "")))
        written.append(p["path"])

    # the old site also answered at /home
    write("/home/", '<!DOCTYPE html><meta charset="utf-8"><title>Yufei Huang</title>'
                    f'<link rel="canonical" href="{SITE["url"]}/"><meta http-equiv="refresh" content="0; url=/">'
                    '<a href="/">Yufei Huang</a>\n')

    urls = "\n".join(f"  <url><loc>{SITE['url']}{p}</loc></url>" for p in sorted(written))
    write("/sitemap.xml", f'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n{urls}\n</urlset>\n')
    write("/robots.txt", f"User-agent: *\nAllow: /\nSitemap: {SITE['url']}/sitemap.xml\n")

    print(f"built {len(written)} pages")
    if missing_assets:
        print("WARNING: these files are not in the repository yet and still load from the old Squarespace site:")
        for k in missing_assets:
            print("   ", SITE["assets"][k]["file"])
        if "--strict" in sys.argv:
            sys.exit(1)


if __name__ == "__main__":
    main()
