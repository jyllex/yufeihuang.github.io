/* Rehearsal times for www.yufeihuang.art — the part that remembers.
 *
 * The website is static and cannot store anything, so this small script does, inside the
 * owner's own Google account (Google Apps Script, deployed as a web app). It keeps the times
 * in the script's own storage and emails the owner a copy of every answer. It may send mail,
 * but it cannot read mail, files or calendars.
 *
 *   setup()          run once in the editor: makes the owner's key and logs the private link
 *   resetOwnerKey()  run if the private link was ever shared by mistake
 *   testEmail()      sends the owner a test, and logs how many more may go out today
 *
 * Every request is a POST with a JSON body, {a: action, …}. Performers need the code from
 * their link (c); the owner's actions need the key. The preview build and the tests run
 * this same file against a stand-in for Google's storage (demo-shim.js).
 *
 * Times: a day is a string of 48 digits, one per half hour from midnight.
 * 0 not free, 1 free for Sengawa, 2 free for Chofu, 3 free for either.
 */
var SITE = 'https://www.yufeihuang.art/';
var MAIL = 'yh.musicworks@gmail.com';
var LIMIT = { people: 40, profiles: 300, dates: 62, rehearsals: 40, name: 60, title: 120, note: 600, bytes: 8800 };

function setup() {
  var p = PropertiesService.getScriptProperties();
  if (!p.getProperty('ownerKey')) p.setProperty('ownerKey', newId(32));
  Logger.log('Your private page (bookmark it, do not share it):\n' + SITE + 'rehearsals/manage/#key=' + p.getProperty('ownerKey'));
}
function resetOwnerKey() {
  PropertiesService.getScriptProperties().deleteProperty('ownerKey');
  setup();
}

function testEmail() {
  var free = '000000000000000000001111133333333300000000000000'; // 10:00–12:30 Sengawa, 12:30–17:00 either
  var call = { id: 'test', title: 'Test piece', dates: ['2027-01-09'] }, who = { name: '山田 花子', part: 'bassoon' };
  MailApp.sendEmail(MAIL, '[Test] ' + mailSubject(call, who, false),
    'This is a test with an invented player. A real one looks like this:\n\n' + mailText(call, who, { times: { '2027-01-09': free }, note: 'May be 10 minutes late' }, false));
  Logger.log('Sent to ' + MAIL + '. Emails left today: ' + MailApp.getRemainingDailyQuota());
}

function doGet() { return reply({ ok: true }); }
function doPost(e) {
  try {
    return reply(handle(JSON.parse(e.postData.contents)));
  } catch (err) {
    return reply({ error: err && err.code ? err.code : 'server' });
  }
}
function reply(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
}

function handle(m) {
  var own = OWNER[m.a], open = PERFORMER[m.a];
  if (own) {
    var key = PropertiesService.getScriptProperties().getProperty('ownerKey');
    if (!key || String(m.key || '') !== key) fail('key');
  } else if (!open) fail('action');
  var run = own || open;
  if (!run.writes) return run(m);
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  var out;
  try { out = run(m); } finally { lock.releaseLock(); }
  if (run.after) run.after(m, out);
  return out;
}

/* ---------------------------------------------------------------- performers */
var PERFORMER = {
  open: function (m) {
    var call = getCall(m.c), all = allAnswers(call.id);
    return { call: { id: call.id, title: call.title, note: call.note, dates: call.dates, from: call.from, to: call.to,
      rehearsals: call.rehearsals, size: call.size || 0,
      people: call.people.map(function (x) { return { id: x.id, name: x.name, part: x.part, answered: !!all[x.id] }; }) } };
  },
  mine: function (m) {
    var call = getCall(m.c);
    if (!person(call, m.p)) fail('person');
    return { answer: read(answerKey(call.id, m.p)) };
  },
  // Performers write their own name and part once; the id made on their phone comes along, so
  // the next piece knows them without typing. A name already on the list is that person.
  send: function (m) {
    var call = getCall(m.c), id = isId(m.p) ? m.p : '', name = text(m.name, LIMIT.name), part = text(m.part, LIMIT.name);
    var who = id ? person(call, id) : null, changed = false;
    if (!who) {
      if (!name) fail('person');
      who = call.people.filter(function (x) { return x.name.toLowerCase() === name.toLowerCase(); })[0];
    }
    if (!who) {
      if (call.people.length >= LIMIT.people) fail('full');
      who = { id: id || newId(10), name: name, part: part };
      call.people.push(who);
      changed = true;
    } else if (name && (who.name !== name || (part && who.part !== part))) {
      who.name = name; who.part = part || who.part;
      changed = true;
    }
    if (changed) write('call:' + call.id, call);
    remember([who]);
    var before = read(answerKey(call.id, who.id));
    var answer = { times: cleanTimes(m.times, call), note: text(m.note, LIMIT.note), at: new Date().toISOString() };
    write(answerKey(call.id, who.id), answer);
    return { p: who.id, answer: answer, again: !!before };
  }
};
PERFORMER.send.writes = true;
/* A copy to the owner's mail, once the times are safely stored. If the mail fails (Google's
   daily limit, say), the times are still stored and the performer still sees "Sent". */
