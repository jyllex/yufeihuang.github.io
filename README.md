# yufeihuang.art

Personal website of Yufei Huang (黄昱斐), composition student in Tokyo. Static files on GitHub
Pages, built from structured content with a small Python generator. Read **AGENTS.md** first.

## Build

```sh
pip install -r _build/requirements.txt          # Jinja2, Pillow, fontTools, brotli, segno
python3 _build/build.py --check                 # validate the content
python3 _build/build.py --preview /tmp/preview  # private preview: drafts + demo data
python3 _build/build.py                         # production build into this folder
```

Fonts are downloaded once from pinned Google Fonts / Steinberg sources into `_build/.cache/`
and subset during the build (Japanese and Chinese faces contain only the characters the site
uses). `pdftoppm` (poppler) is used for score cover thumbnails if present.

To look at a build locally: `cd /tmp/preview && python3 -m http.server`.

## Layout

| Path | What |
|---|---|
| `_build/content/` | All content as JSON: `site.json`, `works/*.json`, `concerts/*.json`, `venues.json`, `people.json`, `instruments.json`, `news.json`, `about.json`, `texts/`, `i18n.json`, `demo/` |
| `_build/templates/` | Jinja2 page templates |
| `_build/static/` | CSS (design tokens in `01-tokens.css`), JavaScript, vendored PDF.js |
| `_build/modules/` | Interactive composition modules, one folder per piece |
| `_build/tools/` | `score_fragment.py` — cut real notation out of a score PDF |
| `_build/state/` | Calendar sequence numbers and the list of generated files (commit both) |
| `media/` | Images, notation fragments, audio, score covers (served as they are) |
| `s/` | Score PDFs (addresses kept from the old site) |
| `docs/` | Editing guides, module guide, missing material, status report |
| everything else | **Generated** by the build — do not edit |

## Publishing

GitHub Pages serves the root of `main` at `https://www.yufeihuang.art` (`CNAME`). Work happens
on branches; merging into `main` publishes. DNS is at Squarespace Domains (`www` CNAME →
`jyllex.github.io`, apex → GitHub's A records). **The MX records belong to Google Workspace
(info@yufeihuang.art) and must not be changed.**

## Guides

- [docs/content-guide.md](docs/content-guide.md) — adding works, concerts, news, translations
- [docs/interactive-modules.md](docs/interactive-modules.md) — building a new interactive edition
- [docs/missing-material.md](docs/missing-material.md) — what the owner still needs to supply
- [docs/status.md](docs/status.md) — what is done, partly done, and not done

## Licences

Fonts: SIL Open Font License (copies in `assets/fonts/`). PDF.js: Apache 2.0
(`assets/vendor/pdfjs/LICENSE.txt`). Site content © Yufei Huang.
