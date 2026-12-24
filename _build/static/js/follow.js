/* Listen and follow: while the excerpt plays, the bar being heard is marked in the preview
 * pages, and the pages move on by themselves. JavaScript only decides which bar it is and
 * writes that to the element; the CSS (10-pages.css) places the sheet and the mark.
 *
 * The site player reports its position about four times a second, so while the excerpt plays
 * and the pages are on screen a frame loop reads it more finely. Nothing is written unless
 * the bar changes.
 */
export function mount(el, { player }) {
  const conf = JSON.parse(el.dataset.follow);
  const win = el.querySelector(".follow-window");
  const mark = el.querySelector(".follow-bar");
  const status = el.querySelector("[data-follow-status]");
  const pages = [...el.querySelectorAll(".follow-page")];
  const bars = conf.systems.flatMap((s) => s.bars.map((b) => ({ ...b, page: s.page, y: s.y })));
  let current = null, raf = 0, visible = false;

  /* seconds into the excerpt, or null when something else (or nothing) is loaded */
  function position() {
    const { track, time } = player.state;
    if (!track) return null;
    if (track.id === conf.track) return time;
    return track.id in conf.also ? time - conf.also[track.id] : null;
  }

  function show(state, bar) {
    const key = bar ? bar.n : state;
    if (key === current) return;
    current = key;
    mark.hidden = !bar;
    status.textContent = bar ? conf.bar.replace("{n}", bar.n) : conf[state];
    if (state === "after") return;                     // leave the last system in view
    const at = bar || bars[0];                         // before it starts: the first bar, unmarked
    pages.forEach((p, i) => { p.hidden = i !== at.page; });
    win.style.setProperty("--y", at.y);
    win.style.setProperty("--x", at.x);
    win.style.setProperty("--w", at.w);
  }
  function update() {
    const t = position();
    if (t === null || t < bars[0].t) show("ready");
    else if (t >= conf.end) show("after");
    else show("bar", bars.findLast((b) => b.t <= t));
  }
  function frame() { raf = 0; update(); wake(); }
  function wake() {
    if (!raf && visible && player.state.playing && position() !== null) raf = requestAnimationFrame(frame);
  }
  const onChange = () => { update(); wake(); };
  const off = [player.on("change", onChange), player.on("time", onChange)];
  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; wake(); });
  io.observe(win);
  update();
  return { destroy() { off.forEach((f) => f()); io.disconnect(); cancelAnimationFrame(raf); } };
}
