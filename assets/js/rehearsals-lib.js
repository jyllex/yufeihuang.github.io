/* Rehearsal times: what the performers' page and the owner's page share.
 * A day is an array of 48 half hours from midnight; each holds a sum of place bits. */
export const SLOTS = 48;
export const PLACES = [{ id: "sengawa", bit: 1 }, { id: "chofu", bit: 2 }];
export const BOTH = 3;

export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
export const clock = (s) => `${s >> 1}:${s & 1 ? "30" : "00"}`;
export const span = (a, b) => `${clock(a)}–${clock(b)}`;
export const blankDay = () => new Array(SLOTS).fill(0);
export const unpack = (s) => (s ? [...s].map(Number) : blankDay());
export const pack = (day) => day.join("");
export const tokyoToday = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Tokyo" }).format(new Date());

export const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { /* private mode */ } },
};

/* ---------------------------------------------------------------- page data, words, dates */
export function pageData() {
  const D = JSON.parse(document.getElementById("reh-data").textContent);
  const say = (lang) => (key, vars = {}) => (D.strings[lang][key] ?? key).replace(/\{(\w+)\}/g, (_, k) => (k in vars ? vars[k] : `{${k}}`));
  return { ...D, say, T: say(D.lang) };
}
export function dateText(D, iso, lang = D.lang) {
  const [y, m, d] = iso.split("-").map(Number);
  const wd = D.weekdays[lang][(new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7];
  return lang === "en" ? `${wd} ${d} ${D.months[m - 1]}` : `${m}月${d}日（${wd}）`;
}
export const weekdayOf = (iso) => (new Date(iso + "T00:00:00Z").getUTCDay() + 6) % 7;      // 0 = Monday
export const nextDay = (iso) => new Date(Date.parse(iso + "T00:00:00Z") + 864e5).toISOString().slice(0, 10);
export const placeText = (T, bits) => (bits === BOTH ? T("either") : T(bits === 1 ? "sengawa" : "chofu"));
export const hoursText = (T, slots) => T("hours", { n: slots / 2 });

export const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => (b % 36).toString(36)).join("");
/* 渡辺 優月, 渡辺優月 and 渡辺　優月 are one person. */
export const plainName = (s) => String(s).normalize("NFKC").replace(/\s+/g, "").toLowerCase();
/* A part is an instrument's id where we have one, so everyone reads it in their own language. */
export const partText = (D, part) => D.instruments[part]?.[D.lang] || (part === "composer" ? D.say(D.lang)("composer") : part || "");
export function partId(D, text) {
  const t = text.trim().toLowerCase();
  return Object.keys(D.instruments).find((id) => Object.values(D.instruments[id]).some((n) => n.toLowerCase() === t)) || text.trim();
}

/* ---------------------------------------------------------------- the server */
export function connect(D) {
  let demo;
  return async function api(a, body = {}) {
    let out;
    if (D.demo) {
      demo ??= import(new URL("rehearsals-demo.js?v=92af57e96d", import.meta.url));
      out = await (await demo).call({ a, ...body });
    } else {
      if (!D.endpoint) throw Object.assign(new Error("closed"), { code: "closed" });
      try {
        // A plain-text body keeps this a simple request, which Apps Script can answer.
        const res = await fetch(D.endpoint, { method: "POST", body: JSON.stringify({ a, ...body }), credentials: "omit", signal: AbortSignal.timeout?.(30000) });
        out = await res.json();
      } catch { throw Object.assign(new Error("offline"), { code: "offline" }); }
    }
    if (out.error) throw Object.assign(new Error(out.error), { code: out.error });
    return out;
  };
}
export const errorText = (T, err) => {
  const key = `err.${err.code || "server"}`, s = T(key);
  return s === key ? T("err.server") : s;
};

