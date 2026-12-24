/* The sound of Visceral Mechanics coming apart (owner, Dec 2026): attacks cut from the
 * premiere recording, played when the plate is struck and when its shards land. Everything
 * is at its recorded level or quieter; nothing is synthesised.
 *
 * It answers a strike only, never plays by itself, and stays silent while the site player is
 * playing (two recordings never sound at once). The button beside the instruction turns it off.
 */
const KEY = "yh-piece-sound";
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function makeSound(el, player) {
  const conf = JSON.parse(el.dataset.sounds);
  const button = el.querySelector(".piece-sound");
  const AC = window.AudioContext || window.webkitAudioContext;
  const Off = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  let on = true, ctx = null, buffer = null, loading = null, last = 0, landed = 0, dead = false;
  try { on = localStorage.getItem(KEY) !== "off"; } catch { /* private mode */ }

  // decoded ahead of the first strike, so the strike itself is immediate
  function load() {
    if (loading || !on || !AC || !Off) return;
    loading = fetch(new URL(conf.src, location.href), { priority: "low" })
      .then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
      .then((data) => new Promise((ok, no) => new Off(2, 1, 48000).decodeAudioData(data, ok, no)))
      .then((b) => { buffer = b; })
      .catch(() => { loading = null; });               // no sound is fine: the plate still breaks
  }
  function label() { if (button) button.textContent = on ? button.dataset.on : button.dataset.off; }
  const silent = () => dead || !on || !buffer || player?.state.playing;

  function play(slot, x, gain, delay = 0) {
    const src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = buffer;
    g.gain.value = gain;
    src.connect(g);
    if (ctx.createStereoPanner) {
      const pan = ctx.createStereoPanner();
      pan.pan.value = clamp(x * 2 - 1, -1, 1) * .6;    // left of the plate sounds left
      g.connect(pan).connect(ctx.destination);
    } else g.connect(ctx.destination);
    src.start(ctx.currentTime + delay, slot * conf.slot, conf.slot);
  }
  const pick = (list) => list[Math.floor(Math.random() * list.length)];
  const onClick = () => {
    on = !on;
    try { on ? localStorage.removeItem(KEY) : localStorage.setItem(KEY, "off"); } catch { /* ignore */ }
    label();
    if (on) load(); else ctx?.suspend();
  };
  button?.addEventListener("click", onClick);
  label();

  return {
    load,
    // touch screens only allow sound from the end of a tap, so the page calls this there too
    unlock() { if (ctx && on && ctx.state === "suspended") ctx.resume(); },
    strike(x) {
      if (silent()) return;
      ctx ??= new AC();
      this.unlock();
      landed = 0;
      play(pick(conf.big), x, 1);
    },
    // the heaviest few landings answer with a pizzicato; the rest are silent
    land(x, speed) {
      const now = performance.now();
      if (silent() || !ctx || landed >= 7 || now - last < 90 || speed < 650) return;
      last = now;
      landed++;
      play(pick(conf.small), x, clamp(speed / 1500, .35, .9));
    },
    destroy() { dead = true; button?.removeEventListener("click", onClick); ctx?.close(); },
  };
}
