# Interactive editions (Level A composition pages)

Each piece that gets a bespoke experience has one folder in `_build/modules/<id>/`:

| File | Purpose |
|---|---|
| `explore.js` | ES module exporting `mount(element, context)` → `{ destroy() }` |
| `explore.css` | Styles, loaded only on that page |
| `data.json` | Data and all visible text (en/ja/zh); mark unverified material `"verified": false` |

Hook it up in the work's JSON: `"level": "A", "module": {"id": "<id>", "status": "prototype"}`.
The page then shows three modes — Explore, Listen, Score — that share one player, so
switching never interrupts a recording. The recording, score and notes stay reachable below
without using the interaction.

## The context a module receives

```js
mount(el, {
  lang,          // "en" | "ja" | "zh"
  data,          // parsed data.json
  workId,        // e.g. "w-uzumaki"
  player,        // shared player: player.state, player.currentTime, player.on("change"|"time", fn), player.seek(s), player.pause()
  reduceMotion,  // MediaQueryList for prefers-reduced-motion
  announce,      // announce(text) to screen readers
  t, siteData, base
});
```

Follow the shared player only when `player.state.track.workId === workId`. A recording's
`sync` object (per recording, edited by hand) is available as `player.state.track.sync`.

## Rules

1. Design from the music: read the score, listen, ask the owner; pick one characteristic
   thing (form, a gesture, an acoustic property, an accident, a joke) and the simplest
   interaction that lets a visitor feel it. No generic visualisers, particles or
   decoration for its own sake. Some pieces need nothing interactive at all.
2. Prefer SVG and plain JavaScript. WebGL only if the music truly needs it.
3. No sound before a click or tap. Never start or stop a recording by yourself; if the
   player is playing, keep demonstration sounds silent and say why.
4. Mouse, trackpad, touch and keyboard. A reduced-motion path. Usable without sound.
5. Label demonstrations and unverified geometry or timings plainly ("prototype", "not
   checked against the score yet"). Synthesized tones are never presented as the piece.
6. Clean up in `destroy()`: animation frames, listeners, AudioContext.
7. Stop animation when nothing changes, when the page is hidden, or when off-screen.

## Uzumaki — the first module

`_build/modules/uzumaki/`: a pitch spiral (one turn per octave; radius proportional to the
length of an ideal string, so each fifth up multiplies it by about ⅔) with the quartet's open
strings C–G–D–A–E. Turn it by dragging or with the arrow keys (← → by a fifth, ↑ ↓ by a
semitone); tap a string to hear a synthesized tone; instrument buttons draw each
instrument's chain of fifths. With a recording of Uzumaki in the player, a marker follows
playback and a click on the spiral seeks — currently by spreading time evenly along the
spiral (prototype mapping).

To finish it once the score and recording arrive: take section timings and proportions
from the score, put them in `data.json → sections` (and per-recording `sync`), replace the
even mapping in `placeMarker()`/`seekFromPoint()`, add genuine notation fragments as
annotations if wanted, and remove the prototype labels only after checking.

## Ideas noted in the brief for later modules (not started)

- RINGDOWN — excite a string and watch the vibration decay.
- Nocturnal Misalignment // 03:47 AM — three timelines drifting in and out of alignment.
- Shin-No-Mihashira — exchanging elements between two structures, step by step.
- Visceral Mechanics — three coupled structures: moving one moves the others.

Each must be checked against the actual score before it is built.
