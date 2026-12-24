"""Loads, validates and links the site's content.

The site reads its content through `LocalJSONSource`. To move content into a database or
CMS later (Supabase, Payload, Directus…), write another source with the same `load()`
result: the rest of the build does not care where the records come from.

Publication rules (applied here, once, so no template can leak private material):
  * visibility: public | unlisted | private | draft | scheduled | archived | revision
      public, revision  -> listed and built
      unlisted, archived -> built (noindex), never listed, never in feeds or sitemap
      scheduled          -> public once now >= publishAt, otherwise not built
      private, draft     -> never built
  * concerts also have announceAt: nothing about them is built before that moment
  * review: "draft"      -> only in preview builds
  * demo: true           -> only in preview builds with demo data
  * each recording / score has its own visibility; only public ones are rendered
"""
import datetime as dt
import json
import re
from pathlib import Path
from zoneinfo import ZoneInfo

VIS = {"public", "unlisted", "private", "draft", "scheduled", "archived", "revision"}
EVENT_STATUS = {"tentative", "confirmed", "postponed", "cancelled"}
TICKET_STATUS = {None, "none", "unknown", "forthcoming", "reservations-open", "on-sale", "sold-out", "free"}
LEVELS = {"A", "B", "C"}
SLUG_RE = re.compile(r"^[a-z0-9]+(-[a-z0-9]+)*$")


class LocalJSONSource:
    def __init__(self, root: Path, demo: bool):
        self.root = root
        self.demo = demo

    def _read(self, p):
        return json.loads(p.read_text(encoding="utf-8"))

    def load(self):
        r = self.root
        data = {
            "site": self._read(r / "site.json"),
            "about": self._read(r / "about.json"),
            "news": self._read(r / "news.json")["items"],
            "instruments": self._read(r / "instruments.json")["instruments"],
            "venues": self._read(r / "venues.json")["venues"],
            "people": self._read(r / "people.json")["people"],
            "works": [self._read(p) | {"_file": p.name} for p in sorted((r / "works").glob("*.json"))],
            "concerts": [self._read(p) | {"_file": p.name} for p in sorted((r / "concerts").glob("*.json"))],
            "texts": [self._read(p) | {"_file": p.name} for p in sorted((r / "texts").glob("*.json"))],
            "seasons": [self._read(p) | {"_file": p.name} for p in sorted((r / "seasons").glob("*.json"))],
            "press": self._read(r / "press.json") if (r / "press.json").exists() else None,
            "recordings": [], "sync": {},
            "guitar": self._read(r / "guitar.json")["arrangements"] if (r / "guitar.json").exists() else [],
            "guitar_scores_public": self._read(r / "guitar.json").get("scoresPublic", False) if (r / "guitar.json").exists() else False,
            "guitar_tags": self._read(r / "guitar.json").get("tagGroups", {}) if (r / "guitar.json").exists() else {},
        }
        for t in data["texts"]:
            t["_body"] = (r / "texts" / t["body"]).read_text(encoding="utf-8")
        if self.demo:
            d = r / "demo"
            data["concerts"] += [self._read(p) | {"_file": "demo/" + p.name} for p in sorted((d / "concerts").glob("*.json"))]
            data["venues"] += self._read(d / "venues.json")["venues"]
            data["people"] += self._read(d / "people.json")["people"]
            rec = self._read(d / "recordings.json")
            data["recordings"] += [x | {"demo": True} for x in rec["recordings"]]
            data["sync"].update(rec.get("sync", {}))
        return data


