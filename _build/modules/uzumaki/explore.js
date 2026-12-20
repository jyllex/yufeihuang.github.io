/* Uzumaki / 渦巻 — interactive edition (prototype).
 *
 * A pitch spiral drawn from plain acoustics: one turn per octave, radius proportional to
 * the length of an ideal string (r = R0 · f0 / f), so each fifth up multiplies the radius
 * by 2^(-7/12) ≈ 2/3. The open strings of the quartet (C–G–D–A–E) sit on five rays.
 * Nothing here claims to reproduce the structure of the piece: see data.json "verified".
 *
 *   drag / swipe            turn the spiral; it settles on the nearest semitone
 *   ← →                     turn by a fifth;  ↑ ↓ by a semitone;  Home: back to C
 *   tap a dot (Enter/Space) hear that open string (synthesized, only after a tap)
 *   with a recording of this work in the player, a marker follows playback (prototype
 *   mapping) and a click on the spiral seeks.
 */
const SVGNS = "http://www.w3.org/2000/svg";
const NAMES = ["C", "C♯", "D", "E♭", "E", "F", "F♯", "G", "A♭", "A", "B♭", "B"];
const R0 = 418;                       // radius of C2, in viewBox units (viewBox is ±500)
const F0 = 65.406;                    // C2
const P_MIN = -1, P_MAX = 49;         // semitones above C2 drawn on the spiral
const OPEN_PCS = [0, 7, 2, 9, 4];     // C G D A E

