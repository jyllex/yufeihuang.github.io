/* In-place navigation between the site's own pages.
 *
 * Every page is complete static HTML. When a visitor follows a link to another page of
 * the site, the new page is fetched and its #page element replaces the current one; the
 * audio player lives outside #page and is never touched, so playback continues.
 * Anything unusual (another site, a file, a modified click, an error) falls back to an
 * ordinary page load. Back and forward work as usual.
 */
const FILE_RE = /\.(pdf|ics|png|jpe?g|webp|svg|mp3|m4a|wav|zip|xml|txt|json)$/i;
let busy = null;

export function initRouter({ before, after }) {
  try { history.replaceState({ ...(history.state || {}), yh: true, scroll: scrollY }, ""); } catch { return; } // sandboxed: no router

  document.addEventListener("click", (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = e.target.closest("a[href]");
    if (!a || (a.target && a.target !== "_self") || a.hasAttribute("download") || a.dataset.router === "off") return;
    const url = new URL(a.href, location.href);
    if (url.origin !== location.origin || FILE_RE.test(url.pathname)) return;
    if (url.pathname === location.pathname && url.search === location.search) return; // same page: let anchors work
    e.preventDefault();
    go(url.href, { push: true });
  });

  window.addEventListener("popstate", (e) => {
    if (!e.state || !e.state.yh) return;
    go(location.href, { push: false, scroll: e.state.scroll || 0 });
  });

  let scrollTimer;
  window.addEventListener("scroll", () => {
    clearTimeout(scrollTimer);
    scrollTimer = setTimeout(() => {
      try { history.replaceState({ ...(history.state || {}), yh: true, scroll: scrollY }, ""); } catch { /* ignore */ }
    }, 150);
  }, { passive: true });

  async function go(href, { push, scroll = 0 }) {
    const ticket = {};
    busy = ticket;
    document.documentElement.classList.add("is-loading");
    let doc;
    try {
      const res = await fetch(href, { credentials: "same-origin" });
      if (!res.ok || !(res.headers.get("content-type") || "text/html").includes("html")) throw new Error(res.status);
      doc = new DOMParser().parseFromString(await res.text(), "text/html");
    } catch {
      location.href = href;
      return;
    }
    if (busy !== ticket) return;
    const next = doc.getElementById("page");
    if (!next) { location.href = href; return; }
    const swap = () => {
      before();
      if (push) {
        try { history.pushState({ yh: true, scroll: 0 }, "", href); } catch { location.href = href; return; }
      }
      document.title = doc.title;
      document.documentElement.lang = doc.documentElement.lang;
      for (const sel of ['meta[name="description"]', 'link[rel="canonical"]']) {
        const a = document.head.querySelector(sel), b = doc.head.querySelector(sel);
        if (a && b) a.replaceWith(b.cloneNode(true));
      }
      document.head.querySelectorAll('link[rel="alternate"][hreflang]').forEach((l) => l.remove());
      doc.head.querySelectorAll('link[rel="alternate"][hreflang]').forEach((l) => document.head.append(l.cloneNode(true)));
      document.body.className = doc.body.className;
      const current = document.getElementById("page");
      current.replaceWith(document.adoptNode(next));
      document.documentElement.classList.remove("is-loading");
      const hash = new URL(href).hash;
      const target = hash && document.getElementById(decodeURIComponent(hash.slice(1)));
      if (target) target.scrollIntoView();
      else window.scrollTo(0, push ? 0 : scroll);
      const main = document.getElementById("main");
      if (main && !target) main.focus({ preventScroll: true });
      const ann = document.getElementById("announcer");
      if (ann) { ann.textContent = ""; setTimeout(() => { ann.textContent = doc.title; }, 50); }
    };
    // The new page feeds in like paper through a platen, line by line (see 09-mech.css).
    // Without View Transitions, or for visitors who ask for reduced motion, it simply appears.
    if (document.startViewTransition && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const vt = document.startViewTransition(swap);
      try { await vt.updateCallbackDone; } catch { /* the swap itself already ran */ }
    } else swap();
    after(next);
  }
}
