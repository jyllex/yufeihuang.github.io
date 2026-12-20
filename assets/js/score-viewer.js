/* Score viewer. The engraved PDF is shown exactly as published (PDF.js renders the pages);
 * nothing is re-set or approximated. PDF.js is loaded only when a visitor opens a score.
 *
 * Features: page navigation, zoom, fit width / fit page, one page or two, full screen,
 * pinch and trackpad zoom, keyboard (← → PageUp PageDown + − F), links to a page
 * (#score-p5), download when allowed, and page turns that follow a recording when that
 * recording carries a synchronisation map for this score (per recording, edited by hand).
 */
let pdfjsPromise = null;
function loadPdfjs(base) {
  if (!pdfjsPromise) {
    pdfjsPromise = import(new URL("assets/vendor/pdfjs/pdf.min.mjs", base).href).then((m) => {
      m.GlobalWorkerOptions.workerSrc = new URL("assets/vendor/pdfjs/pdf.worker.min.mjs", base).href;
      return m;
    });
  }
  return pdfjsPromise;
}

export function mount(el, { player, t, base, reduceMotion }) {
  const src = new URL(el.dataset.src, location.href).href;
  const scoreId = el.dataset.scoreId;
  const canDownload = el.dataset.download === "1";
  let doc = null, page = 1, pages = Number(el.dataset.pages) || 0, zoom = "width", scale = 1;
  let spread = false, follow = true, tasks = [], shell, stage, wrap, bar = {}, unsub = [], destroyed = false;

  const hashPage = () => { const m = location.hash.match(/^#score-p(\d+)$/); return m ? +m[1] : null; };

  async function open() {
    if (shell) return;
    el.classList.add("is-open");
    shell = document.createElement("div");
    shell.className = "sv-shell";
    shell.innerHTML = `
      <div class="sv-bar" role="toolbar" aria-label="${t("work.score") === "work.score" ? "Score" : t("work.score")}">
        <button type="button" data-k="prev" aria-label="${t("score.prev")}">‹</button>
        <span class="sv-page"><input type="text" inputmode="numeric" aria-label="${t("score.page")}" value="1"> <span>${t("score.of")} <span data-k="count">${pages || "…"}</span></span></span>
        <button type="button" data-k="next" aria-label="${t("score.next")}">›</button>
        <span class="sv-sep"></span>
        <button type="button" data-k="out" aria-label="${t("score.zoomOut")}">−</button>
        <span class="sv-zoom" data-k="zoom">100%</span>
        <button type="button" data-k="in" aria-label="${t("score.zoomIn")}">+</button>
        <button type="button" data-k="width" aria-pressed="true">${t("score.fitWidth")}</button>
        <button type="button" data-k="fit" aria-pressed="false" class="sv-hide-sm">${t("score.fitPage")}</button>
        <button type="button" data-k="spread" aria-pressed="false" class="sv-hide-sm">${t("score.spread")}</button>
        <label class="sv-follow" hidden><input type="checkbox" data-k="follow" checked> ${t("score.follow")}</label>
        <span class="sv-grow"></span>
        <button type="button" data-k="full">${t("score.fullscreen")}</button>
        ${canDownload ? `<a href="${src}" download>${t("score.download")}</a>` : ""}
      </div>
      <div class="sv-stage" tabindex="0" aria-label="${t("work.score") === "work.score" ? "Score" : t("work.score")}"><div class="sv-pages"></div></div>`;
    el.append(shell);
    stage = shell.querySelector(".sv-stage");
    wrap = shell.querySelector(".sv-pages");
    shell.querySelectorAll("[data-k]").forEach((b) => { bar[b.dataset.k] = b; });
    bar.input = shell.querySelector(".sv-page input");
    bind();
    wrap.innerHTML = `<p class="sv-status">${t("score.loading")}</p>`;
    try {
      const pdfjs = await loadPdfjs(base);
      doc = await pdfjs.getDocument({ url: src, isEvalSupported: false }).promise;
      if (destroyed) return;
      pages = doc.numPages;
      bar.count.textContent = pages;
      page = Math.min(Math.max(1, hashPage() || page), pages);
      await render();
    } catch (err) {
      console.error(err);
      wrap.innerHTML = `<p class="sv-status">${t("score.error")}<a href="${src}">${t("score.openFile")}</a></p>`;
    }
  }
  el._open = open;

  function visiblePages() {
    if (!spread || page === 1) return [page];
    const left = page % 2 === 0 ? page : page - 1;
    return [left, left + 1].filter((n) => n >= 1 && n <= pages);
  }

  async function render() {
    if (!doc) return;
    tasks.forEach((tk) => { try { tk.cancel(); } catch { /* done */ } });
    tasks = [];
    const nums = visiblePages();
    const pdfPages = await Promise.all(nums.map((n) => doc.getPage(n)));
    const vps = pdfPages.map((p) => p.getViewport({ scale: 1 }));
    const gap = 14, padding = 36;
    const availW = stage.clientWidth - padding;
    const availH = stage.clientHeight - padding;
    const totalW = vps.reduce((s, v) => s + v.width, 0) + gap * (vps.length - 1);
    const maxH = Math.max(...vps.map((v) => v.height));
    if (zoom === "width") scale = Math.max(.2, availW / totalW);
    else if (zoom === "fit") scale = Math.max(.2, Math.min(availW / totalW, availH / maxH));
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    wrap.style.transform = "";
    wrap.replaceChildren();
    pdfPages.forEach((p, i) => {
      const vp = p.getViewport({ scale });
      const sheet = document.createElement("div");
      sheet.className = "sv-sheet";
      sheet.dataset.page = nums[i];
      const c = document.createElement("canvas");
      c.width = Math.floor(vp.width * dpr);
      c.height = Math.floor(vp.height * dpr);
      c.style.width = Math.floor(vp.width) + "px";
      c.style.height = Math.floor(vp.height) + "px";
      c.setAttribute("role", "img");
      c.setAttribute("aria-label", `${t("score.page")} ${nums[i]}`);
      sheet.append(c);
      wrap.append(sheet);
      const task = p.render({ canvasContext: c.getContext("2d"), viewport: p.getViewport({ scale: scale * dpr }) });
      tasks.push(task);
      task.promise.catch(() => {});
    });
    bar.input.value = page;
    bar.prev.disabled = page <= 1;
    bar.next.disabled = nums[nums.length - 1] >= pages;
    bar.zoom.textContent = Math.round(scale * 100 / (96 / 72)) + "%";
    bar.width.setAttribute("aria-pressed", String(zoom === "width"));
    bar.fit.setAttribute("aria-pressed", String(zoom === "fit"));
    bar.spread.setAttribute("aria-pressed", String(spread));
    bar.spread.textContent = spread ? t("score.single") : t("score.spread");
    if (location.hash.startsWith("#score")) {
      try { history.replaceState(history.state, "", `#score-p${page}`); } catch { /* sandboxed */ }
    }
  }

  function go(n) {
    const step = spread && page > 1 ? 2 : 1;
    const target = n === "next" ? page + (spread && page === 1 ? 1 : step) : n === "prev" ? page - step : n;
    const clamped = Math.min(Math.max(1, target), pages);
    if (clamped === page) return;
    page = clamped;
    render();
    stage.scrollTo({ top: 0, left: 0, behavior: reduceMotion.matches ? "auto" : "smooth" });
  }
  function setZoom(z) {
    if (typeof z === "number") { zoom = "custom"; scale = Math.min(6, Math.max(.25, z)); } else zoom = z;
    render();
  }

  function bind() {
    bar.prev.addEventListener("click", () => go("prev"));
    bar.next.addEventListener("click", () => go("next"));
    bar.in.addEventListener("click", () => setZoom(scale * 1.25));
    bar.out.addEventListener("click", () => setZoom(scale / 1.25));
    bar.width.addEventListener("click", () => setZoom("width"));
    bar.fit.addEventListener("click", () => setZoom("fit"));
    bar.spread.addEventListener("click", () => { spread = !spread; render(); });
    bar.input.addEventListener("change", () => go(parseInt(bar.input.value, 10) || page));
    bar.follow.addEventListener("change", () => { follow = bar.follow.checked; });
    bar.full.addEventListener("click", () => {
      if (document.fullscreenElement) document.exitFullscreen();
      else if (shell.requestFullscreen) shell.requestFullscreen().catch(() => {});
      else if (shell.webkitRequestFullscreen) shell.webkitRequestFullscreen();
    });
    shell.addEventListener("fullscreenchange", () => setTimeout(render, 60));
    stage.addEventListener("keydown", (e) => {
      const k = e.key;
      if (k === "ArrowRight" || k === "PageDown") { e.preventDefault(); go("next"); }
      else if (k === "ArrowLeft" || k === "PageUp") { e.preventDefault(); go("prev"); }
      else if (k === "+" || k === "=") { e.preventDefault(); setZoom(scale * 1.25); }
      else if (k === "-") { e.preventDefault(); setZoom(scale / 1.25); }
      else if (k === "Home") { e.preventDefault(); go(1); }
      else if (k === "End") { e.preventDefault(); go(pages); }
      else if (k === "f" || k === "F") { e.preventDefault(); bar.full.click(); }
    });
    // pinch with two fingers, trackpad pinch (ctrl+wheel), Safari gesture events
    const pts = new Map();
    let startDist = 0, startScale = 1, live = 1;
    stage.addEventListener("pointerdown", (e) => { pts.set(e.pointerId, e); if (pts.size === 2) { startDist = dist(); startScale = scale; } });
    stage.addEventListener("pointermove", (e) => {
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, e);
      if (pts.size === 2 && startDist) { live = dist() / startDist; wrap.style.transform = `scale(${live})`; }
    });
    const end = (e) => {
      pts.delete(e.pointerId);
      if (startDist && pts.size < 2) { startDist = 0; setZoom(startScale * live); live = 1; }
    };
    stage.addEventListener("pointerup", end);
    stage.addEventListener("pointercancel", end);
    function dist() { const [a, b] = [...pts.values()]; return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) || 1; }
    let wheelTimer;
    stage.addEventListener("wheel", (e) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      live = Math.min(4, Math.max(.25, live * Math.exp(-e.deltaY / 200)));
      wrap.style.transform = `scale(${live})`;
      clearTimeout(wheelTimer);
      wheelTimer = setTimeout(() => { setZoom(scale * live); live = 1; }, 160);
    }, { passive: false });
    stage.addEventListener("gesturestart", (e) => { e.preventDefault(); startScale = scale; });
    stage.addEventListener("gesturechange", (e) => { e.preventDefault(); live = e.scale; wrap.style.transform = `scale(${live})`; });
    stage.addEventListener("gestureend", (e) => { e.preventDefault(); setZoom(startScale * live); live = 1; });
    let rt;
    const ro = new ResizeObserver(() => { clearTimeout(rt); rt = setTimeout(() => { if (zoom !== "custom") render(); }, 150); });
    ro.observe(stage);
    unsub.push(() => ro.disconnect());
    // follow a recording that carries a synchronisation map for this score
    const syncTo = () => {
      const tr = player.state.track;
      const sync = tr && tr.sync && tr.sync.score === scoreId ? tr.sync : null;
      shell.querySelector(".sv-follow").hidden = !sync;
      if (!sync || !follow || !doc) return;
      const now = player.currentTime;
      let pt = null;
      for (const p of sync.points) if (p.t <= now) pt = p;
      if (pt && pt.page && !visiblePages().includes(pt.page)) { page = pt.page; render(); }
    };
    unsub.push(player.on("time", syncTo), player.on("change", syncTo));
  }

  el.querySelectorAll('[data-sv="open"]').forEach((b) => b.addEventListener("click", open));
  if (hashPage()) open();
  return {
    destroy() {
      destroyed = true;
      unsub.forEach((f) => f());
      tasks.forEach((tk) => { try { tk.cancel(); } catch { /* done */ } });
    },
  };
}
