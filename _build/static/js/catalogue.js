/* Works catalogue: search, categories, filters, sorting and the ensemble search.
 * The full catalogue is in the HTML; this only shows, hides and reorders rows.
 * Filter state lives in the address (?q=…&cat=…) so it is shareable and survives Back. */
const KEYS = ["q", "cat", "sort", "rec", "score", "int", "players", "maxdur", "year", "ens"];

export function mount(el, { t }) {
  const form = el.querySelector("form");
  const table = el.querySelector(".cat-table");
  const groups = [...table.querySelectorAll("tbody.cat-group")];
  const rows = [...table.querySelectorAll("tr.cat-row-w")];
  const home = new Map(rows.map((r) => [r, r.parentElement]));
  const countEl = el.querySelector(".cat-count");
  const empty = el.querySelector(".cat-empty");
  const notes = [...el.querySelectorAll("[data-cat-note]")];
  const ensBox = el.querySelector(".ens-result");
  let aliases = {};
  try { aliases = JSON.parse(document.getElementById("instrument-aliases").textContent); } catch { /* ignore */ }
  let flat = null;

  // -------- state from the address
  const params = new URLSearchParams(location.search);
  for (const k of KEYS) {
    const v = params.get(k);
    if (v == null) continue;
    const f = form.elements[k];
    if (!f) continue;
    if (f instanceof RadioNodeList) { [...f].forEach((r) => { r.checked = r.value === v; }); }
    else if (f.type === "checkbox") f.checked = v === "1";
    else f.value = v;
  }
  if (params.get("ens") || params.get("players") || params.get("maxdur") || params.get("year") || params.get("rec") || params.get("score") || params.get("int")) {
    el.querySelectorAll("details").forEach((d) => { if (d.querySelector("[name=ens]") ? params.get("ens") : true) d.open = true; });
  }

  function values() {
    const v = {};
    for (const k of KEYS) {
      const f = form.elements[k];
      if (!f) continue;
      if (f instanceof RadioNodeList) v[k] = f.value;
      else if (f.type === "checkbox") v[k] = f.checked ? "1" : "";
      else v[k] = f.value.trim();
    }
    return v;
  }

  function apply() {
    const v = values();
    const words = v.q.toLowerCase().split(/\s+/).filter(Boolean);
    let shown = 0;
    for (const r of rows) {
      const d = r.dataset;
      let ok = true;
      if (words.length && !words.every((w) => d.search.includes(w))) ok = false;
      if (ok && v.cat && !d.cats.split(" ").includes(v.cat)) ok = false;
      if (ok && v.rec && d.rec !== "1") ok = false;
      if (ok && v.score && d.score !== "1") ok = false;
      if (ok && v.int && d.int !== "1") ok = false;
      if (ok && v.players && Number(d.players) > Number(v.players)) ok = false;
      if (ok && v.maxdur && (!d.dur || Number(d.dur) > Number(v.maxdur))) ok = false;
      if (ok && v.year && d.year !== v.year) ok = false;
      r.hidden = !ok;
      if (ok) shown++;
    }
    order(v.sort || "newest");
    groups.forEach((g) => { g.hidden = ![...g.querySelectorAll("tr.cat-row-w")].some((r) => !r.hidden); });
    countEl.textContent = shown === 1 ? t("works.countOne") : t("works.count", { n: shown });
    empty.hidden = shown > 0;
    notes.forEach((n) => { n.hidden = !(v.cat === "" || v.cat === n.dataset.catNote); });
    ensemble(v.ens);
    const p = new URLSearchParams();
    for (const [k, val] of Object.entries(v)) if (val && !(k === "sort" && val === "newest")) p.set(k, val);
    const qs = p.toString();
    try { history.replaceState(history.state, "", location.pathname + (qs ? "?" + qs : "") + location.hash); } catch { /* sandboxed */ }
  }

  function order(sort) {
    if (sort === "newest" || sort === "oldest") {
      if (flat) { rows.forEach((r) => home.get(r).append(r)); flat.remove(); flat = null; }
      table.classList.remove("is-flat");
      const sorted = sort === "oldest" ? [...groups].reverse() : groups;
      sorted.forEach((g) => table.append(g));
      return;
    }
    if (!flat) { flat = document.createElement("tbody"); flat.className = "cat-flat"; table.append(flat); }
    table.classList.add("is-flat");
    const key = {
      title: (r) => r.dataset.title,
      duration: (r) => Number(r.dataset.dur || 1e9),
      size: (r) => Number(r.dataset.players || 0),
    }[sort];
    [...rows].sort((a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0)).forEach((r) => flat.append(r));
  }

  function parseEnsemble(text) {
    const found = {}, unknown = [];
    text.split(/[,、，;\/\n]+|\band\b|\s&\s/i).forEach((raw) => {
      let part = raw.trim().toLowerCase();
      if (!part) return;
      let n = 1;
      const m = part.match(/^(\d+)\s*(.+)$/) || part.match(/^(.+?)\s*[x×]\s*(\d+)$/);
      if (m) { if (/^\d+$/.test(m[1])) { n = +m[1]; part = m[2]; } else { n = +m[2]; part = m[1]; } }
      const id = aliases[part] || aliases[part.replace(/s$/, "")] || aliases[part.replace(/es$/, "")];
      if (id) found[id] = (found[id] || 0) + n; else unknown.push(raw.trim());
    });
    return { found, unknown };
  }

  function ensemble(text) {
    ensBox.replaceChildren();
    if (!text) return;
    const { found, unknown } = parseEnsemble(text);
    const exact = [], subset = [];
    for (const r of rows) {
      let req = {};
      try { req = JSON.parse(r.dataset.ens); } catch { continue; }
      const ids = Object.keys(req);
      if (!ids.length) continue;
      const fits = ids.every((i) => (found[i] || 0) >= req[i]);
      if (!fits) continue;
      const same = fits && Object.keys(found).every((i) => (req[i] || 0) === found[i]);
      (same ? exact : subset).push(r);
    }
    const list = (head, items) => {
      if (!items.length) return;
      const p = document.createElement("p"); p.textContent = head; ensBox.append(p);
      const ul = document.createElement("ul");
      items.forEach((r) => {
        const li = document.createElement("li");
        const a = r.querySelector(".c-title a").cloneNode(true);
        li.append(a, document.createTextNode(" — " + r.querySelector(".c-for").textContent));
        ul.append(li);
      });
      ensBox.append(ul);
    };
    list(t("works.ensembleExact"), exact);
    list(t("works.ensembleSubset"), subset);
    if (!exact.length && !subset.length && Object.keys(found).length) {
      const p = document.createElement("p"); p.textContent = t("works.ensembleNone"); ensBox.append(p);
    }
    if (unknown.length) {
      const p = document.createElement("p"); p.className = "note"; p.textContent = t("works.ensembleUnknown", { list: unknown.join(", ") }); ensBox.append(p);
    }
  }

  let timer;
  form.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(apply, 120); });
  form.addEventListener("change", apply);
  form.addEventListener("reset", () => setTimeout(apply, 0));
  apply();
  return { destroy() { clearTimeout(timer); } };
}