/* ---------------------------------------------------------------- drawing */
export function runs(day, from, to, value) {
  const out = [];
  for (let i = from; i < to; i++) {
    const v = value(day[i]);
    const last = out[out.length - 1];
    if (!v) continue;
    if (last && last[1] === i && last[2] === v) last[1] = i + 1;
    else out.push([i, i + 1, v]);
  }
  return out;
}
/* Two lanes, Sengawa above Chofu; the marked stretches lie in them. */
export const lanes = (day, from, to) => PLACES.map((p) =>
  `<span class="lane lane-${p.id}">${runs(day, from, to, (v) => v & p.bit).map(([a, b]) => `<i style="--a:${a - from};--b:${b - from}"></i>`).join("")}</span>`).join("");
export const ruler = (from, to) => {
  const step = to - from > 30 ? 4 : 2;
  let out = "";
  for (let s = from + (from & 1); s < to; s += step) out += `<span style="--a:${s - from}">${s >> 1}</span>`;
  return `<div class="reh-ruler" aria-hidden="true">${out}</div>`;
};
export const dayText = (T, day, from, to) => runs(day, from, to, (v) => v).map(([a, b, v]) => `${span(a, b)} ${placeText(T, v)}`).join(T("sep"));
export const timeOptions = (from, to, chosen, step = 1) => {
  let out = "";
  for (let s = from; s <= to; s += step) out += `<option value="${s}"${s === chosen ? " selected" : ""}>${clock(s)}</option>`;
  return out;
};
export const key = (T) => `<p class="reh-key"><span><i class="swatch swatch-sengawa"></i>${T("sengawa")}</span><span><i class="swatch swatch-chofu"></i>${T("chofu")}</span></p>`;

/* ---------------------------------------------------------------- the calendar: days across, hours down
 * At most seven days to a page, broken at Mondays; short weeks share a page. It is sized to fit
 * one phone screen, so the hours are always in view beside the days. */
export function pages(dates) {
  const weeks = [];
  dates.forEach((d, i) => {
    const monday = Date.parse(d + "T00:00:00Z") - weekdayOf(d) * 864e5;
    if (i && weeks[weeks.length - 1].monday === monday) weeks[weeks.length - 1].days.push(d);
    else weeks.push({ monday, days: [d] });
  });
  const out = [];
  for (const { days } of weeks) {
    const last = out[out.length - 1];
    if (last && last.length + days.length <= 7) last.push(...days); else out.push([...days]);
  }
  return out;
}
const short = (D, iso) => { const [, m, d] = iso.split("-").map(Number); return D.lang === "en" ? `${d} ${D.months[m - 1].slice(0, 3)}` : `${m}月${d}日`; };
export const pageText = (D, days) => (days.length === 1 ? dateText(D, days[0]) : `${short(D, days[0])} – ${short(D, days[days.length - 1])}`);
/* cells(date) gives a column's two lanes; head is the attribute that makes the day's name a button. */
export function calendar(D, call, days, cells, head) {
  const n = call.to - call.from;
  let hours = "";
  for (let s = call.from; s <= call.to; s += 2) hours += `<span style="--a:${s - call.from}">${s >> 1}</span>`;
  return `<div class="wk" style="--n:${n};--days:${days.length}"><div class="wk-heads">${days.map((d) => {
    const we = weekdayOf(d);
    return `<button type="button" ${head}="${d}" aria-label="${esc(dateText(D, d))}"${we === 6 ? ' class="is-sunday"' : ""}><span>${D.weekdays[D.lang][we].replace("周", "")}</span><b>${+d.slice(8)}</b></button>`;
  }).join("")}</div><div class="wk-hours" aria-hidden="true">${hours}</div><div class="wk-cols" aria-hidden="true">${days.map((d) => `<div class="wk-col" data-col="${d}">${cells(d)}</div>`).join("")}</div></div>`;
}
/* How many of these people are free in each half hour, per place. */
export function headcount(answers, ids, date) {
  const days = ids.map((id) => unpack(answers[id]?.times[date]));
  return PLACES.map(({ bit }) => blankDay().map((_, i) => days.filter((d) => d[i] & bit).length));
}
export const pager = (T, D, all, at) => (all.length < 2 ? "" : `<div class="wk-pager" style="--days:${all[at].length}"><button type="button" class="action" data-page="${at - 1}"${at ? "" : " disabled"} aria-label="${esc(T("earlier"))}">‹</button><span>${pageText(D, all[at])}</span><button type="button" class="action" data-page="${at + 1}"${at < all.length - 1 ? "" : " disabled"} aria-label="${esc(T("later"))}">›</button></div>`);

