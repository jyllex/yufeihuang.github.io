# AGENTS.md — yufeihuang.art

Guidance for anyone (person or AI session) continuing work on this site. Read it before
changing anything. The owner is Yufei Huang (黄昱斐, コウ・イクヒ), a composition student in
Tokyo. The site is maintained mostly through chat: the owner puts material in
`~/Documents/personal site` on their Mac and asks for changes.

## 1. What the site is for

1. People can easily listen to and discover the music.
2. People can easily find and attend upcoming concerts.
3. Individual compositions get room for their own carefully designed interactive editions.

Someone looking for tickets, a score or a recording must reach it in one or two steps,
without understanding any experimental interaction.

## 2. Tone of the writing (very important)

- The owner is "a normal composition student doing something they enjoy". No カッコつけ.
- Short, plain, modest, human sentences. First person on the home and About pages.
- Never write: "exploring the boundaries between sound and silence", "a unique voice",
  "at the intersection of tradition and innovation", "internationally acclaimed",
  "discover my artistic universe", "experience sound like never before", manifestos,
  slogans, mission statements. No self-deprecation either.
- Never invent achievements, qualifications, motivations, affiliations, programme notes,
  durations, dates, venues, performers, ticket prices or reviews. Never interpret a title
  philosophically. Programme notes come from the owner or the published score only.
- Selected ≠ finalist ≠ prize. Keep official award and concert names exactly as issued.
- Text you draft yourself goes in with `"review": "draft"` (or a `_draft` language list)
  so it only appears in preview builds until the owner approves it.

## 3. Visual identity (keep it; do not redesign when adding content)

A carefully typeset printed music publication that happens to contain interactive music.
90 % quiet, 10 % surprising. Expensive through precision and restraint.

- Colours (tokens in `_build/static/css/01-tokens.css`): paper #F5F1E8, paper-2 #EDE7DA,
  ink #252420, ink-2 #6F6A61, ink-3 #827D73, burgundy #783B38 / #5D2929, rule #CBC4B6.
  Dark: #1C1D1B, #252624, #ECE6D9, #B4ADA0, accent #C89083, rule #454640.
  Burgundy is for small things only (active nav, playhead, selected filters, upcoming marks).
- Type: Libre Bodoni (names, headings, titles), EB Garamond (reading), IBM Plex Mono
  (durations, dates in lists, timecodes, technical figures), Shippori Mincho (Japanese),
  Noto Serif SC (Chinese), Bravura Text (♭ ♯ ♮ only). All self-hosted and subset by the
  build. Components set `--latin` (text/display/mono), never `font-family`, so CJK falls
  back per element language. Japanese and Chinese are never slanted.
- Durations always with true primes: `6′10″`, `ca. 4′00″` (ja `約4′00″`, zh `约4′00″`).
- Layout: 1320 px wrap, a 3/9 "margin label" grid for sections, fine 1 px rules,
  generous white space, contents-page lists with dot leaders. Square corners.
- Home, Works and Concerts are stacks of full-width **blocks** (owner's request, Dec 2026, after
  the first yufeihuang.art): `.block` on paper, `.block-tint` on paper-2, the footer as a dark
  block. Home: name + portrait split, concert posters, works in three columns, About lines.
  Works are grouped Classical music / Popular music / Guitar arrangements (`genre` on each
  work; guitar arrangements in `content/guitar.json`). Guitar arrangements are one alphabetical
  list filtered by tags (owner, Dec 2026; `guitar-tags.js`): each arrangement's `tags` are ids
  from `tagGroups` — game, composer or singer, genre, players. Tag only what the credit line
  says; never guess a genre or a tie-in.
  Guitar arrangement PDFs come from Guitar Pro 8 itself (stylesheet `yh_guitar_arrangement`,
  File > Export > PDF); never re-engrave them with another tool. Owner's rule (25 Dec 2026,
  replaces "every arrangement is free"): no arrangement PDFs on the site until permission to
  arrange has been checked; each row links its performance video where one exists
  (`scoresPublic` in `guitar.json`; `media/scores/guitar/` is in `.gitignore`). No MyMusicSheet
  links. Every arrangement is credited to Yufei Huang.
