/* Preview builds only: runs Code.gs (appended below by the build) in the browser against a
 * stand-in for Google's storage, with invented players, so both pages can be tried out
 * without a server. Nothing leaves the browser. */
const STORE = "yh-reh-demo-2";
let box = {};
try { box = JSON.parse(localStorage.getItem(STORE)) || {}; } catch { /* memory only */ }
const save = () => { try { localStorage.setItem(STORE, JSON.stringify(box)); } catch { /* memory only */ } };
const PropertiesService = { getScriptProperties: () => ({
  getProperty: (k) => box[k] ?? null, getProperties: () => ({ ...box }),
  setProperty: (k, v) => { box[k] = String(v); save(); }, deleteProperty: (k) => { delete box[k]; save(); } }) };
const LockService = { getScriptLock: () => ({ waitLock() {}, tryLock: () => true, releaseLock() {} }) };
const Utilities = { newBlob: (data, type, name) => ({ data, type, name }), formatDate: (d) => new Date(+d + 324e5).toISOString().slice(0, 16).replace("T", " "), getUuid: () => Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16)).join("") };
const ContentService = { MimeType: { JSON: "json" }, createTextOutput: (s) => ({ text: s, setMimeType() { return this; } }) };
const Logger = { log() {} };
const MailApp = { sendEmail() {}, getRemainingDailyQuota: () => 100 };

function seed() {
  const day = (n) => new Date(Date.now() + 9 * 36e5 + n * 864e5).toISOString().slice(0, 10);
  const dates = Array.from({ length: 10 }, (_, i) => day(i + 6));
  const people = [["owner", "Yufei Huang", "composer"], ["p1", "Aoki (demo)", "violin"], ["p2", "Mori (demo)", "violin"], ["p3", "Kubo (demo)", "viola"]]
    .map(([id, name, part]) => ({ id, name, part }));
  const t = (spec) => Object.fromEntries(Object.entries(spec).map(([d, list]) => {
    const a = Array(48).fill(0);
    for (const [from, to, bits] of list) for (let i = from * 2; i < to * 2; i++) a[i] |= bits;
    return [dates[d], a.join("")];
  }));
  const at = new Date().toISOString();
  const put = (k, v) => { box[k] = JSON.stringify(v); };
  put("call:demoquartet1", { id: "demoquartet1", title: "Demo piece for string quartet", note: "", created: at, dates, from: 18, to: 44, size: 5, people, rehearsals: [] });
  remember([...people, { id: "p5", name: "Tani (demo)", part: "clarinet" }, { id: "p6", name: "Hara (demo)", part: "piano" }]);
  put("ans:demoquartet1:owner", { note: "", at, times: t({ 0: [[10, 21, 3]], 1: [[10, 21, 3]], 2: [[13, 21, 3]], 4: [[10, 18, 3]], 5: [[9, 21, 3]], 7: [[13, 20, 3]], 8: [[10, 21, 3]] }) });
  put("ans:demoquartet1:p1", { note: "Coming from another rehearsal on the first day, may be 10 minutes late.", at, times: t({ 0: [[13, 18, 3]], 1: [[9, 12, 2], [14, 17, 3]], 2: [[17, 21, 1]], 5: [[13, 18.5, 3]], 7: [[10, 16, 1]], 8: [[13, 19, 3]] }) });
  put("ans:demoquartet1:p2", { note: "", at, times: t({ 0: [[10, 16.5, 3]], 1: [[14, 21, 1]], 3: [[10, 15, 3]], 5: [[12, 17, 1], [17, 20, 3]], 8: [[10, 16, 3]] }) });
  put("ans:demoquartet1:p3", { note: "", at, times: t({ 0: [[12, 17, 3]], 1: [[15, 19, 3]], 2: [[13, 20, 3]], 5: [[14, 20, 3]], 7: [[13, 17, 2]], 8: [[12.5, 15.5, 1], [16, 20, 3]] }) });
  save();
}

export async function call(message) {
  await new Promise((r) => setTimeout(r, 250));
  box.ownerKey = "demo";
  if (!box.seeded) { seed(); box.seeded = "1"; save(); }
  return JSON.parse(doPost({ postData: { contents: JSON.stringify(message) } }).text);
}