PERFORMER.send.after = function (m, out) {
  if (out.p === 'owner') return;
  try {
    var call = getCall(m.c), who = person(call, out.p);
    MailApp.sendEmail(MAIL, mailSubject(call, who, out.again), mailText(call, who, out.answer, out.again));
  } catch (err) { console.error('No email for ' + out.p + ': ' + err); }
};

/* ---------------------------------------------------------------- the email */
function mailSubject(call, who, again) {
  return 'Rehearsal times' + (again ? ' changed' : '') + ': ' + who.name + ' – ' + call.title;
}
function mailText(call, who, answer, again) {
  var days = call.dates.filter(function (d) { return answer.times[d]; });
  return [who.name + (who.part ? ' (' + who.part + ')' : ''), call.title, '',
    again ? 'New times. These replace the ones sent before:' : 'Free at these times:', '']
    .concat(days.length ? days.map(function (d) { return mailDay(d) + '\n' + mailHours(answer.times[d]); }) : ['No day marked: none of these dates work.'])
    .concat(answer.note ? ['', 'Note: ' + answer.note] : [])
    .concat(['', 'Everyone’s times: ' + SITE + 'rehearsals/manage/#c=' + call.id]).join('\n');
}
function mailDay(d) {
  var x = new Date(d + 'T00:00:00Z');
  return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][x.getUTCDay()] + ' ' + x.getUTCDate() + ' ' +
    ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][x.getUTCMonth()] + ' ' + x.getUTCFullYear();
}
function mailHours(day) {
  var out = [], place = { 1: 'Sengawa', 2: 'Chofu', 3: 'Sengawa or Chofu' };
  for (var a = 0, b; a < 48; a = b) {
    for (b = a + 1; b < 48 && day[b] === day[a];) b++;
    if (day[a] !== '0') out.push('  ' + clock(a) + '–' + clock(b) + '  ' + place[day[a]]);
  }
  return out.join('\n');
}
function clock(n) { return pad(Math.floor(n / 2)) + ':' + (n % 2 ? '30' : '00'); }