/* ---------------------------------------------------------------- when are they all free?
 * Slide a window of the wanted length along every day, for each place, and note who is free
 * all the way through. Neighbouring windows with the same people join into one stretch. */
export function overlaps(call, answers, ids, min, today = "") {
  const found = [];
  for (const date of call.dates) {
    if (date < today) continue;
    const days = ids.map((id) => unpack(answers[id]?.times[date]));
    for (const { bit } of PLACES) {
      let open = null;
      for (let s = call.from; s + min <= call.to; s++) {
        const who = ids.filter((_, k) => { for (let i = s; i < s + min; i++) if (!(days[k][i] & bit)) return false; return true; });
        const same = who.join();
        if (open && open.same === same && who.length) { open.b = s + min; continue; }
        open = who.length ? { date, a: s, b: s + min, bits: bit, who, same } : null;
        if (open) found.push(open);
      }
    }
  }
  const best = found.reduce((n, f) => Math.max(n, f.who.length), 0);
  const merged = [];
  for (const f of found) {
    if (f.who.length !== best) continue;
    const twin = merged.find((g) => g.date === f.date && g.a === f.a && g.b === f.b && g.same === f.same);
    if (twin) twin.bits |= f.bits; else merged.push(f);
  }
  merged.sort((x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : x.a - y.a || x.bits - y.bits));
  return { everyone: best > 0 && best === ids.length, best, list: merged };
}
export function together(answers, ids, date) {
  const days = ids.map((id) => unpack(answers[id]?.times[date]));
  return blankDay().map((_, i) => (days.length ? days.reduce((v, d) => v & d[i], BOTH) : 0));
}

/* ---------------------------------------------------------------- calendar (Japan has no summer time: UTC+9) */
const stamp = (date, s) => new Date(Date.parse(`${date}T00:00:00+09:00`) + s * 18e5).toISOString().replace(/[-:]|\.\d+/g, "");
const icsText = (s) => String(s).replace(/([\\;,])/g, "\\$1").replace(/\n/g, "\\n");
export function calendarLinks(T, title, r) {
  const name = T("calName", { title }), where = [T(r.place), r.room].filter(Boolean).join(" ");
  const a = stamp(r.date, r.from), b = stamp(r.date, r.to);
  const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//yufeihuang.art//rehearsals//EN", "BEGIN:VEVENT", `UID:reh-${r.id}@yufeihuang.art`,
    `DTSTAMP:${a}`, `DTSTART:${a}`, `DTEND:${b}`, `SUMMARY:${icsText(name)}`, `LOCATION:${icsText(where)}`, "END:VEVENT", "END:VCALENDAR", ""].join("\r\n");
  const q = new URLSearchParams({ action: "TEMPLATE", text: name, dates: `${a}/${b}`, location: where });
  return { ics, google: "https://calendar.google.com/calendar/render?" + q };
}
export function saveFile(name, type, content) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
export const rehearsalLine = (D, r, lang = D.lang) => {
  const T = D.say(lang), place = [T(r.place), r.room].filter(Boolean).join(lang === "en" ? ", " : " ");
  return { day: dateText(D, r.date, lang), time: span(r.from, r.to), place };
};
export async function copy(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch {
    const ta = Object.assign(document.createElement("textarea"), { value: text });
    ta.style.cssText = "position:fixed;opacity:0";
    document.body.append(ta); ta.select();
    let ok = false;
    try { ok = document.execCommand("copy"); } catch { /* not allowed */ }
    ta.remove();
    return ok;
  }
}
/* Keep the code in the address when the visitor changes language. */
export function keepHash() {
  document.querySelectorAll("#page [data-lang-switch]").forEach((a) => { a.hash = location.hash; });
}
