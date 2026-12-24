/* One small mechanical interaction per work, built from the work's own engraved notation
 * (or its cover, for the two albums). Owner's request, Dec 2026: interactions with an
 * analog, mechanical feel — things that strike, hinge, ratchet, swing and settle.
 *
 * Each interaction draws on a canvas over the static image, which stays in the page as the
 * fallback (no JavaScript, reduced motion, or a failed image). Only Visceral Mechanics makes a
 * sound, and only when struck (piece-sound.js).
 * Canvas drawing is JavaScript by necessity: every frame depends on pointer position and
 * simple physics. Frames run only while something moves and the stage is on screen.
 */
import { makeSound } from "./piece-sound.js?v=f49753d8d4";

const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const css = (el, name, fb) => getComputedStyle(el).getPropertyValue(name).trim() || fb;

export function mount(el, site = {}) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return { destroy() {} };
  const kind = el.dataset.kind;
  const make = EFFECTS[kind];
  const stage = el.querySelector(".piece-frame");
  if (!make || !stage || !window.HTMLCanvasElement) return { destroy() {} };

  const img = new Image();
  img.decoding = "async";
  img.src = el.dataset.src;
  const canvas = document.createElement("canvas");
  canvas.className = "piece-canvas";
  canvas.style.touchAction = kind === "rings" ? "none" : "pan-y";
  canvas.tabIndex = 0;
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", el.dataset.label || "");
  const ctx = canvas.getContext("2d");
  let fx = null, W = 0, H = 0, dpr = 1, raf = 0, visible = false, last = 0, dead = false, ro = null, io = null, mo = null;
  const dark = matchMedia("(prefers-color-scheme: dark)");
  const recolor = () => { readColors(); draw(); };

  const sound = el.dataset.sounds ? makeSound(el, site.player) : null;
  const api = {
    ctx, img, el, canvas, site, sound,
    get W() { return W; }, get H() { return H; },
    colors: {},
    wake() { if (!raf && visible && !dead) { last = performance.now(); raf = requestAnimationFrame(frame); } },
    paper() {
      ctx.globalCompositeOperation = "source-over";
      ctx.fillStyle = api.colors.bg;
      ctx.fillRect(0, 0, W, H);
    },
    clear() { ctx.globalCompositeOperation = "source-over"; ctx.clearRect(0, 0, W, H); },
    // the notation is black on white: multiply prints it onto the paper colour
    ink(on = true) { ctx.globalCompositeOperation = on ? "multiply" : "source-over"; },
  };

  function readColors() {
    const bg = css(stage, "--plate-bg", "transparent");
    api.colors = {
      bg: bg === "transparent" || bg === "" ? css(document.documentElement, "--paper", "#F5F1E8") : bg,
      ink: css(document.documentElement, "--ink", "#252420"),
      ink2: css(document.documentElement, "--ink-2", "#6F6A61"),
      rule: css(document.documentElement, "--rule", "#CBC4B6"),
      paper2: css(document.documentElement, "--paper-2", "#EDE7DA"),
      accent: "#783B38",
    };
    // dark mode puts notation on a light card, so the drawing keeps light-mode inks
    if (bg !== "transparent" && bg !== "") Object.assign(api.colors, { ink: "#252420", ink2: "#6F6A61", rule: "#CBC4B6", paper2: "#E4DDCF" });
  }

  function size() {
    const w = Math.round(stage.clientWidth);
    if (!w || !img.naturalWidth) return;
    const ratio = (fx && fx.ratio) || img.naturalHeight / img.naturalWidth;
    W = w; H = Math.round(w * ratio);
    dpr = Math.min(2, devicePixelRatio || 1);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    canvas.style.height = H + "px";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    readColors();
    fx.resize && fx.resize();
    draw();
  }

  function draw() { if (W) fx.draw(); }
  function frame(now) {
    raf = 0;
    const dt = Math.min(.05, (now - last) / 1000 || .016);
    last = now;
    const moving = fx.step ? fx.step(dt) : false;
    draw();
    if (moving && visible) raf = requestAnimationFrame(frame);
  }

  const pos = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const on = (type, h, o) => { canvas.addEventListener(type, h, o); };
  function bind() {
    on("pointerdown", (e) => { canvas.setPointerCapture?.(e.pointerId); fx.down && fx.down(...pos(e), e); api.wake(); });
    on("pointermove", (e) => { fx.move && fx.move(...pos(e), e); api.wake(); });
    if (sound) for (const type of ["pointerup", "touchend", "click"]) on(type, () => sound.unlock());
    on("pointerup", (e) => { fx.up && fx.up(...pos(e), e); api.wake(); });
    on("pointercancel", (e) => { fx.up && fx.up(...pos(e), e); api.wake(); });
    on("pointerleave", (e) => { fx.leave && fx.leave(e); api.wake(); });
    on("keydown", (e) => { if (fx.key && fx.key(e)) { e.preventDefault(); api.wake(); } });
    on("keyup", (e) => { if (fx.keyup && fx.keyup(e)) { e.preventDefault(); api.wake(); } });
  }

  img.addEventListener("load", () => {
    if (dead) return;
    fx = make(api);
    stage.append(canvas);
    el.classList.add("is-live");
    bind();
    ro = new ResizeObserver(size);
    ro.observe(stage);
    io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) { api.wake(); sound?.load(); } }, { rootMargin: "80px" });
    io.observe(el);
    size();
    dark.addEventListener?.("change", recolor);
    mo = new MutationObserver(recolor);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  }, { once: true });

  return { destroy() { dead = true; fx?.destroy?.(); sound?.destroy(); cancelAnimationFrame(raf); ro?.disconnect(); io?.disconnect(); mo?.disconnect(); dark.removeEventListener?.("change", recolor); canvas.remove(); el.classList.remove("is-live"); } };
}