class Store:
    def __init__(self, root: Path, repo: Path, *, preview: bool, demo: bool, now=None):
        self.root, self.repo = root, repo
        self.preview, self.demo = preview, demo
        raw = LocalJSONSource(root, demo).load()
        self.raw = raw
        self.site = raw["site"]
        self.about = raw["about"]
        self.tz = ZoneInfo(self.site.get("timeZone", "Asia/Tokyo"))
        self.now = now or dt.datetime.now(self.tz)
        self.errors, self.warnings = [], []
        self.instruments = {i["id"]: i for i in raw["instruments"]}
        self.alias = {}
        for i in raw["instruments"]:
            for a in i.get("aliases", []) + [i["id"]] + list(i["name"].values()):
                self.alias[a.lower()] = i["id"]
        self.venues = {v["id"]: v for v in raw["venues"]}
        self.people = {p["id"]: p for p in raw["people"]}
        self.sync = raw["sync"]
        self._validate_raw()
        self.works_all = {w["id"]: w for w in raw["works"]}
        self.works = [w for w in raw["works"] if self._built(w)]
        self.work_by_id = {w["id"]: w for w in self.works}
        self.concerts = [c for c in raw["concerts"] if self._built_concert(c)]
        self.concert_by_id = {c["id"]: c for c in self.concerts}
        self.texts = [t for t in raw["texts"] if self._ok_review(t)]
        self.text_by_slug = {t["slug"]: t for t in self.texts}
        self.news = [n for n in raw["news"] if self._ok_review(n)]
        self.press = raw["press"] if raw["press"] and self._ok_review(raw["press"]) else None
        self.guitar = [g for g in raw["guitar"] if self._ok_review(g)]
        # Guitar Pro PDFs of the arrangements: linked in preview builds for review, and on the
        # public site only once guitar.json says "scoresPublic": true (the files stay out of git until then).
        self.guitar_scores_public = bool(raw["guitar_scores_public"])
        self.guitar_scores_linked = self.guitar_scores_public
        self.guitar_groups = [(k, [g for g in self.guitar if g.get("group", "pop") == k]) for k in ("genshin", "game", "jay", "pop")]
        self.guitar_groups = [(k, gs) for k, gs in self.guitar_groups if gs]
        # Tags (owner, Dec 2026): the works page lists every arrangement alphabetically and
        # filters by game, composer or singer, genre and players.
        self.guitar_sorted = sorted(self.guitar, key=lambda g: (g["title"].get("en") or g["title"]["original"]).casefold())
        known = {t: (gk, gv["tags"][t]) for gk, gv in raw["guitar_tags"].items() for t in gv["tags"]}
        for g in self.guitar:
            for t in g.get("tags", []):
                if t not in known:
                    self._err("guitar.json", f"{g['id']}: unknown tag '{t}'")
        used = {t for g in self.guitar for t in g.get("tags", [])}
        self.guitar_tag_groups = [
            {"key": gk, "label": gv["label"],
             "tags": [{"id": t, "label": lab, "n": sum(t in g.get("tags", []) for g in self.guitar)} for t, lab in gv["tags"].items() if t in used]}
            for gk, gv in raw["guitar_tags"].items()]
        self.guitar_tag_groups = [g for g in self.guitar_tag_groups if g["tags"]]
        self._attach_demo_recordings(raw["recordings"])
        self._derive()
        self._derive_pages()

    def _derive_pages(self):
        """Pages drawn from the concerts and works: a run of concerts, and the performers' list."""
        self.seasons = []
        for s in self.raw["seasons"]:
            where = f"seasons/{s['_file']}"
            for cid in s["concerts"]:
                if cid not in {c["id"] for c in self.raw["concerts"]}:
                    self._err(where, f"unknown concert {cid}")
            if not self._ok_review(s):
                continue
            s["_concerts"] = [self.concert_by_id[c] for c in s["concerts"] if c in self.concert_by_id]
            first, last = (dt.date.fromisoformat(d) for d in s["days"])
            on = {c["_t"]["start_date"]: c for c in s["_concerts"]}
            s["_days"] = [(first + dt.timedelta(n), on.get(first + dt.timedelta(n))) for n in range((last - first).days + 1)]
            s["_upcoming"] = any(not c["_past"] for c in s["_concerts"])
            if s["_concerts"]:
                self.seasons.append(s)
        self.current_season = next((s for s in self.seasons if s["_upcoming"]), None)
        # length bands for the performers' list; a piece without a duration simply has no band
        for w in self.works:
            sec = (w.get("duration") or {}).get("seconds")
            w["_length"] = None if sec is None else "short" if sec <= 360 else "mid" if sec <= 600 else "long"
            for x in [w.get("follow", {}).get("track")] + w.get("sounds", []):
                if x and not (self.repo / x["audio"]).exists():
                    self._err(f"works/{w['_file']}", f"recording file missing: {x['audio']}")

    # ------------------------------------------------------------ publication
    def _ok_review(self, item):
        return item.get("review", "approved") == "approved" or self.preview

    def _visibility(self, item):
        v = item.get("visibility", "public")
        if v == "scheduled":
            at = item.get("publishAt")
            if at and dt.datetime.fromisoformat(at) <= self.now:
                return "public"
            return "hidden"
        if v in ("public", "revision"):
            return "public"
        if v in ("unlisted", "archived"):
            return "unlisted"
        return "hidden"

    def _built(self, item):
        if item.get("demo") and not self.demo:
            return False
        if not self._ok_review(item):
            return False
        return self._visibility(item) != "hidden"

    def _built_concert(self, c):
        if not self._built(c):
            return False
        at = c.get("announceAt")
        if at and dt.datetime.fromisoformat(at) > self.now:
            return False  # embargoed: nothing is built, not even in preview
        return True

    def listed(self, item):
        return self._visibility(item) == "public"

    @staticmethod
    def public_assets(items):
        return [a for a in (items or []) if a.get("visibility", "public") == "public"]

    # ------------------------------------------------------------ validation
    def _err(self, where, msg):
        self.errors.append(f"{where}: {msg}")

    def _warn(self, where, msg):
        self.warnings.append(f"{where}: {msg}")

    def _validate_raw(self):
        raw = self.raw
        ids, slugs = {}, {}
        for kind in ("works", "concerts", "texts"):
            for item in raw[kind]:
                where = f"{kind}/{item.get('_file')}"
                for key in ("id", "slug"):
                    if not item.get(key):
                        self._err(where, f"missing {key}")
                if item.get("id") in ids:
                    self._err(where, f"duplicate id {item['id']} (also in {ids[item['id']]})")
                ids[item.get("id")] = where
                sk = (kind, item.get("slug"))
                if sk in slugs:
                    self._err(where, f"duplicate slug {item['slug']}")
                slugs[sk] = where
                if item.get("slug") and not SLUG_RE.match(item["slug"]):
                    self._err(where, f"slug must be lower-case words joined by hyphens: {item['slug']}")
                if item.get("visibility", "public") not in VIS:
                    self._err(where, f"unknown visibility {item.get('visibility')}")
                if item.get("visibility") == "scheduled" and not item.get("publishAt"):
                    self._err(where, "visibility 'scheduled' needs publishAt")
                if item.get("visibility") in ("private", "draft", "scheduled") or item.get("announceAt"):
                    if not item.get("demo"):
                        self._warn(where, "not public yet — remember this repository is public, so the source file itself can be read on GitHub")
        work_ids = {w["id"] for w in raw["works"]}
        for w in raw["works"]:
            where = f"works/{w['_file']}"
            if w.get("genre") not in ("classical", "orchestration", "popular"):
                self._err(where, "genre must be classical, orchestration or popular")
            if w.get("level", "B") not in LEVELS:
                self._err(where, "level must be A, B or C")
            for p in w.get("players", []):
                if p["instrument"] not in self.instruments:
                    self._err(where, f"unknown instrument {p['instrument']} (add it to instruments.json)")
                for d in p.get("doubles", []):
                    if d not in self.instruments:
                        self._err(where, f"unknown doubling instrument {d}")
            for s in w.get("scores", []):
                # owner's rule (Dec 2026): full PDFs of original works are never published;
                # the site shows a few watermarked pages made with tools/score_preview.py
                if s.get("file"):
                    self._err(where, f"{s['file']}: full score PDFs of original works are not published; make a watermarked preview (tools/score_preview.py)")
                for img in s.get("images", []):
                    if not (self.repo / img).exists():
                        self._err(where, f"score preview image missing: {img}")
            for r in w.get("recordings", []):
                if r.get("audio") and not (self.repo / r["audio"]).exists():
                    self._err(where, f"recording file missing: {r['audio']}")
            for key in ("fragment", "cover"):
                if w.get(key) and not (self.repo / w[key]["file"]).exists():
                    self._err(where, f"{key} image missing: {w[key]['file']}")
            if w.get("module") and not (self.root.parent / "modules" / w["module"]["id"]).exists():
                self._err(where, f"interactive module folder missing: modules/{w['module']['id']}")
        for c in raw["concerts"]:
            where = f"concerts/{c['_file']}"
            try:
                ZoneInfo(c.get("timeZone", ""))
            except Exception:
                self._err(where, f"timeZone must be an IANA name like Asia/Tokyo, got {c.get('timeZone')!r}")
            try:
                dt.date.fromisoformat(c["start"]["date"])
                if (c.get("end") or {}).get("date"):
                    dt.date.fromisoformat(c["end"]["date"])
            except Exception as e:
                self._err(where, f"bad date: {e}")
            for key in ("time",):
                for part in (c.get("start") or {}, c.get("end") or {}):
                    if part.get(key) and not re.match(r"^\d\d:\d\d$", part[key]):
                        self._err(where, f"time must be HH:MM, got {part[key]!r}")
            if c.get("status", "confirmed") not in EVENT_STATUS:
                self._err(where, f"unknown status {c.get('status')}")
            if c.get("ticketStatus") not in TICKET_STATUS:
                self._err(where, f"unknown ticketStatus {c.get('ticketStatus')}")
            if c.get("venue") and c["venue"] not in self.venues:
                self._err(where, f"unknown venue {c['venue']}")
            if not c.get("venue") and not c.get("online"):
                self._err(where, "needs a venue or an online link")
            for p in c.get("performances", []):
                if p["work"] not in work_ids:
                    self._err(where, f"performance refers to unknown work {p['work']}")
                for person in p.get("performers", []):
                    if person not in self.people:
                        self._err(where, f"unknown performer {person}")
            if c.get("flyer") and not (self.repo / c["flyer"]["file"]).exists():
                self._err(where, f"flyer missing: {c['flyer']['file']}")
        for n in raw["news"]:
            if not re.match(r"^\d{4}-\d\d-\d\d$", n.get("date", "")):
                self._err(f"news {n.get('id')}", "date must be YYYY-MM-DD")

    # ------------------------------------------------------------ derived data
    def _attach_demo_recordings(self, recs):
        for r in recs:
            w = self.work_by_id.get(r["work"])
            if w is not None:
                w.setdefault("recordings", [])
                w["recordings"] = [x for x in w["recordings"] if x["id"] != r["id"]] + [r]

    def concert_times(self, c):
        tz = ZoneInfo(c.get("timeZone", "Asia/Tokyo"))
        sd = dt.date.fromisoformat(c["start"]["date"])
        st = c["start"].get("time")
        end = c.get("end") or {}
        ed = dt.date.fromisoformat(end["date"]) if end.get("date") else sd
        et = end.get("time")
        start = dt.datetime.combine(sd, dt.time.fromisoformat(st), tz) if st else None
        endt = dt.datetime.combine(ed, dt.time.fromisoformat(et), tz) if et else None
        last_moment = endt or (dt.datetime.combine(ed, dt.time(23, 59), tz))
        return {"tz": tz, "start_date": sd, "start": start, "end_date": ed, "end": endt,
                "multi_day": ed != sd, "last": last_moment,
                "doors": dt.datetime.combine(sd, dt.time.fromisoformat(c["doors"]), tz) if c.get("doors") else None}

    def _derive(self):
        for c in self.concerts:
            c["_t"] = self.concert_times(c)
            status = c.get("status", "confirmed")
            c["_upcoming"] = c["_t"]["last"] >= self.now and status != "cancelled"
            c["_past"] = c["_t"]["last"] < self.now
            c["_status"] = status if status in ("cancelled", "postponed", "tentative") else ("past" if c["_past"] else "upcoming")
            c["_sort"] = c["_t"]["start"] or dt.datetime.combine(c["_t"]["start_date"], dt.time(0, 0), c["_t"]["tz"])
            c["_listed"] = self.listed(c)
        self.concerts.sort(key=lambda c: c["_sort"])
        for w in self.works:
            w["_listed"] = self.listed(w)
            w["_players"] = sum(p.get("count", 1) for p in w.get("players", []) if not self.instruments[p["instrument"]].get("ensemble"))
            w["_ensemble"] = any(self.instruments[p["instrument"]].get("ensemble") for p in w.get("players", []))
            w["_recordings"] = self.public_assets(w.get("recordings"))
            w["_audio"] = [r for r in w["_recordings"] if r.get("audio")]
            w["_scores"] = self.public_assets(w.get("scores"))
            w["_videos"] = w.get("videos", [])
            for st in w.get("streaming", []):
                if st.get("service") not in ("apple", "spotify", "deezer", "netease") or not str(st.get("href", "")).startswith("https://"):
                    self._err(f"works/{w.get('id')}", f"bad streaming entry: {st}")
            w["_has_recording"] = bool(w["_audio"] or w["_videos"] or w.get("links") or w.get("streaming"))
            w["_has_score"] = any(s.get("kind") in ("full", "preview") for s in w["_scores"])
            w["_interactive"] = w.get("level") == "A" and bool(w.get("module"))
            perfs = []
            for c in self.concerts:
                for p in c.get("performances", []):
                    if p["work"] == w["id"]:
                        perfs.append((c, p))
            w["_performances"] = perfs
            w["_upcoming"] = [(c, p) for c, p in perfs if c["_upcoming"] and c["_listed"]]
            w["_history"] = [(c, p) for c, p in perfs if c["_past"] and c["_listed"] and c.get("status") != "cancelled"]
            prem = [(c, p) for c, p in perfs if p.get("premiere") == "world" and c.get("status") != "cancelled"]
            w["_premiere"] = prem[0] if prem else None
            w["_texts"] = [self.text_by_slug[s] for s in w.get("texts", []) if s in self.text_by_slug]
            ens = {}
            for pl in w.get("players", []):
                ens[pl["instrument"]] = ens.get(pl["instrument"], 0) + pl.get("count", 1)
            w["_ens"] = ens
            words = [w["title"]["original"], (w["title"].get("alt") or {}).get("text", ""), w.get("catalogue") or "",
                     (w.get("arrangement") or {}).get("composer", ""), str(w.get("year") or "")]
            for pl in w.get("players", []):
                ins = self.instruments[pl["instrument"]]
                words += list(ins["name"].values()) + ins.get("aliases", [])[:3]
            w["_search"] = " ".join(words).lower()
        self.works.sort(key=lambda w: (-(w.get("year") or 0), w["title"]["original"].lower()))

    # ------------------------------------------------------------ queries
    def works_by_year(self):
        groups = {}
        for w in self.listed_works():
            groups.setdefault(w.get("year"), []).append(w)
        keys = sorted([k for k in groups if k], reverse=True) + ([None] if None in groups else [])
        return [(k, sorted(groups[k], key=lambda w: w["title"]["original"].lower())) for k in keys]

    def listed_works(self):
        return [w for w in self.works if w["_listed"]]

    def works_in_genre(self, genre):
        """Listed works of one genre (site.json 'genres'; arrangements for orchestra are 'orchestration'), newest first."""
        ws = [w for w in self.listed_works() if w.get("genre") == genre]
        # newest first: by year, then by the date in the owner's folder name (sortDate), then title
        return sorted(ws, key=lambda w: (w.get("year") or 0, w.get("sortDate") or "", w["title"]["original"].lower()), reverse=True)

    def featured_works(self):
        ws = [w for w in self.listed_works() if w.get("featured")]
        return sorted(ws, key=lambda w: w["featured"])

    def listed_concerts(self):
        return [c for c in self.concerts if c["_listed"]]

    def upcoming(self):
        return [c for c in self.listed_concerts() if c["_t"]["last"] >= self.now]

    def past(self):
        return [c for c in self.listed_concerts() if c["_t"]["last"] < self.now][::-1]

    def featured_concert(self):
        up = [c for c in self.upcoming() if c.get("status") not in ("cancelled",)]
        chosen = [c for c in up if c.get("featured")]
        if chosen:
            return chosen[0]
        live = [c for c in up if c.get("status") != "postponed"]
        return live[0] if live else None

    def recent_concert(self):
        p = [c for c in self.past() if c.get("status") != "cancelled"]
        return p[0] if p else None

    def performers_of(self, p):
        return [self.people[x] for x in p.get("performers", []) if x in self.people]

    def categories_in_use(self):
        used = {c for w in self.listed_works() for c in w.get("categories", [])}
        return [c for c in self.site["categories"] if c["id"] in used]

    def related(self, w, n=3):
        cats = set(w.get("categories", []))
        others = [o for o in self.listed_works() if o["id"] != w["id"]]
        # works named in "related" (e.g. a single drawn from a concert work) come first
        named = [o for rid in w.get("related", []) for o in others if o["id"] == rid]
        others = named + sorted([o for o in others if o not in named], key=lambda o: (-len(cats & set(o.get("categories", []))), -(o.get("featured") is not None), abs((o.get("year") or 0) - (w.get("year") or 0))))
        return others[:n]

    def parse_ensemble(self, text):
        found, unknown = [], []
        for part in re.split(r"[,、，;/\n]+|\band\b|\s+&\s+", text):
            part = part.strip().lower()
            if not part:
                continue
            m = re.match(r"^(\d+)\s*(.+)$", part) or re.match(r"^(.+?)\s*[x×]\s*(\d+)$", part)
            count = 1
            if m:
                a, b = m.groups()
                count, part = (int(a), b) if a.isdigit() else (int(b), a)
            iid = self.alias.get(part) or self.alias.get(part.rstrip("s"))
            if iid:
                found += [iid] * count
            else:
                unknown.append(part)
        return found, unknown
