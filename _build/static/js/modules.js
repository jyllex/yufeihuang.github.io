/* Loader for composition-specific interactive modules (one folder per piece in /modules/).
 *
 * A module is an ES module exporting  mount(element, context) -> { destroy() }.
 * The context gives it: the page language, its data file (already fetched), the shared
 * player, the reduced-motion preference and an announce() helper. A module never starts
 * sound by itself and must not stop a recording that is already playing.
 */
export async function mount(el, ctx) {
  const src = new URL(el.dataset.src, location.href).href;
  const css = el.dataset.css ? new URL(el.dataset.css, location.href).href : null;
  if (css && !document.querySelector(`link[data-module-css="${el.dataset.module}"]`)) {
    const l = document.createElement("link");
    l.rel = "stylesheet";
    l.href = css;
    l.dataset.moduleCss = el.dataset.module;
    document.head.append(l);
  }
  let data = null;
  if (el.dataset.data) {
    try { data = await (await fetch(new URL(el.dataset.data, location.href))).json(); } catch { data = null; }
  }
  const mod = await import(src);
  el.querySelector(".module-fallback")?.remove();
  return mod.mount(el, { ...ctx, data, lang: el.dataset.lang, workId: el.dataset.workId });
}
