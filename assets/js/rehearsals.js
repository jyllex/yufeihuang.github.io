/* Rehearsal times, the performers' page (/rehearsals/#c=<code>): say who you are, draw the
 * hours you are free, send. Marks are kept in this browser until they are sent. */
import { BOTH, PLACES, calendarLinks, connect, dateText, dayText, errorText, esc, hoursText, keepHash, lanes, pack, pageData,
  rehearsalLine, ruler, runs, saveFile, span, store, timeOptions, tokyoToday, unpack, weekdayOf } from "./rehearsals-lib.js?v=c683186d96";

export function mount(el, { announce }) {
  const D = pageData(), { T } = D, api = connect(D);
  const title = document.querySelector("[data-reh-title]"), plainTitle = title.textContent;
  const life = new AbortController(), on = { signal: life.signal };
  let code, call, me, days, note, pen = BOTH, rev = 0, drag = null, dates = [];

  const draftKey = () => `yh-reh:${code}:${me.id || "new"}`;
  const keepDraft = () => { rev++; store.set(draftKey(), JSON.stringify({ times: packed(), note })); drawBar(T("unsent")); };
  const packed = () => Object.fromEntries(Object.entries(days).filter(([, d]) => d.some(Boolean)).map(([k, d]) => [k, pack(d)]));
  const message = (text, retry) => {
    el.innerHTML = `<div class="reh-message"><p>${esc(text)}</p><p><a href="mailto:${esc(D.email)}">${esc(D.email)}</a></p>${retry ? `<p><button type="button" class="action" data-do="retry">${T("retry")}</button></p>` : ""}</div>`;
  };

  /* ---------------------------------------------------------------- opening */
  async function start() {
    const q = new URLSearchParams(location.hash.slice(1));
    code = q.get("c") || (D.demo ? "demoquartet1" : "");
    keepHash();
    if (!code) { message(T("needLink")); return; }
    try {
      call = (await api("open", { c: code })).call;
      if (life.signal.aborted) return;
    } catch (err) { message(errorText(T, err), err.code !== "gone"); return; }
    const today = tokyoToday();
    dates = call.dates.filter((d) => d >= today);
    title.textContent = call.title;
    document.title = `${call.title} — ${plainTitle}`;
    el.innerHTML = `${call.note ? `<p class="lede reh-note">${esc(call.note)}</p>` : ""}
      <div data-part="set"></div><section class="reh-part" data-part="who"></section><div data-part="times"></div>`;
    drawSet();
    const wanted = q.get("p") || store.get(`yh-reh-who:${code}`);
    const known = call.people.find((p) => p.id === wanted);
    if (known) choose(known); else drawWho();
  }
  const part = (name) => el.querySelector(`[data-part="${name}"]`);

  function drawSet() {
    const today = tokyoToday(), list = call.rehearsals.filter((r) => r.date >= today);
    if (!list.length) return;
    part("set").innerHTML = `<section class="reh-part"><h2 class="section-head">${T("setHead")}</h2><ul class="reh-set">${list.map((r) => {
      const l = rehearsalLine(D, r);
      return `<li><span class="reh-day">${l.day}</span><span class="reh-time">${l.time}</span><span>${esc(l.place)}</span><span class="reh-links"><button type="button" class="link-button" data-ics="${r.id}">${T("calFile")}</button> <a href="${esc(calendarLinks(T, call.title, r).google)}" target="_blank" rel="noopener">Google</a></span></li>`;
    }).join("")}</ul></section>`;
  }

  /* ---------------------------------------------------------------- who */
  function drawWho() {
    me = null;
    part("times").innerHTML = "";
    part("who").innerHTML = `<h2 class="section-head" tabindex="-1">${T("who")}</h2>
      <ul class="reh-people">${call.people.map((p) => `<li><button type="button" data-person="${p.id}"><span class="reh-name">${esc(p.name)}</span><span class="reh-sub">${esc(p.part)}</span><span class="reh-state">${p.answered ? T("answered") : ""}</span></button></li>`).join("")}</ul>
      <details class="reh-other"${call.people.length ? "" : " open"}><summary>${T("notListed")}</summary>
        <form data-form="new"><label class="field"><span class="field-label">${T("name")}</span><input type="text" name="name" required maxlength="60" autocomplete="name"></label>
        <label class="field"><span class="field-label">${T("part")}</span><input type="text" name="part" maxlength="60"></label>
        <button class="action">${T("continue")}</button></form></details>`;
  }
  async function choose(p) {
    me = p;
    if (p.id) store.set(`yh-reh-who:${code}`, p.id);
    part("who").innerHTML = `<p class="reh-me"><span class="reh-name">${esc(p.name)}</span> <span class="reh-sub">${esc(p.part)}</span> <button type="button" class="link-button" data-do="who">${T("notMe")}</button></p>`;
    part("times").innerHTML = `<div class="reh-wait" role="status">${T("loading")}</div>`;
    let saved = null;
    if (p.id && p.answered) {
      try { saved = (await api("mine", { c: code, p: p.id })).answer; } catch (err) {
        if (me === p) part("times").innerHTML = `<p class="notice">${esc(errorText(T, err))}</p><p><button type="button" class="action" data-do="again">${T("retry")}</button></p>`;
        return;
      }
      if (life.signal.aborted || me !== p) return;
    }
    let draft = null;
    try { draft = JSON.parse(store.get(draftKey())); } catch { /* a damaged draft is no draft */ }
    const from = draft || saved || { times: {}, note: "" };
    days = Object.fromEntries(call.dates.map((d) => [d, unpack(from.times[d])]));
    note = from.note || "";
    drawTimes(draft ? T("unsent") : saved ? T("sentBefore") : "");
  }

  /* ---------------------------------------------------------------- when */
  function drawTimes(status) {
    if (!dates.length) { part("times").innerHTML = `<p class="notice">${T("noDates")}</p>`; return; }
    const n = call.to - call.from;
    const pens = [[BOTH, T("both")], ...PLACES.map((p) => [p.bit, T(p.id)])];
    part("times").innerHTML = `<section class="reh-part" style="--n:${n}">
      <h2 class="section-head" tabindex="-1">${T("when")}</h2>
      <p class="reh-how">${T("how")}</p>
      <div class="reh-tools"><fieldset class="reh-pens"><legend>${T("pen")}</legend>${pens.map(([v, label]) => `<label><input type="radio" name="reh-pen" value="${v}"${v === pen ? " checked" : ""}><span>${v & 1 ? '<i class="swatch swatch-sengawa"></i>' : ""}${v & 2 ? '<i class="swatch swatch-chofu"></i>' : ""}${label}</span></label>`).join("")}</fieldset>
        ${ruler(call.from, call.to)}</div>
      <ol class="reh-days">${dates.map((d, i) => `<li class="reh-row${i && weekdayOf(d) <= weekdayOf(dates[i - 1]) ? " is-new-week" : ""}" data-day="${d}">
        <div class="reh-label"><h3 class="reh-day">${dateText(D, d)}</h3><button type="button" class="link-button" data-do="type" aria-expanded="false" aria-label="${esc(T("typeFor", { day: dateText(D, d) }))}">${T("type")}</button></div>
        <div class="reh-strip" data-strip aria-hidden="true"></div>
        <p class="reh-text"></p></li>`).join("")}</ol>
      <label class="reh-more"><span class="field-label">${T("note")}</span><textarea rows="2" maxlength="600" data-note>${esc(note)}</textarea></label>
      <p class="reh-privacy">${T("privacy")}</p>
      <div class="reh-bar"><p role="status"></p><button type="button" class="action action-primary" data-do="send"></button></div></section>`;
    dates.forEach((d) => drawDay(d));
    drawBar(status);
  }
  const row = (d) => el.querySelector(`[data-day="${d}"]`);
  function drawDay(d, live) {
    const r = row(d);
    r.querySelector("[data-strip]").innerHTML = lanes(days[d], call.from, call.to);
    const text = r.querySelector(".reh-text");
    text.textContent = live || dayText(T, days[d], call.from, call.to) || T("nothing");
    text.classList.toggle("is-live", !!live);
    text.classList.toggle("is-empty", !live && !days[d].some(Boolean));
  }
  function drawBar(status) {
    const full = dates.filter((d) => days[d].some(Boolean));
    const slots = full.reduce((n, d) => n + days[d].filter(Boolean).length, 0);
    const bar = el.querySelector(".reh-bar");
    const count = full.length ? T(full.length === 1 ? "markedOne" : "marked", { hours: hoursText(T, slots), d: full.length }) : "";
    bar.querySelector("p").innerHTML = [count, status].filter(Boolean).map((x) => `<span>${esc(x)}</span>`).join(" ");
    bar.querySelector("button").textContent = full.length ? T("send") : T("sendNone");
  }
  function paint(day, a, b, bits, free) {
    for (let i = Math.max(a, call.from); i < Math.min(b, call.to); i++) day[i] = free ? day[i] | bits : day[i] & ~bits;
  }

  /* drawing with a finger or the mouse: sideways marks, up and down still scrolls */
  el.addEventListener("pointerdown", (e) => {
    const strip = e.target.closest("[data-strip]");
    if (!strip || e.button || drag) return;
    const box = strip.getBoundingClientRect(), d = strip.closest("[data-day]").dataset.day;
    const at = (x) => Math.min(call.to - 1, Math.max(call.from, call.from + Math.floor(((x - box.left) / box.width) * (call.to - call.from))));
    const s = at(e.clientX);
    drag = { id: e.pointerId, d, at, s, x: e.clientX, before: [...days[d]], free: (days[d][s] & pen) !== pen, moved: false };
    strip.setPointerCapture(e.pointerId);
    if (e.pointerType === "mouse") e.preventDefault();
  }, on);
  el.addEventListener("pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    if (!drag.moved && Math.abs(e.clientX - drag.x) < 5) return;
    const now = drag.at(e.clientX);
    if (drag.moved && now === drag.now) return;
    drag.moved = true; drag.now = now;
    const a = Math.min(drag.s, now), b = Math.max(drag.s, now) + 1;
    days[drag.d] = [...drag.before];
    paint(days[drag.d], a, b, pen, drag.free);
    drawDay(drag.d, `${span(a, b)} ${drag.free ? "" : T("clearing")}`.trim());
  }, on);
  const finish = (e, keep) => {
    if (!drag || e.pointerId !== drag.id) return;
    const g = drag; drag = null;
    if (!keep) days[g.d] = g.before;
    else if (!g.moved) paint(days[g.d], g.s & ~1, (g.s & ~1) + 2, pen, g.free);
    drawDay(g.d);
    if (keep) keepDraft();
  };
  el.addEventListener("pointerup", (e) => finish(e, true), on);
  el.addEventListener("pointercancel", (e) => finish(e, false), on);

  /* typing a time: the same thing without drawing */
  function toggleType(button) {
    const r = button.closest("[data-day]"), open = r.querySelector("form");
    button.setAttribute("aria-expanded", String(!open));
    if (open) { open.remove(); return; }
    const [first] = runs(days[r.dataset.day], call.from, call.to, (v) => (v ? 1 : 0));
    const [a, b] = first || [call.from, call.to];
    r.insertAdjacentHTML("beforeend", `<form class="reh-type" data-form="type">
      <label class="field"><span class="field-label">${T("from")}</span><select name="a">${timeOptions(call.from, call.to - 1, a)}</select></label>
      <label class="field"><span class="field-label">${T("to")}</span><select name="b">${timeOptions(call.from + 1, call.to, b)}</select></label>
      <label class="field"><span class="field-label">${T("place")}</span><select name="p"><option value="3">${T("both")}</option>${PLACES.map((p) => `<option value="${p.bit}">${T(p.id)}</option>`).join("")}</select></label>
      <span class="reh-type-do"><button class="action" value="1">${T("markFree")}</button><button class="action" value="0">${T("clear")}</button></span></form>`);
    r.querySelector("select").focus();
  }

  el.addEventListener("submit", (e) => {
    e.preventDefault();
    const f = e.target;
    if (f.dataset.form === "new") {
      const name = f.elements.name.value.trim();
      if (name) choose({ id: "", name, part: f.elements.part.value.trim() });
      return;
    }
    const d = f.closest("[data-day]").dataset.day, a = +f.elements.a.value, b = +f.elements.b.value;
    if (b <= a) { f.elements.b.setCustomValidity(T("order")); f.elements.b.reportValidity(); f.elements.b.setCustomValidity(""); return; }
    paint(days[d], a, b, +f.elements.p.value, e.submitter?.value !== "0");
    drawDay(d);
    keepDraft();
    announce(`${dateText(D, d)}: ${row(d).querySelector(".reh-text").textContent}`);
  }, on);
  el.addEventListener("input", (e) => {
    if (e.target.name === "reh-pen") pen = +e.target.value;
    if (e.target.matches("[data-note]")) { note = e.target.value; keepDraft(); }
  }, on);

  async function send(button) {
    const was = me, key0 = draftKey(), rev0 = rev;
    button.disabled = true;
    drawBar(T("sending"));
    try {
      const out = await api("send", { c: code, p: me.id, name: me.name, part: me.part, times: packed(), note });
      if (rev === rev0) store.set(key0, null);
      Object.assign(was, { id: out.p, answered: true });
      if (!call.people.some((p) => p.id === out.p)) call.people.push(was);
      store.set(`yh-reh-who:${code}`, out.p);
      if (life.signal.aborted || me !== was) return;
      drawBar(T(rev === rev0 ? "sent" : "unsent"));
    } catch (err) { if (!life.signal.aborted && me === was) drawBar(errorText(T, err)); }
    button.disabled = false;
  }

  el.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.person) { choose(call.people.find((p) => p.id === b.dataset.person)); return; }
    if (b.dataset.ics) {
      const r = call.rehearsals.find((x) => x.id === b.dataset.ics);
      saveFile(`rehearsal-${r.date}.ics`, "text/calendar", calendarLinks(T, call.title, r).ics);
      return;
    }
    const act = { retry: start, again: () => choose(me), who: () => { drawWho(); part("who").querySelector("h2").focus(); }, type: () => toggleType(b), send: () => send(b) }[b.dataset.do];
    if (act) act();
  }, on);
  addEventListener("hashchange", start, on);
  start();
  return { destroy: () => life.abort() };
}
