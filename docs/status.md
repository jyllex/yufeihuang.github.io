# Status — December 2026 redesign (branch `redesign`)

The live site on `main` is unchanged until the owner approves merging.

## Working

- **Build**: Python + Jinja2 static generator; content as JSON; `--check` validation (ids,
  references, files, dates, time zones); production and preview builds; demo dataset kept
  apart; generated-file manifest so stale pages are removed safely.
- **Design system**: tokens, light / dark / automatic appearance (remembered), self-hosted
  fonts subset at build time (Japanese and Chinese only contain the characters used),
  responsive layouts checked at 390 and 1280–1440 px.
- **Languages**: English `/`, Japanese `/ja/`, Chinese `/zh/`; all interface text translated;
  content translations with draft/approved states; switching language keeps the page and
  the playing recording; remembered choice; `hreflang` alternates.
- **Pages**: home, works catalogue, work pages (levels A/B/C), concerts (list, calendar,
  posters), concert pages (all states: upcoming, past, cancelled, postponed, sold out,
  multi-day, two on one day, online, embargoed), calendar subscription page, About (with
  printable works list and performance list), Contact (mailto routes with subjects), `/live`,
  404, redirects from every old address.
- **Catalogue**: search (titles, instruments in three languages), categories, filters
  (recording, score, interactive, players, duration, year), sorting, state in the address,
  ensemble search (exact ensemble / playable subset).
- **Player**: one shared player that survives page changes, queue, seek, volume, media keys
  and lock screen, position remembered after a full reload (never resumes by itself).
- **Score viewer**: PDF.js, page navigation, zoom, fit width/page, two-page view, full screen,
  pinch and trackpad zoom, keyboard, links to a page (`#score-p5`), download when allowed,
  page turns that follow a recording's sync map.
- **Calendar**: per-concert `.ics`, `concerts.ics` feed (UID, SEQUENCE, DTSTAMP,
  LAST-MODIFIED, STATUS, VTIMEZONE, folding, escaping — validated with the `icalendar`
  library), Apple / Google / Outlook links.
- **Sharing**: Open Graph images generated per page (flyer or notation fragment), QR codes
  (SVG + PNG) for every work, concert and main page, JSON-LD (Person, MusicComposition,
  MusicEvent, BreadcrumbList), sitemap with language alternates.
- **Uzumaki**: working interactive prototype (see docs/interactive-modules.md).

## Partly done

- **Score following**: page turns work; bar highlighting (bounding boxes) is in the data
  format but not drawn yet. No real sync maps exist yet.
- **Ensemble search**: doublings and transpositions are stored but not yet used in matching.
- **Content management**: JSON files edited through chat. There is no web admin: GitHub Pages
  has no server, and an admin page without a real backend would be fake. A Git-based editor
  (e.g. Decap CMS) can be added later.
- **Scheduled publication**: honoured whenever the site is built, but nothing rebuilds the
  site automatically at the announcement time yet (planned: a scheduled GitHub Action, or
  ask in chat).
- **Promotional graphics**: only the 1200×630 link previews; Instagram / Story / square / A4
  formats are a later step.
- **Accessibility**: landmarks, headings, keyboard use, focus, labels, reduced motion and
  colour contrast are in place; no formal WCAG audit or screen-reader session yet.

## Limitations

- The repository is public, so unpublished or embargoed material must not be committed;
  a private source repository is the fix (needs the owner to create it).
- Between builds, ended concerts are hidden from "upcoming" lists by the browser, but feeds
  and the HTML only change on the next build.
- In the private Claude preview, downloads (.ics, PDF), mail links, YouTube and address-bar
  routing are blocked by the preview frame; they work on the real site.
- iPhone Safari cannot put the score viewer itself into full screen.
- No real recordings yet: the preview uses two synthesized test signals, labelled as such.

## Not started (later enhancements from the brief)

Further interactive editions; Verovio / MusicXML features; promotional graphic generator;
printable CV; regional calendar feeds; email notifications; Google Calendar / Drive import
with a private review step; privacy-respecting analytics (optional).
