/* A list narrowed by tags: the guitar arrangements, and the pieces on For performers (which
 * keeps its own order: data-keep-order). Guitar arrangements by tag (owner, Dec 2026). With no tag chosen the list is alphabetical;
 * each chosen tag narrows it (an arrangement shows only if it has every chosen tag). Tags that
 * would leave nothing are dimmed. The list itself is in the page, so it reads the same without
 * JavaScript; this only adds the tag row. */
export function mount(el) {
  const bar = el.querySelector(".gtags");
  const list = el.querySelector("[data-guitar-list]");
  if (!bar || !list) return { destroy() {} };
  const rows = [...list.children];
  const buttons = [...bar.querySelectorAll(".gtag")];
  const count = bar.querySelector(".gtags-count");
  const clear = bar.querySelector(".gtags-clear");
  const lang = document.documentElement.lang || "en";
  const chosen = new Set();
  const tagsOf = new Map(rows.map((r) => [r, new Set((r.dataset.tags || "").split(" ").filter(Boolean))]));
  const rm = matchMedia("(prefers-reduced-motion: reduce)");

  // alphabetical in the reader's language (pinyin for Chinese, gojūon for Japanese)
  const coll = new Intl.Collator(lang, { sensitivity: "base", numeric: true });
  const key = (r) => r.dataset.sort || r.textContent;   // the title as this page shows it
  if (!("keepOrder" in el.dataset)) rows.sort((a, b) => coll.compare(key(a), key(b))).forEach((r) => list.append(r));

  function update() {
    let shown = 0;
    for (const r of rows) {
      const tags = tagsOf.get(r);
      const on = [...chosen].every((t) => tags.has(t));
      if (on && r.hidden && !rm.matches) { r.classList.remove("gt-in"); void r.offsetWidth; r.classList.add("gt-in"); }
      r.hidden = !on;
      if (on) shown++;
    }
    for (const b of buttons) {
      const t = b.dataset.tag, sel = chosen.has(t);
      const n = rows.filter((r) => !r.hidden && tagsOf.get(r).has(t)).length;
      b.setAttribute("aria-pressed", String(sel));
      b.querySelector(".gtag-n").textContent = n;
      b.classList.toggle("is-empty", !sel && n === 0);
      b.disabled = !sel && n === 0;
    }
    count.textContent = chosen.size ? el.dataset.shown.replace("{n}", shown) : el.dataset.all;
    clear.hidden = chosen.size === 0;
  }
  const onClick = (e) => {
    const b = e.target.closest(".gtag");
    if (b) { const t = b.dataset.tag; chosen.has(t) ? chosen.delete(t) : chosen.add(t); update(); return; }
    if (e.target.closest(".gtags-clear")) { chosen.clear(); update(); buttons[0]?.focus(); }
  };
  bar.addEventListener("click", onClick);
  bar.hidden = false;
  update();
  return { destroy() { bar.removeEventListener("click", onClick); } };
}
