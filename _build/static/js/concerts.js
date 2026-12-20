/* Concerts page: list / calendar / poster views, and the composition filter.
 * The list and posters are plain HTML; the calendar is drawn from the JSON in the page. */
export function mount(el, { siteData }) {
  const tabs = [...el.querySelectorAll(".view-switch [role=tab]")];
  const data = JSON.parse(document.getElementById("concert-data").textContent);
  const S = siteData();
  const lang = S.lang;
  const T = (k) => (S.strings[k] || k);
  const calRoot = el.querySelector("[data-cal]");
  const today = data.today;
  const events = data.events;
  const upcoming = events.filter((e) => e.end >= today && e.status !== "cancelled").sort((a, b) => (a.start < b.start ? -1 : 1));
  const start = (upcoming[0] || events[events.length - 1] || { start: today }).start;
  let cur = { y: +start.slice(0, 4), m: +start.slice(5, 7) };

  function select(view, focus) {
    tabs.forEach((tab) => {
      const on = tab.dataset.view === view;
      tab.setAttribute("aria-selected", String(on));
      tab.tabIndex = on ? 0 : -1;
      if (on && focus) tab.focus();
      document.getElementById(tab.getAttribute("aria-controls")).hidden = !on;
    });
    if (view === "calendar") drawCalendar();
  }
  tabs.forEach((tab, i) => {
    tab.addEventListener("click", (e) => {
      e.preventDefault();
      select(tab.dataset.view);
      try { history.replaceState(history.state, "", location.pathname + location.search + "#" + tab.dataset.view); } catch { /* sandboxed */ }
    });
    tab.addEventListener("keydown", (e) => {
      const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
      if (!d) return;
      e.preventDefault();
      select(tabs[(i + d + tabs.length) % tabs.length].dataset.view, true);
    });
  });

  // ---------------------------------------------------------------- calendar
  const pad = (n) => String(n).padStart(2, "0");
  const iso = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
  const sundayFirst = lang === "ja";
  function monthLabel(y, m) { return lang === "en" ? `${S.months[m - 1]} ${y}` : `${y}年${m}月`; }
  function eventsOn(day) { return events.filter((e) => e.start <= day && day <= e.end); }
  function esc(s) { return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]); }

  function drawCalendar() {
    const { y, m } = cur;
    const first = new Date(Date.UTC(y, m - 1, 1));
    let lead = (first.getUTCDay() + (sundayFirst ? 0 : 6)) % 7;
    const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const names = sundayFirst ? [S.weekdays[6], ...S.weekdays.slice(0, 6)] : S.weekdays;
    let html = `<div class="cal-bar"><h2 class="cal-month" aria-live="polite">${esc(monthLabel(y, m))}</h2>
      <button type="button" data-cal="prev" aria-label="${esc(T("cal.prev"))}">‹</button>
      <button type="button" data-cal="today">${esc(T("cal.today"))}</button>
      <button type="button" data-cal="next" aria-label="${esc(T("cal.next"))}">›</button>
      ${upcoming.length ? `<button type="button" data-cal="upcoming">${esc(T("cal.nextConcert"))}</button>` : ""}</div>`;
    html += `<div class="cal-grid" role="grid" aria-label="${esc(monthLabel(y, m))}">`;
    html += `<div role="row" style="display:contents">${names.map((n) => `<div class="cal-dow" role="columnheader">${esc(n)}</div>`).join("")}</div>`;
    const cells = [];
    for (let i = 0; i < lead; i++) cells.push(`<div class="cal-day is-outside" role="gridcell"></div>`);
    for (let d = 1; d <= days; d++) {
      const day = iso(y, m, d);
      const evs = eventsOn(day);
      const label = evs.length ? ` aria-label="${esc(`${d} — ${evs.map((e) => e.title).join(", ")}`)}"` : "";
      cells.push(`<div class="cal-day${day === today ? " is-today" : ""}" role="gridcell"${label}><span class="cal-num">${d}</span>${evs.map((e) => `<a class="cal-ev${e.status === "cancelled" ? " is-cancelled" : ""}" href="${esc(e.url)}" lang="${esc(e.titleLang)}">${esc(e.title)}</a>`).join("")}</div>`);
    }
    while (cells.length % 7) cells.push(`<div class="cal-day is-outside" role="gridcell"></div>`);
    html += cells.join("") + `</div>`;
    const inMonth = events.filter((e) => e.start <= iso(y, m, days) && e.end >= iso(y, m, 1));
    html += `<div class="cal-list"><h3>${esc(T("cal.thisMonth"))}</h3>`;
    if (!inMonth.length) html += `<p class="quiet">${esc(T("cal.noEvents"))}</p>`;
    else {
      html += `<ol class="concert-rows">` + inMonth.map((e) => {
        const d = +e.start.slice(8, 10);
        const status = e.status === "cancelled" ? T("event.status.cancelled") : e.status === "postponed" ? T("event.status.postponed") : "";
        return `<li class="concert-row${e.status === "cancelled" ? " is-cancelled" : ""}"><span class="cr-date"><span class="cr-day">${d}${e.end !== e.start ? "–" + +e.end.slice(8, 10) : ""}</span><span class="cr-weekday">${e.time ? esc(e.time) : ""}</span></span>
          <div class="cr-main"><a class="cr-title" href="${esc(e.url)}" lang="${esc(e.titleLang)}">${esc(e.title)}</a>${e.demo ? ' <span class="flag flag-demo">Demo</span>' : ""}<span class="cr-works">${esc(e.works.join(", "))}</span></div>
          <div class="cr-place">${esc(e.place)}</div><div class="cr-status"><span class="status status-alert">${esc(status)}</span></div></li>`;
      }).join("") + `</ol>`;
    }
    html += `</div>`;
    calRoot.innerHTML = html;
  }
  calRoot.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-cal]");
    if (!b) return;
    const a = b.dataset.cal;
    if (a === "prev") cur = cur.m === 1 ? { y: cur.y - 1, m: 12 } : { y: cur.y, m: cur.m - 1 };
    if (a === "next") cur = cur.m === 12 ? { y: cur.y + 1, m: 1 } : { y: cur.y, m: cur.m + 1 };
    if (a === "today") cur = { y: +today.slice(0, 4), m: +today.slice(5, 7) };
    if (a === "upcoming" && upcoming[0]) cur = { y: +upcoming[0].start.slice(0, 4), m: +upcoming[0].start.slice(5, 7) };
    drawCalendar();
    calRoot.querySelector(`[data-cal="${a}"]`)?.focus();
  });

  // ---------------------------------------------------------------- filter by composition
  const filter = el.querySelector('[data-filter="work"]');
  if (filter) {
    filter.addEventListener("change", () => {
      const w = filter.value;
      el.querySelectorAll("#view-list .concert-row").forEach((row) => {
        row.hidden = !!w && !(row.dataset.works || "").split(" ").includes(w);
      });
      el.querySelectorAll("#view-list .concert-rows").forEach((ol) => {
        const any = [...ol.children].some((li) => !li.hidden);
        ol.hidden = !any;
        const head = ol.previousElementSibling;
        if (head && head.classList.contains("year-head")) head.hidden = !any;
      });
    });
  }

  const h = location.hash.slice(1);
  select(["list", "calendar", "posters"].includes(h) ? h : "list");
  return { destroy() {} };
}
