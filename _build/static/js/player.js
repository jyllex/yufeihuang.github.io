/* One shared audio player for the whole site.
 *
 * There is exactly one <audio> element, so two recordings can never play at once. Work
 * pages, the score viewer and composition modules all read the same state from here and
 * subscribe to "change" (play/pause/track) and "time" (position) events.
 * Nothing ever starts playing without a click. Supplied recordings are played as they are:
 * no processing of any kind is applied (previews only fade the player's volume at the end).
 */
const bus = new EventTarget();
const audio = new Audio();
audio.preload = "none";

const state = { track: null, queue: [], index: -1, playing: false, loading: false, error: null };
let ui = null;
let t = (k) => k;

function emit(type) { bus.dispatchEvent(new Event(type)); }
function fmt(sec) {
  if (!isFinite(sec) || sec < 0) sec = 0;
  sec = Math.floor(sec);
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
}

export function trackFromElement(el) {
  const d = JSON.parse(el.dataset.track);
  return {
    ...d,
    src: new URL(d.src, location.href).href,
    workUrl: d.workUrl ? new URL(d.workUrl, location.href).href : null,
  };
}

export function mediaElement() { return audio; }

/* The elapsed time is shown on a mechanical counter: one wheel per digit, rolling forward
   to the next figure. The text stays readable to screen readers through a hidden copy. */
function setCounter(el, text) {
  if (!el._wheels || el._len !== text.length) {
    el._len = text.length;
    el._wheels = [];
    const copy = Object.assign(document.createElement("span"), { className: "vh" });
    const vis = Object.assign(document.createElement("span"), { className: "ctr" });
    vis.setAttribute("aria-hidden", "true");
    for (const ch of text) {
      if (!/\d/.test(ch)) { vis.append(document.createTextNode(ch)); continue; }
      const w = Object.assign(document.createElement("span"), { className: "ctr-w" });
      const strip = Object.assign(document.createElement("span"), { className: "ctr-s", textContent: "01234567890".split("").join("\n") });
      w.append(strip);
      w._d = Number(ch);
      w.style.setProperty("--d", ch);
      strip.addEventListener("transitionend", () => { if (w._d === 0 && w._wrap) { w._wrap = false; w.classList.add("snap"); w.style.setProperty("--d", 0); requestAnimationFrame(() => w.classList.remove("snap")); } });
      vis.append(w);
      el._wheels.push(w);
    }
    el._copy = copy;
    el.replaceChildren(copy, vis);
  }
  el._copy.textContent = text;
  const digits = [...text].filter((c) => /\d/.test(c)).map(Number);
  el._wheels.forEach((w, k) => {
    const d = digits[k];
    if (d === w._d) return;
    if (d === 0 && w._d === 9) { w._wrap = true; w.style.setProperty("--d", 10); }   // 9 rolls on to 0, not back
    else { w._wrap = false; w.style.setProperty("--d", d); }
    w._d = d;
  });
}

export const player = {
  get state() { return { ...state, time: audio.currentTime || 0, duration: audio.duration || (state.track && state.track.duration) || 0 }; },
  get currentTime() { return audio.currentTime || 0; },
  on(type, fn) { bus.addEventListener(type, fn); return () => bus.removeEventListener(type, fn); },

  load(track, { queue = null, play = true, at = 0 } = {}) {
    if (queue) { state.queue = queue; state.index = Math.max(0, queue.findIndex((q) => q.id === track.id)); }
    else { state.queue = [track]; state.index = 0; }
    state.track = track;
    state.error = null;
    state.loading = true;
    endFade(true);
    audio.preload = "metadata";
    audio.src = track.src;
    if (at) {
      const seekOnce = () => { audio.currentTime = at; audio.removeEventListener("loadedmetadata", seekOnce); };
      audio.addEventListener("loadedmetadata", seekOnce);
    }
    show();
    if (play) this.play(); else { state.loading = false; render(); emit("change"); }
    mediaSession();
    persist();
  },
  play() {
    if (!state.track) return;
    const p = audio.play();
    if (p && p.catch) p.catch(() => { state.playing = false; render(); emit("change"); });
  },
  pause() { if (!audio.paused) audio.pause(); },
  toggle() { audio.paused ? this.play() : this.pause(); },
  seek(sec) { if (isFinite(sec)) { audio.currentTime = Math.max(0, sec); emit("time"); } },
  next() { if (state.index < state.queue.length - 1) this.load(state.queue[state.index + 1], { queue: state.queue }); },
  prev() {
    if (audio.currentTime > 3 || state.index <= 0) { this.seek(0); return; }
    this.load(state.queue[state.index - 1], { queue: state.queue });
  },
  stop() {
    audio.pause();
    audio.removeAttribute("src");
    audio.load();
    state.track = null; state.playing = false; state.queue = []; state.index = -1;
    hide();
    try { sessionStorage.removeItem("yh-player"); } catch { /* ignore */ }
    emit("change");
  },
  setVolume(v) { userVolume = audio.volume = Math.min(1, Math.max(0, v)); },
  refreshLabels() { render(); },
};

