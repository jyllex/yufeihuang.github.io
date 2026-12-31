# Status — December 2026 redesign (branch `redesign`)

`main` is live at www.yufeihuang.art since December 2026; `redesign` is where work happens.

## 31 December 2026: Ensemble Contemporary α flyer

- 18 March 2027 concert: official flyer (from the owner), ticket link and prices, doors, players,
  programme in concert order. The other two March concerts still have text posters.

## 25 December 2026: bugs fixed

- Visceral Mechanics' strike sounds could go unheard on a phone: the quiet pizzicati are left out
  and the rest brought to a similar level, an iPhone on silent no longer mutes them, and a strike
  made before the sound has loaded is answered as soon as it has.
- The tuning (first 40.5 s) is cut off the full Visceral Mechanics recording (owner), which is now
  8:06, as `visceral-mechanics-premiere.mp3`.
- Directions and Share menus ran off the right edge on phones.
- Crack lines flashed over the Visceral Mechanics score while the page loaded.
- The scroll dial stayed when a wide window was made narrow. The "listen" link on /live/ had no
  target. Low contrast on the 25 March text poster, video buttons and tag counts. Two empty labels
  read out by screen readers on Works.
- Tested in Chromium and in WebKit (Safari's engine, WebKitGTK), not on an actual iPhone.

## Changes of 25 December 2026, second round (live since 25 Dec 2026, approved by the owner)

- New pages in three languages: /march-2027/, /writing/, /performers/, /press/ (AGENTS.md §3b).
- Visceral Mechanics: sounds when struck, and an excerpt that marks the current bar in the preview.
- Awards list on About is public; Nocturnal Misalignment and Visceral Mechanics state their selections.
- Home: "Composer, Tokyo" and the next concert. No music on the home page (owner).
- Guitar arrangement PDFs taken off the site and out of the repository (still in its history, and
  on the owner's computer). Old PDF addresses lead to the guitar list.
- `/blog/` now leads to /writing/; the essay keeps its address.
- Fixed: a build on a fresh clone failed because the link-preview images needed fonts that had not
  been fetched yet; quiet text on tinted blocks was just under 4.5:1; pieces.js left observers
  behind after a page change.

Live, but still to check with the owner: the drafted texts (biographies, the three March blurbs, captions of the
four sounds, all Japanese and Chinese), and the bar times in `follow`.
French Genshin titles (e.g. "Le Souvenir avec le crepuscule") follow the source without accents.

## Changes of 25 December 2026

- New work: À L’ÉCOUTE for bassoon and piano (selected by the JSCM), with its own mechanism.
- Three upcoming concerts (18, 19 and 25 March 2027). Only facts from the organisers' public
  pages are used. Until an official flyer exists a concert gets a poster made of type
  (`type_poster` in `partials/macros.html`); add `flyer` to its JSON and the flyer replaces it.

## 25 December 2026: rehearsal times

- New private pages where performers mark when and where (Sengawa, Chofu) they are free, and the
  owner sees everyone's times, the stretches they share, and sets rehearsals. The storage
  script runs in the owner's yh.musicworks Google account (project "Rehearsal times", 25 Dec 2026).
- The menu button no longer breaks onto two lines on phones in Japanese.

## Changes of 20 December 2026, third round

- Guitar list: an arrangement sold on MyMusicSheet links only there (12, five more found on
  the MyMusicSheet profile: 时暮的思眷, 晨光初映时, 破晓前的流光, 游步欣愉 = "Night at
  Nod-Krai", Hello, Again); the other 38 link their free PDF, now published. The PDFs of the
  12 sold ones are not in the repository.
- Credits: every arrangement says "Arranged by Yufei Huang"; the other names in five files
  (Amia, 小黑白, Kevin, 月見里音楽社) were removed from the .gp files and the PDFs re-exported
  from Guitar Pro.
- The file named 阿馏之歌 is listed and engraved under its own title, 温情的遥忆 (A Memorable
  Fancy); 游步欣愉 keeps its name.
- 41st All Japan Composers Competition (Tokyo International Association of Artists):
  The Fourfold Prison, Jury Prize (審査員賞); Visceral Mechanics, Second Prize (第2位). On
  their pages and in the draft awards list.
- 诗人的工作 (Bard's Adventure) and 退后 (A Step Back) added: the owner's own arrangements,
  reworked in Guitar Pro like the rest, credited to Yufei Huang, linked to MyMusicSheet.
- Concert poster cards all use one A-series frame. The JSCM card uses the cover of the
  official 現音 Music of Our Time 2026 flyer (`poster` in the concert file); a landscape
  image would sit whole on a mat.

## Changes of 20 December 2026, second round

- No YH numbers anywhere: catalogue numbers removed from every work, the score PDFs on the
  site have the "YH" lines redacted (the originals on the owner's Mac are untouched), score
  files renamed (`s/8-variations-in-c-minor.pdf`, `s/visceral-mechanics.pdf`,
  `s/the-fourfold-prison.pdf`) and internal ids renamed (`w-fourfold-prison` etc.). The old
  addresses `/yh1/` … `/yh6/` still redirect.
- Selected test pieces posted with their scores (checked in the owner's email):
  STUMME SCHWESTER (Ensemble Contemporary α Call for Works 2027) and The Pipes of Heaven and
  Earth (Kei Kondo's horn recital, JSCM). Free scores for every composition except
  Nocturnal Misalignment, which has no free material.
- Visceral Mechanics: the Suntory Hall performance, with the talk before and after cut out
  (2:24.0–11:10.3, short fades over room tone, no other processing).
- JSCM final (2 Dec 2026) filled in from the flyer; flyer panel used as its poster.
- Social links: YouTube (compositions) @yufeihuang_music, YouTube (guitar) @yufei_gt,
  Instagram yufeihuang.music.
- Arrangements: guitar only. The Bartók, Debussy and Ravel orchestrations are private and
  their PDFs are out of the repository.
- Guitar arrangements: all 50 finished arrangements in `00 完成` (files credited to someone
  else left out). Each was reworked in the owner's Guitar Pro 8 with one stylesheet
  (`yh_guitar_arrangement.gpss` in Guitar Pro's My Styles: centred title, original title /
  English title / game or singer, "Music by" and "Arranged by Yufei Huang" on the right,
  ensemble bracket, part names, notation + TAB for every part, bar numbers per system) and
  exported to PDF by Guitar Pro into `music_arrangement/00 完成 PDF/`. The original .gp
  files were backed up first to `music_arrangement/_gp originals 2026-12-20/`; the music in
  every file was checked unchanged. The PDFs are copied to `media/scores/guitar/<slug>.pdf`
  but kept out of git (`.gitignore`) and linked only in preview builds until
  `guitar.json` says `"scoresPublic": true`.

## Changes of 20 December 2026 (owner's notes on the preview)

- Home: new line "might be a composer, mostly procrastinating …" (JA/ZH translated), the piano
  portrait instead of the notation detail, and a block layout like the first yufeihuang.art:
  name + portrait, concert posters, works in three columns, a few lines about me, news, dark footer.
- About: the old site's About text in all three languages; Education, Teachers and "For
  organisers" removed (the printable works and performance lists are no longer built).
- Concerts: the list is now poster cards (official flyer, or a typographic stand-in).
- Works: three groups — Classical music (newest first), Popular music
  (cover cards), Guitar arrangements (`content/guitar.json`). Search,
  filters and the ensemble finder are off the page for now (`static/js/catalogue.js` kept).
- Real material from the works folders: Lullabies for Nini (six tracks, Maryna Buksha) and
  Four Pieces I and III as playable recordings (MP3 encodes of the WAV masters, level
  unchanged); covers for YH.1 and YH.2; YH.7 duration and programme note, YH.4 duration from
  the scores.
- Works without files in the folders (Uzumaki, RINGDOWN, Shin-No-Mihashira, The Anatomy of
  Otherwise) are private: not built.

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

## Guitar arrangements refined (Dec 2026, fourth round)

- Every arrangement was refined in Guitar Pro 8 and re-exported to PDF by Guitar Pro: two voices (melody and chords stems up, held bass stems down), left- and right-hand fingering, barré lines and position numerals, string numbers, rhythm stems under the TAB, flat beams, tempo words, and performance notes at the head of page 1. Notes, tuning and arrangements are unchanged (checked note by note against the originals).
- New on the list: 花 (solo version, 2025), 静夜的轻语, 淑女最后的答案, Priceless (new "Game music" group).
- Each arrangement with a performance on the owner's guitar YouTube channel links it ('video' in guitar.json).
- Originals before this round are kept on the owner's computer in `_gp before refine 2026-12-21` and `_pdf before refine 2026-12-21`.

## Interactions (Dec 2026, on the redesign branch, awaiting the owner's approval)

Second round, after the owner asked for interactions rather than animations that play on
their own: the typewriter name, split-flap dates, rolling counters and stepped ruled lines
are gone. Scrolling now brings each part of a page into focus and lets it go (scroll-driven
CSS); each original work has its own small mechanism made from its engraved fragment
(pieces.js). Kept: key-travel buttons, rotary appearance switch, metronome loader, page
feed, scroll dial, poster swing, tape-deck player. See AGENTS.md §3 (Motion).

Follow-up (21 Dec): softer Visceral Mechanics tremor, wider Fourfold Prison bars, a vinyl
record for the two albums, nothing on 8 Variations, and guitar arrangements as one
alphabetical list with tag filters.

Also 21 Dec: guitar arrangements show official titles in each language (Genshin tracks from
the official HOYO-MiX names via the Genshin Impact Wiki; Jay Chou's English titles as his label
lists them on KKBOX); "Despair by Charm" (single, 1 Nov 2025, two of the Four Pieces) has its
own page with the jellyfish cover, and Four Pieces no longer carries that name or cover;
Higurashi has its new cover and is listed as a single. The three releases link to their
album pages on Apple Music, Spotify and Deezer, and Despair by Charm and Higurashi also to
NetEase Cloud Music (Lullabies for Nini is not on NetEase). The streaming services list
Higurashi as 2025; NetEase's listing is dated 30 April 2023, matching the 2023 on the cover, so the site keeps 2023.

## Scores (21 Dec 2026)

- Every guitar arrangement is a free PDF; all MyMusicSheet links are gone from the site (the
  owner is taking the listings down there).
- Original works show only a few watermarked pages (`media/score-previews/`). The full PDFs
  were removed from the site, but they are still in this public repository's git history
  (commits before this change) unless the history is rewritten.
- Four Pieces for Piano's PDF does not embed its Bravura music font (and page 3 has a broken
  font object), so every renderer drew it without noteheads or clefs. The previews and the
  fragment were made from a repaired copy with the font embedded; the owner's own PDF is
  unchanged and should be re-exported with fonts embedded before it is sent to anyone.

## Popular-music audio (22 Dec 2026)

The site plays only previews of Lullabies for Nini and Despair by Charm (the first minute, or
half a short track), cut from the published MP3s without re-encoding; Four Pieces for Piano
uses the same previews. Full tracks are only on the streaming services. The full MP3s were
removed from the repository's whole history (git filter-repo, force-pushed 22 Dec 2026).
GitHub can still serve them through the old commit addresses until GitHub Support purges its
cached copies; the owner has to file that request. The 404 page now works at any depth.