/* ======================================================================== the interactions */
const EFFECTS = {

  /* Visceral Mechanics — the music under pressure, then a rupture. Strike it and the system
     breaks into shards that fall and pile up; strike again and they are drawn back into place. */
  shatter(a) {
    const IMG_H = () => a.W * a.img.naturalHeight / a.img.naturalWidth;
    let shards = [], broken = false, back = 1, hover = null, press = 0, t = 0;   // back = 1: whole, no cracks drawn
    function build() {
      shards = [];
      const cols = 11, rows = 4, w = a.W / cols, h = IMG_H() / rows;
      const pts = [];
      for (let r = 0; r <= rows; r++) {
        pts[r] = [];
        for (let c = 0; c <= cols; c++) {
          const edge = r === 0 || r === rows || c === 0 || c === cols;
          pts[r][c] = [c * w + (edge && (c === 0 || c === cols) ? 0 : (Math.random() - .5) * w * .7), r * h + (edge && (r === 0 || r === rows) ? 0 : (Math.random() - .5) * h * .7)];
        }
      }
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        const p = [pts[r][c], pts[r][c + 1], pts[r + 1][c + 1], pts[r + 1][c]];
        const tris = Math.random() < .5 ? [[p[0], p[1], p[2]], [p[0], p[2], p[3]]] : [[p[0], p[1], p[3]], [p[1], p[2], p[3]]];
        for (const t of tris) {
          const cx = (t[0][0] + t[1][0] + t[2][0]) / 3, cy = (t[0][1] + t[1][1] + t[2][1]) / 3;
          shards.push({ t: t.map(([x, y]) => [x - cx, y - cy]), hx: cx, hy: cy, x: cx, y: cy, r: 0, vx: 0, vy: 0, vr: 0, rest: false });
        }
      }
    }
    function strike(px, py) {
      broken = true; back = 0;
      a.sound?.strike(px / a.W);
      for (const s of shards) {
        const dx = s.hx - px, dy = s.hy - py, d = Math.hypot(dx, dy) + 30;
        const f = 2600 / Math.sqrt(d);
        s.vx = dx / d * f + (Math.random() - .5) * 120;
        s.vy = dy / d * f - 260 - Math.random() * 260;
        s.vr = (Math.random() - .5) * 14;
        s.rest = false;
      }
    }
    return {
      ratio: a.img.naturalHeight / a.img.naturalWidth * 1.45,
      resize: build,
      down(x, y) { if (broken) { broken = false; back = 0; } else strike(x, y); },
      move(x, y) { hover = [x, y]; },
      leave() { hover = null; },
      key(e) { if (e.key === "Enter" || e.key === " ") { if (broken) broken = false; else strike(a.W / 2, IMG_H() / 2); return true; } return false; },
      step(dt) {
        let moving = false;
        if (broken) {
          const floor = a.H - 2;
          for (const s of shards) {
            if (s.rest) continue;
            s.vy += 2200 * dt;
            s.x += s.vx * dt; s.y += s.vy * dt; s.r += s.vr * dt;
            const low = Math.max(...s.t.map(([x, y]) => x * Math.sin(s.r) + y * Math.cos(s.r)));
            if (s.y + low > floor) {
              s.y = floor - low;
              a.sound?.land(s.x / a.W, s.vy);
              s.vy *= -.28; s.vx *= .55; s.vr *= .5;
              if (Math.abs(s.vy) < 40) { s.vy = 0; if (Math.abs(s.vx) < 8) { s.rest = true; continue; } }
            }
            if (s.x < 0 || s.x > a.W) { s.vx *= -.4; s.x = clamp(s.x, 0, a.W); }
            moving = true;
          }
        } else if (back < 1) {
          // drawn back home by a spring, the way a mechanism re-engages
          back = Math.min(1, back + dt * 1.6);
          const k = 1 - Math.pow(1 - back, 3);
          for (const s of shards) { s.x += (s.hx - s.x) * k; s.y += (s.hy - s.y) * k; s.r += (0 - s.r) * k; }
          moving = back < 1;
          if (!moving) for (const s of shards) { s.x = s.hx; s.y = s.hy; s.r = 0; s.vx = s.vy = s.vr = 0; }
        }
        // a soft tremor while the pointer rests on it: it swells in and dies away, never jerks
        t += dt;
        press += ((!broken && hover && back >= 1 ? 1 : 0) - press) * Math.min(1, dt * 3);
        if (press > .002) moving = true;
        return moving;
      },
      draw() {
        a.paper();
        const ctx = a.ctx, ih = IMG_H();
        const amp = broken ? 0 : press * .7;
        ctx.save();
        a.ink();
        for (const s of shards) {
          ctx.save();
          const ph = s.hx * .013 + s.hy * .021;   // each shard a little out of phase, so the plate shivers rather than shakes
          ctx.translate(s.x + (amp ? Math.sin(t * 17 + ph) * amp : 0), s.y + (amp ? Math.cos(t * 13 + ph * 1.7) * amp * .7 : 0));
          ctx.rotate(s.r);
          ctx.beginPath();
          s.t.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
          ctx.closePath();
          ctx.save();
          ctx.clip();
          ctx.drawImage(a.img, -s.hx, -s.hy, a.W, ih);
          ctx.restore();
          if (broken || back < 1) { ctx.globalCompositeOperation = "source-over"; ctx.strokeStyle = a.colors.ink2; ctx.lineWidth = .6; ctx.stroke(); a.ink(); }
          ctx.restore();
        }
        ctx.restore();
        a.ink(false);
        ctx.strokeStyle = a.colors.rule; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(0, a.H - .5); ctx.lineTo(a.W, a.H - .5); ctx.stroke();
      },
    };
  },

  /* The Fourfold Prison — four cells, each behind a grille. Move over a cell and its bars
     ratchet up; leave and they drop back with a clang. Keys 1–4 lift a cell. */
  cells(a) {
    const lift = [0, 0, 0, 0], want = [0, 0, 0, 0], vel = [0, 0, 0, 0];
    const held = new Set();
    const cell = (x, y) => (x < a.W / 2 ? 0 : 1) + (y < a.H / 2 ? 0 : 2);
    return {
      move(x, y) { want.fill(0); held.forEach((k) => (want[k] = 1)); want[cell(x, y)] = 1; },
      down(x, y) { want[cell(x, y)] = 1; },
      leave() { want.fill(0); held.forEach((k) => (want[k] = 1)); },
      key(e) { const k = "1234".indexOf(e.key); if (k < 0) return false; held.has(k) ? held.delete(k) : held.add(k); want[k] = held.has(k) ? 1 : 0; return true; },
      step(dt) {
        let moving = false;
        for (let k = 0; k < 4; k++) {
          if (want[k] > lift[k]) {
            lift[k] = Math.min(want[k], lift[k] + dt * 1.6);         // raised by a crank: steady
            vel[k] = 0;
          } else if (want[k] < lift[k]) {
            vel[k] += 9 * dt; lift[k] -= vel[k] * dt;                // dropped: falls under weight
            if (lift[k] <= 0) { lift[k] = 0; vel[k] = vel[k] > 1.2 ? -vel[k] * .18 : 0; if (vel[k] < 0) { lift[k] = -vel[k] * .02; } }
          }
          if (lift[k] !== want[k] || vel[k]) moving = true;
        }
        return moving;
      },
      draw() {
        const ctx = a.ctx;
        a.paper(); a.ink();
        ctx.drawImage(a.img, 0, 0, a.W, a.H);
        a.ink(false);
        const cw = a.W / 2, ch = a.H / 2, gap = Math.max(26, a.W / 26);   // wide-set bars: the music shows between them
        for (let k = 0; k < 4; k++) {
          const x0 = (k % 2) * cw, y0 = Math.floor(k / 2) * ch;
          const teeth = 9, shown = Math.floor(clamp(lift[k], 0, 1) * teeth) / teeth;   // a ratchet: it rises tooth by tooth
          const top = y0 - shown * ch;
          ctx.save();
          ctx.beginPath(); ctx.rect(x0, y0, cw, ch); ctx.clip();
          ctx.strokeStyle = a.colors.ink; ctx.lineWidth = 1.6;
          ctx.beginPath();
          for (let x = x0 + gap / 2; x < x0 + cw; x += gap) { ctx.moveTo(x, top); ctx.lineTo(x, top + ch); }
          ctx.stroke();
          ctx.lineWidth = 2.5;
          ctx.beginPath(); ctx.moveTo(x0, top + ch - 2); ctx.lineTo(x0 + cw, top + ch - 2); ctx.stroke();
          ctx.restore();
          ctx.strokeStyle = a.colors.ink2; ctx.lineWidth = 1; ctx.strokeRect(x0 + .5, y0 + .5, cw - 1, ch - 1);
        }
      },
    };
  },

  /* Fantasia "Labyrinth" — the page cut into a disc and two rings, each turned off true.
     Drag a ring round (or use ← → after choosing a ring with 1–3); it clicks into detents;
     when all three line up, the music reads straight. */
  rings(a) {
    const DET = TAU / 24;
    const ang = [DET * 7, -DET * 11, DET * 4], vel = [0, 0, 0], target = [DET * 7, -DET * 11, DET * 4];
    let drag = -1, grabA = 0, startA = 0, sel = 0, solved = 0;
    const geo = () => { const cx = a.W / 2, cy = a.H / 2, R = Math.min(a.W, a.H) * .47; return { cx, cy, r: [R * .36, R * .7, R] }; };
    const which = (x, y) => { const g = geo(), d = Math.hypot(x - g.cx, y - g.cy); return d < g.r[0] ? 0 : d < g.r[1] ? 1 : d < g.r[2] ? 2 : -1; };
    const at = (x, y) => { const g = geo(); return Math.atan2(y - g.cy, x - g.cx); };
    const snap = (k) => { target[k] = Math.round(ang[k] / DET) * DET; };
    return {
      down(x, y) { drag = which(x, y); if (drag >= 0) { sel = drag; grabA = at(x, y); startA = ang[drag]; } },
      move(x, y) {
        if (drag < 0) return;
        let d = at(x, y) - grabA;
        ang[drag] = startA + d; target[drag] = ang[drag]; vel[drag] = 0;
      },
      up() { if (drag >= 0) snap(drag); drag = -1; },
      key(e) {
        if ("123".includes(e.key)) { sel = Number(e.key) - 1; return true; }
        if (e.key === "ArrowRight" || e.key === "ArrowLeft") { target[sel] = Math.round(target[sel] / DET) * DET + (e.key === "ArrowRight" ? DET : -DET); return true; }
        return false;
      },
      step(dt) {
        let moving = drag >= 0;
        for (let k = 0; k < 3; k++) {
          if (drag === k) continue;
          const f = (target[k] - ang[k]) * 260 - vel[k] * 18;     // a detent spring: overshoots a hair, then sits
          vel[k] += f * dt; ang[k] += vel[k] * dt;
          if (Math.abs(target[k] - ang[k]) > 1e-4 || Math.abs(vel[k]) > 1e-3) moving = true; else { ang[k] = target[k]; vel[k] = 0; }
        }
        const ok = ang.every((v) => Math.abs(((v % TAU) + TAU + Math.PI) % TAU - Math.PI) < .002);
        solved = ok ? Math.min(1, solved + dt * 2) : 0;
        if (ok && solved < 1) moving = true;
        return moving;
      },
      draw() {
        const ctx = a.ctx, g = geo();
        a.paper(); a.ink();
        ctx.drawImage(a.img, 0, 0, a.W, a.H);
        for (let k = 2; k >= 0; k--) {
          ctx.save();
          ctx.beginPath(); ctx.arc(g.cx, g.cy, g.r[k], 0, TAU); if (k > 0) ctx.arc(g.cx, g.cy, g.r[k - 1], 0, TAU, true); ctx.clip();
          a.ink(false); ctx.fillStyle = a.colors.bg; ctx.fillRect(0, 0, a.W, a.H); a.ink();
          ctx.translate(g.cx, g.cy); ctx.rotate(ang[k]); ctx.translate(-g.cx, -g.cy);
          ctx.drawImage(a.img, 0, 0, a.W, a.H);
          ctx.restore();
        }
        a.ink(false);
        const fade = 1 - solved;
        ctx.strokeStyle = a.colors.ink; ctx.globalAlpha = .25 + .75 * fade;
        for (let k = 0; k < 3; k++) { ctx.lineWidth = k === sel ? 2 : 1; ctx.beginPath(); ctx.arc(g.cx, g.cy, g.r[k], 0, TAU); ctx.stroke(); }
        // the dial's ticks, turning with the outer ring
        ctx.lineWidth = 1;
        for (let i = 0; i < 24; i++) {
          const t = i * DET + ang[2], r0 = g.r[2], r1 = r0 - (i % 6 === 0 ? 10 : 5);
          ctx.beginPath(); ctx.moveTo(g.cx + Math.cos(t) * r0, g.cy + Math.sin(t) * r0); ctx.lineTo(g.cx + Math.cos(t) * r1, g.cy + Math.sin(t) * r1); ctx.stroke();
        }
        ctx.globalAlpha = 1;
        ctx.fillStyle = a.colors.accent;
        ctx.beginPath(); ctx.moveTo(g.cx, g.cy - g.r[2] - 2); ctx.lineTo(g.cx - 5, g.cy - g.r[2] - 11); ctx.lineTo(g.cx + 5, g.cy - g.r[2] - 11); ctx.fill();
      },
    };
  },

  /* String Quartet No. 1 — the music on a beam over a fulcrum; where you
     put your weight, it tips. Click to leave a weight there; ← → move it. */
  balance(a) {
    let th = 0, w = 0, set = null, hoverX = null;
    const pad = () => Math.min(64, a.H * .1);
    return {
      ratio: a.img.naturalHeight / a.img.naturalWidth * 1.32,
      move(x) { hoverX = x; },
      leave() { hoverX = null; },
      down(x) { set = set !== null && Math.abs(set - x) < 30 ? null : x; },
      key(e) { if (e.key === "ArrowLeft" || e.key === "ArrowRight") { set = clamp((set ?? a.W / 2) + (e.key === "ArrowRight" ? 40 : -40), 0, a.W); return true; } if (e.key === "Escape") { set = null; return true; } return false; },
      step(dt) {
        const x = hoverX ?? set;
        const target = x === null ? 0 : ((x - a.W / 2) / (a.W / 2)) * .085;
        const acc = (target - th) * 26 - w * 2.2;                // a heavy beam: slow, it swings past and back
        w += acc * dt; th += w * dt;
        return Math.abs(target - th) > 1e-4 || Math.abs(w) > 1e-4;
      },
      draw() {
        const ctx = a.ctx, ih = a.W * a.img.naturalHeight / a.img.naturalWidth, py = a.H - pad();
        a.paper();
        ctx.save();
        ctx.translate(a.W / 2, py); ctx.rotate(th);
        a.ink(); ctx.drawImage(a.img, -a.W / 2 * .92, -ih * .92 - 4, a.W * .92, ih * .92); a.ink(false);
        ctx.fillStyle = a.colors.ink; ctx.fillRect(-a.W * .47, -3, a.W * .94, 3);
        const x = hoverX ?? set;
        if (x !== null) { ctx.fillStyle = a.colors.accent; ctx.fillRect(x - a.W / 2 - 7, -16, 14, 13); }
        ctx.restore();
        ctx.fillStyle = a.colors.ink;
        ctx.beginPath(); ctx.moveTo(a.W / 2, py + 1); ctx.lineTo(a.W / 2 - pad() * .55, a.H - 2); ctx.lineTo(a.W / 2 + pad() * .55, a.H - 2); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = a.colors.rule; ctx.beginPath(); ctx.moveTo(0, a.H - 1.5); ctx.lineTo(a.W, a.H - 1.5); ctx.stroke();
      },
    };
  },

  /* Four Pieces for Piano — the system as a row of hammers. Run across it and each strip is
     thrown up and falls back on its felt; keys 1–4 strike each quarter in turn. */
  hammers(a) {
    const N = 24, off = new Float32Array(N), v = new Float32Array(N);
    let lastCol = -1;
    const hit = (i, f = 1) => { if (i >= 0 && i < N) v[i] = Math.min(v[i], -430 * f); };
    return {
      ratio: a.img.naturalHeight / a.img.naturalWidth * 1.12,
      move(x) { const i = Math.floor(x / a.W * N); if (i !== lastCol) { hit(i); lastCol = i; } },
      leave() { lastCol = -1; },
      down(x) { hit(Math.floor(x / a.W * N), 1.4); },
      key(e) {
        const q = "1234".indexOf(e.key);
        if (q < 0) return false;
        for (let j = 0; j < N / 4; j++) setTimeout(() => { hit(q * N / 4 + j); a.wake(); }, j * 45);   // a run along four keys' worth of hammers
        return true;
      },
      step(dt) {
        let moving = false;
        for (let i = 0; i < N; i++) {
          v[i] += (-off[i] * 170 - v[i] * 7) * dt;              // hammer on a spring, damped by the felt
          off[i] += v[i] * dt;
          if (off[i] > 0) { off[i] = 0; v[i] = -v[i] * .15; }     // it can't go below the rest rail
          if (Math.abs(off[i]) > .05 || Math.abs(v[i]) > .5) moving = true; else { off[i] = 0; v[i] = 0; }
        }
        return moving;
      },
      draw() {
        const ctx = a.ctx, ih = a.W * a.img.naturalHeight / a.img.naturalWidth, base = a.H - ih, sw = a.W / N, iw = a.img.naturalWidth / N;
        a.paper(); a.ink();
        for (let i = 0; i < N; i++) ctx.drawImage(a.img, i * iw, 0, iw, a.img.naturalHeight, i * sw, base + off[i], sw + .5, ih);
        a.ink(false);
        ctx.strokeStyle = a.colors.rule; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(0, a.H - .5); ctx.lineTo(a.W, a.H - .5); ctx.stroke();
      },
    };
  },

  /* 8 Variations in C minor — the music wrapped round a cylinder, like a barrel organ's pinned
     drum. Drag to turn it; it ratchets into eight stops, one for each variation. ← → turn it. */
  cylinder(a) {
    const STOP = TAU / 8;
    let rot = 0, vr = 0, drag = false, lx = 0, target = 0;
    return {
      ratio: a.img.naturalHeight / a.img.naturalWidth * Math.PI * .4 / .8,
      down(x) { drag = true; lx = x; vr = 0; },
      move(x) { if (!drag) return; const d = (x - lx) / (a.W * .45); rot -= d; vr = -d / .016; lx = x; },
      up() { if (!drag) return; drag = false; target = Math.round((rot + vr * .25) / STOP) * STOP; },
      key(e) { if (e.key === "ArrowRight" || e.key === "ArrowLeft") { target = Math.round(rot / STOP) * STOP + (e.key === "ArrowRight" ? STOP : -STOP); return true; } return false; },
      step(dt) {
        if (drag) return true;
        const f = (target - rot) * 90 - vr * 12;
        vr += f * dt; rot += vr * dt;
        return Math.abs(target - rot) > 1e-4 || Math.abs(vr) > 1e-3;
      },
      draw() {
        const ctx = a.ctx, R = a.W * .4, cx = a.W / 2 - 10, top = a.H * .1, h = a.H * .8;
        const iw = a.img.naturalWidth, ihh = a.img.naturalHeight;
        // the image is wrapped round twice its own width, so half a turn shows it all
        const circ = iw * 2;
        a.paper(); a.ink();
        const slices = Math.ceil(2 * R / 3);
        for (let s = 0; s < slices; s++) {
          const x0 = -R + s * (2 * R / slices), x1 = x0 + 2 * R / slices;
          const t0 = Math.asin(clamp(x0 / R, -1, 1)), t1 = Math.asin(clamp(x1 / R, -1, 1));
          let u = ((((t0 + Math.PI / 2 + rot) / TAU) % 1) + 1) % 1 * circ;
          const du = (t1 - t0) / TAU * circ;
          if (u > iw) continue;                                  // the back half of the drum is bare metal
          ctx.drawImage(a.img, u, 0, Math.min(du, iw - u), ihh, cx + x0, top, x1 - x0 + .6, h);
        }
        a.ink(false);
        // the drum's light: darker toward its edges
        for (let s = 0; s < 24; s++) {
          const x0 = -R + s * (2 * R / 24), t = Math.asin(clamp((x0 + R / 24) / R, -1, 1));
          ctx.fillStyle = `rgba(37,36,32,${(.32 * Math.pow(1 - Math.cos(t), 1.3)).toFixed(3)})`;
          ctx.fillRect(cx + x0, top, 2 * R / 24 + .5, h);
        }
        ctx.strokeStyle = a.colors.ink; ctx.lineWidth = 1.5;
        ctx.strokeRect(cx - R, top, 2 * R, h);
        ctx.beginPath(); ctx.ellipse(cx, top, R, 7, 0, Math.PI, TAU); ctx.ellipse(cx, top + h, R, 7, 0, 0, Math.PI); ctx.stroke();
        // the stop: a small pointer at the rim, where each variation comes to rest
        ctx.fillStyle = a.colors.accent; ctx.fillRect(cx + R + 4, top + h / 2 - 1, 10, 2);
      },
    };
  },

  /* STUMME SCHWESTER — felt dampers lie on the music and mute it. Hold down (pointer, or
     Space) to lift them, as a pedal would; let go and they fall back. */
  dampers(a) {
    const N = 12, lift = new Float32Array(N), v = new Float32Array(N);
    let pedal = false;
    return {
      down() { pedal = true; },
      up() { pedal = false; },
      leave() { pedal = false; },
      key(e) { if (e.key === " " || e.key === "Enter") { pedal = true; return true; } return false; },
      keyup(e) { if (e.key === " " || e.key === "Enter") { pedal = false; return true; } return false; },
      step(dt) {
        let moving = false;
        for (let i = 0; i < N; i++) {
          const target = pedal ? 1 : 0;
          if (pedal) { lift[i] += (target - lift[i]) * Math.min(1, dt * (9 - i * .3)); v[i] = 0; }  // the linkage takes them up one after another
          else { v[i] += 7 * dt; lift[i] -= v[i] * dt; if (lift[i] < 0) { lift[i] = 0; v[i] = v[i] > .6 ? -v[i] * .22 : 0; } }
          if (Math.abs(lift[i] - target) > .002 || v[i]) moving = true;
        }
        return moving;
      },
      draw() {
        const ctx = a.ctx;
        const open = lift.reduce((s, x) => s + x, 0) / N;
        a.paper(); a.ink();
        ctx.globalAlpha = .28 + .72 * open;
        ctx.drawImage(a.img, 0, 0, a.W, a.H);
        ctx.globalAlpha = 1; a.ink(false);
        const bw = a.W / N;
        for (let i = 0; i < N; i++) {
          const h = a.H * .12, y = a.H * .44 - lift[i] * (a.H * .44 + h + 4);
          ctx.fillStyle = a.colors.ink2; ctx.fillRect(i * bw + bw / 2 - .75, y - a.H, 1.5, a.H);               // the wire
          ctx.globalAlpha = .82; ctx.fillStyle = a.colors.paper2; ctx.fillRect(i * bw + 3, y + h * .3, bw - 6, h * .7);   // the felt
          ctx.globalAlpha = 1; ctx.fillStyle = a.colors.ink; ctx.fillRect(i * bw + 3, y, bw - 6, h * .3);     // its wooden head
        }
      },
    };
  },

  /* The Pipes of Heaven and Earth — shutters over the music, like the louvres of an organ's
     swell box. Move across and they open where the air goes, then close behind it. */
  louvres(a) {
    const N = 26, o = new Float32Array(N).fill(.14), v = new Float32Array(N);
    let px = null;
    return {
      move(x) { px = x; },
      down(x) { px = x; },
      leave() { px = null; },
      key(e) { if (e.key === "ArrowLeft" || e.key === "ArrowRight") { px = clamp((px ?? a.W / 2) + (e.key === "ArrowRight" ? a.W / N : -a.W / N), 0, a.W); return true; } return false; },
      step(dt) {
        let moving = false;
        for (let i = 0; i < N; i++) {
          const cx = (i + .5) * a.W / N;
          const t = .14 + .86 * (px === null ? 0 : Math.exp(-Math.pow((cx - px) / (a.W * .12), 2)));
          v[i] += ((t - o[i]) * 60 - v[i] * 7) * dt;
          o[i] = clamp(o[i] + v[i] * dt, 0, 1);
          if (Math.abs(t - o[i]) > .002 || Math.abs(v[i]) > .002) moving = true;
        }
        return moving;
      },
      draw() {
        const ctx = a.ctx, sw = a.W / N;
        a.paper(); a.ink(); ctx.drawImage(a.img, 0, 0, a.W, a.H); a.ink(false);
        for (let i = 0; i < N; i++) {
          const w = sw * (1 - o[i]) + .6, x = i * sw + (sw - w) / 2;
          ctx.fillStyle = a.colors.paper2; ctx.fillRect(x, 0, w, a.H);
          ctx.fillStyle = a.colors.rule; ctx.fillRect(x + w - 1, 0, 1, a.H);
          ctx.fillStyle = a.colors.ink; ctx.fillRect(i * sw + sw / 2 - .5, 0, 1, 4); ctx.fillRect(i * sw + sw / 2 - .5, a.H - 4, 1, 4);   // the pivots
        }
      },
    };
  },

  /* À L’ÉCOUTE — the piano's strings under the opening of the score. Hold one of the bassoon's
     two low notes (B♭1, E♭2): the dampers rise and the strings that share its partials stir.
     Four keys are pressed without a hammer; let go, the dampers fall, and only those four go
     on ringing — the chord the score writes on its Resonance staff, which inks itself in.
     Pitches are read from the score; which strings answer is the harmonic series against
     equal temperament, so partials that fall between the keys (7, 11, 13) wake nothing. */
  resonance(a) {
    const SW = 2222, SH = 930;                       // the fragment's own pixel grid
    const NOTES = [
      { midi: 34, x: 362, y: 224, from: 500, to: 1577, keys: [70, 72, 77, 82] },   // B♭1: B♭4 C5 F5 B♭5
      { midi: 39, x: 1621, y: 200, from: 1760, to: SW, keys: [70, 75, 77, 82] },   // E♭2: B♭4 E♭5 F5 B♭5
    ];
    const LO = 21, N = 88, FREE = 90;                // above F♯6 a piano has no dampers
    const CATCH = .45, MIN = .95;                    // seconds: the silent keys go down; the shortest breath
    const black = (m) => [1, 3, 6, 8, 10].includes(((m % 12) + 12) % 12);
    for (const n of NOTES) {
      n.res = new Float32Array(N); n.late = new Float32Array(N);
      for (let h = 1; h <= 20; h++) {
        const at = n.midi + 12 * Math.log2(h), k = Math.round(at), cents = (at - k) * 100;
        if (k < LO || k >= LO + N) continue;
        n.res[k - LO] = Math.max(n.res[k - LO], Math.exp(-Math.pow(cents / 13, 2)) / Math.pow(h, .28));
        n.late[k - LO] = h * .025;
      }
    }
    const amp = new Float32Array(N), lift = new Float32Array(N), fall = new Float32Array(N), press = new Float32Array(N);
    const trace = [0, 0];
    let sel = 0, on = false, finger = false, hover = false, t = 0, clock = 0, caught = null, narrow = false;
    let xs = [], ww = 0, view = { x: 0, y: 0, w: SW, h: SH };

    const width = () => a.canvas.parentElement?.clientWidth || a.W;
    const pick = (w) => (w < 560 ? { x: 0, y: 20, w: 964, h: 850 } : { x: 0, y: 0, w: SW, h: SH });
    const start = (i) => { sel = i; on = finger = true; t = 0; caught = null; };
    const release = () => { on = false; caught = new Set(NOTES[sel].keys.map((k) => k - LO)); };
    const near = (x) => (narrow || x < a.W * .5 ? 0 : 1);

    return {
      get ratio() { const w = width(), v = pick(w); return v.h / v.w + (w < 560 ? .46 : .235); },
      resize() {
        narrow = a.W < 560; view = pick(a.W); if (narrow) sel = 0;
        ww = a.W / 52; xs = []; let c = 0;
        for (let i = 0; i < N; i++) { if (black(i + LO)) xs[i] = c * ww; else { xs[i] = (c + .5) * ww; c++; } }
      },
      move(x) { hover = true; if (!on) sel = near(x); },
      down(x) { start(near(x)); },
      up() { finger = false; if (on && t >= MIN) release(); },
      leave() { hover = false; },
      key(e) {
        if (e.key === "ArrowLeft" || e.key === "ArrowRight") { if (!on && !narrow) sel = e.key === "ArrowRight" ? 1 : 0; hover = true; return true; }
        if (e.key === " " || e.key === "Enter") { hover = true; if (!e.repeat && !finger) start(sel); return true; }
        return false;
      },
      keyup(e) { if (e.key === " " || e.key === "Enter") { finger = false; if (on && t >= MIN) release(); return true; } return false; },
      step(dt) {
        clock += dt;
        const n = NOTES[sel];
        if (on) { t += dt; if (!finger && t >= MIN) release(); }
        const down = on && t > CATCH ? n.keys : null;
        let ring = 0, moving = on;
        for (let i = 0; i < N; i++) {
          const kept = caught ? caught.has(i) : false, free = i + LO > FREE;
          const up = on || kept;
          if (up) { lift[i] += (1 - lift[i]) * Math.min(1, dt * 11); fall[i] = 0; }
          else if (lift[i] > 0 || fall[i]) { fall[i] += 9 * dt; lift[i] -= fall[i] * dt * 2; if (lift[i] < 0) { lift[i] = 0; fall[i] = fall[i] > .8 ? -fall[i] * .2 : 0; } moving = true; }
          const p = (down && down.includes(i + LO)) || kept ? 1 : 0;
          press[i] += (p - press[i]) * Math.min(1, dt * 14);
          if (on) amp[i] += (n.res[i] * (1 - Math.exp(-Math.max(0, t - n.late[i]) * 2.6)) - amp[i]) * Math.min(1, dt * 7);
          else amp[i] *= Math.exp(-dt * (kept ? .3 : free ? 5 : 16 * (1 - lift[i]) + 1));
          if (amp[i] < .004) amp[i] = 0; else moving = true;
          if (Math.abs(press[i] - p) > .01) moving = true;
          if (kept) ring = Math.max(ring, amp[i]);
        }
        if (caught && ring < .045) { caught = null; moving = true; }
        for (let k = 0; k < 2; k++) {
          const goal = k === sel && (down || caught) ? (caught ? clamp(ring * 3.2, 0, 1) : 1) : 0;
          trace[k] += (goal - trace[k]) * Math.min(1, dt * (goal > trace[k] ? 4 : 2));
          if (Math.abs(goal - trace[k]) > .004) moving = true; else trace[k] = goal;
        }
        return moving;
      },
      draw() {
        const ctx = a.ctx, C = a.colors, s = a.W / view.w, k = a.img.naturalWidth / SW, nh = view.h * s;
        const put = (x0, y0, x1, y1, dy = 0) => ctx.drawImage(a.img, x0 * k, y0 * k, (x1 - x0) * k, (y1 - y0) * k, (x0 - view.x) * s, (y0 - view.y) * s + dy, (x1 - x0) * s, (y1 - y0) * s);
        const right = view.x + view.w;
        a.paper(); a.ink();
        // everything but the Resonance staff, which is not played: it stays pale until it is caught
        put(view.x, view.y, right, 330); put(view.x, 330, 320, 444); put(view.x, 444, right, view.y + view.h);
        a.ink(false); ctx.fillStyle = C.bg;
        const marks = [[503, 592], [1762, 1850]];
        marks.forEach(([x0, x1], i) => { if (x0 < right) { ctx.globalAlpha = .78 * (1 - trace[i]); ctx.fillRect((x0 - view.x) * s, (446 - view.y) * s, (x1 - x0) * s, 38 * s); } });
        a.ink();
        const band = (x0, x1, v, shake) => {
          x1 = Math.min(x1, right); if (x0 >= x1) return;
          ctx.globalAlpha = .22 + .78 * v;
          if (shake < .05) { put(x0, 330, x1, 444); return; }
          for (let x = x0; x < x1; x += 12) put(x, 330, Math.min(x1, x + 12), 444, Math.sin(x * .021 + clock * 19) * shake);
        };
        band(320, 500, 0, 0); band(1577, 1760, 0, 0);
        NOTES.forEach((n, i) => band(n.from, n.to, trace[i], i === sel && (caught || on) ? trace[i] * Math.min(1.1, 1.6 * s) : 0));
        ctx.globalAlpha = 1;
        // the two low notes you can hold
        NOTES.forEach((n, i) => {
          if (n.x > right) return;
          const x = (n.x - view.x) * s, y = (n.y - view.y) * s, live = i === sel && (on || hover);
          a.ink(); ctx.fillStyle = C.accent; ctx.beginPath(); ctx.ellipse(x, y, 9.5 * s, 5 * s, -.5, 0, TAU); ctx.fill(); a.ink(false);
          ctx.strokeStyle = C.accent; ctx.lineWidth = 1.25; ctx.globalAlpha = live ? 1 : .45;
          const r = Math.max(13, 30 * s) + (on && i === sel ? 2.5 + Math.sin(clock * 24) * 1.1 : 0);
          ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke(); ctx.globalAlpha = 1;
        });
        // the keyboard, the dampers and the strings behind it
        const y0 = nh + a.W * (narrow ? .035 : .014), kh = narrow ? 20 : Math.max(18, a.W * .022), fh = narrow ? 7 : 9;
        const ys = y0 + kh + fh + 7, hs = a.H - ys - 5;
        ctx.strokeStyle = C.rule; ctx.lineWidth = 1; ctx.beginPath();
        for (let c = 0; c <= 52; c++) { const x = Math.min(a.W - .5, Math.round(c * ww) + .5); ctx.moveTo(x, y0); ctx.lineTo(x, y0 + kh); }
        ctx.moveTo(0, y0 + .5); ctx.lineTo(a.W, y0 + .5); ctx.moveTo(0, y0 + kh - .5); ctx.lineTo(a.W, y0 + kh - .5); ctx.stroke();
        for (let i = 0; i < N; i++) if (!black(i + LO) && press[i] > .02) { ctx.globalAlpha = press[i]; ctx.fillStyle = C.accent; ctx.fillRect(xs[i] - ww / 2 + 1, y0 + 1, ww - 1, kh - 2); }
        ctx.globalAlpha = 1;
        for (let i = 0; i < N; i++) if (black(i + LO)) {
          const bw = ww * .56; ctx.fillStyle = C.ink; ctx.fillRect(xs[i] - bw / 2, y0, bw, kh * .62);
          if (press[i] > .02) { ctx.globalAlpha = press[i]; ctx.fillStyle = C.accent; ctx.fillRect(xs[i] - bw / 2, y0, bw, kh * .62); ctx.globalAlpha = 1; }
        }
        const ease = (u) => { const v = clamp((u - .12) / .88, 0, 1); return 1 - v * v * (3 - 2 * v); };
        const len = (i) => hs * (.16 + .84 * ease(i / (N - 1)));
        const reach = Math.min(ww * .95, 11);
        for (let i = 0; i < N; i++) {
          const x = xs[i], L = len(i), A = amp[i] * reach, mine = press[i] > .3, col = mine ? C.accent : C.ink2;
          if (A > .25) {                                             // a sounding string, as the eye sees it: a spindle
            ctx.fillStyle = ctx.strokeStyle = col;
            ctx.beginPath(); ctx.moveTo(x, ys); ctx.quadraticCurveTo(x + A * 2, ys + L / 2, x, ys + L); ctx.quadraticCurveTo(x - A * 2, ys + L / 2, x, ys);
            ctx.globalAlpha = mine ? .16 : .12; ctx.fill(); ctx.globalAlpha = .55; ctx.lineWidth = .75; ctx.stroke();
          }
          const sway = A > .25 ? Math.sin(clock * (17 + i * .31) + i) * A * 2 : 0;
          ctx.globalAlpha = mine ? 1 : .62; ctx.strokeStyle = col; ctx.lineWidth = Math.max(.6, 1.7 - i * .0135);
          ctx.beginPath(); ctx.moveTo(x, y0 + kh); ctx.lineTo(x, ys); ctx.quadraticCurveTo(x + sway, ys + L / 2, x, ys + L); ctx.stroke();
          if (i + LO <= FREE) { ctx.globalAlpha = 1; ctx.fillStyle = mine ? C.accent : C.ink; const w = Math.max(2, ww * .4); ctx.fillRect(x - w / 2, ys - fh - lift[i] * 5, w, fh); }
        }
        ctx.globalAlpha = 1; ctx.strokeStyle = C.ink; ctx.lineWidth = 1.25; ctx.beginPath();  // the bridge
        for (let i = 0; i < N; i++) ctx[i ? "lineTo" : "moveTo"](xs[i], ys + len(i) + 1);
        ctx.stroke();
      },
    };
  },

  /* Nocturnal Misalignment // 03:47 AM — three printing plates (bassoon, cello, contrabass)
     that will not stay in register. Drag sideways to bring them together; let go and they
     drift apart again, slowly, as they do at that hour. */
  registration(a) {
    let plates = null, mis = 1, want = 1, drag = false, t0 = performance.now();
    const tints = ["#252420", "#783B38", "#6F6A61"];
    function tinted() {
      plates = tints.map((c) => {
        const cv = document.createElement("canvas");
        cv.width = Math.min(1600, a.img.naturalWidth); cv.height = Math.round(cv.width * a.img.naturalHeight / a.img.naturalWidth);
        const g = cv.getContext("2d");
        g.fillStyle = c; g.fillRect(0, 0, cv.width, cv.height);
        g.globalCompositeOperation = "screen"; g.drawImage(a.img, 0, 0, cv.width, cv.height);   // black ink becomes this plate's colour
        return cv;
      });
    }
    return {
      resize() { if (!plates) tinted(); },
      down(x) { drag = true; want = Math.abs(x / a.W - .5) * 2; },
      move(x) { if (drag) want = Math.abs(x / a.W - .5) * 2; },
      up() { drag = false; want = 1; },
      key(e) { if (e.key === "Enter" || e.key === " ") { want = want > .5 ? 0 : 1; return true; } return false; },
      step(dt) {
        mis += (want - mis) * Math.min(1, dt * (drag ? 10 : .35));
        return true;                                              // the plates never quite stop breathing
      },
      draw() {
        const ctx = a.ctx, now = (performance.now() - t0) / 1000;
        a.paper();
        const amp = a.W * .012 * mis;
        const off = [[0, 0], [Math.sin(now * .7) * amp + amp, Math.cos(now * .5) * amp * .6], [Math.cos(now * .43) * -amp - amp * .6, Math.sin(now * .61) * amp * .8]];
        ctx.globalCompositeOperation = "multiply";
        plates.forEach((p, i) => ctx.drawImage(p, off[i][0], off[i][1], a.W, a.H));
        ctx.globalCompositeOperation = "source-over";
        // registration marks, one per plate
        const mark = (x, y, c) => { ctx.strokeStyle = c; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(x, y, 6, 0, TAU); ctx.moveTo(x - 10, y); ctx.lineTo(x + 10, y); ctx.moveTo(x, y - 10); ctx.lineTo(x, y + 10); ctx.stroke(); };
        plates.forEach((_, i) => { mark(14 + off[i][0], 14 + off[i][1], tints[i]); mark(a.W - 14 + off[i][0], a.H - 14 + off[i][1], tints[i]); });
      },
    };
  },

  /* The two albums (owner, Dec 2026: "something like a vinyl"): the record sits in its sleeve
     with the edge showing. Point at it and it slides out; drag it round and it spins on, slowing
     on the felt; click it (or Enter) and the needle drops: the album plays in the site player,
     and the record turns at 33⅓ for as long as one of its tracks is playing. */
  vinyl(a) {
    const RPM = 33.333 / 60 * TAU;
    const workId = a.el.dataset.work;
    let rot = 0, om = 0, slide = .3, want = .3, arm = 0, playing = false, hover = false;
    let drag = false, lastA = 0, lastT = 0, moved = 0, downAt = null;
    const geo = () => {
      const s = Math.min(a.H * .9, a.W / 1.85), sx = Math.max(8, (a.W - s * 1.85) / 2), sy = (a.H - s) / 2;
      const R = s * .47, cx = sx + s / 2 + slide * s * .62, cy = sy + s / 2;
      return { s, sx, sy, R, cx, cy };
    };
    const angleAt = (x, y) => { const g = geo(); return Math.atan2(y - g.cy, x - g.cx); };
    const onRecord = (x, y) => { const g = geo(); return Math.hypot(x - g.cx, y - g.cy) < g.R && x > g.sx + g.s; };
    const sync = () => {
      const st = a.site.player?.state;
      playing = !!(st && st.playing && st.track && st.track.workId === workId);
      want = playing ? 1 : hover ? .55 : .3;
      a.wake();
    };
    const off = a.site.player?.on?.("change", sync);
    sync();
    function needle() {
      // the album's first track, through the page's own play button: the site player does the rest
      const st = a.site.player?.state;
      if (st && st.track && st.track.workId === workId) { a.site.player.toggle(); return; }
      const play = document.querySelector("[data-action=play-track]");
      if (play) play.click(); else { om += 7; want = .55; }   // no recording on this page: a click just sets it turning
    }
    return {
      ratio: .6,
      destroy: off,
      move(x, y) {
        hover = true; want = playing ? 1 : .55;
        if (!drag) return;
        const an = angleAt(x, y), now = performance.now();
        let d = an - lastA; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU;
        rot += d; moved += Math.abs(d);
        om = d / Math.max(.008, (now - lastT) / 1000);
        lastA = an; lastT = now;
      },
      down(x, y) {
        hover = true; want = playing ? 1 : .55;
        if (!onRecord(x, y) && !(x > geo().sx && x < geo().sx + geo().s)) return;
        downAt = [x, y]; moved = 0;
        if (onRecord(x, y)) { drag = true; lastA = angleAt(x, y); lastT = performance.now(); om = 0; }
      },
      up(x, y) {
        const tap = downAt && Math.hypot(x - downAt[0], y - downAt[1]) < 6 && moved < .05;
        drag = false; downAt = null;
        if (tap) needle();
        om = clamp(om, -14, 14);
      },
      leave() { hover = false; drag = false; want = playing ? 1 : .3; },
      key(e) {
        if (e.key === "Enter" || e.key === " ") { needle(); return true; }
        if (e.key === "ArrowRight" || e.key === "ArrowLeft") { om += e.key === "ArrowRight" ? 2.5 : -2.5; want = playing ? 1 : .55; return true; }
        return false;
      },
      step(dt) {
        slide += (want - slide) * Math.min(1, dt * 5);
        arm += ((playing ? 1 : 0) - arm) * Math.min(1, dt * 2.2);
        if (!drag) {
          if (playing) om += (RPM - om) * Math.min(1, dt * 1.6);     // the motor brings it up to speed
          else om *= Math.exp(-dt * .9);                              // otherwise it slows on the felt
          rot += om * dt;
        }
        return playing || drag || Math.abs(om) > .01 || Math.abs(want - slide) > .002 || Math.abs((playing ? 1 : 0) - arm) > .002;
      },
      draw() {
        const ctx = a.ctx, g = geo(), { s, sx, sy, R, cx, cy } = g;
        a.clear();
        // the record
        ctx.save();
        ctx.translate(cx, cy);
        ctx.fillStyle = "#151413";
        ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.fill();
        ctx.lineWidth = 1;
        for (let r = R * .38; r < R * .97; r += 2.2) {
          ctx.strokeStyle = `rgba(236,230,217,${(.035 + .03 * Math.sin(r * .9)).toFixed(3)})`;
          ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.stroke();
        }
        // a fixed sheen across the grooves (the light does not turn with the record)
        ctx.globalCompositeOperation = "lighter";
        for (const k of [0, Math.PI]) {
          ctx.fillStyle = "rgba(236,230,217,.05)";
          ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, R * .97, -.95 + k, -.6 + k); ctx.closePath(); ctx.fill();
        }
        ctx.globalCompositeOperation = "source-over";
        // the label: the cover itself, turning with the record
        ctx.rotate(rot);
        ctx.save();
        ctx.beginPath(); ctx.arc(0, 0, R * .33, 0, TAU); ctx.clip();
        const iw = a.img.naturalWidth, ih = a.img.naturalHeight, m = Math.min(iw, ih);
        ctx.drawImage(a.img, (iw - m) / 2, (ih - m) / 2, m, m, -R * .33, -R * .33, R * .66, R * .66);
        ctx.restore();
        ctx.strokeStyle = "rgba(236,230,217,.25)"; ctx.beginPath(); ctx.arc(0, 0, R * .33, 0, TAU); ctx.stroke();
        ctx.fillStyle = "#ECE6D9"; ctx.beginPath(); ctx.arc(0, 0, Math.max(2.5, R * .02), 0, TAU); ctx.fill();
        ctx.restore();
        // the sleeve over it
        ctx.drawImage(a.img, (a.img.naturalWidth - m) / 2, (a.img.naturalHeight - m) / 2, m, m, sx, sy, s, s);
        ctx.strokeStyle = a.colors.rule; ctx.lineWidth = 1; ctx.strokeRect(sx + .5, sy + .5, s - 1, s - 1);
        // the tonearm, on a pivot beside the platter: it rests outside the record and swings in
        // to the outer grooves while the album plays
        const px = cx + R * 1.12, py = cy - R * .9;
        const tx = cx + R * .58, ty = cy + R * .42;                       // where the needle sits when playing
        const L = Math.hypot(tx - px, ty - py);
        const aPlay = Math.atan2(ty - py, tx - px), aRest = Math.atan2(L, R * .1);
        const ang = aRest + (aPlay - aRest) * arm;
        ctx.save(); ctx.translate(px, py); ctx.rotate(ang);
        ctx.strokeStyle = a.colors.ink2; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(L, 0); ctx.stroke();
        ctx.fillStyle = a.colors.ink; ctx.fillRect(L - 6, -4, 12, 8);
        ctx.restore();
        ctx.fillStyle = a.colors.ink; ctx.beginPath(); ctx.arc(px, py, 6, 0, TAU); ctx.fill();
        ctx.fillStyle = a.colors.ink2; ctx.beginPath(); ctx.arc(px, py, 2.5, 0, TAU); ctx.fill();
      },
    };
  },
};
