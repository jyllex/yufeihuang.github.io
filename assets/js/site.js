/* yufeihuang.art — entry point.
 *
 * The site is plain static HTML. This script adds, without changing what the HTML says:
 *  - in-place page changes (router.js), so a recording keeps playing while you read on;
 *  - the shared audio player (player.js);
 *  - mechanical motion (mech.js): typewriter name, split-flap dates, counters, a dial;
 *  - small conveniences: appearance, language memory, menus, copy, lightbox, videos;
 *  - the catalogue filters, concert views, score viewer and composition modules, each
 *    loaded only on the pages that use them.
 */
import { player, initPlayerUI, trackFromElement } from "./player.js?v=f49753d8d4";
import { initRouter } from "./router.js?v=f49753d8d4";
import { mountMech, initDeck } from "./mech.js?v=f49753d8d4";

const BASE = new URL("../../", import.meta.url);      // the site root, wherever it is served
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
let active = [];                                      // mounted components on the current page

export function siteData() {
  try { return JSON.parse(document.getElementById("yh-data").textContent); } catch { return { lang: "en", strings: {} }; }
}
export function t(key, vars = {}) {
  const s = (siteData().strings || {})[key] || key;
  return s.replace(/\{(\w+)\}/g, (_, k) => (k in vars ? vars[k] : `{${k}}`));
}
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { /* private mode */ } },
};

/* ---------------------------------------------------------------- appearance */
function applyTheme(mode) {
  const root = document.documentElement;
  if (mode === "light" || mode === "dark") root.setAttribute("data-theme", mode);
  else root.removeAttribute("data-theme");
  document.querySelectorAll("[data-theme-toggle]").forEach((b) => {
    let labels = {};
    try { labels = JSON.parse(b.dataset.labels); } catch { /* keep defaults */ }
    const name = labels[mode || "auto"] || mode || "auto";
    b.querySelector(".theme-label").textContent = name;
    b.setAttribute("aria-label", `${labels.label || "Appearance"}: ${name}`);
  });
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-theme-toggle]");
  if (!b) return;
  const order = ["auto", "light", "dark"];
  const next = order[(order.indexOf(store.get("yh-theme") || "auto") + 1) % 3];
  store.set("yh-theme", next === "auto" ? null : next);
  applyTheme(next);
});

/* ---------------------------------------------------------------- language memory */
document.addEventListener("click", (e) => {
  const a = e.target.closest("[data-lang-switch]");
  if (a) store.set("yh-lang", a.dataset.langSwitch);
});
function honourLanguage() {
  const want = store.get("yh-lang");
  const here = siteData().lang;
  let checked = false;
  try { checked = sessionStorage.getItem("yh-lang-checked"); sessionStorage.setItem("yh-lang-checked", "1"); } catch { /* ignore */ }
  if (!want || want === here || checked) return;
  const fromSite = document.referrer && new URL(document.referrer).origin === location.origin;
  if (fromSite) return;
  const link = document.querySelector(`[data-lang-switch="${want}"]`);
  if (link) location.replace(link.href + location.hash);
}

/* ---------------------------------------------------------------- menus */
function closeMenus(except) {
  document.querySelectorAll("details.menu[open]").forEach((d) => { if (d !== except) d.open = false; });
}
document.addEventListener("click", (e) => {
  const toggle = e.target.closest(".menu-toggle");
  if (toggle) {
    const menu = document.getElementById(toggle.getAttribute("aria-controls"));
    const open = toggle.getAttribute("aria-expanded") !== "true";
    toggle.setAttribute("aria-expanded", String(open));
    menu.classList.toggle("is-open", open);
    return;
  }
  const inMenu = e.target.closest("details.menu");
  closeMenus(inMenu);
  if (e.target.closest(".menu-list a")) inMenu && (inMenu.open = false);
});
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  const open = document.querySelector("details.menu[open]");
  if (open) { open.open = false; open.querySelector("summary").focus(); }
  const t = document.querySelector('.menu-toggle[aria-expanded="true"]');
  if (t) { t.click(); t.focus(); }
});

