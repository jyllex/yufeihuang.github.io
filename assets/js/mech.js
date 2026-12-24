/* The analog side of the site (owner, Dec 2026): nothing plays by itself. Things answer the
 * visitor — scrolling brings each part of a page into focus and lets it go again, like a
 * lens racked through a stack of printed pages; controls travel like keys; the player is a
 * small tape deck; each original work has its own mechanism (pieces.js).
 *
 * Everything here only adds motion to markup that is already complete: the page reads the
 * same without it. Visitors who ask for reduced motion get none of it. Nothing makes a sound.
 */
import { player, mediaElement } from "./player.js?v=cb4f94efd9";

const RM = matchMedia("(prefers-reduced-motion: reduce)");
const moving = () => !RM.matches;

/* ---------------------------------------------------------------- scroll: parts come into focus and fade away
   The motion itself is CSS (09-mech.css): a scroll-driven timeline where the browser has one,
   otherwise a class set by an IntersectionObserver. This only marks what takes part. */
const REVEAL = {
  // what is read: rows, paragraphs, headings of each block
  "sr": [".block-head", ".genre-head", ".glist > li", ".grows > li", ".ccards > *", ".about-teaser > *", ".news > *",
         ".work-head > *", ".work-section", ".recordings > li", ".movements", ".cat-table tbody tr", ".concert-rows > li",
         ".concert-head > *", ".concert-body > * > *", ".wcards > *", ".about-head > *", ".about-sec", ".page-head > *",
         ".related", ".videos > *", ".flyer-text", ".cv-list > li"].join(","),
  // photographs, posters and covers: they develop, like a print in the tray
  "sr-print": [".hero-photo", ".ccard-poster", ".glist-cover", ".work-cover", ".flyer", ".about-portrait", ".wcard-cover"].join(","),
  // engraved notation: printed by a roller passing over the plate
  "sr-roll": ".plate picture",
};
const SCROLL_TL = typeof CSS !== "undefined" && CSS.supports?.("animation-timeline: view()");
function reveal(root) {
  const seen = new Set();
  for (const [cls, sel] of Object.entries(REVEAL)) {
    for (const el of root.querySelectorAll(sel)) {
      if (seen.has(el) || el.closest(".player, .masthead, dialog, .piece")) continue;
      // nothing inside something that is already revealed: one layer of motion only
      if ([...seen].some((s) => s.contains(el))) continue;
      seen.add(el);
      el.classList.add("sr-el", cls);
    }
  }
  if (SCROLL_TL || !("IntersectionObserver" in window)) return () => {};
  // fallback: in when it enters, out when it leaves past the top (not when it drops below)
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      const above = e.boundingClientRect.bottom < (e.rootBounds?.top ?? 0) + 1;
      e.target.classList.toggle("sr-in", e.isIntersecting);
      e.target.classList.toggle("sr-gone", !e.isIntersecting && above);
    }
  }, { rootMargin: "-6% 0px -10% 0px", threshold: 0 });
  seen.forEach((el) => io.observe(el));
  return () => io.disconnect();
}

/* ---------------------------------------------------------------- the radio dial: where you are on the page */
function dial(root) {
  if (!matchMedia("(min-width: 1180px) and (hover: hover)").matches) return () => {};
  const heads = [...root.querySelectorAll("#main h2[id]")].filter((h) => h.offsetParent && h.textContent.trim());
  if (document.documentElement.scrollHeight < innerHeight * 1.8) return () => {};
  const box = document.createElement("div");
  box.className = "dial";
  box.setAttribute("aria-hidden", "true");
  box.innerHTML = `<div class="dial-scale"></div><div class="dial-needle"></div><ol class="dial-st"></ol>`;
  const scale = box.querySelector(".dial-scale"), needle = box.querySelector(".dial-needle"), list = box.querySelector(".dial-st");
  for (let k = 0; k <= 40; k++) {
    const tick = document.createElement("span");
    tick.className = "dial-tick" + (k % 10 === 0 ? " is-major" : k % 5 === 0 ? " is-mid" : "");
    tick.style.top = (k / 40) * 100 + "%";
    scale.append(tick);
  }
  const stations = heads.map((h) => {
    const li = document.createElement("li");
    const b = document.createElement("button");
    b.type = "button";
    b.tabIndex = -1;
    b.textContent = h.textContent.trim();
    b.addEventListener("click", () => h.scrollIntoView({ behavior: moving() ? "smooth" : "auto" }));
    li.append(b);
    list.append(li);
    return { h, li };
  });
  document.body.append(box);

  let target = 0, pos = 0, vel = 0, raf = 0;
  const measure = () => {
    const max = document.documentElement.scrollHeight - innerHeight;
    target = max > 0 ? Math.min(1, Math.max(0, scrollY / max)) : 0;
    stations.forEach(({ h, li }) => {
      const y = h.getBoundingClientRect().top + scrollY - innerHeight * .3;
      li.style.top = Math.min(1, Math.max(0, y / (max || 1))) * 100 + "%";
    });
  };
  const step = () => {
    // a needle on a string: it lags, overshoots a hair, and settles
    const a = (target - pos) * .16 - vel * .32;
    vel += a; pos += vel;
    needle.style.transform = `translateY(calc(${pos} * (var(--dial-h) - 1px)))`;
    if (Math.abs(target - pos) > .0004 || Math.abs(vel) > .0004) raf = requestAnimationFrame(step);
    else { pos = target; vel = 0; raf = 0; }
  };
  const kick = () => { measure(); if (!moving()) { pos = target; needle.style.transform = `translateY(calc(${pos} * (var(--dial-h) - 1px)))`; return; } if (!raf) raf = requestAnimationFrame(step); };
  addEventListener("scroll", kick, { passive: true });
  addEventListener("resize", kick);
  kick();
  requestAnimationFrame(() => box.classList.add("is-on"));
  return () => { removeEventListener("scroll", kick); removeEventListener("resize", kick); cancelAnimationFrame(raf); box.remove(); };
}

