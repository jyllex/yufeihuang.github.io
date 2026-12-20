"""A deliberately small Markdown subset for programme notes and other prose.

    blank line        new paragraph
    single newline    line break (poems, movement headings)
    ### Heading       h3
    *italic*  **bold**  [text](https://…)
    <ja>…</ja> <zh>…</zh> <en>…</en>   a span in another language (sets lang and font)

Everything else is escaped, so content files cannot inject markup.
"""
import html
import re

from markupsafe import Markup

LANG_ATTR = {"ja": "ja", "zh": "zh-Hans", "en": "en"}


def _inline(text):
    t = html.escape(text, quote=False)
    t = re.sub(r"&lt;(ja|zh|en)&gt;(.+?)&lt;/\1&gt;", lambda m: f'<span lang="{LANG_ATTR[m.group(1)]}">{m.group(2)}</span>', t)
    t = re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", t)
    t = re.sub(r"(?<![\w*])\*(?!\s)(.+?)(?<!\s)\*(?![\w*])", r"<em>\1</em>", t)

    def link(m):
        label, href = m.group(1), m.group(2)
        if not re.match(r"^(https?://|mailto:|/|#|\.\.?/)", href):
            return m.group(0)
        ext = ' rel="noopener"' if href.startswith("http") else ""
        return f'<a href="{html.escape(href)}"{ext}>{label}</a>'

    t = re.sub(r"\[([^\]]+)\]\(([^)\s]+)\)", link, t)
    return t


def render(text, cls=None):
    if not text:
        return Markup("")
    out = []
    for block in re.split(r"\n\s*\n", text.strip()):
        lines = block.split("\n")
        if lines[0].startswith("### "):
            out.append(f"<h3>{_inline(lines[0][4:])}</h3>")
            lines = lines[1:]
            if not lines:
                continue
        out.append("<p>" + "<br>".join(_inline(l) for l in lines) + "</p>")
    body = "\n".join(out)
    return Markup(f'<div class="{cls}">{body}</div>' if cls else body)


def plain(text, limit=None):
    """Markdown to plain text (for meta descriptions and calendar files)."""
    if not text:
        return ""
    t = re.sub(r"</?(ja|zh|en)>", "", text)
    t = re.sub(r"\*\*?(.+?)\*\*?", r"\1", t)
    t = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", t)
    t = re.sub(r"^### ", "", t, flags=re.M)
    t = re.sub(r"\s+", " ", t).strip()
    if limit and len(t) > limit:
        cut = t[:limit].rsplit(" ", 1)[0]
        t = cut.rstrip(",;:—– ") + "…"
    return t