const midiOf = (name) => {
  const m = name.match(/^([A-G])([♯♭#b]?)(-?\d)$/);
  const base = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[m[1]];
  const acc = m[2] === "♯" || m[2] === "#" ? 1 : m[2] === "♭" || m[2] === "b" ? -1 : 0;
  return (Number(m[3]) + 1) * 12 + base + acc;
};
const P_OF = (name) => midiOf(name) - midiOf("C2");
const radius = (p) => R0 * Math.pow(2, -p / 12);
const xy = (p, rot = 0) => {
  const a = ((p / 12) * 360 + rot) * Math.PI / 180;
  const r = radius(p);
  return [r * Math.sin(a), -r * Math.cos(a)];
};
const el = (tag, attrs = {}, parent) => {
  const n = document.createElementNS(SVGNS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  if (parent) parent.append(n);
  return n;
};

export function mount(root, { data, lang, player, reduceMotion, announce, workId }) {
  const L = (o) => (o ? o[lang] || o.en : "");
  const T = data.text;
  const strings = [];
  for (const [inst, list] of Object.entries(data.strings)) {
    list.forEach((name, i) => strings.push({ inst, name, p: P_OF(name), hz: F0 * Math.pow(2, P_OF(name) / 12), course: i }));
  }
  const unique = [...new Map(strings.map((s) => [s.name, s])).values()];

  /* ------------------------------------------------------------ markup */
  const wrap = document.createElement("div");
  wrap.className = "uz";
  wrap.innerHTML = `
    <div class="uz-stage"></div>
    <div class="uz-panel">
      <p class="uz-flag"><span class="flag flag-demo">${L(T.prototypeFlag)}</span></p>
      <div class="uz-readout" aria-live="polite"></div>
      <div class="uz-instruments" role="group" aria-label="${L(T.showStrings)}">
        <p class="uz-label">${L(T.showStrings)}</p>
        ${["vn1", "vn2", "va", "vc"].map((k) => `<button type="button" class="uz-inst" data-inst="${k}" aria-pressed="false">${L(T.instruments[k])}</button>`).join("")}
      </div>
      <div class="uz-controls">
        <button type="button" class="action" data-uz="down">‹ ${L(T.fifthDown)}</button>
        <button type="button" class="action" data-uz="up">${L(T.fifthUp)} ›</button>
        <button type="button" class="action" data-uz="reset">${L(T.reset)}</button>
        <button type="button" class="action action-primary" data-uz="hear">${L(T.hear)}</button>
      </div>
      <p class="uz-msg" aria-live="polite"></p>
      <details class="uz-how"><summary>${L(T.howTitle)}</summary><p>${L(T.how)}</p></details>
      <p class="uz-proto">${L(T.prototype)}</p>
    </div>`;
  root.append(wrap);
  const stage = wrap.querySelector(".uz-stage");
  const readout = wrap.querySelector(".uz-readout");
  const msg = wrap.querySelector(".uz-msg");

  const svg = el("svg", { viewBox: "-500 -500 1000 1000", class: "uz-svg", role: "slider", tabindex: "0",
    "aria-label": L(T.dial), "aria-valuemin": "0", "aria-valuemax": "11" }, stage);
  const fixed = el("g", { class: "uz-fixed" }, svg);
  const rot = el("g", { class: "uz-rot" }, svg);
  const labels = el("g", { class: "uz-labels", "aria-hidden": "true" }, svg);
  const play = el("g", { class: "uz-play", "aria-hidden": "true" }, svg);

  // fixed: twelve fine ticks on an outer ring, the reading mark at 12 o'clock
  el("circle", { r: 478, class: "uz-ring" }, fixed);
  for (let i = 0; i < 12; i++) {
    const a = i * 30 * Math.PI / 180;
    el("line", { x1: 470 * Math.sin(a), y1: -470 * Math.cos(a), x2: 486 * Math.sin(a), y2: -486 * Math.cos(a), class: "uz-tick" }, fixed);
  }
  el("path", { d: "M -9 -500 L 9 -500 L 0 -480 Z", class: "uz-mark" }, fixed);

  // rotating: rays for the five open-string pitch classes, the spiral, octave marks, string dots
  OPEN_PCS.forEach((pc) => {
    const [x, y] = xy(pc, 0);
    const k = 470 / Math.hypot(x, y);
    el("line", { x1: 0, y1: 0, x2: x * k, y2: y * k, class: "uz-ray", "data-pc": pc }, rot);
  });
  let d = "";
  for (let p = P_MIN; p <= P_MAX; p += 0.1) {
    const [x, y] = xy(p);
    d += (d ? "L" : "M") + x.toFixed(2) + " " + y.toFixed(2);
  }
  const spiral = el("path", { d, class: "uz-spiral" }, rot);
  for (let o = 0; o <= 4; o++) {
    const [x, y] = xy(o * 12);
    el("circle", { cx: x, cy: y, r: 3.2, class: "uz-octave" }, rot);
  }
  const lines = {};
  ["vc", "va", "vn2", "vn1"].forEach((k) => {
    const pts = data.strings[k].map((n) => xy(P_OF(n)).map((v) => v.toFixed(1)).join(",")).join(" ");
    lines[k] = el("polyline", { points: pts, class: `uz-chain uz-chain-${k}` }, rot);
  });
  const dots = unique.map((s) => {
    const [x, y] = xy(s.p);
    const g = el("g", { class: "uz-dot", tabindex: "0", role: "button", "data-name": s.name,
      "aria-label": `${s.name}, ${s.hz.toFixed(1)} Hz` }, rot);
    el("circle", { cx: x, cy: y, r: 22, class: "uz-hit" }, g);
    el("circle", { cx: x, cy: y, r: Math.max(5, 9 - s.p / 9), class: "uz-dot-c" }, g);
    return { s, g };
  });
  const marker = el("circle", { r: 8, class: "uz-marker" }, play);
  play.style.display = "none";

  /* ------------------------------------------------------------ state */
  let angle = 0;              // degrees the spiral is turned (clockwise positive)
  let shown = new Set();
  let anim = null;
  const pcAtTop = () => ((Math.round(-angle / 30) % 12) + 12) % 12;

  function drawLabels() {
    labels.replaceChildren();
    for (let pc = 0; pc < 12; pc++) {
      if (!OPEN_PCS.includes(pc)) continue;
      const a = (pc * 30 + angle) * Math.PI / 180;
      el("text", { x: 448 * Math.sin(a), y: -448 * Math.cos(a) + 10, class: "uz-pc" + (pc === pcAtTop() ? " is-top" : ""), "text-anchor": "middle" }, labels).textContent = NAMES[pc];
    }
  }
  function apply() {
    rot.setAttribute("transform", `rotate(${angle.toFixed(2)})`);
    play.setAttribute("transform", `rotate(${angle.toFixed(2)})`);
    drawLabels();
    const top = pcAtTop();
    svg.setAttribute("aria-valuenow", String(top));
    svg.setAttribute("aria-valuetext", NAMES[top]);
    rot.querySelectorAll(".uz-ray").forEach((r) => r.classList.toggle("is-top", Number(r.dataset.pc) === top));
    dots.forEach(({ s, g }) => g.classList.toggle("is-top", ((s.p % 12) + 12) % 12 === top));
    renderReadout(top);
  }
  function renderReadout(top) {
    const here = strings.filter((s) => ((s.p % 12) + 12) % 12 === top);
    const ref = F0;
    let html = `<p class="uz-note">${NAMES[top]}</p>`;
    if (!here.length) html += `<p class="uz-none">${L(T.none)}</p>`;
    else {
      html += `<p class="uz-label">${L(T.openStrings)}</p><ul class="uz-list">` + here.map((s) =>
        `<li><span>${L(T.instruments[s.inst])}</span><span class="uz-num">${s.name}</span><span class="uz-num">${s.hz.toFixed(1)} Hz</span><span class="uz-num">${(ref / s.hz).toFixed(3)}</span></li>`).join("") + `</ul><p class="uz-foot">${L(T.lengthNote)}</p>`;
    }
    readout.innerHTML = html;
  }
  function settle(target) {
    cancelAnimationFrame(anim);
    if (reduceMotion.matches) { angle = target; apply(); return; }
    const from = angle, t0 = performance.now(), dur = 280;
    const step = (now) => {
      const k = Math.min(1, (now - t0) / dur);
      const e = 1 - Math.pow(1 - k, 3);
      angle = from + (target - from) * e;
      apply();
      if (k < 1) anim = requestAnimationFrame(step);
    };
    anim = requestAnimationFrame(step);
  }
  const snap = (a) => Math.round(a / 30) * 30;
  function turnTo(pc) {   // bring pitch class pc to the top by the shortest way
    let target = -pc * 30;
    while (target - angle > 180) target -= 360;
    while (angle - target > 180) target += 360;
    settle(target);
  }

  /* ------------------------------------------------------------ sound (demonstration tones) */
  let ctx = null;
  function canSound() {
    if (player.state.playing) { msg.textContent = L(T.busy); return false; }
    msg.textContent = "";
    return true;
  }
  function tone(hz, when = 0) {
    if (!ctx) { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; ctx = new AC(); }
    if (ctx.state === "suspended") ctx.resume();
    const t0 = ctx.currentTime + 0.02 + when;
    const out = ctx.createGain();
    out.gain.setValueAtTime(0.0001, t0);
    out.gain.exponentialRampToValueAtTime(0.16, t0 + 0.025);
    out.gain.exponentialRampToValueAtTime(0.0001, t0 + 2.6);
    out.connect(ctx.destination);
    [[1, 1], [2, 0.35], [3, 0.16], [4, 0.07]].forEach(([h, g]) => {
      const o = ctx.createOscillator();
      const gg = ctx.createGain();
      o.frequency.value = hz * h;
      gg.gain.value = g;
      o.connect(gg).connect(out);
      o.start(t0);
      o.stop(t0 + 2.7);
      o.onended = () => { o.disconnect(); gg.disconnect(); };
    });
    setTimeout(() => out.disconnect(), 3000 + when * 1000);
  }
  function hearTop() {
    if (!canSound()) return;
    const top = pcAtTop();
    const here = [...new Map(strings.filter((s) => ((s.p % 12) + 12) % 12 === top).map((s) => [s.name, s])).values()].sort((a, b) => a.p - b.p);
    here.forEach((s, i) => tone(s.hz, i * 0.12));
  }

  /* ------------------------------------------------------------ input */
  const center = () => { const r = svg.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2, r.width / 1000]; };
  let drag = null;
  svg.addEventListener("pointerdown", (e) => {
    const [cx, cy] = center();
    drag = { id: e.pointerId, start: Math.atan2(e.clientX - cx, cy - e.clientY) * 180 / Math.PI, angle, moved: 0, x: e.clientX, y: e.clientY, target: e.target };
    svg.setPointerCapture(e.pointerId);
    cancelAnimationFrame(anim);
  });
  svg.addEventListener("pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const [cx, cy] = center();
    const a = Math.atan2(e.clientX - cx, cy - e.clientY) * 180 / Math.PI;
    let delta = a - drag.start;
    if (delta > 180) delta -= 360;
    if (delta < -180) delta += 360;
    drag.moved = Math.max(drag.moved, Math.hypot(e.clientX - drag.x, e.clientY - drag.y));
    if (drag.moved > 6) { angle = drag.angle + delta; apply(); }
  });
  const release = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const tap = drag.moved <= 6;
    const target = drag.target;
    drag = null;
    if (tap) {
      const dot = target.closest && target.closest(".uz-dot");
      if (dot) { playDot(dot); return; }
      if (following() && target.closest && target.closest(".uz-spiral, .uz-hit-path")) { seekFromPoint(e); return; }
      return;
    }
    settle(snap(angle));
    announce && announce(NAMES[pcAtTop()]);
  };
  svg.addEventListener("pointerup", release);
  svg.addEventListener("pointercancel", release);
  svg.addEventListener("keydown", (e) => {
    const step = { ArrowRight: 7, ArrowLeft: -7, ArrowUp: 1, ArrowDown: -1 }[e.key];
    if (step !== undefined) { e.preventDefault(); turnTo((pcAtTop() + step + 12) % 12); return; }
    if (e.key === "Home") { e.preventDefault(); turnTo(0); }
  });
  rot.addEventListener("keydown", (e) => {
    if ((e.key === "Enter" || e.key === " ") && e.target.closest(".uz-dot")) { e.preventDefault(); e.stopPropagation(); playDot(e.target.closest(".uz-dot")); }
  });
  function playDot(dot) {
    const s = unique.find((u) => u.name === dot.dataset.name);
    if (!s) return;
    dot.classList.add("is-sounding");
    setTimeout(() => dot.classList.remove("is-sounding"), 900);
    if (canSound()) tone(s.hz);
  }
  wrap.querySelector('[data-uz="up"]').addEventListener("click", () => turnTo((pcAtTop() + 7) % 12));
  wrap.querySelector('[data-uz="down"]').addEventListener("click", () => turnTo((pcAtTop() + 5) % 12));
  wrap.querySelector('[data-uz="reset"]').addEventListener("click", () => turnTo(0));
  wrap.querySelector('[data-uz="hear"]').addEventListener("click", hearTop);
  wrap.querySelectorAll(".uz-inst").forEach((b) => b.addEventListener("click", () => {
    const k = b.dataset.inst;
    shown.has(k) ? shown.delete(k) : shown.add(k);
    b.setAttribute("aria-pressed", String(shown.has(k)));
    lines[k].classList.toggle("is-shown", shown.has(k));
    const names = new Set([...shown].flatMap((x) => data.strings[x]));
    dots.forEach(({ s, g }) => g.classList.toggle("is-chosen", names.has(s.name)));
  }));

  /* ------------------------------------------------------------ follow the shared player */
  const following = () => { const tr = player.state.track; return !!tr && tr.workId === workId; };
  let raf = null;
  function placeMarker() {
    const st = player.state;
    const f = st.duration ? Math.min(1, player.currentTime / st.duration) : 0;
    const p = P_MIN + f * (P_OF("E5") - P_MIN);
    const [x, y] = xy(p);
    marker.setAttribute("cx", x.toFixed(1));
    marker.setAttribute("cy", y.toFixed(1));
  }
  function loop() {
    placeMarker();
    raf = player.state.playing && !document.hidden ? requestAnimationFrame(loop) : null;
  }
  function onPlayer() {
    const on = following();
    play.style.display = on ? "" : "none";
    msg.textContent = on ? L(T.following) : (msg.textContent === L(T.following) ? "" : msg.textContent);
    if (on) { placeMarker(); if (player.state.playing && !raf) loop(); }
  }
  function seekFromPoint(e) {
    const [cx, cy, k] = center();
    const x = (e.clientX - cx) / k, y = (e.clientY - cy) / k;
    let best = 0, bestD = 1e9;
    for (let p = P_MIN; p <= P_OF("E5"); p += 0.05) {
      const [px, py] = xy(p, angle);
      const dd = (px - x) ** 2 + (py - y) ** 2;
      if (dd < bestD) { bestD = dd; best = p; }
    }
    const f = (best - P_MIN) / (P_OF("E5") - P_MIN);
    player.seek(f * player.state.duration);
  }
  const unsub = [player.on("change", onPlayer), player.on("time", () => { if (following() && !raf) placeMarker(); })];
  const vis = () => { if (document.hidden && ctx) ctx.suspend(); else if (!document.hidden && following() && player.state.playing && !raf) loop(); };
  document.addEventListener("visibilitychange", vis);

  apply();
  onPlayer();
  return {
    destroy() {
      cancelAnimationFrame(anim);
      cancelAnimationFrame(raf);
      unsub.forEach((f) => f());
      document.removeEventListener("visibilitychange", vis);
      if (ctx) ctx.close();
      wrap.remove();
    },
  };
}