- Original works are never published as full PDFs (owner, 21 Dec 2026). A work's score is a
  few watermarked pages (cover + first music pages) made with `_build/tools/score_preview.py`
  into `media/score-previews/<slug>/`; the build refuses a `file` on an original work's score.
  The full PDFs live only on the owner's computer. Old `/s/<slug>.pdf` addresses lead to the
  work page (404 page script).
- The public contact address is yh.musicworks@gmail.com (owner, 22 Dec 2026), set once in
  `_build/content/site.json` (`email`); the score-preview watermark reads it from there too.
  Show no other address of the owner's.
- Released popular music is never on the site in full (owner, 22 Dec 2026). Each track is a
  preview: the first minute, or half the track if shorter, cut from the published MP3 with
  `ffmpeg -t N -c copy` (no re-encoding, nothing else changed), in
  `media/audio/previews/<release>/`, with `previewOf` holding the full length. The full tracks
  are only on the streaming services the page links to. The same applies wherever those
  recordings appear (e.g. Four Pieces for Piano). Never commit a full released track.
- Avoid: rounded card grids, pill buttons, shadows, glassmorphism, gradients, emoji,
  decorative icons, gears, cassette players, 3D rooms, fake paper damage, stock
  photos, AI illustrations, generic audio visualisers, particles, scroll hijacking,
  splash screens, autoplay, ALL-CAPS label rows.