/* ---------------------------------------------------------------- audio events */
audio.addEventListener("play", () => { state.playing = true; render(); emit("change"); });
audio.addEventListener("playing", () => { state.loading = false; state.error = null; render(); });
audio.addEventListener("pause", () => { state.playing = false; render(); emit("change"); persist(); });
audio.addEventListener("waiting", () => { state.loading = true; render(); });
audio.addEventListener("canplay", () => { state.loading = false; render(); });
audio.addEventListener("loadedmetadata", () => { render(); emit("time"); });
audio.addEventListener("ended", () => {
  state.playing = false;
  if (state.index < state.queue.length - 1) player.next(); else { render(); emit("change"); }
});
audio.addEventListener("error", () => {
  if (!state.track) return;
  state.error = t("player.error");
  state.loading = false;
  state.playing = false;
  render();
  emit("change");
});
let lastPersist = 0;
audio.addEventListener("timeupdate", () => {
  renderTime();
  emit("time");
  if (Date.now() - lastPersist > 4000) { lastPersist = Date.now(); persist(); }
});


/* A preview is a clip cut from the published track. So that it does not stop abruptly, the
   player turns its own volume down over the last seconds; the file itself is untouched. */
let userVolume = 1;
let fadeRaf = 0;
const FADE = 2.5;
function endFade(restore) {
  cancelAnimationFrame(fadeRaf);
  fadeRaf = 0;
  if (restore) audio.volume = userVolume;
}
function fadeStep() {
  const left = (audio.duration || 0) - audio.currentTime;
  audio.volume = userVolume * Math.max(0, Math.min(1, left / FADE));
  fadeRaf = audio.paused ? 0 : requestAnimationFrame(fadeStep);
}
audio.addEventListener("timeupdate", () => {
  if (!state.track?.preview || fadeRaf || audio.paused) return;
  if (isFinite(audio.duration) && audio.duration - audio.currentTime <= FADE) fadeRaf = requestAnimationFrame(fadeStep);
});
audio.addEventListener("seeked", () => { if (audio.duration - audio.currentTime > FADE) endFade(true); });
audio.addEventListener("ended", () => endFade(true));

/* ---------------------------------------------------------------- user interface */
function show() {
  if (!ui) return;
  ui.root.hidden = false;
  document.documentElement.classList.add("has-player");
}
function hide() {
  if (!ui) return;
  ui.root.hidden = true;
  document.documentElement.classList.remove("has-player");
}
function render() {
  if (!ui || !state.track) return;
  const tr = state.track;
  ui.root.classList.toggle("is-playing", state.playing);
  ui.toggle.setAttribute("aria-label", state.playing ? t("rec.pause") : t("rec.play"));
  ui.toggle.setAttribute("aria-pressed", String(state.playing));
  ui.title.textContent = tr.title || "";
  if (tr.workUrl) ui.title.href = tr.workUrl; else ui.title.removeAttribute("href");
  ui.sub.textContent = tr.label || "";
  ui.prev.hidden = ui.next.hidden = state.queue.length < 2;
  ui.next.disabled = state.index >= state.queue.length - 1;
  ui.status.textContent = state.error || (state.loading && state.playing ? t("player.loading") : "");
  renderTime();
}
function renderTime() {
  if (!ui || !state.track) return;
  const dur = audio.duration || state.track.duration || 0;
  const cur = audio.currentTime || 0;
  setCounter(ui.time, fmt(cur));
  ui.total.textContent = fmt(dur);
  if (!ui.dragging) {
    const v = dur ? Math.round((cur / dur) * 1000) : 0;
    ui.seek.value = v;
    ui.seek.style.setProperty("--pct", v / 10 + "%");
  }
  ui.seek.setAttribute("aria-valuetext", `${fmt(cur)} / ${fmt(dur)}`);
}

