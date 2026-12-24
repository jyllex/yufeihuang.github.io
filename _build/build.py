#!/usr/bin/env python3
"""Build yufeihuang.art.

    python3 _build/build.py                 production build into the repository root
    python3 _build/build.py --preview OUT   private preview with drafts and demo data into OUT
    python3 _build/build.py --check         validate the content only

Options: --no-demo (preview without demo data), --links dir|file, --now 2027-01-01T12:00+09:00

Content lives in _build/content/, templates in _build/templates/, CSS and JavaScript in
_build/static/, interactive composition modules in _build/modules/. Everything the build
writes is listed in _build/state/generated.json so stale files can be removed safely; the
source folders (_build, media, s, docs) are never touched.
"""
import argparse
import datetime as dt
import hashlib
import json
import posixpath
import re
import shutil
import sys
from collections import Counter
from html.parser import HTMLParser
from pathlib import Path

from jinja2 import ChainableUndefined, Environment, FileSystemLoader
from markupsafe import Markup

sys.path.insert(0, str(Path(__file__).resolve().parent))
from lib import fonts, i18n, ics, md  # noqa: E402
from lib.content import Store  # noqa: E402
from lib.media import Images, og_image, qr  # noqa: E402
from lib.site import Page  # noqa: E402

BUILD = Path(__file__).resolve().parent
REPO = BUILD.parent
CONTENT = BUILD / "content"
STATE = BUILD / "state"
KEEP = {"_build", "media", "s", "docs", ".git", ".github", "CNAME", ".nojekyll", "README.md", "AGENTS.md", ".gitignore"}
JS_STRING_KEYS = ["player.", "score.", "cal.", "works.count", "works.countOne", "works.noResults", "works.ensemble", "event.copied",
                  "event.status.", "ticket.", "misc.ca", "misc.close", "concerts.none", "event.copyLink", "event.share", "work.loadVideo", "work.score", "rec."]


class LangText(HTMLParser):
    """Collects the characters shown in Japanese and Chinese, for font subsetting."""

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.stack, self.counts = [], {"ja": Counter(), "zh": Counter()}
        self.skip = 0

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        lang = a.get("lang") or (self.stack[-1] if self.stack else "en")
        if tag in ("script", "style"):
            self.skip += 1
        if tag not in ("br", "img", "meta", "link", "input", "source", "hr", "wbr"):
            self.stack.append(lang)
        for key in ("alt", "title", "aria-label", "placeholder", "content"):
            if a.get(key):
                self._add(a[key], lang)

    def handle_endtag(self, tag):
        if tag in ("script", "style"):
            self.skip = max(0, self.skip - 1)
        if tag not in ("br", "img", "meta", "link", "input", "source", "hr", "wbr") and self.stack:
            self.stack.pop()

    def handle_data(self, data):
        if not self.skip and self.stack:
            self._add(data, self.stack[-1])

    def _add(self, text, lang):
        key = "ja" if lang.startswith("ja") else "zh" if lang.startswith("zh") else None
        if key:
            self.counts[key].update(c for c in text if ord(c) > 0x2000)
        else:  # CJK characters inside an English element fall back to the Chinese face
            self.counts["zh"].update(c for c in text if ord(c) > 0x2E7F)


