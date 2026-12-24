# Frontend Engineering Audit: stronger site

**Perspective**: Frontend Engineer
**Date**: 2026-12-25
**Plan**: branch `stronger-site` (the built code, not a plan)

## Plan Summary
Four new static pages, a listen-and-follow component, and sound for one existing canvas piece. The
site is static HTML with vanilla ES modules, so the React, Zustand and TypeScript checks do not
apply; their equivalents (state, cleanup, writes per frame, input data) are reviewed instead.

## Files Reviewed
| File | Frontend Role | Risk |
|------|--------------|------|
| `static/js/follow.js` | Reads the shared player, marks the current bar | Medium |
| `static/js/piece-sound.js` | Web Audio for Visceral Mechanics | Medium |
| `static/js/pieces.js` | Canvas pieces (hooks added, cleanup fixed) | Medium |
| `static/js/guitar-tags.js` | Tag filter, now used twice | Low |
| `static/js/site.js` | Lazy loading, hiding ended concerts | Low |
| `static/css/10-pages.css` | New pages | Low |
| `lib/content.py`, `build.py` | Validation and generation | Low |

## Verdict: APPROVE WITH CHANGES (changes made)

## Critical Issues (Must Fix)
| # | Issue | File(s) | Why It Breaks | Code Fix |
|---|-------|---------|---------------|----------|
| 1 | Theme observer and media-query listener never removed | `pieces.js` | The router swaps pages in place, so each visit left a live observer drawing to a dead canvas | Fixed: both released in `destroy()` |
| 2 | Quiet text on tinted blocks under 4.5:1 | tokens | Fails WCAG AA on Home and For performers | Fixed: `--ink-2-tint` |
| 3 | Fresh clone could not build | `build.py` | Fonts were fetched after the images that need them | Fixed: fetched first |

## Recommendations
| # | Issue | File(s) | Why | Fix |
|---|-------|---------|-----|-----|
| 1 | Not run in Firefox or on an iPhone | all | Run later in WebKitGTK (sound and following work); Firefox could not be installed here | Try the strike sound and the follow view on an iPhone |
| 2 | Bar times set from the audio only | `visceral-mechanics.json` | Bars 19-21 are the least certain | Owner checks by ear |
| 3 | `dial()` measures in a scroll handler | `mech.js` | Older code, untouched here | Move to observers when next edited |

## Nice-to-Haves
| # | Suggestion | Rationale |
|---|------------|-----------|
| 1 | Rename `guitar-tags.js` | It now filters works too |

## Render Path Analysis
The player emits `time` about four times a second. `follow.js` adds a frame loop only while its own
track plays and its window is on screen. It compares the bar with the last one shown and writes only
when that changes (18 writes in 69 s): three custom properties, one status text, one `hidden` flag.
CSS does the rest, and only `transform` is animated. The strike sound is decoded once, off the main
context, before the first strike; at most eight short sources are created per strike.

## Measured
Chromium, 390 x 844, CPU slowed four times: layout shift 0 on all six pages; no long tasks while
following for 12 s. On load, one long task on Home (197 ms), Press (67 ms) and Visceral Mechanics
(64 ms). axe (WCAG 2.2 AA): no violations left on ten pages, light and dark, at 1280 and 390 px.

## Type Safety Assessment
No TypeScript. Content is validated at build time: unknown concerts in a season and missing audio
files stop the build.

## Verdict Details
- Component Architecture: PASS
- State Management: PASS (one player, one source of time)
- Type Safety: N/A, build-time validation in place
- Rendering Performance: PASS
- Bundle Impact: PASS (`follow.js` loads only where used; no dependencies added)