export function initPlayerUI(root, opts = {}) {
  if (!root) return;
  t = opts.t || t;
  const q = (k) => root.querySelector(`[data-pl="${k}"]`);
  ui = { root, toggle: q("toggle"), prev: q("prev"), next: q("next"), title: q("title"), sub: q("sub"), time: q("time"), total: q("total"), seek: q("seek"), volume: q("volume"), close: q("close"), status: q("status"), dragging: false };
  ui.toggle.addEventListener("click", () => player.toggle());
  ui.prev.addEventListener("click", () => player.prev());
  ui.next.addEventListener("click", () => player.next());
  ui.close.addEventListener("click", () => player.stop());
  ui.seek.addEventListener("input", () => {
    ui.dragging = true;
    ui.seek.style.setProperty("--pct", ui.seek.value / 10 + "%");
    const dur = audio.duration || (state.track && state.track.duration) || 0;
    setCounter(ui.time, fmt((ui.seek.value / 1000) * dur));
  });
  ui.seek.addEventListener("change", () => {
    const dur = audio.duration || (state.track && state.track.duration) || 0;
    player.seek((ui.seek.value / 1000) * dur);
    ui.dragging = false;
  });
  ui.volume.addEventListener("input", () => {
    player.setVolume(ui.volume.value / 100);
    ui.volume.style.setProperty("--pct", ui.volume.value + "%");
  });
  restore();
}

/* ---------------------------------------------------------------- media keys, lock screen */
function mediaSession() {
  if (!("mediaSession" in navigator) || !state.track) return;
  try {
    navigator.mediaSession.metadata = new MediaMetadata({ title: state.track.title, artist: "Yufei Huang", album: state.track.label || "" });
    const ms = navigator.mediaSession;
    ms.setActionHandler("play", () => player.play());
    ms.setActionHandler("pause", () => player.pause());
    ms.setActionHandler("seekto", (d) => player.seek(d.seekTime));
    ms.setActionHandler("seekbackward", (d) => player.seek(audio.currentTime - (d.seekOffset || 10)));
    ms.setActionHandler("seekforward", (d) => player.seek(audio.currentTime + (d.seekOffset || 10)));
    ms.setActionHandler("previoustrack", state.queue.length > 1 ? () => player.prev() : null);
    ms.setActionHandler("nexttrack", state.queue.length > 1 ? () => player.next() : null);
    ms.setActionHandler("stop", () => player.stop());
  } catch { /* older browsers */ }
}

/* ---------------------------------------------------------------- survive a full page load
   (e.g. opening a link in the same tab without the router). Never resumes by itself. */
function persist() {
  if (!state.track) return;
  try { sessionStorage.setItem("yh-player", JSON.stringify({ track: state.track, queue: state.queue, time: audio.currentTime || 0 })); } catch { /* ignore */ }
}
function restore() {
  let saved = null;
  try { saved = JSON.parse(sessionStorage.getItem("yh-player") || "null"); } catch { /* ignore */ }
  if (!saved || !saved.track) return;
  player.load(saved.track, { queue: saved.queue, play: false, at: saved.time || 0 });
}
window.addEventListener("pagehide", persist);
document.addEventListener("visibilitychange", () => { if (document.hidden) persist(); });