/* ---------------------------------------------------------------- the owner */
var OWNER = {
  list: function () {
    var all = PropertiesService.getScriptProperties().getProperties(), calls = [];
    Object.keys(all).forEach(function (k) {
      if (k.indexOf('call:') !== 0) return;
      var c = JSON.parse(all[k]);
      calls.push({ id: c.id, title: c.title, dates: c.dates, created: c.created, rehearsals: c.rehearsals, size: c.size || 0,
        people: c.people.map(function (x) { return { id: x.id, name: x.name, part: x.part, answered: !!all[answerKey(c.id, x.id)] }; }) });
    });
    calls.sort(function (a, b) { return a.created < b.created ? 1 : -1; });
    return { calls: calls };
  },
  // everyone who has ever been on a list, to pick from when a new piece is made
  known: function () {
    var all = PropertiesService.getScriptProperties().getProperties(), out = [];
    Object.keys(all).forEach(function (k) { if (k.indexOf('who:') === 0) { var p = JSON.parse(all[k]); out.push({ id: k.slice(4), name: p.name, part: p.part }); } });
    out.sort(function (a, b) { return a.name < b.name ? -1 : 1; });
    return { people: out };
  },
  forget: function (m) { if (isId(m.p)) drop('who:' + m.p); return { ok: true }; },
  full: function (m) {
    var call = getCall(m.c);
    return { call: call, answers: allAnswers(call.id) };
  },
  save: function (m) {
    var x = m.call || {}, old = x.id ? getCall(x.id) : null;
    var call = old || { id: newId(12), created: new Date().toISOString(), rehearsals: [] };
    call.title = text(x.title, LIMIT.title);
    call.note = text(x.note, LIMIT.note);
    call.dates = (x.dates || []).filter(isDate).sort().filter(function (d, i, a) { return d !== a[i - 1]; });
    call.from = slot(x.from); call.to = slot(x.to);
    call.size = Math.min(LIMIT.people, Math.max(0, Math.floor(Number(x.size)) || 0));
    var before = old ? old.people : [];
    call.people = (x.people || []).map(function (p) {
      return { id: isId(p.id) ? p.id : newId(10), name: text(p.name, LIMIT.name), part: text(p.part, LIMIT.name) };
    }).filter(function (p) { return p.name; });
    if (!call.title || !call.dates.length || call.from >= call.to) fail('invalid');
    if (call.dates.length > LIMIT.dates || call.people.length > LIMIT.people) fail('toobig');
    write('call:' + call.id, call);
    remember(call.people);
    before.forEach(function (b) { if (!person(call, b.id)) drop(answerKey(call.id, b.id)); });
    return { call: call };
  },
  rehearsals: function (m) {
    var call = getCall(m.c);
    call.rehearsals = (m.rehearsals || []).slice(0, LIMIT.rehearsals).map(function (r) {
      var out = { id: /^\w{1,12}$/.test(r.id || '') ? r.id : newId(6), date: r.date, from: slot(r.from), to: slot(r.to), place: r.place === 'chofu' ? 'chofu' : 'sengawa', room: text(r.room, LIMIT.name) };
      if (!isDate(out.date) || out.from >= out.to) fail('invalid');
      return out;
    }).sort(function (a, b) { return a.date + pad(a.from) < b.date + pad(b.from) ? -1 : 1; });
    write('call:' + call.id, call);
    return { call: call };
  },
  remove: function (m) {
    var call = getCall(m.c);
    Object.keys(allAnswers(call.id)).forEach(function (p) { drop(answerKey(call.id, p)); });
    drop('call:' + call.id);
    return { ok: true };
  }
};
OWNER.save.writes = OWNER.forget.writes = OWNER.rehearsals.writes = OWNER.remove.writes = true;

/* ---------------------------------------------------------------- storage and checks */
function fail(code) { var e = new Error(code); e.code = code; throw e; }
function newId(n) { var s = ''; while (s.length < n) s += Utilities.getUuid().replace(/-/g, ''); return s.slice(0, n); }
function answerKey(c, p) { return 'ans:' + c + ':' + p; }
function read(k) { var v = PropertiesService.getScriptProperties().getProperty(k); return v ? JSON.parse(v) : null; }
function write(k, v) {
  var s = JSON.stringify(v);
  if (unescape(encodeURIComponent(s)).length > LIMIT.bytes) fail('toobig');
  PropertiesService.getScriptProperties().setProperty(k, s);
}
function drop(k) { PropertiesService.getScriptProperties().deleteProperty(k); }
function getCall(id) {
  var call = /^[0-9a-z]{4,32}$/.test(String(id || '')) ? read('call:' + id) : null;
  if (!call) fail('gone');
  return call;
}
function isId(id) { return /^[0-9a-z]{2,32}$/.test(String(id || '')); }
/* Name and part only, so nobody has to be typed in twice. */
function remember(people) {
  var p = PropertiesService.getScriptProperties(), known = null;
  people.forEach(function (x) {
    var k = 'who:' + x.id, v = JSON.stringify({ name: x.name, part: x.part }), old = p.getProperty(k);
    if (old === v) return;
    if (!old) {
      if (known === null) known = Object.keys(p.getProperties()).filter(function (q) { return q.indexOf('who:') === 0; }).length;
      if (known++ >= LIMIT.profiles) return;
    }
    p.setProperty(k, v);
  });
}
function person(call, id) { return call.people.filter(function (x) { return x.id === id; })[0] || null; }
function allAnswers(c) {
  var all = PropertiesService.getScriptProperties().getProperties(), start = 'ans:' + c + ':', out = {};
  Object.keys(all).forEach(function (k) { if (k.indexOf(start) === 0) out[k.slice(start.length)] = JSON.parse(all[k]); });
  return out;
}
function text(s, max) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, max); }
function slot(n) { n = Math.floor(Number(n)); if (!(n >= 0 && n <= 48)) fail('invalid'); return n; }
function pad(n) { return (n < 10 ? '0' : '') + n; }
function isDate(d) { return /^20\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(String(d || '')); }
function cleanTimes(times, call) {
  var out = {};
  call.dates.forEach(function (d) {
    var v = times && times[d];
    if (typeof v === 'string' && /^[0-3]{48}$/.test(v) && /[1-3]/.test(v)) out[d] = v;
  });
  return out;
}
