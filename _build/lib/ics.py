"""iCalendar (RFC 5545) files: one per concert, plus the public subscription feed.

* UID is the concert's stable id, so a changed date or venue updates the same event.
* SEQUENCE goes up automatically whenever the event's time, place, title or status changes;
  the last state is kept in _build/state/calendar.json (committed with the content).
* Times are written with TZID and a matching VTIMEZONE built from the IANA database.
* Unknown times become all-day events; unknown end times are left out, never guessed.
* Cancelled and postponed concerts stay in the feed with STATUS:CANCELLED so subscribers'
  calendars update instead of silently keeping the old entry.
"""
import datetime as dt
import hashlib
import json
from pathlib import Path
from zoneinfo import ZoneInfo

PRODID = "-//yufeihuang.art//Concerts//EN"


def esc(s):
    return (s or "").replace("\\", "\\\\").replace(";", "\\;").replace(",", "\\,").replace("\r\n", "\n").replace("\n", "\\n")


def fold(line):
    """Fold at 75 octets without splitting a UTF-8 character."""
    raw = line.encode("utf-8")
    if len(raw) <= 75:
        return line
    parts, cur, limit = [], b"", 75
    for ch in line:
        b = ch.encode("utf-8")
        if len(cur) + len(b) > limit:
            parts.append(cur.decode("utf-8"))
            cur, limit = b"", 74  # continuation lines start with a space
        cur += b
    parts.append(cur.decode("utf-8"))
    return "\r\n ".join(parts)


def _fmt(d):
    return d.strftime("%Y%m%dT%H%M%S")


def _utc(d):
    return d.astimezone(dt.timezone.utc).strftime("%Y%m%dT%H%M%SZ")


def vtimezone(tzname, years):
    """Exact VTIMEZONE for the given years, from the zoneinfo transitions."""
    tz = ZoneInfo(tzname)
    lines = ["BEGIN:VTIMEZONE", f"TZID:{tzname}"]
    lo, hi = min(years) - 1, max(years) + 1
    t = dt.datetime(lo, 1, 1, tzinfo=dt.timezone.utc)
    end = dt.datetime(hi, 12, 31, tzinfo=dt.timezone.utc)
    prev = t.astimezone(tz).utcoffset()
    trans = []
    step = dt.timedelta(hours=6)
    while t < end:
        n = t + step
        off = n.astimezone(tz).utcoffset()
        if off != prev:
            a, b = t, n  # binary search to the minute
            while (b - a) > dt.timedelta(minutes=1):
                m = a + (b - a) / 2
                if m.astimezone(tz).utcoffset() == prev:
                    a = m
                else:
                    b = m
            b = b.replace(second=0, microsecond=0)
            trans.append((b, prev, off, b.astimezone(tz)))
            prev = off
        t = n

    def o(td):
        s = int(td.total_seconds())
        sign = "+" if s >= 0 else "-"
        s = abs(s)
        return f"{sign}{s // 3600:02d}{(s % 3600) // 60:02d}"

    if not trans:
        off = dt.datetime(lo, 6, 1, tzinfo=dt.timezone.utc).astimezone(tz).utcoffset()
        name = dt.datetime(lo, 6, 1, tzinfo=dt.timezone.utc).astimezone(tz).tzname()
        lines += ["BEGIN:STANDARD", f"DTSTART:{lo}0101T000000", f"TZOFFSETFROM:{o(off)}", f"TZOFFSETTO:{o(off)}", f"TZNAME:{name}", "END:STANDARD"]
    for when_utc, before, after, local in trans:
        kind = "DAYLIGHT" if local.dst() else "STANDARD"
        wall = (when_utc + before).replace(tzinfo=None)  # local wall time just before the change
        lines += [f"BEGIN:{kind}", f"DTSTART:{_fmt(wall)}", f"TZOFFSETFROM:{o(before)}", f"TZOFFSETTO:{o(after)}", f"TZNAME:{local.tzname()}", f"END:{kind}"]
    lines.append("END:VTIMEZONE")
    return lines


