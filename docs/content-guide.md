# Content guide

All content is JSON under `_build/content/`. After any change run
`python3 _build/build.py --check`, then a preview build, then the production build.
Text that has three languages is written `{"en": "…", "ja": "…", "zh": "…"}`; add
`"_draft": ["ja"]` to keep a language as an unapproved draft (shown only in previews; the
public site falls back to English). Prose fields accept a small Markdown subset:
blank line = paragraph, single line break = `<br>`, `*italic*`, `**bold**`, `[link](https://…)`,
`<ja>…</ja>` / `<zh>…</zh>` for a phrase in another language.

## Add a composition

Create `_build/content/works/<slug>.json` (the slug becomes `/works/<slug>/`; lower case,
hyphens; never change it once published — add the old address to `legacy` if you must).

```json
{
  "slug": "example-piece",
  "id": "w-example-piece",
  "catalogue": "YH.8",
  "title": {"original": "Example Piece", "alt": {"text": "例", "lang": "ja"}},
  "subtitle": null,
  "year": 2027, "revised": null,
  "duration": {"seconds": 425, "approx": true},
  "players": [{"instrument": "clarinet"}, {"instrument": "violin", "count": 2}, {"instrument": "piano", "doubles": []}],
  "forText": null,
  "categories": ["chamber"],
  "level": "B",
  "visibility": "public",
  "featured": null,
  "movements": [{"title": "I.", "seconds": 120}],
  "notes": {"en": "Programme note from the owner…", "ja": "…"},
  "dedication": null, "commission": null,
  "recordings": [{"id": "r-example-1", "audio": "media/audio/example-2027-05-01.mp3", "durationSeconds": 425,
                   "performers": ["p-someone"], "label": {"en": "Live, 1 May 2027"}, "credit": {"en": "Ensemble X, conducted by Y. Recorded by Z."},
                   "visibility": "public", "sync": null}],
  "scores": [{"id": "s-example", "kind": "full", "file": "s/example-score.pdf", "pages": 24, "download": true, "visibility": "public"}],
  "videos": [{"youtube": "VIDEO_ID", "title": "…"}],
  "streaming": [{"service": "spotify", "href": "https://open.spotify.com/album/…"}],
  "fragment": {"file": "media/fragments/example.png", "caption": {"en": "Example Piece, bars 1–4"}},
  "module": null,
  "review": "approved",
  "updated": "2027-05-02",
  "source": "Where each fact came from (never shown)."
}
```

- `instrument` ids are in `instruments.json` (add new ones there, with aliases in all
  three languages; they drive the ensemble search). `forText` overrides the automatic
  "for flute and piano" line when the score words it differently.
- `level`: `A` bespoke interactive edition (needs `module`), `B` standard page, `C` short
  catalogue entry. Internal only; never shown.
- `featured`: a number puts the work on the home page in that order (up to six).
- Scores: put only files that may be public in `s/`. A restricted score is simply not
  listed; the page then offers a request link. A short public excerpt is a separate PDF
  with `"kind": "preview"` — never hide pages of a full PDF with code.
- Notation fragment: `python3 _build/tools/score_fragment.py s/score.pdf PAGE x0 y0 x1 y1 media/fragments/name.png`
  (fractions of the page). Only from the owner's own engraved scores.
- Recordings are played exactly as supplied. Check permission before publishing.
- Released popular music: only previews go on the site (see AGENTS.md). Cut one with
  `ffmpeg -i full.mp3 -t 60 -map 0:a -c copy -map_metadata 0 media/audio/previews/<release>/<track>.mp3`
  and give the recording `"durationSeconds": 60, "previewOf": <full length in seconds>`.
- `streaming`: release pages on streaming services, shown as "Listen on" buttons. `service`
  is one of `apple`, `spotify`, `deezer`, `netease`; copy the address from the service's own
  album page (Apple Music links without a country, e.g. `https://music.apple.com/album/ID`).

## Add a concert

Create `_build/content/concerts/<YYYY-MM-DD-short-name>.json`:

```json
{
  "slug": "2027-03-25-example-concert",
  "id": "c-2027-03-25-example",
  "title": {"original": "公式の演奏会名", "originalLang": "ja", "en": "Official English title, if the organiser gives one"},
  "series": null,
  "start": {"date": "2027-03-25", "time": "19:00"},
  "end": {"date": null, "time": null},
  "doors": "18:30",
  "timeZone": "Asia/Tokyo",
  "venue": "v-some-hall",
  "online": null,
  "eventType": ["festival"],
  "performances": [{"work": "w-example-piece", "premiere": "world", "performers": ["p-someone"]}],
  "programme": {"ja": "Complete programme as supplied"},
  "organizer": {"name": {"original": "主催者"}, "url": "https://…"},
  "officialUrl": "https://…",
  "ticketUrl": "https://…",
  "tickets": [{"label": {"en": "General", "ja": "一般"}, "price": 3000, "currency": "JPY", "advance": true},
              {"label": {"en": "Students", "ja": "学生"}, "price": 1500, "currency": "JPY"}],
  "seating": "unreserved",
  "sameDay": true,
  "reservation": {"en": "…", "ja": "要予約…"},
  "ticketStatus": "on-sale",
  "status": "confirmed",
  "visibility": "public",
  "announceAt": null,
  "featured": false,
  "flyer": {"file": "media/img/flyer-2027-03-25.jpg", "description": {"en": "What the flyer says, for screen readers."}},
  "review": "approved",
  "updated": "2027-02-01"
}
```

- Venue (`venues.json`) and performers (`people.json`) are entered once and referred to by id.
  Leave `address`, `station`, `access` empty until they are supplied; never guess them.
- `status`: tentative · confirmed · postponed · cancelled. Completed is automatic.
  `ticketStatus`: none · forthcoming · reservations-open · on-sale · sold-out · free.
- Postponed with no new date: keep the original date, `"status": "postponed"`. When a new
  date is known, change the date in the same file and set `status` back to `confirmed`:
  calendar subscribers get the update because the id stays the same.
- Unknown start time: leave `time` null (it becomes an all-day calendar entry).
  Never fill in an end time that the organiser has not announced.
- Multi-day festivals: set `end.date`; give a performance its own `date` if known.
- One concert updates everything: home page, concert list, calendar view, `concerts.ics`,
  the work's page (next performance / history), About, `/live`, link previews, QR codes.

## News

`news.json`: `{"id", "date": "YYYY-MM-DD", "text": {…}, "concert"|"work"|"text_ref"|"href"}`.
Plain facts only, no press-release language.

## About page

`about.json`. Each block has `review`; only `approved` blocks are public. Keep the casual
first-person introduction separate from the formal third-person biographies.

## Demonstration data

`_build/content/demo/` holds clearly fictional concerts, venues, performers and two
synthesized test signals, used only by `--preview` to show every layout state. The
production build never reads that folder. To drop it entirely, delete the folder and the
`media/audio/demo/` files.

## Home page

`site.json → home`: `intro` (the short sentence), `visual` (which work's notation fragment
is shown), `featuredConcert` (otherwise the next concert, or one marked `"featured": true`),
`newsCount`.