- Motion (owner, Dec 2026: "interactions, not PowerPoint animations", with "an analog and
  mechanical vibe"). Nothing plays by itself on load. `_build/static/js/mech.js` +
  `_build/static/css/09-mech.css`: scrolling brings each part of a page into focus and lets it
  fade and rise away past the top (CSS scroll-driven `view()` timelines, an
  IntersectionObserver fallback) — text racks into focus like a lens, photographs and posters
  develop like a print, engraved notation is printed by a roller; buttons with key travel, a
  three-position rotary appearance switch, a metronome while a page loads, pages feeding in,
  a scroll dial at the right edge on wide screens, posters that swing on a pin, and the player
  as a small tape deck (reels, rolling counter, VU needle on the real level; sound passes
  through unchanged; never on iPhone/iPad). The deck's reels and VU meter go against the older
  "no cassette players / audio visualisers" line below; kept only if the owner approves them.
- Each original work has one small mechanism of its own (`interaction.kind` in its JSON,
  drawn by `_build/static/js/pieces.js` on a canvas from the work's real engraved fragment, or
  its cover for the two albums): Visceral Mechanics shatters when struck; The Fourfold Prison
  has four barred cells; Fantasia "Labyrinth" is cut into turning rings; String Quartet No. 1
  sits on a balance beam; Four Pieces for Piano is a row of hammers; STUMME SCHWESTER has felt dampers to lift; À L’ÉCOUTE holds a
  bassoon note until the piano's strings answer (`resonance`); The Pipes of Heaven and
  Earth has swell-box shutters; Nocturnal Misalignment is three print plates out of register;
  the two albums (Lullabies for Nini, Higurashi) are a record in its sleeve (owner asked for
  vinyl): it slides out, spins when dragged, and a click plays the album through the site
  player, the record turning while it plays. 8 Variations has no mechanism and no fragment
  (owner's wish). Visceral Mechanics trembles softly, never jerks. No sound of their own, except Visceral Mechanics
  (owner, 25 Dec 2026): striking it plays attacks cut from the première recording, with a sound
  switch, silent while the player plays (`piece-sound.js`). Keyboard
  and touch work, the static image is the fallback, reduced motion shows only the image. The
  one-line instruction is `piece.<kind>` in `content/i18n.json`. These are visual metaphors,
  not statements about the music: never describe them as the piece's meaning.
- Real material only: engraved scores (cut with `_build/tools/score_fragment.py`), the
  owner's photographs, official flyers. Never draw imitation notation. If nothing real is
  available, use type and white space.

- No music on the home page (owner, 25 Dec 2026): no play button, no player there.
- The home line is "Composer, Tokyo" with the next concert under it; "might be a composer,
  mostly procrastinating …" is on About (`motto` in `about.json`).

## 3b. Pages added 25 Dec 2026

- `/march-2027/`: a run of concerts (`content/seasons/*.json`). Dates, places, performers and
  tickets come from the concert files: add `ticketUrl` or `flyer` there, not here. For the next
  run, copy the file with a new route.
- `/writing/`: every text in `content/texts/`, newest first, with its `lede` (the text's own words).
- `/performers/`: classical works filtered by instrument and length (`guitar-tags.js` with
  `data-keep-order`), and the short passages in a work's `sounds`.
- `/press/`: `content/press.json`. Quotes must be real, already published, and name their source.
- Listen and follow on a work page: `follow` in the work's JSON, `follow.js`. Bar times for
  Visceral Mechanics were set from the attacks in the recording, not checked by the owner yet.

## 4. How the site is built

- Static site on GitHub Pages, published from the root of `main` (custom domain
  `www.yufeihuang.art`, `CNAME`). The repository is **public**.
- Source: `_build/` — `build.py`, `lib/`, `templates/` (Jinja2), `static/` (CSS, JS,
  vendored PDF.js), `modules/` (one folder per interactive piece), `content/` (JSON).
- Media served in place: `media/` (images, fragments, audio, score previews, guitar PDFs).
- Everything else at the root is generated: never edit it by hand.
- `python3 _build/build.py` — production build into the root (needs
  `pip install -r _build/requirements.txt`; fonts are fetched once into `_build/.cache`).
- `python3 _build/build.py --preview /tmp/yh-preview` — private preview with drafts and
  the demo dataset; links point at `index.html` files so it works from any folder.
- `python3 _build/build.py --check` — validate content (ids, references, files, dates).
- Languages: English at `/`, Japanese at `/ja/`, Chinese at `/zh/`. Old addresses
  (`/yh1/`…`/yh6/`, `/higurashi/`, `/blog/`, `/home/`, `/classicalarr/`) are redirects.

## 5. Content integrity rules enforced by the build

- `visibility`: public, unlisted (built, never listed), private/draft (never built),
  scheduled (`publishAt`), archived, revision. Each score and recording has its own.
- Concerts: `status` (tentative/confirmed/postponed/cancelled), `ticketStatus`,
  `visibility` and `announceAt` are independent. Nothing about an embargoed concert is
  built before `announceAt` — but **the JSON file itself is readable on GitHub**, so
  never commit embargoed or private material to this repository. (Plan: a separate
  private source repository; see docs/status.md.)
- Demo data lives only in `_build/content/demo/` and is only used by `--preview`.
- Calendar: UID = concert id, SEQUENCE bumps automatically on change
  (`_build/state/calendar.json`, commit it). Unknown times → all-day; unknown end → none.
- Never alter supplied recordings (no normalising, dynamic compression, trimming). Web copies
  are plain MP3 encodes of the masters at the same level; note the master in `master`.

## 6. Interactive composition pages

One module per piece in `_build/modules/<id>/` (`explore.js`, `explore.css`, `data.json`),
loaded only on its own page. Before building one: study the score, recording and the
owner's explanation; find one characteristic thing; build the simplest interaction that
lets a visitor experience it. Prototype geometry or timings stay labelled
"prototype / not verified" until checked against the score. No sound before a click; never
interrupt a playing recording; keyboard, touch, reduced motion and a no-sound path are
required. See docs/interactive-modules.md.

## 6b. Rehearsal times

`/rehearsals/` (performers, by private link) and `/rehearsals/manage/` (owner) plan rehearsals at
Sengawa or Chofu (owner, 25 Dec 2026). Not in the menu, sitemap or search engines. The data lives
in a Google Apps Script in the owner's account, never in this public repository. See
docs/rehearsals.md.

## 7. Working agreements

- Never deploy, buy services or publish private information without the owner's approval.
  Work on a branch; the owner approves merging into `main`.
- Preserve existing URLs, content and earlier work. Small, reversible changes.
- After any change: `--check`, a preview build, and a look at phone and desktop widths.
- Keep docs/status.md and docs/missing-material.md current.
