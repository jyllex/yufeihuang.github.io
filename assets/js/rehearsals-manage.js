/* Rehearsal times, the owner's page (/rehearsals/manage/): the pieces, who has answered,
 * when everyone is free, and the day-by-day view laid out like a full score — players
 * above one another, time from left to right, the shared time along the bottom.
 * The owner's key arrives once in the private link (#key=…) and stays in this browser. */
import { PLACES, connect, copy, dateText, dayText, errorText, esc, hoursText, keepHash, key, lanes, nextDay, overlaps, pageData, placeText,
  rehearsalLine, ruler, span, store, timeOptions, together, tokyoToday, unpack, weekdayOf } from "./rehearsals-lib.js?v=c683186d96";

const KEY = "yh-reh-key";
const SHOWN = 8;

export function mount(el, { announce }) {
  const D = pageData(), { T } = D, send = connect(D);
  const life = new AbortController(), on = { signal: life.signal };
  const title = document.querySelector("[data-reh-title]"), plainTitle = title.textContent;
  let secret = null, call, answers, counted, min = 4, all = false, picked = null, form = null, visit = 0;

  const api = (a, body) => send(a, { key: secret, ...body });
  const name = (id) => call.people.find((p) => p.id === id)?.name || "";
  const listText = (names) => names.join(T("comma"));
  const performerUrl = (lang, extra = "") => new URL(`${lang === "en" ? "" : lang + "/"}rehearsals/${D.demo ? "index.html" : ""}`, new URL(D.root, location.href)).href + `#c=${call.id}${extra}`;
  const head = (text) => { title.textContent = text || plainTitle; };
  const wait = () => { el.innerHTML = `<div class="reh-wait" role="status">${T("loading")}</div>`; };

  /* ---------------------------------------------------------------- which view */
  async function route() {
    const mine = ++visit, q = new URLSearchParams(location.hash.slice(1));
    if (q.get("key")) {
      store.set(KEY, q.get("key"));
      secret = q.get("key");
      history.replaceState(history.state, "", location.pathname + location.search);
      q.delete("key");
    }
    keepHash();
    secret = secret || (D.demo ? "demo" : store.get(KEY));
    if (!secret) { drawKey(); return; }
    const id = q.get("c") || q.get("edit");
    form = null;
    wait();
    try {
      if (id) {
        const got = await api("full", { c: id });
        if (mine !== visit || life.signal.aborted) return;
        ({ call, answers } = got);
        counted = new Set(call.people.filter((p) => answers[p.id]).map((p) => p.id));
        all = false; picked = null;
        if (q.has("edit")) drawForm(); else drawCall();
      } else if (q.has("new")) { call = null; drawForm(); } else {
        const got = await api("list");
        if (mine === visit && !life.signal.aborted) drawList(got.calls);
      }
    } catch (err) {
      if (mine !== visit || life.signal.aborted) return;
      if (err.code === "key") { secret = null; store.set(KEY, null); drawKey(errorText(T, err)); return; }
      head();
      el.innerHTML = `<div class="reh-message"><p>${esc(errorText(T, err))}</p><p><button type="button" class="action" data-do="retry">${T("retry")}</button></p></div>`;
    }
  }
  function drawKey(problem) {
    head();
    el.innerHTML = `<form class="reh-message" data-form="key"><p>${esc(problem || T("m.needKey"))}</p>
      <label class="field field-wide"><span class="field-label">${T("m.key")}</span><input type="password" name="key" required autocomplete="off"></label>
      <p><button class="action">${T("m.open")}</button></p></form>`;
  }

  /* ---------------------------------------------------------------- all pieces */
  const answeredText = (people) => T("m.answered", { n: people.filter((p) => p.answered).length, all: people.length });
  function drawList(calls) {
    head();
    el.innerHTML = `<p class="actions reh-top"><a class="action action-primary" href="#new">${T("m.new")}</a></p>
      ${calls.length ? `<ul class="reh-list">${calls.map((c) => `<li><a href="#c=${c.id}">${esc(c.title)}</a><span>${answeredText(c.people)}</span><span class="reh-sub">${dateText(D, c.dates[0])}${c.dates.length > 1 ? ` – ${dateText(D, c.dates[c.dates.length - 1])}` : ""}</span></li>`).join("")}</ul>`
        : `<p class="reh-empty">${T("m.empty")}</p>`}
      ${D.demo ? "" : `<p class="reh-foot"><button type="button" class="link-button" data-do="forget">${T("m.forget")}</button></p>`}`;
  }

  /* ---------------------------------------------------------------- one piece */
  function drawCall() {
    head(call.title);
    const missing = call.people.filter((p) => !answers[p.id]);
    el.innerHTML = `<p class="running-head"><a href="#">${T("m.all")}</a><a href="#edit=${call.id}">${T("m.edit")}</a></p>
      <section class="reh-part"><h2 class="section-head">${T("m.invite")}</h2>
        <div class="reh-invite"><label class="field"><span class="field-label">${T("m.language")}</span><select data-lang>${["ja", "en", "zh"].map((l) => `<option value="${l}">${{ ja: "日本語", en: "English", zh: "中文" }[l]}</option>`).join("")}</select></label>
        <button type="button" class="action" data-copy-text="link">${T("m.copyLink")}</button><button type="button" class="action" data-copy-text="invite">${T("m.copyInvite")}</button>${call.rehearsals.length ? `<button type="button" class="action" data-copy-text="set">${T("m.copySet")}</button>` : ""}
        <a class="reh-see" href="${esc(performerUrl(D.lang))}">${T("m.see")}</a></div></section>
      <div data-part="set"></div>
      <section class="reh-part"><h2 class="section-head">${T("m.players")}</h2>
        <p class="reh-how">${missing.length ? T("m.waiting", { names: esc(listText(missing.map((p) => p.name))) }) : T("m.allIn")}</p>
        <ul class="reh-people is-owner">${call.people.map((p) => { const a = answers[p.id]; return `<li><label class="check"><input type="checkbox" data-count="${p.id}"${counted.has(p.id) ? " checked" : ""}${a ? "" : " disabled"}><span><span class="reh-name">${esc(p.name)}</span> <span class="reh-sub">${esc(p.part)}</span></span></label>
          <span class="reh-state">${a ? T("m.answeredOn", { date: dateText(D, new Date(Date.parse(a.at) + 324e5).toISOString().slice(0, 10)) }) : T("m.noAnswer")}${a?.note ? `<q>${esc(a.note)}</q>` : ""}</span>
          <a href="${esc(performerUrl(D.lang, `&p=${p.id}`))}">${a ? T("m.change") : T("m.enter")}</a></li>`; }).join("")}</ul></section>
      <section class="reh-part" data-part="free"></section>
      <section class="reh-part" data-part="score"></section>`;
    drawSet(); drawFree(); drawScore();
  }
  const part = (n) => el.querySelector(`[data-part="${n}"]`);
  const ids = () => call.people.map((p) => p.id).filter((id) => counted.has(id));

  function drawSet() {
    part("set").innerHTML = call.rehearsals.length ? `<section class="reh-part"><h2 class="section-head">${T("setHead")}</h2><ul class="reh-set">${call.rehearsals.map((r) => {
      const l = rehearsalLine(D, r);
      return `<li><span class="reh-day">${l.day}</span><span class="reh-time">${l.time}</span><span>${esc(l.place)}</span><span class="reh-links"><button type="button" class="link-button" data-unset="${r.id}" aria-label="${esc(T("m.unsetFor", { day: l.day }))}">${T("m.unset")}</button></span></li>`;
    }).join("")}</ul></section>` : "";
  }

  function drawFree() {
    const who = ids(), box = part("free");
    const lengths = [2, 3, 4, 5, 6, 8, 10, 12];
    const top = `<h2 class="section-head">${T("m.free")}</h2>`;
    if (!who.length) { box.innerHTML = `${top}<p class="reh-empty">${T("m.noneYet")}</p>`; return; }
    const { everyone, best, list } = overlaps(call, answers, who, min, tokyoToday());
    const say = everyone ? (who.length === call.people.length ? T("m.freeAll", { n: who.length }) : T("m.freeSome", { n: who.length, all: call.people.length }))
      : best ? T("m.closest", { n: who.length, best }) : T("m.nothing");
    box.innerHTML = `${top}<div class="reh-ask"><label class="field field-inline"><span class="field-label">${T("m.length")}</span><select data-min>${lengths.map((n) => `<option value="${n}"${n === min ? " selected" : ""}>${hoursText(T, n)}</option>`).join("")}</select></label></div>
      <p class="reh-how" role="status">${say}</p>
      <ol class="reh-found${everyone ? " is-everyone" : ""}">${list.slice(0, all ? list.length : SHOWN).map((f, i) => { const out = who.filter((id) => !f.who.includes(id)).map(name); return `<li><span class="reh-day">${dateText(D, f.date)}</span><span class="reh-time">${span(f.a, f.b)}</span><span class="reh-where">${placeText(T, f.bits)}${out.length ? `<span class="reh-sub">${T("m.without", { names: esc(listText(out)) })}</span>` : ""}</span>
        <button type="button" class="action" data-pick="${i}" aria-expanded="${picked === i}">${T("m.pick")}</button>${picked === i ? pickForm(f) : ""}</li>`; }).join("")}</ol>
      ${list.length > SHOWN && !all ? `<p><button type="button" class="link-button" data-do="all">${T("m.showAll", { n: list.length })}</button></p>` : ""}`;
    box.found = list;
  }
  const pickForm = (f) => `<form class="reh-type" data-form="pick">
    <label class="field"><span class="field-label">${T("from")}</span><select name="a">${timeOptions(f.a, f.b - 1, f.a)}</select></label>
    <label class="field"><span class="field-label">${T("to")}</span><select name="b">${timeOptions(f.a + 1, f.b, Math.min(f.b, f.a + min))}</select></label>
    <label class="field"><span class="field-label">${T("place")}</span><select name="p">${PLACES.filter((p) => p.bit & f.bits).map((p) => `<option value="${p.id}">${T(p.id)}</option>`).join("")}</select></label>
    <label class="field"><span class="field-label">${T("m.room")}</span><input type="text" name="room" maxlength="60"></label>
    <span class="reh-type-do"><button class="action action-primary">${T("m.set")}</button></span></form>`;

  function drawScore() {
    const today = tokyoToday(), who = ids(), n = call.to - call.from, box = part("score");
    const days = call.dates.filter((d) => d >= today), shown = call.people.filter((p) => answers[p.id]);
    if (!shown.length) { box.innerHTML = ""; return; }
    const say = (label, day) => `${label}: ${dayText(T, day, call.from, call.to) || T("nothing")}`;
    box.innerHTML = `<h2 class="section-head">${T("m.score")}</h2>${key(T)}
      <div class="reh-score" style="--n:${n}"><div class="reh-tools">${ruler(call.from, call.to)}</div>${days.map((d) => {
        const rows = shown.map((p) => [p, unpack(answers[p.id].times[d])]);
        const none = rows.every(([, day]) => !day.some(Boolean));
        const sum = together(answers, who, d);
        return `<section class="reh-system${none ? " is-none" : ""}"><h3 class="reh-day">${dateText(D, d)}</h3>${none ? `<p class="reh-text is-empty">${T("m.noneFree")}</p>` : `<ul>${rows.map(([p, day]) => `<li class="${counted.has(p.id) ? "" : "is-out"}"><span class="reh-name">${esc(p.name)}</span><span class="reh-strip" role="img" aria-label="${esc(say(p.name, day))}">${lanes(day, call.from, call.to)}</span></li>`).join("")}
          <li class="is-sum"><span class="reh-name">${T("m.together")}</span><span class="reh-strip" role="img" aria-label="${esc(say(T("m.together"), sum))}">${lanes(sum, call.from, call.to)}</span></li></ul>`}</section>`;
      }).join("")}</div>`;
  }

  /* ---------------------------------------------------------------- what to send people */
  async function copyFor(b) {
    const lang = el.querySelector("[data-lang]").value, L = D.say(lang), kind = b.dataset.copyText;
    const url = performerUrl(lang);
    const lines = call.rehearsals.map((r) => { const l = rehearsalLine(D, r, lang); return `${l.day} ${l.time} ${l.place}`; }).join("\n");
    const text = kind === "link" ? url : L(kind === "invite" ? "msg.invite" : "msg.set", { title: call.title, url, lines });
    const ok = await copy(text), before = b.dataset.label || b.textContent;
    b.dataset.label = before;
    b.textContent = ok ? T("m.copied") : T("m.notCopied");
    announce(b.textContent);
    setTimeout(() => { b.textContent = before; }, 1600);
  }

  /* ---------------------------------------------------------------- a new piece, or changing one */
  function drawForm() {
    const c = call, first = c ? c.dates[0] : nextDay(tokyoToday()), last = c ? c.dates[c.dates.length - 1] : Array(13).fill(0).reduce(nextDay, first);
    form = { first, last, days: c ? new Set(c.dates.map(weekdayOf)) : new Set([0, 1, 2, 3, 4, 5, 6]), off: new Set() };
    if (c) candidates().forEach((d) => { if (!c.dates.includes(d)) form.off.add(d); });
    const people = c ? c.people : [{ name: "Yufei Huang", part: T("m.composer") }, {}, {}, {}];
    head(c ? c.title : T("m.new"));
    el.innerHTML = `<p class="running-head"><a href="${c ? `#c=${c.id}` : "#"}">${c ? T("m.back") : T("m.all")}</a></p>
      <form class="reh-form" data-form="save">
      <label class="field field-wide"><span class="field-label">${T("m.piece")}</span><input type="text" name="title" required maxlength="120" list="reh-works" value="${esc(c?.title)}"></label>
      <datalist id="reh-works">${D.works.map((w) => `<option value="${esc(w)}">`).join("")}</datalist>
      <fieldset><legend class="small-head">${T("m.players")}</legend><p class="reh-how">${T("m.playersHow")}</p><ul class="reh-edit">${people.map(personRow).join("")}</ul>
        <p><button type="button" class="link-button" data-do="add">${T("m.add")}</button></p></fieldset>
      <fieldset><legend class="small-head">${T("m.dates")}</legend>
        <div class="reh-range"><label class="field"><span class="field-label">${T("m.first")}</span><input type="date" name="first" required value="${first}"></label>
        <label class="field"><span class="field-label">${T("m.last")}</span><input type="date" name="last" required value="${last}"></label>
        <span class="reh-weekdays">${D.weekdays[D.lang].map((w, i) => `<label class="chip"><input type="checkbox" data-weekday="${i}"${form.days.has(i) ? " checked" : ""}><span>${w}</span></label>`).join("")}</span></div>
        <div data-part="dates" role="group" aria-label="${T("m.dates")}"></div>
        <div class="reh-range"><label class="field"><span class="field-label">${T("m.from")}</span><select name="from">${timeOptions(0, 46, c ? c.from : 18, 2)}</select></label>
        <label class="field"><span class="field-label">${T("m.to")}</span><select name="to">${timeOptions(2, 48, c ? c.to : 44, 2)}</select></label></div></fieldset>
      <label class="field field-wide"><span class="field-label">${T("m.note")}</span><input type="text" name="note" maxlength="600" value="${esc(c?.note)}"></label>
      <p class="actions"><button class="action action-primary">${c ? T("m.save") : T("m.create")}</button>${c ? `<button type="button" class="link-button" data-do="delete">${T("m.delete")}</button>` : ""}</p>
      <p class="reh-problem" role="alert"></p></form>`;
    drawDates();
  }
  const personRow = (p = {}) => `<li data-id="${p.id || ""}"><label class="field"><span class="field-label">${T("name")}</span><input type="text" name="pname" maxlength="60" value="${esc(p.name)}"></label>
    <label class="field"><span class="field-label">${T("part")}</span><input type="text" name="ppart" maxlength="60" value="${esc(p.part)}"></label><button type="button" class="link-button" data-do="drop">${T("m.drop")}</button></li>`;
  function candidates() {
    const out = [];
    if (form.first && form.last) for (let d = form.first; d <= form.last && out.length < 200; d = nextDay(d)) if (form.days.has(weekdayOf(d))) out.push(d);
    return out;
  }
  const chosen = () => candidates().filter((d) => !form.off.has(d));
  function drawDates() {
    const list = candidates(), n = chosen().length;
    part("dates").innerHTML = list.length ? `<p class="reh-how">${T("m.datesHow", { n })}</p><div class="reh-dates">${list.map((d) => `<button type="button" data-date="${d}" aria-pressed="${!form.off.has(d)}">${dateText(D, d)}</button>`).join("")}</div>` : `<p class="reh-how">${T("m.datesNone")}</p>`;
  }
  async function saveForm(f) {
    const v = f.elements, problem = f.querySelector(".reh-problem"), button = f.querySelector(".action-primary");
    const people = [...f.querySelectorAll(".reh-edit li")].map((li) => ({ id: li.dataset.id, name: li.querySelector("[name=pname]").value.trim(), part: li.querySelector("[name=ppart]").value.trim() })).filter((p) => p.name);
    const dates = chosen(), from = +v.from.value, to = +v.to.value;
    problem.textContent = !dates.length ? T("m.datesNone") : dates.length > 62 ? T("m.datesMany") : to <= from ? T("order") : "";
    if (problem.textContent) return;
    button.disabled = true;
    try {
      const out = await api("save", { call: { id: call?.id, title: v.title.value, note: v.note.value, people, dates, from, to } });
      if (!life.signal.aborted) location.hash = `c=${out.call.id}`;
    } catch (err) { problem.textContent = errorText(T, err); button.disabled = false; }
  }
  async function saveRehearsals(list) {
    try { call = (await api("rehearsals", { c: call.id, rehearsals: list })).call; } catch (err) { announce(errorText(T, err)); part("free").querySelector(".reh-how").textContent = errorText(T, err); return; }
    picked = null;
    drawCall();
    (part("set").querySelector("h2") || el.querySelector("h2")).scrollIntoView({ block: "center" });
    announce(T("m.saved"));
  }

  /* ---------------------------------------------------------------- events */
  el.addEventListener("submit", (e) => {
    e.preventDefault();
    const f = e.target, v = f.elements;
    if (f.dataset.form === "key") { secret = v.key.value.trim(); store.set(KEY, secret); route(); }
    if (f.dataset.form === "save") saveForm(f);
    if (f.dataset.form === "pick") {
      const a = +v.a.value, b = +v.b.value, spot = part("free").found[picked];
      if (b <= a) { v.b.setCustomValidity(T("order")); v.b.reportValidity(); v.b.setCustomValidity(""); return; }
      f.querySelector("button").disabled = true;
      saveRehearsals([...call.rehearsals, { date: spot.date, from: a, to: b, place: v.p.value, room: v.room.value }]);
    }
  }, on);
  el.addEventListener("change", (e) => {
    const t = e.target;
    if (t.matches("[data-count]")) { t.checked ? counted.add(t.dataset.count) : counted.delete(t.dataset.count); picked = null; drawFree(); drawScore(); }
    if (t.matches("[data-min]")) { min = +t.value; picked = null; drawFree(); el.querySelector("[data-min]").focus(); }
    if (form && (t.name === "first" || t.name === "last")) { form[t.name] = t.value; drawDates(); }
    if (form && t.dataset.weekday) { t.checked ? form.days.add(+t.dataset.weekday) : form.days.delete(+t.dataset.weekday); drawDates(); }
  }, on);
  el.addEventListener("click", async (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    const d = b.dataset;
    if (d.copyText) copyFor(b);
    else if (d.date) { const off = form.off.has(d.date); off ? form.off.delete(d.date) : form.off.add(d.date); drawDates(); el.querySelector(`[data-date="${d.date}"]`).focus(); }
    else if (d.pick) { picked = picked === +d.pick ? null : +d.pick; drawFree(); (el.querySelector("[data-form=pick] select") || el.querySelector(`[data-pick="${d.pick}"]`)).focus(); }
    else if (d.unset) { b.disabled = true; saveRehearsals(call.rehearsals.filter((r) => r.id !== d.unset)); }
    else if (d.do === "retry") route();
    else if (d.do === "all") { all = true; drawFree(); }
    else if (d.do === "forget") { store.set(KEY, null); secret = null; route(); }
    else if (d.do === "add") { const ul = el.querySelector(".reh-edit"); ul.insertAdjacentHTML("beforeend", personRow()); ul.lastElementChild.querySelector("input").focus(); }
    else if (d.do === "drop") b.closest("li").remove();
    else if (d.do === "delete") { b.outerHTML = `<span class="reh-sure">${T("m.sure")} <button type="button" class="action" data-do="delete-yes">${T("m.deleteYes")}</button> <button type="button" class="link-button" data-do="delete-no">${T("m.deleteNo")}</button></span>`; el.querySelector('[data-do="delete-no"]').focus(); }
    else if (d.do === "delete-no") b.closest(".reh-sure").outerHTML = `<button type="button" class="link-button" data-do="delete">${T("m.delete")}</button>`;
    else if (d.do === "delete-yes") {
      b.disabled = true;
      try { await api("remove", { c: call.id }); location.hash = ""; } catch (err) { el.querySelector(".reh-problem").textContent = errorText(T, err); b.disabled = false; }
    }
  }, on);
  addEventListener("hashchange", route, on);
  route();
  return { destroy: () => life.abort() };
}
