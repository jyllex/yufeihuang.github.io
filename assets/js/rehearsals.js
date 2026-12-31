/* Rehearsal times, the performers' page (/rehearsals/#c=<code>).
 * Made for a phone and for as little typing as possible: name and instrument once, kept on
 * the phone for every later piece; then draw the free hours down a calendar and send.
 * Marks stay in this browser until they are sent. */
import { BOTH, PLACES, calendar, calendarLinks, connect, dateText, dayText, errorText, esc, hoursText, keepHash, lanes, newId, pack, pageData,
  pager, pages, partText, plainName, rehearsalLine, saveFile, span, store, timeOptions, tokyoToday, unpack, weekdayOf } from "./rehearsals-lib.js?v=92af57e96d";

const PROFILE = "yh-reh-me";

export function mount(el, { announce }) {
  const D = pageData(), { T } = D, api = connect(D);
  const title = document.querySelector("[data-reh-title]"), plainTitle = title.textContent;
  const life = new AbortController(), on = { signal: life.signal };
  let code, call, me, guest = false, days, note, pen = BOTH, rev = 0, drag = null, dates = [], leaves = [], at = 0, seen = new Set(), undo = [], status = "", words = false, canWrite = false;

  const part = (name) => el.querySelector(`[data-part="${name}"]`);
  const profile = () => { try { return JSON.parse(store.get(PROFILE)); } catch { return null; } };
  const draftKey = () => `yh-reh:${code}:${me.id}`;
  const keepDraft = () => { rev++; store.set(draftKey(), JSON.stringify({ times: packed(), note, words })); drawBar(T("unsent")); };
  // what was last sent stays on this phone too: if the server ever lost it, it is offered again
  const sentKey = () => `yh-reh-sent:${code}:${me.id}`;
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
      const got = await api("open", { c: code });
      call = got.call; canWrite = got.v >= 3;
      if (life.signal.aborted) return;
    } catch (err) { message(errorText(T, err), err.code !== "gone"); return; }
    const today = tokyoToday();
    dates = call.dates.filter((d) => d >= today);
    leaves = pages(dates);
    title.textContent = call.title;
    document.title = `${call.title} — ${plainTitle}`;
    el.innerHTML = `${D.demo ? `<p class="running-head"><a href="manage/index.html">${T("m.title")}</a></p>` : ""}${call.note ? `<p class="lede reh-note">${esc(call.note)}</p>` : ""}
      <div data-part="set"></div><div data-part="who"></div><div data-part="times"></div>`;
    drawSet();
    // The owner opens a performer's times with p=…: that person is not kept as this phone's own.
    const asked = call.people.find((p) => p.id === q.get("p")), own = profile();
    guest = !!asked;
    if (asked) begin(asked);
    else if (own) begin(onList(own));
    else drawWho();
  }
  /* This phone's own person, as this piece's list has them (by id, or by name if they were typed in there). */
  function onList(p) {
    const x = call.people.find((y) => y.id === p.id) || call.people.find((y) => plainName(y.name) === plainName(p.name));
    return { ...p, name: x && plainName(x.name) === plainName(p.name) ? x.name : p.name, id: x?.id || p.id, part: p.part || x?.part || "", answered: !!x?.answered };
  }
  function drawSet() {
    const today = tokyoToday(), list = call.rehearsals.filter((r) => r.date >= today);
    if (!list.length) return;
    part("set").innerHTML = `<section class="reh-part"><h2 class="section-head">${T("setHead")}</h2><ul class="reh-set">${list.map((r) => {
      const l = rehearsalLine(D, r);
      return `<li><span class="reh-day">${l.day}</span><span class="reh-time">${l.time}</span><span>${esc(l.place)}</span><span class="reh-links"><button type="button" class="link-button" data-ics="${r.id}">${T("calFile")}</button> <a href="${esc(calendarLinks(T, call.title, r).google)}" target="_blank" rel="noopener">Google</a></span></li>`;
    }).join("")}</ul></section>`;
  }

  /* ---------------------------------------------------------------- how it works, step by step */
  const steps = (list) => `<ol class="reh-steps">${list.map(([title, text]) => `<li><b>${title}</b><span>${text}</span></li>`).join("")}</ol>`;
  const calendarSteps = () => [
    [T("step2"), `${T("step2Text")} <span class="reh-legend"><i class="swatch swatch-sengawa"></i>${T("sengawa")} <i class="swatch swatch-chofu"></i>${T("chofu")}</span>`],
    [T("step3"), T("step3Text")], [T("step4"), T("step4Text")]];
  const orWrite = () => (canWrite ? `<p class="reh-or">${T("orWrite")}</p>` : "");

  /* ---------------------------------------------------------------- who: tap a name, or two fields, once */
  function drawWho(from) {
    const others = call.people.filter((p) => p.id !== "owner" && p.id !== from?.id);
    const known = !from?.part || from.part in D.instruments;
    part("times").innerHTML = "";
    const form = `<form data-form="who"><label class="field"><span class="field-label">${T("name")}</span><input type="text" name="name" required maxlength="60" autocomplete="name" enterkeyhint="next" value="${esc(from?.name)}"></label>
        <label class="field"><span class="field-label">${T("instrument")}</span><select name="part" required><option value=""></option>${Object.keys(D.instruments).map((id) => `<option value="${id}"${id === from?.part ? " selected" : ""}>${esc(partText(D, id))}</option>`).join("")}<option value="*"${known ? "" : " selected"}>${T("other")}</option></select></label>
        <label class="field"${known ? " hidden" : ""}><span class="field-label">${T("otherPart")}</span><input type="text" name="other" maxlength="60" value="${known ? "" : esc(from.part)}"></label>
        <button class="action action-primary">${from ? T("saveMe") : T("continue")}</button>${from && !guest ? `<button type="button" class="link-button" data-do="other">${T("notMe")}</button>` : ""}</form>
      <p class="reh-privacy">${T("once")}</p>`;
    const names = `<ul class="reh-names">${others.map((p) => `<li><button type="button" class="action" data-person="${p.id}">${esc(p.name)}</button></li>`).join("")}</ul>`;
    // Changing one's own name: the form first. Arriving: the steps, then the names to tap, then the form.
    if (from) part("who").innerHTML = `<section class="reh-part reh-who"><h2 class="section-head">${T("who")}</h2>${form}${others.length ? `<p class="reh-how">${T("onList")}</p>${names}` : ""}</section>`;
    else part("who").innerHTML = `<section class="reh-part"><h2 class="section-head">${T("help")}</h2>${steps([[T(others.length ? "step1" : "step1New"), T(others.length ? "step1Text" : "step1NewText")], ...calendarSteps()])}${orWrite()}</section>
      <section class="reh-part reh-who"><h2 class="section-head">${T(others.length ? "tapName" : "who")}</h2>${others.length ? `${names}<details class="reh-unlisted"><summary>${T("unlisted")}</summary>${form}</details>` : form}</section>`;
  }
  function keepProfile(p) {
    if (!guest) store.set(PROFILE, JSON.stringify({ id: p.id, name: p.name, part: p.part }));
  }
  /* Into the calendar, with what this person sent before or left unsent. */
  async function begin(p, scroll) {
    me = p;
    part("who").innerHTML = `<p class="reh-me"><span class="reh-name">${esc(p.name)}</span> <span class="reh-sub">${esc(partText(D, p.part))}</span> <button type="button" class="link-button" data-do="who">${T("change")}</button></p>`;
    part("times").innerHTML = `<div class="reh-wait" role="status">${T("loading")}</div>`;
    let saved = null, draft = null;
    if (p.answered) {
      try { saved = (await api("mine", { c: code, p: p.id })).answer; } catch (err) {
        if (me === p) part("times").innerHTML = `<p class="notice">${esc(errorText(T, err))}</p><p><button type="button" class="action" data-do="again">${T("retry")}</button></p>`;
        return;
      }
      if (life.signal.aborted || me !== p) return;
    }
    try { draft = JSON.parse(store.get(draftKey())); } catch { /* a damaged draft is no draft */ }
    if (!saved && !draft && !guest) { try { draft = JSON.parse(store.get(sentKey())); } catch { /* nothing kept */ } }
    const from = draft || saved || { times: {}, note: "" };
    days = Object.fromEntries(call.dates.map((d) => [d, unpack(from.times[d])]));
    note = from.note || "";
    words = canWrite && !guest && !!from.words;
    at = 0; undo = [];
    seen = new Set(saved ? leaves.keys() : [0]);
    drawTimes(draft ? T("unsent") : saved ? T("sentBefore") : "");
    if (scroll) part("times").scrollIntoView({ block: "start" });
  }

  /* ---------------------------------------------------------------- when */
  function drawTimes(text) {
    if (!dates.length) { part("times").innerHTML = `<p class="notice">${T("noDates")}</p>`; return; }
    if (words) { drawWords(text); return; }
    const pens = [[BOTH, T("both")], ...PLACES.map((p) => [p.bit, T(p.id)])];
    // the owner turning somebody's words into times has the words in view
    const theirs = guest && note ? `<blockquote class="reh-words">${esc(note)}</blockquote>` : "";
    part("times").innerHTML = `<section class="reh-times" aria-label="${T("when")}">${theirs}
      <div class="reh-pens"><fieldset><legend class="vh">${T("pen")}</legend>${pens.map(([v, label]) => `<label><input type="radio" name="reh-pen" value="${v}"${v === pen ? " checked" : ""}><span>${v & 1 ? '<i class="swatch swatch-sengawa"></i>' : ""}${v & 2 ? '<i class="swatch swatch-chofu"></i>' : ""}${label}</span></label>`).join("")}</fieldset><button type="button" class="link-button" data-do="undo" disabled>${T("undo")}</button></div>
      <p class="reh-hint"><span data-hint>${T("how")}</span> <button type="button" class="link-button" data-do="help" aria-expanded="false">${T("helpShort")}</button>${canWrite && !guest ? ` <button type="button" class="link-button" data-do="write">${T("write")}</button>` : ""}</p>
      <div data-part="help"></div>
      <div data-part="cal"></div>
      <p class="reh-under"><button type="button" class="link-button" data-do="same">${T("same")}</button><button type="button" class="link-button" data-do="type" aria-expanded="false">${T("type")}</button></p>
      <div data-part="type"></div>
      <ul class="reh-marked" data-part="marked"></ul>
      <label class="reh-more"><span class="field-label">${T("note")}</span><textarea rows="1" maxlength="1000" data-note>${esc(note)}</textarea></label>
      <p class="reh-privacy">${T("privacy")}</p>
      <div class="reh-bar"><p role="status"></p><button type="button" class="action action-primary"></button></div></section>`;
    drawPage();
    drawBar(text);
  }
  /* the same answer as plain text, for whoever finds the calendar a nuisance */
  function drawWords(text) {
    part("times").innerHTML = `<section class="reh-part" aria-label="${T("write")}"><h2 class="section-head">${T("write")}</h2>
      <p class="reh-how" id="reh-words-how">${T("writeHow", { first: dateText(D, dates[0]), last: dateText(D, dates[dates.length - 1]), hours: span(call.from, call.to) })}</p>
      <label class="reh-more"><span class="vh">${T("write")}</span><textarea rows="7" maxlength="1000" data-note aria-describedby="reh-words-how" placeholder="${esc(T("writeSample"))}">${esc(note)}</textarea></label>
      <p><button type="button" class="link-button" data-do="calendar">${T("toCalendar")}</button></p>
      <p class="reh-privacy">${T("privacy")}</p>
      <div class="reh-bar"><p role="status"></p><button type="button" class="action action-primary" data-do="send"></button></div></section>`;
    drawBar(text);
  }
  const cells = (d) => lanes(days[d], call.from, call.to);
  function drawPage() {
    part("cal").innerHTML = pager(T, D, leaves, at) + calendar(D, call, leaves[at], cells, "data-whole");
    part("type").innerHTML = "";
    el.querySelector('[data-do="type"]').setAttribute("aria-expanded", "false");
    drawMarked();
  }
  function drawCols() {
    el.querySelectorAll("[data-col]").forEach((c) => { c.innerHTML = cells(c.dataset.col); });
  }
  function drawMarked() {
    part("marked").innerHTML = leaves[at].filter((d) => days[d].some(Boolean)).map((d) => `<li><span>${dateText(D, d)}</span> ${dayText(T, days[d], call.from, call.to)}</li>`).join("");
    el.querySelector('[data-do="same"]').hidden = !sameSource().length;
    el.querySelector('[data-do="undo"]').disabled = !undo.length;
  }
  function drawBar(text = status) {
    status = text;
    if (words) {
      el.querySelector(".reh-bar p").innerHTML = status ? `<span>${esc(status)}</span>` : "";
      el.querySelector(".reh-bar button").textContent = T("send");
      return;
    }
    const full = dates.filter((d) => days[d].some(Boolean));
    const slots = full.reduce((n, d) => n + days[d].filter(Boolean).length, 0);
    const bar = el.querySelector(".reh-bar"), more = seen.size < leaves.length, b = bar.querySelector("button");
    const count = full.length ? T(full.length === 1 ? "markedOne" : "marked", { hours: hoursText(T, slots), d: full.length }) : "";
    bar.querySelector("p").innerHTML = [count, status].filter(Boolean).map((x) => `<span>${esc(x)}</span>`).join(" ");
    // the later days come first, so nobody sends half an answer by accident
    b.textContent = more ? T("next", { n: seen.size + 1, all: leaves.length }) : full.length ? T("send") : T("sendNone");
    b.dataset.do = more ? "next" : "send";
  }
  function turn(to) {
    at = to; seen.add(to);
    drawPage();
    drawBar();
  }
  function paint(day, a, b, bits, free) {
    for (let i = Math.max(a, call.from); i < Math.min(b, call.to); i++) day[i] = free ? day[i] | bits : day[i] & ~bits;
  }
  /* Every change goes through here, so every change can be undone. */
  function edit(change, before = days) {
    undo.push(Object.fromEntries(Object.entries(before).map(([d, v]) => [d, [...v]])));
    if (undo.length > 30) undo.shift();
    change();
    drawCols(); drawMarked(); keepDraft();
  }

  /* drawing with a finger or the mouse: down a day for hours, across for the same hours on several days */
  const hint = (text) => { const h = el.querySelector("[data-hint]"); h.textContent = text || T("how"); h.parentNode.classList.toggle("is-live", !!text); };
  function stroke(g, col, s) {
    const a = Math.min(g.s, s), b = Math.max(g.s, s) + 1, l = Math.min(g.col, col), r = Math.max(g.col, col);
    days = { ...g.before };
    leaves[at].slice(l, r + 1).forEach((d) => { days[d] = [...g.before[d]]; paint(days[d], a, b, pen, g.free); });
    drawCols();
    const which = l === r ? dateText(D, leaves[at][l]) : `${dateText(D, leaves[at][l])} – ${dateText(D, leaves[at][r])}`;
    hint(`${which} ${span(a, b)}${g.free ? "" : ` ${T("clearing")}`}`);
  }
  el.addEventListener("pointerdown", (e) => {
    const cols = e.target.closest("[data-part=cal] .wk-cols");
    if (!cols || e.button || drag) return;
    const box = cols.getBoundingClientRect(), n = leaves[at].length;
    const col = (x) => Math.min(n - 1, Math.max(0, Math.floor(((x - box.left) / box.width) * n)));
    const slot = (y) => Math.min(call.to - 1, Math.max(call.from, call.from + Math.floor(((y - box.top) / box.height) * (call.to - call.from))));
    const c = col(e.clientX), s = slot(e.clientY);
    drag = { id: e.pointerId, colAt: col, slotAt: slot, col: c, s, x: e.clientX, y: e.clientY, before: days, free: (days[leaves[at][c]][s] & pen) !== pen, now: "" };
    cols.setPointerCapture(e.pointerId);
    if (e.pointerType === "mouse") e.preventDefault();
  }, on);
  // No browser gesture may start from the calendar: a quick flick would swallow the next tap.
  el.addEventListener("touchstart", (e) => { if (e.target.closest("[data-part=cal] .wk-cols")) e.preventDefault(); }, { ...on, passive: false });
  el.addEventListener("pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    if (!drag.now && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6) return;
    const c = drag.colAt(e.clientX), s = drag.slotAt(e.clientY), now = `${c}/${s}`;
    if (now === drag.now) return;
    drag.now = now;
    stroke(drag, c, s);
  }, on);
  const finish = (e, keep) => {
    if (!drag || e.pointerId !== drag.id) return;
    const g = drag; drag = null;
    const after = days;
    days = g.before;
    hint();
    if (!keep) { drawCols(); return; }
    edit(() => {
      if (g.now) { days = after; return; }
      const d = leaves[at][g.col], hour = call.from + (((g.s - call.from) >> 1) << 1);
      days = { ...days, [d]: [...days[d]] };
      paint(days[d], hour, hour + 2, pen, g.free);
    });
  };
  el.addEventListener("pointerup", (e) => finish(e, true), on);
  el.addEventListener("pointercancel", (e) => finish(e, false), on);

  function whole(d) {
    let all = true;
    for (let i = call.from; i < call.to; i++) if ((days[d][i] & pen) !== pen) all = false;
    edit(() => { days = { ...days, [d]: [...days[d]] }; paint(days[d], call.from, call.to, pen, !all); });
    announce(`${dateText(D, d)}: ${dayText(T, days[d], call.from, call.to) || T("nothing")}`);
  }
  /* "Same as the week before": each empty day here takes the latest earlier day of the same weekday. */
  function sameSource() {
    if (!at || leaves[at].some((d) => days[d].some(Boolean))) return [];
    return leaves[at].map((d) => [d, dates.filter((x) => x < leaves[at][0] && weekdayOf(x) === weekdayOf(d)).pop()]).filter(([, from]) => from && days[from].some(Boolean));
  }

  /* typing a time: the same thing without drawing */
  function toggleType(button) {
    const box = part("type"), open = !box.firstChild;
    button.setAttribute("aria-expanded", String(open));
    box.innerHTML = open ? `<form class="reh-type" data-form="type">
      <label class="field"><span class="field-label">${T("day")}</span><select name="d">${leaves[at].map((d) => `<option value="${d}">${dateText(D, d)}</option>`).join("")}</select></label>
      <label class="field"><span class="field-label">${T("from")}</span><select name="a">${timeOptions(call.from, call.to - 1, call.from)}</select></label>
      <label class="field"><span class="field-label">${T("to")}</span><select name="b">${timeOptions(call.from + 1, call.to, call.to)}</select></label>
      <span class="reh-type-do"><button class="action" value="1">${T("markFree")}</button><button class="action" value="0">${T("clear")}</button></span></form>` : "";
    if (open) box.querySelector("select").focus();
  }

  el.addEventListener("submit", (e) => {
    e.preventDefault();
    const v = e.target.elements;
    if (e.target.dataset.form === "who") {
      const name = v.name.value.trim(), p = v.part.value === "*" ? v.other.value.trim() : v.part.value;
      if (!name) return;
      const next = onList({ id: guest ? me.id : profile()?.id || newId(), name, part: p });
      keepProfile(next);
      begin(next, true);
      return;
    }
    const d = v.d.value, a = +v.a.value, b = +v.b.value;
    if (b <= a) { v.b.setCustomValidity(T("order")); v.b.reportValidity(); v.b.setCustomValidity(""); return; }
    edit(() => { days = { ...days, [d]: [...days[d]] }; paint(days[d], a, b, pen, e.submitter?.value !== "0"); });
    announce(`${dateText(D, d)}: ${dayText(T, days[d], call.from, call.to) || T("nothing")}`);
  }, on);
  el.addEventListener("input", (e) => {
    const t = e.target;
    if (t.name === "reh-pen") pen = +t.value;
    if (t.matches("[data-note]")) { note = t.value; keepDraft(); }
    if (t.name === "part") { const o = t.form.elements.other; o.closest("label").hidden = t.value !== "*"; o.required = t.value === "*"; if (t.value === "*") o.focus(); }
  }, on);

  async function send(button) {
    if (words && !note.trim()) { drawBar(T("writeFirst")); el.querySelector("[data-note]").focus(); return; }
    const was = me, key0 = draftKey(), rev0 = rev;
    button.disabled = true;
    drawBar(T("sending"));
    try {
      const out = await api("send", { c: code, p: me.id, name: me.name, part: me.part, times: packed(), note, words });
      if (rev === rev0) store.set(key0, null);
      Object.assign(was, { id: out.p, answered: true });
      if (!guest) store.set(sentKey(), JSON.stringify({ times: out.answer.times, note: out.answer.note, words: !!out.answer.words }));
      keepProfile(was);
      const listed = call.people.find((p) => p.id === out.p);
      if (listed) Object.assign(listed, was); else call.people.push({ ...was });
      if (life.signal.aborted || me !== was) return;
      drawBar(T(rev === rev0 ? "sent" : "unsent"));
      announce(T("sent"));
    } catch (err) { if (!life.signal.aborted && me === was) drawBar(errorText(T, err)); }
    button.disabled = false;
  }

  el.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    const d = b.dataset;
    if (d.person) { const p = call.people.find((x) => x.id === d.person); guest = false; keepProfile(p); begin(p, true); return; }
    if (d.whole) { whole(d.whole); return; }
    if (d.page) { turn(+d.page); return; }
    if (d.ics) {
      const r = call.rehearsals.find((x) => x.id === d.ics);
      saveFile(`rehearsal-${r.date}.ics`, "text/calendar", calendarLinks(T, call.title, r).ics);
      return;
    }
    const act = {
      retry: start,
      again: () => begin(me),
      who: () => { drawWho(me); part("who").querySelector("input").focus(); },
      other: () => { store.set(PROFILE, null); drawWho(); part("who").querySelector(".reh-names button, input").focus(); },
      type: () => toggleType(b),
      help: () => { const box = part("help"), open = !box.firstChild; box.innerHTML = open ? steps(calendarSteps()) : ""; b.setAttribute("aria-expanded", String(open)); },
      undo: () => { days = undo.pop(); drawCols(); drawMarked(); keepDraft(); },
      same: () => { const from = sameSource(); edit(() => { days = { ...days }; from.forEach(([to, x]) => { days[to] = [...days[x]]; }); }); },
      next: () => { turn(leaves.findIndex((_, i) => !seen.has(i))); part("times").scrollIntoView({ block: "start" }); },
      send: () => send(b),
      write: () => { words = true; drawTimes(status); part("times").scrollIntoView({ block: "start" }); el.querySelector("[data-note]").focus({ preventScroll: true }); },
      calendar: () => { words = false; drawTimes(status); part("times").scrollIntoView({ block: "start" }); },
    }[d.do];
    if (act) act();
  }, on);
  addEventListener("hashchange", start, on);
  start();
  return { destroy: () => life.abort() };
}