class Builder:
    def __init__(self, args):
        self.preview = bool(args.preview)
        self.demo = self.preview and not args.no_demo
        self.out = Path(args.preview).resolve() if args.preview else (Path(args.out).resolve() if args.out else REPO)
        self.link_style = args.links or ("file" if self.preview else "dir")
        now = dt.datetime.fromisoformat(args.now) if args.now else None
        self.store = Store(CONTENT, REPO, preview=self.preview, demo=self.demo, now=now)
        self.base_url = self.store.site["url"].rstrip("/")
        self.strings = i18n.Strings(CONTENT / "i18n.json")
        self.images = Images(REPO, self.out)
        self.env = Environment(loader=FileSystemLoader(str(BUILD / "templates")), autoescape=True,
                               trim_blocks=True, lstrip_blocks=True, undefined=ChainableUndefined)
        self.env.filters["plain"] = lambda s, n=None: md.plain(s, n)
        self.pages = {}     # out_rel -> html
        self.files = {}     # out_rel -> bytes | Path
        self.redirects = {}  # out_rel -> target url

    # ------------------------------------------------------------------ helpers
    def render(self, template, page, **ctx):
        tpl = self.env.get_template(template)
        html = tpl.render(p=page, S=self.store, b=self, **ctx)
        self.pages[page.out_rel] = html

    def js_data(self, lang):
        strings = {k: v[lang] or v["en"] for k, v in self.strings.data.items() if any(k.startswith(p) for p in JS_STRING_KEYS)}
        return {"lang": lang, "strings": strings,
                "months": [i18n.month_name(m, lang) for m in range(1, 13)],
                "weekdays": [i18n.weekday(dt.date(2024, 1, d), lang, short=True) for d in range(1, 8)],
                "preview": self.preview}

    def ev(self, c, lang="en"):
        """Calendar event for a concert, in one language."""
        S = self.store
        t = c["_t"]
        v = S.venues.get(c.get("venue")) if c.get("venue") else None
        p = Page(self, "/", lang, kind="x")
        title = p.name_plain(c["title"])
        works = [S.works_all[x["work"]] for x in c.get("performances", []) if x["work"] in S.works_all]
        summary = title
        if c.get("status") == "postponed":
            summary = {"en": "Postponed: ", "ja": "延期：", "zh": "延期："}[lang] + summary
        lines = []
        for perf in c.get("performances", []):
            w = S.works_all.get(perf["work"])
            if not w:
                continue
            line = f"Yufei Huang: {w['title']['original']} ({p.for_text(w)})"
            if perf.get("premiere"):
                line += " — " + p.t(f"event.premiere.{perf['premiere']}")
            perfs = [p.name_plain(x["name"]) for x in S.performers_of(perf)]
            if perfs:
                line += "\n" + ", ".join(perfs)
            lines.append(line)
        if c.get("status") == "postponed":
            lines.append(p.t("event.postponedNote"))
        if c.get("status") == "cancelled":
            lines.append(p.t("event.cancelledNote"))
        if c.get("ticketUrl"):
            lines.append(f"{p.t('event.tickets')}: {c['ticketUrl']}")
        if c.get("online"):
            lines.append(f"{p.t('event.watch')}: {c['online']['url']}")
        location = None
        if v:
            location = p.name_plain(v["name"])
            if v.get("address"):
                location += ", " + p.name_plain(v["address"])
            elif v.get("city"):
                location += ", " + p.text(v["city"])
        elif c.get("online"):
            location = c["online"]["url"]
        status = {"cancelled": "CANCELLED", "postponed": "CANCELLED", "tentative": "TENTATIVE"}.get(c.get("status"), "CONFIRMED")
        all_day = t["start"] is None
        return {"uid": f"{c['id']}@yufeihuang.art", "summary": summary, "description": "\n\n".join(lines),
                "location": location, "url": self.base_url + "/" + i18n.PREFIX[lang] + f"concerts/{c['slug']}/",
                "start": t["start_date"] if all_day else t["start"], "end": t["end_date"] if all_day else t["end"],
                "all_day": all_day, "tz": c.get("timeZone", "Asia/Tokyo"), "status": status,
                "_fingerprint": [title, str(t["start"] or t["start_date"]), str(t["end"] or t["end_date"]), location, status, [w["id"] for w in works]]}

    # ------------------------------------------------------------------ pages
    def build_pages(self):
        S = self.store
        for lang in i18n.LANGS:
            P = lambda route, **kw: Page(self, route, lang, **kw)  # noqa: E731
            self.render("pages/home.html", P("/", kind="home", jsonld=[self.ld_person()]))
            self.render("pages/works.html", P("/works/", kind="works", title=self.strings.t("works.title", lang), section="works"))
            for w in S.works:
                pg = P(f"/works/{w['slug']}/", kind="work", title=w["title"]["original"], section="works",
                       noindex=not w["_listed"], description=self.work_description(w, lang),
                       og=f"assets/og/work-{w['slug']}.jpg")
                pg.jsonld = [self.ld_work(w, pg), self.ld_crumbs(pg, [(self.strings.t("works.title", lang), "/works/"), (w["title"]["original"], None)])]
                self.render("pages/work.html", pg, w=w)
            self.render("pages/concerts.html", P("/concerts/", kind="concerts", title=self.strings.t("concerts.title", lang), section="concerts"))
            self.render("pages/subscribe.html", P("/concerts/subscribe/", kind="subscribe", title=self.strings.t("sub.title", lang), section="concerts"))
            for c in S.concerts:
                pg = P(f"/concerts/{c['slug']}/", kind="concert", section="concerts", noindex=not c["_listed"],
                       og=f"assets/og/concert-{c['slug']}.jpg")
                pg.page_title = pg.name_plain(c["title"])
                pg._description = self.concert_description(c, pg)
                pg.jsonld = [self.ld_event(c, pg), self.ld_crumbs(pg, [(self.strings.t("concerts.title", lang), "/concerts/"), (pg.page_title, None)])]
                self.render("pages/concert.html", pg, c=c, ev=self.ev(c, lang))
            self.render("pages/about.html", P("/about/", kind="about", title=self.strings.t("about.title", lang), section="about", jsonld=[self.ld_person()]))
            self.render("pages/contact.html", P("/contact/", kind="contact", title=self.strings.t("contact.title", lang), section="contact"))
            self.render("pages/live.html", P("/live/", kind="live", title=self.strings.t("live.title", lang), body_class="is-live"))
            # rehearsal times: reached by a private link only, so not in the menu, sitemap or search engines
            for route, component, title in [("/rehearsals/", "rehearsals", "reh.title"), ("/rehearsals/manage/", "rehearsals-manage", "reh.m.title")]:
                pg = P(route, kind="rehearsals", title=self.strings.t(title, lang), noindex=True)
                self.render("pages/rehearsals.html", pg, component=component, data=self.rehearsal_data(pg))
            self.render("pages/writing.html", P("/writing/", kind="writing", title=self.strings.t("writing.title", lang), section="writing", description=self.strings.t("writing.intro", lang)))
            for t in S.texts:
                self.render("pages/text.html", P(t["route"], kind="text", title=t["title"]["en"], section="writing"), t=t)
            self.render("pages/performers.html", P("/performers/", kind="performers", title=self.strings.t("performers.title", lang), section="works", description=self.strings.t("performers.intro", lang)))
            if S.press:
                self.render("pages/press.html", P("/press/", kind="press", title=self.strings.t("press.title", lang), section="about", description=self.strings.t("press.intro", lang)))
            for s in S.seasons:
                pg = P(s["route"], kind="season", section="concerts", og=f"assets/og/{s['id']}.jpg")
                pg.page_title, pg._description = pg.text(s["title"]), pg.text(s["intro"])
                pg.jsonld = [self.ld_event(c, pg) | {"url": pg.abs(f"/concerts/{c['slug']}/")} for c in s["_concerts"]]
                self.render("pages/season.html", pg, s=s)
        self.render("pages/404.html", Page(self, "/404.html", "en", kind="404", title="Page not found", noindex=True, langs=["en"]))
        # redirects from the old site's addresses
        red = {"/home/": "/", "/en/": "/", "/classicalarr/": "/works/?cat=arrangements"}
        for w in S.works:
            for old in w.get("legacy", []):
                red[old] = f"/works/{w['slug']}/"
        red["/blog/"] = "/writing/"
        for old, new in red.items():
            pg = Page(self, old, "en", kind="redirect", title="Moved", noindex=True, langs=["en"])
            q = ""
            if "?" in new:
                new, q = new.split("?", 1)
                q = "?" + q
            target = pg.href(new) + q
            self.render("pages/redirect.html", pg, target=target, absolute=self.base_url + new + q)

    def rehearsal_data(self, p):
        """What the rehearsal pages need: their words in every language (messages are copied in the
        performers' language, not the page's), day names and the address of the storage script."""
        words = {l: {k[4:]: v[l] or v["en"] for k, v in self.strings.data.items() if k.startswith("reh.")} for l in i18n.LANGS}
        return {"lang": p.lang, "strings": words, "months": i18n.MONTHS_EN,
                "weekdays": {l: [i18n.weekday(dt.date(2024, 1, d), l, short=True) for d in range(1, 8)] for l in i18n.LANGS},
                "email": self.store.site["email"], "endpoint": self.store.site.get("rehearsals", {}).get("endpoint", ""),
                "demo": self.preview, "instruments": {k: v["name"] for k, v in sorted(self.store.instruments.items(), key=lambda kv: kv[1]["order"]) if k != "orchestra"}, "root": p.rel(".") + "/",
                "works": [w["title"]["original"] for w in self.store.listed_works() if w.get("genre") == "classical"]}

    def work_description(self, w, lang):
        p = Page(self, "/", lang, kind="x")
        head = ", ".join(x for x in [w["title"]["original"], p.for_text(w), str(w["year"]) if w.get("year") else None, p.dur(w)] if x)
        note = md.plain(i18n.loc(w.get("notes"), lang, self.preview)[0] or "", 150)
        return f"{head}. {note}" if note else head + "."

    def concert_description(self, c, p):
        t = c["_t"]
        v = self.store.venues.get(c.get("venue"))
        bits = [p.name_plain(c["title"]), i18n.date_range(t["start_date"], t["end_date"], p.lang)]
        if v:
            bits.append(p.name_plain(v["name"]))
        works = [self.store.works_all[x["work"]]["title"]["original"] for x in c.get("performances", []) if x["work"] in self.store.works_all]
        if works:
            bits.append("Yufei Huang: " + ", ".join(works))
        return " — ".join(bits)

    # ------------------------------------------------------------------ structured data
    def ld_person(self):
        s = self.store.site
        return {"@context": "https://schema.org", "@type": "Person", "@id": self.base_url + "/#person", "name": "Yufei Huang",
                "alternateName": ["黄昱斐", "コウ・イクヒ"], "url": self.base_url + "/", "email": "mailto:" + s["email"],
                "sameAs": [x["href"] for x in s["social"]]}

    def ld_work(self, w, p):
        d = {"@context": "https://schema.org", "@type": "MusicComposition", "name": w["title"]["original"], "url": p.canonical,
             "composer": {"@type": "Person", "@id": self.base_url + "/#person", "name": "Yufei Huang"}}
        if w.get("arrangement"):
            d["composer"] = {"@type": "Person", "name": w["arrangement"]["composer"]}
            d["musicArrangement"] = {"@type": "MusicComposition", "name": w["title"]["original"],
                                     "composer": {"@type": "Person", "@id": self.base_url + "/#person", "name": "Yufei Huang"}}
        if w["title"].get("alt"):
            d["alternateName"] = w["title"]["alt"]["text"]
        if w.get("year"):
            d["dateCreated"] = str(w["year"])
        if w.get("catalogue"):
            d["identifier"] = w["catalogue"]
        if w["_premiere"]:
            c = w["_premiere"][0]
            d["firstPerformance"] = {"@type": "MusicEvent", "name": p.name_plain(c["title"]), "startDate": str(c["_t"]["start"] or c["_t"]["start_date"])}
        return d

    def ld_event(self, c, p):
        S, t = self.store, c["_t"]
        v = S.venues.get(c.get("venue"))
        status = {"cancelled": "EventCancelled", "postponed": "EventPostponed"}.get(c.get("status"), "EventScheduled")
        d = {"@context": "https://schema.org", "@type": "MusicEvent", "name": p.name_plain(c["title"]), "url": p.canonical,
             "startDate": (t["start"] or t["start_date"]).isoformat(), "eventStatus": "https://schema.org/" + status,
             "eventAttendanceMode": "https://schema.org/" + ("OnlineEventAttendanceMode" if c.get("online") and not v else "OfflineEventAttendanceMode")}
        if t["end"] or t["multi_day"]:
            d["endDate"] = (t["end"] or t["end_date"]).isoformat()
        if v:
            place = {"@type": "Place", "name": p.name_plain(v["name"]),
                     "address": {"@type": "PostalAddress", "addressCountry": v.get("country")}}
            if v.get("city"):
                place["address"]["addressLocality"] = p.text(v["city"])
            if v.get("address"):
                place["address"]["streetAddress"] = p.name_plain(v["address"])
            d["location"] = place
        elif c.get("online"):
            d["location"] = {"@type": "VirtualLocation", "url": c["online"]["url"]}
        works = []
        performers = []
        for perf in c.get("performances", []):
            w = S.works_all.get(perf["work"])
            if w:
                works.append({"@type": "MusicComposition", "name": w["title"]["original"],
                              "composer": {"@type": "Person", "@id": self.base_url + "/#person", "name": "Yufei Huang"}})
            performers += [{"@type": "PerformingGroup" if x.get("kind") == "ensemble" else "Person", "name": p.name_plain(x["name"])} for x in S.performers_of(perf)]
        if works:
            d["workPerformed"] = works
        if performers:
            d["performer"] = performers
        if c.get("flyer"):
            d["image"] = self.base_url + "/" + c["flyer"]["file"]
        if c.get("organizer"):
            d["organizer"] = {"@type": "Organization", "name": p.name_plain(c["organizer"]["name"]), "url": c["organizer"].get("url")}
        if c.get("tickets") and c.get("ticketUrl") and not c.get("demo"):
            avail = "https://schema.org/SoldOut" if c.get("ticketStatus") == "sold-out" else "https://schema.org/InStock"
            d["offers"] = [{"@type": "Offer", "name": p.text(x["label"]), "price": x["price"], "priceCurrency": x["currency"], "url": c["ticketUrl"], "availability": avail} for x in c["tickets"]]
        return d

    def ld_crumbs(self, p, items):
        out = [{"@type": "ListItem", "position": 1, "name": "Yufei Huang", "item": p.abs("/")}]
        for i, (name, route) in enumerate(items, start=2):
            li = {"@type": "ListItem", "position": i, "name": name}
            li["item"] = p.abs(route) if route else p.canonical
            out.append(li)
        return {"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": out}

    def calendar_events(self, p):
        S = self.store
        out = []
        for c in S.listed_concerts():
            v = S.venues.get(c.get("venue")) if c.get("venue") else None
            place = p.name_plain(v["name"]) if v else p.t("event.online")
            if v and v.get("city"):
                place += ", " + p.text(v["city"])
            title_lang = p.html_lang if c["title"].get(p.lang) else i18n.HTML_LANG.get(c["title"].get("originalLang", "en"), "en")
            out.append({"id": c["id"], "start": c["_t"]["start_date"].isoformat(), "end": c["_t"]["end_date"].isoformat(),
                        "time": c["_t"]["start"].strftime("%H:%M") if c["_t"]["start"] else None,
                        "title": p.name_plain(c["title"]), "titleLang": title_lang, "place": place, "url": p.concert_url(c),
                        "status": c.get("status") if c.get("status") in ("cancelled", "postponed") else None,
                        "demo": bool(c.get("demo")),
                        "works": [S.work_by_id[x["work"]]["title"]["original"] for x in c.get("performances", []) if x["work"] in S.work_by_id]})
        return {"events": out, "today": S.now.date().isoformat()}

    # ------------------------------------------------------------------ calendar files
    def build_calendars(self):
        S = self.store
        seq = ics.Sequencer(STATE / "calendar.json", S.now, write=not self.preview)
        feed = []
        for c in S.concerts:
            ev = self.ev(c, "en")
            n, stamp = seq.get(c, ev.pop("_fingerprint"))
            self.files[f"concerts/{c['slug']}/{c['slug']}.ics"] = ics.calendar([(ev, n, stamp)]).encode("utf-8")
            if c["_listed"]:
                feed.append((ev, n, stamp))
        self.files["concerts.ics"] = ics.calendar(feed, name="Yufei Huang — concerts", feed=True).encode("utf-8")
        seq.save()
        self.calendar_links = {c["id"]: {"google": ics.google_link(self.ev(c, "en")), "outlook": ics.outlook_link(self.ev(c, "en"))} for c in S.concerts}

    def build_score_covers(self):
        """The first watermarked preview page stands for each score."""
        self.score_covers = {}
        for w in self.store.works:
            for s in w["_scores"]:
                if s.get("images"):
                    self.score_covers[s["id"]] = s["images"][0]

    # ------------------------------------------------------------------ link previews & QR codes
    def build_og_and_qr(self):
        S = self.store
        cache = BUILD / ".cache" / "fonts"
        og_dir = self.out / "assets" / "og"
        og_dir.mkdir(parents=True, exist_ok=True)
        p = Page(self, "/", "en", kind="x")

        def make(name, **kw):
            out = og_dir / name
            key = hashlib.sha1(json.dumps(kw, sort_keys=True, default=str).encode()).hexdigest()[:12]
            stamp = out.with_suffix(".key")
            if not out.exists() or not stamp.exists() or stamp.read_text() != key:
                og_image(cache, out, **kw)
                stamp.write_text(key)
            self.generated_extra.add(f"assets/og/{name}")
            self.generated_extra.add(f"assets/og/{Path(name).stem}.key")

        make("default.jpg", title="Yufei Huang", kicker="黄昱斐", lines=["Composition student in Tokyo", "Works, recordings, scores and concert dates"],
             side=REPO / S.site["home"]["visual"]["file"], side_kind="flyer")
        for w in S.works:
            bits = [p.for_text(w), " · ".join(x for x in [str(w["year"]) if w.get("year") else None, p.dur(w)] if x)]
            side = REPO / w["fragment"]["file"] if w.get("fragment") else (REPO / w["cover"]["file"] if w.get("cover") else None)
            make(f"work-{w['slug']}.jpg", title=p.work_title_plain(w), lines=bits, side=side, side_kind=("fragment" if w.get("fragment") else "flyer") if side else None)
            qr(self.base_url + f"/works/{w['slug']}/", self.out / "assets" / "qr" / f"work-{w['slug']}")
            self.generated_extra |= {f"assets/qr/work-{w['slug']}.svg", f"assets/qr/work-{w['slug']}.png"}
        for c in S.concerts:
            t = c["_t"]
            v = S.venues.get(c.get("venue"))
            works = ", ".join(S.works_all[x["work"]]["title"]["original"] for x in c.get("performances", []) if x["work"] in S.works_all)
            place = ", ".join(x for x in [p.name_plain(v["name"]) if v else None, p.text(v["city"]) if v and v.get("city") else None] if x)
            side = REPO / c["flyer"]["file"] if c.get("flyer") else None
            make(f"concert-{c['slug']}.jpg", title=p.name_plain(c["title"]), kicker="Yufei Huang",
                 lines=[i18n.date_range(t["start_date"], t["end_date"], "en"), place, works], side=side, side_kind="flyer" if side else None)
            qr(self.base_url + f"/concerts/{c['slug']}/", self.out / "assets" / "qr" / f"concert-{c['slug']}")
            self.generated_extra |= {f"assets/qr/concert-{c['slug']}.svg", f"assets/qr/concert-{c['slug']}.png"}
        for s in S.seasons:
            days = i18n.date_range(s["_concerts"][0]["_t"]["start_date"], s["_concerts"][-1]["_t"]["start_date"], "en")
            make(f"{s['id']}.jpg", title=s["title"]["en"], kicker="Yufei Huang", lines=[days] + [self.store.works_all[c["performances"][0]["work"]]["title"]["original"] for c in s["_concerts"]])
        for name, route in [(s["id"], s["route"]) for s in S.seasons] + [("site", "/"), ("concerts", "/concerts/"), ("subscribe", "/concerts/subscribe/"), ("live", "/live/")]:
            qr(self.base_url + route, self.out / "assets" / "qr" / name)
            self.generated_extra |= {f"assets/qr/{name}.svg", f"assets/qr/{name}.png"}

    # ------------------------------------------------------------------ static assets
    def build_assets(self):
        lt = LangText()
        for html in self.pages.values():
            lt.feed(html)
        for k, v in self.strings.data.items():
            lt.counts["ja"].update(c for c in v["ja"] if ord(c) > 0x2000)
            lt.counts["zh"].update(c for c in v["zh"] if ord(c) > 0x2000)
        lt.counts["ja"].update("年月日（）月火水木金土日曜・")
        lt.counts["zh"].update("年月日（）周一二三四五六日")
        font_css, self.preload_fonts, report = fonts.build(BUILD / ".cache" / "fonts", self.out / "assets" / "fonts", lt.counts)
        self.font_report = report
        css = [font_css] + [p.read_text(encoding="utf-8") for p in sorted((BUILD / "static" / "css").glob("*.css"))]
        css_text = "\n".join(css)
        self.files["assets/css/site.css"] = css_text.encode("utf-8")
        js_hash = hashlib.sha1()
        for p in sorted((BUILD / "static" / "js").rglob("*.js")):
            js_hash.update(p.read_bytes())
        for p in sorted((BUILD / "modules").rglob("*")):
            if p.is_file():
                js_hash.update(p.read_bytes())
        self.version = hashlib.sha1((css_text + js_hash.hexdigest()).encode()).hexdigest()[:10]
        for p in sorted((BUILD / "static" / "js").rglob("*.js")):
            rel = "assets/js/" + str(p.relative_to(BUILD / "static" / "js"))
            self.files[rel] = p.read_text(encoding="utf-8").replace("__V__", self.version).encode("utf-8")
        if self.preview:  # the rehearsal pages run the real storage script on invented data
            demo = "".join((BUILD / "rehearsals" / n).read_text(encoding="utf-8") for n in ("demo-shim.js", "Code.gs"))
            self.files["assets/js/rehearsals-demo.js"] = demo.encode("utf-8")
        for p in sorted((BUILD / "static" / "vendor").rglob("*")):
            if p.is_file():
                self.files["assets/vendor/" + str(p.relative_to(BUILD / "static" / "vendor"))] = p
        for p in sorted((BUILD / "modules").rglob("*")):
            if p.is_file() and p.suffix in (".js", ".css", ".json", ".svg"):
                data = p.read_bytes()
                if p.suffix == ".js":
                    data = data.decode("utf-8").replace("__V__", self.version).encode("utf-8")
                self.files["modules/" + str(p.relative_to(BUILD / "modules"))] = data
        for p in sorted((BUILD / "static" / "root").glob("*")):
            self.files[p.name] = p

    def build_seo(self):
        S = self.store
        urls = []
        listed = [("/", None), ("/works/", None), ("/concerts/", None), ("/concerts/subscribe/", None), ("/about/", None), ("/contact/", None), ("/live/", None),
                  ("/writing/", None), ("/performers/", None)]
        listed += [("/press/", None)] if S.press else []
        listed += [(s["route"], None) for s in S.seasons]
        listed += [(f"/works/{w['slug']}/", w.get("updated")) for w in S.listed_works()]
        listed += [(f"/concerts/{c['slug']}/", c.get("updated")) for c in S.listed_concerts()]
        listed += [(t["route"], t.get("date")) for t in S.texts]
        for route, lastmod in listed:
            for lang in i18n.LANGS:
                alts = "".join(f'<xhtml:link rel="alternate" hreflang="{i18n.HTML_LANG[l]}" href="{self.base_url}/{i18n.PREFIX[l]}{route.lstrip("/")}"/>' for l in i18n.LANGS)
                lm = f"<lastmod>{lastmod}</lastmod>" if lastmod else ""
                urls.append(f"<url><loc>{self.base_url}/{i18n.PREFIX[lang]}{route.lstrip('/')}</loc>{lm}{alts}</url>")
        xml = ('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" '
               'xmlns:xhtml="http://www.w3.org/1999/xhtml">\n' + "\n".join(urls) + "\n</urlset>\n")
        self.files["sitemap.xml"] = xml.encode("utf-8")
        robots = "User-agent: *\nDisallow: /\n" if self.preview else f"User-agent: *\nAllow: /\nSitemap: {self.base_url}/sitemap.xml\n"
        self.files["robots.txt"] = robots.encode("utf-8")

    # ------------------------------------------------------------------ writing
    def write(self):
        manifest_path = STATE / ("generated-preview.json" if self.preview else "generated.json")
        old = set(json.loads(manifest_path.read_text())) if (manifest_path.exists() and not self.preview) else set()
        written = set()
        for rel, html in self.pages.items():
            html = html.replace("__V__", self.version)
            path = self.out / rel
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(html, encoding="utf-8")
            written.add(rel)
        for rel, data in self.files.items():
            path = self.out / rel
            path.parent.mkdir(parents=True, exist_ok=True)
            if isinstance(data, Path):
                shutil.copyfile(data, path)
            else:
                path.write_bytes(data)
            written.add(rel)
        for d in ("assets/img", "assets/fonts"):
            for p in (self.out / d).rglob("*"):
                if p.is_file():
                    written.add(str(p.relative_to(self.out)))
        written |= self.generated_extra
        if self.out != REPO:
            for d in ("media", "s"):
                if (REPO / d).exists():
                    shutil.copytree(REPO / d, self.out / d, dirs_exist_ok=True)
        else:
            stale = sorted(old - written)
            for rel in stale:
                top = rel.split("/")[0]
                p = REPO / rel
                if top in KEEP or not p.is_file():
                    continue
                p.unlink()
                parent = p.parent
                while parent != REPO and not any(parent.iterdir()):
                    parent.rmdir()
                    parent = parent.parent
            # image derivatives that no page uses any more
            for p in (REPO / "assets" / "img").glob("*"):
                if str(p.relative_to(REPO)) not in written:
                    p.unlink()
            manifest_path.parent.mkdir(parents=True, exist_ok=True)
            manifest_path.write_text(json.dumps(sorted(written), indent=0) + "\n")
        return written

    def run(self):
        S = self.store
        for w in S.warnings:
            print("warning:", w)
        if S.errors:
            for e in S.errors:
                print("ERROR:", e)
            sys.exit(1)
        if self.out != REPO and self.out.exists():
            shutil.rmtree(self.out)
        self.out.mkdir(parents=True, exist_ok=True)
        self.generated_extra = set()
        fonts.fetch(BUILD / ".cache" / "fonts")   # link-preview images need the faces before the subsets are built
        self.build_score_covers()
        self.build_calendars()
        self.build_og_and_qr()
        self.build_pages()
        self.build_assets()
        self.build_seo()
        written = self.write()
        miss = sorted(self.strings.missing)
        if miss:
            print("warning: missing interface strings:", ", ".join(miss))
        size = sum(n for _, n in self.font_report)
        print(f"built {len(self.pages)} pages, {len(written)} files into {self.out} "
              f"({'preview' if self.preview else 'production'}{', with demo data' if self.demo else ''}); fonts {size // 1024} KB in {len(self.font_report)} files")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--preview", metavar="OUT", help="build a private preview (drafts + demo data) into OUT")
    ap.add_argument("--no-demo", action="store_true", help="leave the demonstration dataset out of the preview")
    ap.add_argument("--out", metavar="DIR", help="write a production build somewhere other than the repository root (for checking)")
    ap.add_argument("--links", choices=["dir", "file"], help="link style: dir (works/) or file (works/index.html)")
    ap.add_argument("--now", help="pretend the build runs at this ISO time (for testing)")
    ap.add_argument("--check", action="store_true", help="only validate the content")
    args = ap.parse_args()
    if args.check:
        s = Store(CONTENT, REPO, preview=True, demo=True)
        for w in s.warnings:
            print("warning:", w)
        for e in s.errors:
            print("ERROR:", e)
        st = i18n.Strings(CONTENT / "i18n.json")
        for k, l in st.gaps():
            print(f"warning: interface string {k} has no {l} text")
        print(f"{len(s.errors)} errors, {len(s.warnings)} warnings")
        sys.exit(1 if s.errors else 0)
    Builder(args).run()


if __name__ == "__main__":
    main()
