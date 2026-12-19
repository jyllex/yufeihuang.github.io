# yufeihuang.art

Personal website of Yufei Huang (composer). Plain static files, published with GitHub Pages
from the root of the `main` branch. Rebuilt from the former Squarespace site in December 2026;
page addresses are the same as before (`/works`, `/blog`, `/yh5`, `/s/<score>.pdf`, …).

## How it is organised

| Where | What |
|---|---|
| `_build/site.json` | Site title, navigation, social links, contact email, the **Events** list, and the list of images and PDFs |
| `_build/pages/*.html` | One file per page: a short header (`path`, `title`, `section`) and the page body |
| `_build/diary/*.html` | One file per Diary post, named `YYYY-MM-DD-slug.html`; the Diary index is generated from these |
| `_build/build.py` | Turns the above into the published pages (Python 3 standard library only) |
| `assets/css/site.css` | The one stylesheet |
| `assets/img/`, `s/` | Images and score PDFs |
| everything else at the root | **Generated** — do not edit by hand; edit `_build/` and rebuild |

## Updating

1. Edit the content in `_build/` (and add any new image to `assets/img/` or PDF to `s/`, with an entry under `assets` in `site.json`).
2. Run `python3 _build/build.py`.
3. Commit everything and push to `main`. GitHub Pages publishes within a minute or two.

Common jobs:

- **New event** — add an entry at the top of `events` in `site.json`.
- **New Diary post** — add `_build/diary/YYYY-MM-DD-slug.html` (copy the header of an existing post).
- **New work** — add `_build/pages/<name>.html` and link it from `_build/pages/works.html`.

In page bodies, `{{asset:key}}` gives the address of an image or PDF from `site.json`,
`{{img:key|alt text}}` a complete image tag.

## Images and PDFs still on Squarespace

`build.py` prints a warning for every file listed in `site.json` that is not in this repository yet;
those still load from the old Squarespace site. **All of them must be copied here before the
domain is pointed at GitHub Pages and before the Squarespace site is cancelled.**
`python3 _build/build.py --strict` fails while any are missing.

## Domain

- Until the switch the site is previewed at `https://jyllex.github.io/yufeihuang.github.io/`, and `base` in `site.json`
  holds that repository prefix. **At the switch set `base` to an empty string and rebuild.**
- Canonical address: `https://www.yufeihuang.art` (the bare domain redirects to it).
- At the switch: add a `CNAME` file containing `www.yufeihuang.art`; in the domain's DNS,
  `www` → CNAME `<github-username>.github.io`, and the bare domain → GitHub Pages' A records.
- The domain's **MX records belong to Google Workspace (info@yufeihuang.art) and must not be changed.**

## Fonts

Barlow Semi Condensed and Work Sans, self-hosted under the SIL Open Font License (licences in `assets/fonts/`).
