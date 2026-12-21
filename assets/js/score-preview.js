/* Score preview: a few watermarked pages of an original score (the full PDF is not online).
 * Clicking a page opens it large; the pages turn like paper on a spine (or simply change,
 * for reduced motion). Keyboard: ← → to turn, Esc to close. Swipe on touch screens.
 * Without JavaScript each page is a plain link to its image.
 */
export function mount(el, { t }) {
  const links = [...el.querySelectorAll(".sp-page")];
  const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  let dlg = null, i = 0, busy = false, x0 = null;

  function build() {
    dlg = document.createElement("dialog");
    dlg.className = "sp-dialog";
    dlg.setAttribute("aria-label", el.dataset.title);
    dlg.innerHTML = `
      <div class="sp-book">
        <figure class="sp-leaf"><img alt=""></figure>
      </div>
      <div class="sp-bar">
        <button type="button" class="sp-btn" data-k="prev" aria-label="${t("score.prev")}">‹</button>
        <span class="sp-count" aria-live="polite"></span>
        <button type="button" class="sp-btn" data-k="next" aria-label="${t("score.next")}">›</button>
        <button type="button" class="sp-btn sp-close" data-k="close">${t("score.close")}</button>
      </div>`;
    document.body.append(dlg);
    dlg.querySelector('[data-k="prev"]').addEventListener("click", () => go(-1));
    dlg.querySelector('[data-k="next"]').addEventListener("click", () => go(1));
    dlg.querySelector('[data-k="close"]').addEventListener("click", () => dlg.close());
    dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });
    dlg.addEventListener("keydown", (e) => {
      if (e.key === "ArrowRight" || e.key === "PageDown") { e.preventDefault(); go(1); }
      if (e.key === "ArrowLeft" || e.key === "PageUp") { e.preventDefault(); go(-1); }
    });
    const book = dlg.querySelector(".sp-book");
    book.addEventListener("pointerdown", (e) => { x0 = e.clientX; });
    book.addEventListener("pointerup", (e) => {
      if (x0 === null) return;
      const dx = e.clientX - x0; x0 = null;
      if (Math.abs(dx) > 40) go(dx < 0 ? 1 : -1);
    });
  }

  function show(n) {
    i = n;
    const a = links[i];
    const img = dlg.querySelector(".sp-leaf img");
    img.src = a.dataset.full;
    img.alt = a.querySelector("img")?.alt || "";
    dlg.querySelector(".sp-count").textContent = `${a.querySelector(".sp-no").textContent} · ${i + 1} / ${links.length}`;
    dlg.querySelector('[data-k="prev"]').disabled = i === 0;
    dlg.querySelector('[data-k="next"]').disabled = i === links.length - 1;
  }

  // a page turn: the old leaf swings away on its spine, the new one lies down from the other side
  function go(d) {
    const n = i + d;
    if (busy || n < 0 || n >= links.length) return;
    if (still()) { show(n); return; }
    busy = true;
    const leaf = dlg.querySelector(".sp-leaf");
    leaf.dataset.turn = d > 0 ? "out-next" : "out-prev";
    leaf.addEventListener("animationend", function done() {
      leaf.removeEventListener("animationend", done);
      show(n);
      leaf.dataset.turn = d > 0 ? "in-next" : "in-prev";
      leaf.addEventListener("animationend", () => { leaf.dataset.turn = ""; busy = false; }, { once: true });
    });
  }

  const onClick = (e) => {
    const a = e.target.closest(".sp-page");
    if (!a || e.metaKey || e.ctrlKey) return;
    e.preventDefault();
    if (!dlg) build();
    show(Number(a.dataset.i));
    dlg.showModal();
  };
  el.addEventListener("click", onClick);
  return { destroy() { el.removeEventListener("click", onClick); dlg?.remove(); } };
}
