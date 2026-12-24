"""Per-page context handed to the templates: links, language helpers and formatted values."""
import html
import json
import posixpath
from urllib.parse import quote

from markupsafe import Markup, escape

from . import i18n, md

NUM_EN = {2: "two", 3: "three", 4: "four", 5: "five", 6: "six"}
NUM_JA = {2: "2つの", 3: "3つの", 4: "4つの"}
NUM_ZH = {2: "两", 3: "三", 4: "四", 5: "五", 6: "六"}
ZH_MEASURE = {"strings": "把", "woodwind": "支", "brass": "支", "keyboard": "台", "plucked": "把", "percussion": "位", "voice": "位"}
NAMED = [  # (multiset, en, ja, zh)
    ({"violin": 2, "viola": 1, "cello": 1}, "string quartet", "弦楽四重奏", "弦乐四重奏"),
    ({"orchestra": 1}, "orchestra", "管弦楽", "管弦乐队"),
]


class Page:
    def __init__(self, b, route, lang, *, kind, title=None, description=None, og=None, noindex=False,
                 langs=None, section=None, jsonld=None, body_class=""):
        self.b, self.S, self.route, self.lang = b, b.store, route, lang
        self.kind, self.page_title, self.noindex = kind, title, noindex or b.preview
        self.section = section
        self.langs = langs or i18n.LANGS
        self.out_rel = self.path_for(route, lang)
        self.dir = posixpath.dirname(self.out_rel)
        self.html_lang = i18n.HTML_LANG[lang]
        self._description = description
        self.og = og
        self.jsonld = jsonld or []
        self.body_class = body_class
        self.preview = b.preview

    # ---------------------------------------------------------------- paths
    @staticmethod
    def path_for(route, lang):
        r = route.strip("/")
        if r.endswith(".html"):
            return i18n.PREFIX[lang] + r
        return i18n.PREFIX[lang] + (r + "/" if r else "") + "index.html"

    def rel(self, target_file):
        """Relative link from this page to a file path in the output root."""
        r = posixpath.relpath(target_file, self.dir or ".")
        return r

    def href(self, route, lang=None, frag=""):
        lang = lang or self.lang
        target = self.path_for(route, lang)
        if self.b.link_style == "file":
            out = self.rel(target)
        else:
            d = posixpath.dirname(target)
            out = posixpath.relpath(d or ".", self.dir or ".")
            out = "./" if out == "." else out + "/"
        return out + (("#" + frag) if frag else "")

    def asset(self, path):
        return self.rel(path)

    def abs(self, route, lang=None):
        lang = lang or self.lang
        return self.b.base_url + "/" + i18n.PREFIX[lang] + route.lstrip("/")

    @property
    def canonical(self):
        return self.abs(self.route)

    @property
    def alternates(self):
        out = [(i18n.HTML_LANG[l], self.abs(self.route, l)) for l in self.langs]
        out.append(("x-default", self.abs(self.route, "en")))
        return out

    def lang_links(self):
        return [{"lang": l, "label": i18n.LANG_LABEL[l], "href": self.href(self.route if l in self.langs else "/", l), "current": l == self.lang,
                 "html_lang": i18n.HTML_LANG[l]} for l in i18n.LANGS]

    # ---------------------------------------------------------------- text
    def t(self, key, **kw):
        return self.b.strings.t(key, self.lang, **kw)

    def L(self, field, tag="span", cls=None, block=False):
        """A localised field as HTML, marked with its real language and, in previews, as a draft."""
        text, actual, draft = i18n.loc(field, self.lang, allow_draft=self.preview)
        if not text:
            return Markup("")
        attrs = ""
        if actual != self.lang:
            attrs += f' lang="{i18n.HTML_LANG[actual]}"'
        classes = [c for c in [cls, "is-draft" if draft else None] if c]
        if classes:
            attrs += f' class="{" ".join(classes)}"'
        if draft:
            attrs += f' title="{escape(self.t("misc.draft"))}"'
        inner = md.render(text) if block else escape(text)
        tag = "div" if block else tag
        if not attrs and not block:
            return Markup(inner)
        return Markup(f"<{tag}{attrs}>{inner}</{tag}>")

    def text(self, field):
        return i18n.loc(field, self.lang, allow_draft=self.preview)[0] or ""

    def name_of(self, named):
        """Names/titles stored as {original, originalLang, en, ja, zh}."""
        if not named:
            return Markup("")
        if isinstance(named, str):
            return escape(named)
        original, olang, translation, alt = i18n.title_parts(named, self.lang)
        if translation:
            return escape(translation)
        if olang != self.lang:
            return Markup(f'<span lang="{i18n.HTML_LANG.get(olang, olang)}">{escape(original)}</span>')
        return escape(original)

    def name_plain(self, named):
        if not named:
            return ""
        if isinstance(named, str):
            return named
        original, olang, translation, alt = i18n.title_parts(named, self.lang)
        return translation or original

    def work_title(self, w, alt=True):
        o = escape(w["title"]["original"])
        out = f'<span class="wt">{o}</span>'
        if alt and w["title"].get("alt"):
            a = w["title"]["alt"]
            out += f' <span class="wt-alt" lang="{i18n.HTML_LANG.get(a.get("lang", "ja"), "ja")}">{escape(a["text"])}</span>'
        return Markup(out)

    def work_title_plain(self, w):
        t = w["title"]["original"]
        if w["title"].get("alt"):
            t += " / " + w["title"]["alt"]["text"]
        return t

    def players_list(self, w):
        players = w.get("players", [])
        counts = {}
        for p in players:
            counts[p["instrument"]] = counts.get(p["instrument"], 0) + p.get("count", 1)
        for multiset, en, ja, zh in NAMED:
            if counts == multiset:
                return [{"en": en, "ja": ja, "zh": zh}[self.lang]]
        out = []
        for p in sorted(players, key=lambda p: self.S.instruments[p["instrument"]]["order"]):
            ins = self.S.instruments[p["instrument"]]
            name = ins["name"][self.lang]
            n = p.get("count", 1)
            if n > 1:
                if self.lang == "en":
                    name = f"{NUM_EN.get(n, n)} {name}s"
                elif self.lang == "ja":
                    name = f"{NUM_JA.get(n, str(n) + 'つの')}{name}"
                else:
                    name = f"{NUM_ZH.get(n, n)}{ZH_MEASURE.get(ins['family'], '位')}{name}"
            if p.get("doubles"):
                d = [self.S.instruments[x]["name"][self.lang] for x in p["doubles"]]
                name += {"en": f" (doubling {', '.join(d)})", "ja": f"（持ち替え：{'、'.join(d)}）", "zh": f"（兼{'、'.join(d)}）"}[self.lang]
            out.append(name)
        return out

    def instrumentation(self, w):
        """Short form for lists: 'flute, piano' / 'string quartet'."""
        if w.get("forText"):
            return self.text(w["forText"])
        sep = ", " if self.lang == "en" else "、"
        return sep.join(self.players_list(w))

    def for_text(self, w):
        """Long form for title blocks: 'for flute and piano'."""
        if w.get("forText"):
            return self.text(w["forText"])
        if w.get("form"):
            return self.text(w["form"])
        if w.get("arrangement"):
            return self.text(w["arrangement"]["for"])
        items = self.players_list(w)
        joined = i18n.join_list(items, self.lang, self.b.strings)
        if not joined:
            return ""
        return {"en": f"for {joined}", "ja": f"{joined}のための", "zh": f"为{joined}而作"}[self.lang]

    def dur(self, w_or_dur):
        d = w_or_dur.get("duration") if isinstance(w_or_dur, dict) and "duration" in w_or_dur else w_or_dur
        return i18n.duration(d, self.b.strings, self.lang)

    def dur_seconds(self, sec, approx=False):
        return i18n.duration({"seconds": sec, "approx": approx}, self.b.strings, self.lang)

    def date_long(self, d, weekday=True):
        return i18n.date_long(d, self.lang, weekday)

    def date_short(self, d):
        return i18n.date_short(d, self.lang)

    def date_range(self, d1, d2):
        return i18n.date_range(d1, d2, self.lang)

    def weekday(self, d, short=False):
        return i18n.weekday(d, self.lang, short)

    def month(self, m, short=False):
        return i18n.month_name(m, self.lang, short)

    def md(self, field, cls=None):
        text, actual, draft = i18n.loc(field, self.lang, allow_draft=self.preview)
        if not text:
            return Markup(""), None
        body = md.render(text)
        attrs = f' lang="{i18n.HTML_LANG[actual]}"' if actual != self.lang else ""
        c = " ".join(x for x in [cls, "is-draft" if draft else None] if x)
        return Markup(f'<div class="{c}"{attrs}>{body}</div>'), actual

    def lang_name(self, l):
        return i18n.LANG_NAME[l][self.lang]

    def html_lang_of(self, l):
        return i18n.HTML_LANG.get(l, l)

    # ---------------------------------------------------------------- urls of things
    def work_url(self, w, lang=None):
        return self.href(f"/works/{w['slug']}/", lang)

    def concert_url(self, c, lang=None):
        return self.href(f"/concerts/{c['slug']}/", lang)

    def text_url(self, t, lang=None):
        return self.href(t["route"], lang)

    def concert_ics(self, c):
        return self.asset(f"concerts/{c['slug']}/{c['slug']}.ics")

    def mailto(self, subject):
        return f"mailto:{self.S.site['email']}?subject={quote(subject)}"

    # ---------------------------------------------------------------- images
    def picture(self, rel, alt, sizes="100vw", cls=None, lazy=True, widths=(480, 960, 1600), keep_png=False, ratio=True, fetch_high=False):
        info = self.b.images.get(rel, widths, keep_png)
        webp = ", ".join(f"{self.asset(v[1])} {v[0]}w" for v in info["variants"])
        fb = ", ".join(f"{self.asset(v[2])} {v[0]}w" for v in info["variants"])
        attrs = f'src="{self.asset(info["fallback"])}" srcset="{fb}" sizes="{sizes}" alt="{escape(alt)}" width="{info["w"]}" height="{info["h"]}"'
        attrs += ' loading="lazy" decoding="async"' if lazy else (' fetchpriority="high"' if fetch_high else "")
        style = f' style="aspect-ratio:{info["ratio"]}"' if ratio else ""
        c = f' class="{cls}"' if cls else ""
        return Markup(f'<picture{c}><source type="image/webp" srcset="{webp}" sizes="{sizes}"><img {attrs}{style}></picture>')

    def image_is_wide(self, rel, widths=(360, 720, 1080)):
        """True for a landscape image (wider than tall): poster cards show it whole on a mat."""
        info = self.b.images.get(rel, widths)
        return info["w"] > info["h"]

    def image_size(self, rel):
        info = self.b.images.get(rel, (480, 960))
        return f"{info['w']} × {info['h']}"

    def image_at(self, rel, widths, keep_png=False, want=1400):
        """One fixed-size copy of an image (webp), for pages that draw it themselves."""
        info = self.b.images.get(rel, widths, keep_png)
        vs = sorted(info["variants"], key=lambda v: v[0])
        pick = next((v for v in vs if v[0] >= want), vs[-1])
        return self.asset(pick[1])

    def full_image(self, rel):
        info = self.b.images.get(rel, (480, 960, 1600))
        return self.asset(info["fallback"])

    # ---------------------------------------------------------------- misc
    @property
    def full_title(self):
        name = "Yufei Huang" if self.lang == "en" else ("黄昱斐 Yufei Huang")
        if not self.page_title or self.kind == "home":
            return {"en": "Yufei Huang — composer", "ja": "黄昱斐（コウ・イクヒ）作曲", "zh": "黄昱斐 Yufei Huang｜作曲"}[self.lang]
        return f"{self.page_title} — {name}"

    @property
    def description(self):
        return self._description or self.text(self.S.site["description"])

    def json(self, obj):
        return Markup(json.dumps(obj, ensure_ascii=False).replace("</", "<\\/"))

    def jsonld_tags(self):
        return Markup("".join(f'<script type="application/ld+json">{self.json(x)}</script>' for x in self.jsonld))