class Sequencer:
    def __init__(self, path: Path, now, write=True):
        self.path, self.now, self.write = path, now, write
        self.state = json.loads(path.read_text()) if path.exists() else {}
        self.changed = False

    def get(self, c, fingerprint):
        h = hashlib.sha1(json.dumps(fingerprint, sort_keys=True, ensure_ascii=False).encode()).hexdigest()[:16]
        s = self.state.get(c["id"])
        stamp = _utc(self.now)
        if s is None:
            s = {"hash": h, "sequence": int(c.get("calendarSequence", 0)), "stamp": stamp}
            self.state[c["id"]] = s
            self.changed = True
        elif s["hash"] != h:
            s.update(hash=h, sequence=s["sequence"] + 1, stamp=stamp)
            self.changed = True
        return s["sequence"], s["stamp"]

    def save(self):
        if self.write and self.changed:
            self.path.parent.mkdir(parents=True, exist_ok=True)
            self.path.write_text(json.dumps(self.state, indent=1, sort_keys=True) + "\n")


def event_lines(ev, seq, stamp):
    """ev: dict with uid, summary, description, location, url, start/end (aware dt or date), all_day, status, tz."""
    L = ["BEGIN:VEVENT", f"UID:{ev['uid']}", f"DTSTAMP:{stamp}", f"LAST-MODIFIED:{stamp}", f"SEQUENCE:{seq}"]
    if ev["all_day"]:
        L.append(f"DTSTART;VALUE=DATE:{ev['start'].strftime('%Y%m%d')}")
        L.append(f"DTEND;VALUE=DATE:{(ev['end'] + dt.timedelta(days=1)).strftime('%Y%m%d')}")
    else:
        L.append(f"DTSTART;TZID={ev['tz']}:{_fmt(ev['start'])}")
        if ev.get("end"):
            L.append(f"DTEND;TZID={ev['tz']}:{_fmt(ev['end'])}")
    L.append(f"SUMMARY:{esc(ev['summary'])}")
    if ev.get("location"):
        L.append(f"LOCATION:{esc(ev['location'])}")
    if ev.get("description"):
        L.append(f"DESCRIPTION:{esc(ev['description'])}")
    if ev.get("url"):
        L.append(f"URL:{ev['url']}")
    L.append(f"STATUS:{ev['status']}")
    L.append("TRANSP:OPAQUE")
    L.append("END:VEVENT")
    return L


def calendar(events, name=None, feed=False):
    L = ["BEGIN:VCALENDAR", "VERSION:2.0", f"PRODID:{PRODID}", "CALSCALE:GREGORIAN"]
    L.append("METHOD:PUBLISH")
    if name:
        L += [f"X-WR-CALNAME:{esc(name)}", "X-WR-TIMEZONE:Asia/Tokyo"]
    if feed:
        L += ["REFRESH-INTERVAL;VALUE=DURATION:PT12H", "X-PUBLISHED-TTL:PT12H"]
    tzs = {}
    for ev, _, _ in events:
        if not ev["all_day"]:
            tzs.setdefault(ev["tz"], set()).add(ev["start"].year)
    for tz, years in sorted(tzs.items()):
        L += vtimezone(tz, years)
    for ev, seq, stamp in events:
        L += event_lines(ev, seq, stamp)
    L.append("END:VCALENDAR")
    return "\r\n".join(fold(l) for l in L) + "\r\n"


def google_link(ev):
    from urllib.parse import urlencode
    if ev["all_day"]:
        dates = f"{ev['start'].strftime('%Y%m%d')}/{(ev['end'] + dt.timedelta(days=1)).strftime('%Y%m%d')}"
    else:
        e = ev.get("end") or ev["start"]
        dates = f"{_fmt(ev['start'])}/{_fmt(e)}"
    q = {"action": "TEMPLATE", "text": ev["summary"], "dates": dates, "details": ev.get("description", "") + ("\n\n" + ev["url"] if ev.get("url") else ""),
         "location": ev.get("location") or ""}
    if not ev["all_day"]:
        q["ctz"] = ev["tz"]
    return "https://calendar.google.com/calendar/render?" + urlencode(q)


def outlook_link(ev):
    from urllib.parse import urlencode
    if ev["all_day"]:
        s, e = ev["start"].isoformat(), (ev["end"] + dt.timedelta(days=1)).isoformat()
    else:
        s = ev["start"].isoformat()
        e = (ev.get("end") or ev["start"]).isoformat()
    q = {"path": "/calendar/action/compose", "rru": "addevent", "subject": ev["summary"], "startdt": s, "enddt": e,
         "allday": "true" if ev["all_day"] else "false", "location": ev.get("location") or "",
         "body": ev.get("description", "") + ("\n\n" + ev["url"] if ev.get("url") else "")}
    return "https://outlook.live.com/calendar/0/deeplink/compose?" + urlencode(q)
