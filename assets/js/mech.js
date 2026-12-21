/* Mechanical motion: the site moves like the machines of printed music — a typewriter,
 * a departure board, a tape counter, a radio dial, a tape deck.
 *
 * Everything here only adds motion to text and markup that is already on the page: the
 * HTML says the same thing with or without it. Visitors who ask for reduced motion get
 * none of it (the final state is shown at once). Nothing makes a sound.
 */
import { player, mediaElement } from "./player.js?v=7ab9d1a3e9";

const RM = matchMedia("(prefers-reduced-motion: reduce)");
const moving = () => !RM.matches;
const rand = (n) => Math.floor(Math.random() * n);
const jitter = (a) => ((Math.random() * 2 - 1) * a).toFixed(2);

/* Text that is replaced by moving pieces keeps a readable copy for screen readers. */
function rebuild(el, build) {
  if (el.dataset.mech) return null;
  el.dataset.mech = "1";
  const text = el.textContent;
  const vis = document.createElement("span");
  vis.className = "mech-vis";
  vis.setAttribute("aria-hidden", "true");
  build(vis, text);
  const copy = Object.assign(document.createElement("span"), { className: "vh", textContent: text });
  el.replaceChildren(copy, vis);
  return vis;
}

/* ---------------------------------------------------------------- typewriter: the name on the home page */
function typewriter(root) {
  const h = root.querySelector(".hero-block #name");
  if (!h || h.dataset.mech) return;
  h.dataset.mech = "1";
  let fresh = true;
  try { fresh = !sessionStorage.getItem("yh-typed"); sessionStorage.setItem("yh-typed", "1"); } catch { /* ignore */ }
  const animate = fresh && moving();
  h.setAttribute("aria-label", h.textContent.replace(/\s+/g, " ").trim());
  let i = 0;
  for (const word of h.querySelectorAll(":scope > span")) {
    const letters = [...word.textContent];
    word.textContent = "";
    word.setAttribute("aria-hidden", "true");
    for (const ch of letters) {
      const s = document.createElement("span");
      s.className = "tw";
      s.textContent = ch;
      // each type bar strikes a little differently: a printed, not a drawn, name
      s.style.cssText = `--jx:${jitter(.5)}px;--jy:${jitter(.7)}px;--jr:${jitter(.7)}deg;--ink:${(.86 + Math.random() * .14).toFixed(2)};--i:${i++}`;
      word.append(s);
    }
  }
  const block = h.closest(".hero-block");
  if (!animate) return;
  block.classList.add("is-typing");
  const intro = block.querySelector(".hero-mark .intro, .hero-text .intro");
  const seal = block.querySelector(".name-vertical");
  const nameDone = i * 70 + 260;
  if (seal) seal.style.setProperty("--at", nameDone + "ms");
  if (intro) {
    rebuild(intro, (vis, text) => {
      [...text].forEach((ch, k) => {
        const s = document.createElement("span");
        s.className = "tw-i";
        s.textContent = ch;
        s.style.setProperty("--at", nameDone + 380 + k * 22 + (ch === " " ? 30 : 0) + "ms");
        vis.append(s);
      });
    });
  }
}

/* ---------------------------------------------------------------- split-flap: concert dates */
const LOWER = "abcdefghijklmnopqrstuvwxyz", UPPER = LOWER.toUpperCase(), DIGITS = "0123456789";
function poolOf(ch) {
  if (DIGITS.includes(ch)) return DIGITS;
  if (LOWER.includes(ch)) return LOWER;
  if (UPPER.includes(ch)) return UPPER;
  return null;
}
function prepareFlap(el) {
  if (el.children.length && !el.dataset.mech) return null;   // dates with a line break stay as they are
  return rebuild(el, (vis, text) => {
    [...text].forEach((ch) => {
      if (!poolOf(ch)) { vis.append(document.createTextNode(ch)); return; }
      const s = document.createElement("span");
      s.className = "fl";
      s.textContent = ch;
      s.dataset.c = ch;
      vis.append(s);
    });
  });
}
function runFlap(vis) {
  const cells = [...vis.querySelectorAll(".fl")];
  // lock each cell to the width of its final letter so the board never jostles
  cells.forEach((c) => { c.style.width = c.getBoundingClientRect().width + "px"; });
  const left = cells.map((c, k) => 3 + Math.min(k, 8) + rand(4));
  const timer = setInterval(() => {
    let busy = false;
    cells.forEach((c, k) => {
      if (left[k] <= 0) return;
      busy = true;
      left[k]--;
      const pool = poolOf(c.dataset.c);
      c.textContent = left[k] === 0 ? c.dataset.c : pool[rand(pool.length)];
      c.classList.toggle("flip-b", !c.classList.contains("flip-b"));
      c.classList.add("flip");
    });
    if (!busy) { clearInterval(timer); cells.forEach((c) => c.classList.remove("flip", "flip-b")); }
  }, 64);
  return () => clearInterval(timer);
}

/* ---------------------------------------------------------------- tape counter: durations, years, counts */
function prepareOdo(el) {
  if (!/\d/.test(el.textContent)) return null;
  return rebuild(el, (vis, text) => {
    const digits = [...text].filter((c) => /\d/.test(c)).length;
    let pos = 0;
    [...text].forEach((ch) => {
      if (!/\d/.test(ch)) { vis.append(document.createTextNode(ch)); return; }
      const fromRight = digits - 1 - pos++;
      const wheel = document.createElement("span");
      wheel.className = "odo";
      const strip = document.createElement("span");
      strip.className = "odo-strip";
      strip.textContent = "0123456789".repeat(3).split("").join("\n");
      // the rightmost wheel turns the most, as in a real counter
      wheel.dataset.to = String(Math.min(fromRight, 2) * 10 + Number(ch));
      wheel.append(strip);
      vis.append(wheel);
    });
  });
}
function runOdo(vis) {
  vis.querySelectorAll(".odo").forEach((w, k) => {
    w.style.setProperty("--d", w.dataset.to);
    w.style.setProperty("--delay", k * 40 + "ms");
  });
}

/* ---------------------------------------------------------------- ruled lines that are drawn when they arrive */
const RULES = ".genre-head, .grows, .block-head, .cat-table thead";

/* ---------------------------------------------------------------- one observer for everything that waits to be seen */
const FLAP = ".db-day, .cr-day, .ccard-date, .pt-date";
const ODO = ".c-dur, .c-year, .grow-group-n, .wcard-year, .e-dur";
function watch(root) {
  const run = new Map();
  const stops = [];
  for (const el of root.querySelectorAll(FLAP)) { const v = prepareFlap(el); if (v) run.set(el, () => stops.push(runFlap(v))); }
  for (const el of root.querySelectorAll(ODO)) { const v = prepareOdo(el); if (v) run.set(el, () => runOdo(v)); }
  for (const el of root.querySelectorAll(RULES)) { el.classList.add("rd"); run.set(el, () => el.classList.add("rd-in")); }
  if (!("IntersectionObserver" in window)) { run.forEach((go) => go()); return () => {}; }
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      io.unobserve(e.target);
      const go = run.get(e.target);
      if (go) go();
    }
  }, { rootMargin: "0px 0px -8% 0px", threshold: .2 });
  run.forEach((_, el) => io.observe(el));
  return () => { io.disconnect(); stops.forEach((s) => s()); };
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
  document.documentElement.classList.add("mech");
  typewriter(root);
  const stopWatch = watch(root);
  const stopDial = dial(root);
  return { destroy() { stopWatch(); stopDial(); } };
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