/* ---------------------------------------------------------------- page entry points */
export function mountMech(root) {
  if (!moving()) return { destroy() {} };
  document.documentElement.classList.add("mech", SCROLL_TL ? "mech-tl" : "mech-io");
  const stopReveal = reveal(root);
  const stopDial = dial(root);
  return { destroy() { stopReveal(); stopDial(); } };
}

/* ---------------------------------------------------------------- the player as a small tape deck */
export function initDeck(rootEl) {
  if (!rootEl) return;
  const reels = [...rootEl.querySelectorAll(".reel-pack")];
  const needle = rootEl.querySelector(".vu-needle");
  const vu = rootEl.querySelector(".pl-vu");

  // the tape moves from the left reel to the right one as the recording plays
  const pack = () => {
    const { time, duration } = player.state;
    const f = duration ? Math.min(1, time / duration) : 0;
    const area = (r) => r * r;
    const lo = 4.2, hi = 10.2, total = area(hi) - area(lo);
    const left = Math.sqrt(area(lo) + total * (1 - f)), right = Math.sqrt(area(lo) + total * f);
    if (reels[0]) reels[0].setAttribute("r", left.toFixed(2));
    if (reels[1]) reels[1].setAttribute("r", right.toFixed(2));
  };
  player.on("time", pack);
  player.on("change", pack);

  // VU needle: reads the level of what is playing. The sound itself passes through unchanged
  // (no gain, no filter, nothing added); only same-site recordings can be read this way, and
  // iPhone and iPad are left out because routing audio there can stop it in the background.
  if (!vu || !needle) return;
  const ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const AC = window.AudioContext || window.webkitAudioContext;
  if (ios || !AC) { vu.hidden = true; return; }
  let ctx = null, analyser = null, buf = null, level = 0, raf = 0, tried = false;
  const sameSite = () => { const tr = player.state.track; try { return !!tr && new URL(tr.src).origin === location.origin; } catch { return false; } };
  async function connect() {
    if (tried) return !!analyser;
    if (!sameSite()) return false;
    tried = true;
    try {
      ctx = new AC();
      if (ctx.state !== "running") await ctx.resume();
      if (ctx.state !== "running") { ctx.close(); ctx = null; return false; }   // never route sound into a silent context
      const src = ctx.createMediaElementSource(mediaElement());
      analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      buf = new Float32Array(analyser.fftSize);
      src.connect(analyser);
      analyser.connect(ctx.destination);
      return true;
    } catch { analyser = null; return false; }
  }
  const draw = () => {
    let peak = 0;
    if (analyser && player.state.playing) {
      analyser.getFloatTimeDomainData(buf);
      let sum = 0;
      for (let k = 0; k < buf.length; k++) sum += buf[k] * buf[k];
      peak = Math.sqrt(sum / buf.length);
    }
    const db = 20 * Math.log10(peak + 1e-6);                 // about −60 … 0
    const want = Math.min(1, Math.max(0, (db + 42) / 40));
    level += (want - level) * (want > level ? .28 : .08);    // quick to rise, slow to fall, like a VU
    needle.style.transform = `rotate(${(-48 + level * 96).toFixed(1)}deg)`;
    if (player.state.playing || level > .01) raf = requestAnimationFrame(draw);
    else raf = 0;
  };
  player.on("change", async () => {
    if (player.state.playing) {
      if (ctx && ctx.state !== "running") { try { await ctx.resume(); } catch { /* ignore */ } }
      const ok = await connect();
      vu.classList.toggle("is-live", ok);
      if (moving() && !raf) raf = requestAnimationFrame(draw);
    }
  });
}
