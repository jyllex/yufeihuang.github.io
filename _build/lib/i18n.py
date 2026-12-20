"""Languages, interface strings, localised fields and date/duration formatting."""
import datetime as dt
import json
from pathlib import Path

LANGS = ["en", "ja", "zh"]
HTML_LANG = {"en": "en", "ja": "ja", "zh": "zh-Hans"}
OG_LOCALE = {"en": "en_GB", "ja": "ja_JP", "zh": "zh_CN"}
LANG_LABEL = {"en": "EN", "ja": "日本語", "zh": "中文"}
LANG_NAME = {  # name of language X written in language Y
    "en": {"en": "English", "ja": "英語", "zh": "英文"},
    "ja": {"en": "Japanese", "ja": "日本語", "zh": "日文"},
    "zh": {"en": "Chinese", "ja": "中国語", "zh": "中文"},
}
PREFIX = {"en": "", "ja": "ja/", "zh": "zh/"}

MONTHS_EN = ["January", "February", "March", "April", "May", "June", "July", "August",
             "September", "October", "November", "December"]
MONTHS_EN_SHORT = [m[:3] for m in MONTHS_EN]
WEEKDAYS_EN = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
WEEKDAYS_JA = ["月", "火", "水", "木", "金", "土", "日"]
WEEKDAYS_ZH = ["周一", "周二", "周三", "周四", "周五", "周六", "周日"]


class Strings:
    def __init__(self, path: Path):
        self.data = json.loads(path.read_text(encoding="utf-8"))["strings"]
        self.missing = set()

    def t(self, key, lang, **kw):
        entry = self.data.get(key)
        if entry is None:
            self.missing.add(key)
            return key
        s = entry.get(lang) or entry.get("en") or key
        for k, v in kw.items():
            s = s.replace("{" + k + "}", str(v))
        return s

    def gaps(self):
        return [(k, l) for k, e in self.data.items() for l in LANGS if not e.get(l)]


def loc(field, lang, allow_draft=False):
    """Pick the text of a localised field for `lang`.

    Returns (text, actual_lang, is_draft). Accepts a plain string (treated as English),
    or a dict with any of en/ja/zh and an optional '_draft' list. Unapproved drafts are only
    used when allow_draft is true; otherwise the English text is returned instead.
    """
    if not field:
        return None, lang, False
    if isinstance(field, str):
        return field, "en", False
    drafts = set(field.get("_draft", []))
    text = field.get(lang)
    if text and (lang not in drafts or allow_draft):
        return text, lang, lang in drafts
    for fallback in ["en", "ja", "zh"]:
        t = field.get(fallback)
        if t and (fallback not in drafts or allow_draft):
            return t, fallback, fallback in drafts
    return None, lang, False


def title_parts(title, lang):
    """Original title plus an approved translation for this language, if any.

    Titles are never translated automatically: the original is always shown.
    Returns (original, original_lang, translation_or_None, alt_dict_or_None)."""
    original = title.get("original")
    olang = title.get("originalLang", "en")
    translation = title.get(lang) if lang != olang and title.get(lang) and title.get(lang) != original else None
    return original, olang, translation, title.get("alt")


# ---------------------------------------------------------------- dates & times

def as_date(s):
    return dt.date.fromisoformat(s) if isinstance(s, str) else s


def date_long(d, lang, weekday=True):
    d = as_date(d)
    if lang == "ja":
        s = f"{d.year}年{d.month}月{d.day}日"
        return s + (f"（{WEEKDAYS_JA[d.weekday()]}）" if weekday else "")
    if lang == "zh":
        s = f"{d.year}年{d.month}月{d.day}日"
        return s + (f"（{WEEKDAYS_ZH[d.weekday()]}）" if weekday else "")
    s = f"{d.day} {MONTHS_EN[d.month - 1]} {d.year}"
    return (WEEKDAYS_EN[d.weekday()] + " " + s) if weekday else s


def date_short(d, lang):
    d = as_date(d)
    if lang in ("ja", "zh"):
        return f"{d.year}.{d.month}.{d.day}"
    return f"{d.day} {MONTHS_EN_SHORT[d.month - 1]} {d.year}"


def date_range(d1, d2, lang):
    d1, d2 = as_date(d1), as_date(d2)
    if not d2 or d1 == d2:
        return date_long(d1, lang)
    if lang in ("ja", "zh"):
        wd = WEEKDAYS_JA if lang == "ja" else WEEKDAYS_ZH
        right = (f"{d2.month}月" if d2.month != d1.month or d2.year != d1.year else "") + f"{d2.day}日（{wd[d2.weekday()]}）"
        if d2.year != d1.year:
            right = f"{d2.year}年" + right
        return f"{d1.year}年{d1.month}月{d1.day}日（{wd[d1.weekday()]}）–{right}"
    if d1.year == d2.year and d1.month == d2.month:
        return f"{d1.day}–{d2.day} {MONTHS_EN[d1.month - 1]} {d1.year}"
    if d1.year == d2.year:
        return f"{d1.day} {MONTHS_EN[d1.month - 1]} – {d2.day} {MONTHS_EN[d2.month - 1]} {d1.year}"
    return f"{date_long(d1, lang, False)} – {date_long(d2, lang, False)}"


def weekday(d, lang, short=False):
    d = as_date(d)
    if lang == "ja":
        return WEEKDAYS_JA[d.weekday()] + ("" if short else "曜日")
    if lang == "zh":
        return WEEKDAYS_ZH[d.weekday()]
    return WEEKDAYS_EN[d.weekday()][:3] if short else WEEKDAYS_EN[d.weekday()]


def month_name(m, lang, short=False):
    if lang in ("ja", "zh"):
        return f"{m}月"
    return MONTHS_EN_SHORT[m - 1] if short else MONTHS_EN[m - 1]


def duration(dur, strings, lang):
    """6′10″ with true prime marks; 'ca.' / 約 / 约 when approximate."""
    if not dur or not isinstance(dur, dict) or dur.get("seconds") is None:
        return None
    m, s = divmod(int(dur["seconds"]), 60)
    text = f"{m}′{s:02d}″"
    if dur.get("approx"):
        ca = strings.t("misc.ca", lang)
        text = (ca + text) if lang in ("ja", "zh") else (ca + "\u00a0" + text)
    return text


def seconds_clock(sec):
    sec = int(round(sec or 0))
    return f"{sec // 60}:{sec % 60:02d}"


def join_list(items, lang, strings):
    items = [i for i in items if i]
    if not items:
        return ""
    if lang == "en":
        if len(items) == 1:
            return items[0]
        if len(items) == 2:
            return f"{items[0]} and {items[1]}"
        return ", ".join(items[:-1]) + " and " + items[-1]
    sep = "、"
    joiner = "と" if lang == "ja" else "与"
    if len(items) == 1:
        return items[0]
    return sep.join(items[:-1]) + joiner + items[-1]