/* ---------------------------------------------------------------- copy, share, print, lightbox, video */
async function copyText(text, button) {
  let ok = false;
  try { await navigator.clipboard.writeText(text); ok = true; } catch {
    const ta = Object.assign(document.createElement("textarea"), { value: text });
    ta.style.position = "fixed"; ta.style.opacity = "0";
    document.body.append(ta); ta.select();
    try { ok = document.execCommand("copy"); } catch { ok = false; }
    ta.remove();
  }
  if (ok && button) {
    const before = button.textContent;
    button.textContent = button.dataset.done || t("event.copied");
    setTimeout(() => { button.textContent = before; }, 1600);
    announce(button.textContent);
  }
}
document.addEventListener("click", (e) => {
  const c = e.target.closest("[data-copy]");
  if (c) { const src = document.querySelector(c.dataset.copy); copyText(src ? src.value : "", c); return; }
  const s = e.target.closest('[data-share="copy"]');
  if (s) { const box = s.closest("[data-component=share]"); copyText(box.dataset.url, s); return; }
  const ns = e.target.closest('[data-share="native"]');
  if (ns) { const box = ns.closest("[data-component=share]"); navigator.share({ title: box.dataset.title, url: box.dataset.url }).catch(() => {}); return; }
  if (e.target.closest("[data-print]")) { window.print(); return; }
  const lb = e.target.closest("[data-lightbox], [data-lightbox-open]");
  if (lb) {
    e.preventDefault();
    const fig = lb.closest("[data-component=lightbox]");
    const a = fig.querySelector("[data-lightbox]");
    openLightbox(a.href, fig.querySelector("img").alt);
    return;
  }
  const v = e.target.closest('[data-action="load-video"]');
  if (v) {
    const fig = v.closest("[data-youtube]");
    const id = fig.dataset.youtube;
    const f = document.createElement("iframe");
    f.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}?autoplay=1&rel=0`;
    f.title = fig.dataset.title || "YouTube";
    f.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
    f.referrerPolicy = "strict-origin-when-cross-origin";
    f.allowFullscreen = true;
    v.replaceWith(f);
    player.pause();                                   // never two recordings at once
  }
});
function openLightbox(src, alt) {
  const d = document.createElement("dialog");
  d.className = "lightbox";
  d.innerHTML = `<div class="lightbox-inner"><button type="button" class="action lightbox-close">${t("misc.close")}</button><img alt=""></div>`;
  d.querySelector("img").src = src;
  d.querySelector("img").alt = alt || "";
  d.querySelector(".lightbox-close").addEventListener("click", () => d.close());
  d.addEventListener("click", (e) => { if (e.target === d || e.target.classList.contains("lightbox-inner")) d.close(); });
  d.addEventListener("close", () => d.remove());
  document.body.append(d);
  d.showModal();
}
export function announce(text) {
  const a = document.getElementById("announcer");
  if (a) { a.textContent = ""; setTimeout(() => { a.textContent = text; }, 30); }
}

/* ---------------------------------------------------------------- playing recordings from a page */
document.addEventListener("click", (e) => {
  const b = e.target.closest('[data-action="play-track"]');
  if (!b) return;
  const li = b.closest("[data-track]");
  const tracks = [...li.parentElement.querySelectorAll("[data-track]")].map(trackFromElement);
  const track = trackFromElement(li);
  if (player.state.track && player.state.track.id === track.id) player.toggle();
  else player.load(track, { queue: tracks, play: true });
});
function syncPlayButtons() {
  const { track, playing } = player.state;
  document.querySelectorAll("#page [data-track]").forEach((li) => {
    let id = "";
    try { id = JSON.parse(li.dataset.track).id; } catch { /* ignore */ }
    const on = !!track && track.id === id && playing;
    li.classList.toggle("is-playing", on);
    const btn = li.querySelector("[data-action=play-track]");
    if (btn) btn.setAttribute("aria-pressed", String(on));
  });
}
player.on("change", syncPlayButtons);

/* ---------------------------------------------------------------- page components */
function initModes(root) {
  const box = root.querySelector("[data-component=modes]");
  if (!box) return;
  const tabs = [...box.querySelectorAll('[role="tab"]')];
  const select = (id, focus) => {
    tabs.forEach((tab) => {
      const on = tab.getAttribute("aria-controls") === id;
      tab.setAttribute("aria-selected", String(on));
      tab.tabIndex = on ? 0 : -1;
      if (on && focus) tab.focus();
      const panel = document.getElementById(tab.getAttribute("aria-controls"));
      panel.classList.toggle("is-active", on);
    });
    if (id === "score") {
      // the score tab shows watermarked preview pages; nothing to load
    }
  };
  tabs.forEach((tab, i) => {
    tab.addEventListener("click", (e) => {
      e.preventDefault();
      const id = tab.getAttribute("aria-controls");
      select(id);
      try { history.replaceState(history.state, "", "#" + id); } catch { /* sandboxed preview */ }
    });
    tab.addEventListener("keydown", (e) => {
      const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
      if (!d) return;
      e.preventDefault();
      const next = tabs[(i + d + tabs.length) % tabs.length];
      select(next.getAttribute("aria-controls"), true);
    });
  });
  const h = location.hash.slice(1);
  select(h.startsWith("score") ? "score" : h === "listen" ? "listen" : "explore");
}

function initLocalTimes(root) {
  root.querySelectorAll("[data-local-time]").forEach((el) => {
    try {
      const d = new Date(el.dataset.localTime);
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const f = new Intl.DateTimeFormat(document.documentElement.lang, { dateStyle: "medium", timeStyle: "short", timeZone: tz });
      el.textContent = `${el.dataset.label}: ${f.format(d)} (${tz})`;
    } catch { /* leave it out */ }
  });
}

function dropEndedEvents(root) {
  // The site is rebuilt from time to time; until then, events that have ended are taken out
  // of "upcoming" lists here so a stale page never advertises a past concert.
  const now = Date.now();
  root.querySelectorAll(".hero-next[data-end]").forEach((el) => { el.hidden = Date.parse(el.dataset.end) < now; });
  root.querySelectorAll("#view-list .ccards:not(.is-history) [data-end], .live-concerts [data-end]").forEach((el) => {
    if (Date.parse(el.dataset.end) < now) el.closest("li, article").hidden = true;
  });
}

function addNativeShare(root) {
  if (!navigator.share) return;
  root.querySelectorAll("[data-component=share] .menu-list").forEach((ul) => {
    if (ul.querySelector("[data-share=native]")) return;
    const li = document.createElement("li");
    li.innerHTML = `<button type="button" class="link-button" data-share="native">${t("event.share")}…</button>`;
    ul.prepend(li);
  });
}

const lazy = {
  catalogue: () => import("./catalogue.js?v=f49753d8d4"),
  concerts: () => import("./concerts.js?v=f49753d8d4"),
  "score-preview": () => import("./score-preview.js?v=f49753d8d4"),
  piece: () => import("./pieces.js?v=f49753d8d4"),
  follow: () => import("./follow.js?v=f49753d8d4"),
  "guitar-tags": () => import("./guitar-tags.js?v=f49753d8d4"),
  module: () => import("./modules.js?v=f49753d8d4"),
  rehearsals: () => import("./rehearsals.js?v=f49753d8d4"),
  "rehearsals-manage": () => import("./rehearsals-manage.js?v=f49753d8d4"),
};
async function mountComponents(root) {
  initModes(root);
  initLocalTimes(root);
  dropEndedEvents(root);
  addNativeShare(root);
  syncPlayButtons();
  try { active.push(mountMech(root)); } catch (err) { console.error("motion failed:", err); }
  for (const el of root.querySelectorAll("[data-component]")) {
    const load = lazy[el.dataset.component];
    if (!load) continue;
    try {
      const mod = await load();
      const inst = await mod.mount(el, { player, t, siteData, base: BASE, reduceMotion, announce });
      if (inst && inst.destroy) active.push(inst);
    } catch (err) {
      console.error("component failed:", el.dataset.component, err);
    }
  }
}
function unmountComponents() {
  active.forEach((c) => { try { c.destroy(); } catch { /* ignore */ } });
  active = [];
}

/* ---------------------------------------------------------------- start */
applyTheme(store.get("yh-theme") || "auto");
honourLanguage();
initPlayerUI(document.getElementById("player"), { t });
initDeck(document.getElementById("player"));
mountComponents(document);
initRouter({
  before() { unmountComponents(); closeMenus(); },
  after(root) {
    applyTheme(store.get("yh-theme") || "auto");
    mountComponents(root);
    player.refreshLabels();
  },
});
