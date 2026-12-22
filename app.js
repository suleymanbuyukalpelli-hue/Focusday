'use strict';
/* FocusDay — personal planner PWA. Data stays on the phone (localStorage). */
const KEY = 'focusday.v1';
const BUILD = '2026-12-22 · v13';
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Math.random().toString(36).slice(2, 10);
const pad = n => String(n).padStart(2, '0');
const dkey = (d = new Date()) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const fmtMin = m => { const h = Math.floor(m / 60), r = m % 60; return h ? (r ? h + ' h ' + r + ' min' : h + ' h') : r + ' min'; };
const fmtClock = ts => { const d = new Date(ts); return pad(d.getHours()) + ':' + pad(d.getMinutes()); };

const pd = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const r2 = n => Math.round(n * 100) / 100;
const fmtNum = n => String(r2(n));
const AREAS = [['work', '💼', 'Work', '#60A5FA'], ['personal', '🙂', 'Personal', '#F472B6']];
const areaOf = id => AREAS.find(x => x[0] === id);
const TYPES = [['todo', '✅', 'Todo'], ['reminder', '⏰', 'Reminder'], ['meeting', '👥', 'Meeting'], ['appointment', '📅', 'Appointment'], ['trip', '✈️', 'Trip'], ['call', '📞', 'Call']];
const REPEATS = [['none', 'No repeat'], ['daily', 'Every day'], ['weekdays', 'Weekdays'], ['weekly', 'Every week'], ['monthly', 'Every month']];
const PERS = [['day', 'per day'], ['week', 'per week'], ['month', 'per month']];
const UNITS = ['pages', 'km', 'min', 'hours', 'times', 'glasses', 'count'];
const TCOL = { todo: '#7C8CFF', reminder: '#FBBF24', meeting: '#A78BFA', appointment: '#F472B6', trip: '#2DD4BF', call: '#FB923C' };
const tchip = t => '<span class="tdot" style="--tc:' + (TCOL[t.type] || TCOL.todo) + '" aria-hidden="true">' + typeOf(t.type)[1] + '</span>';
const typeOf = id => TYPES.find(t => t[0] === id) || TYPES[0];

const DEFAULT = {
  tasks: [], lists: [], notes: [], reviews: {}, journal: {}, breath: {}, habits: [
    { id: uid(), title: 'Read', goal: 20, unit: 'pages', log: {} },
    { id: uid(), title: 'Run', goal: 1, unit: 'km', log: {} },
    { id: uid(), title: 'Brush teeth', goal: 3, unit: 'times', log: {} }
  ], sessions: [], notified: {},
  settings: { focus: 25, brk: 5, long: 15, wake: true, notify: true, theme: 'dark', dayView: 'list', area: '', city: 'İstanbul', zone: 'Europe/Berlin', zone2: 'Europe/Belgrade', base: 'EUR', quote: 'TRY', brMins: 3, brSound: true },
  timer: { phase: 'focus', running: false, endsAt: 0, remaining: 25 * 60, round: 1, taskId: null, free: true, label: 'Focus' },
  cd: { running: false, endsAt: 0, left: 300, dur: 300 },
  sw: { running: false, start: 0, acc: 0, laps: [] }
};
let S;
function load() {
  try { S = JSON.parse(localStorage.getItem(KEY)); } catch (_) { S = null; }
  const fresh = !S;
  S = Object.assign(JSON.parse(JSON.stringify(DEFAULT)), S || {});
  S.settings = Object.assign({}, DEFAULT.settings, S.settings);
  S.timer = Object.assign({}, DEFAULT.timer, S.timer);
  S.cd = Object.assign({}, DEFAULT.cd, S.cd); S.sw = Object.assign({}, DEFAULT.sw, S.sw); if (!Array.isArray(S.sw.laps)) S.sw.laps = [];
  if (!fresh) migrate();
}
function migrate() {
  S.timer.free = true; S.timer.label = 'Focus';
  const legacy = { Istanbul: 'İstanbul', Izmir: 'İzmir', Balikesir: 'Balıkesir', Tekirdag: 'Tekirdağ' };
  if (legacy[S.settings.city]) S.settings.city = legacy[S.settings.city];
  S.settings.base = S.settings.base || 'EUR'; S.settings.quote = S.settings.quote || 'TRY'; // older versions: tasks without date/type, separate reminders, habits without unit
  const today = dkey();
  S.tasks.forEach(t => {
    if (!t.date) t.date = t.created ? dkey(new Date(t.created)) : today;
    t.type = t.type || 'todo'; t.repeat = t.repeat || 'none'; t.time = t.time || ''; t.area = t.area || ''; t.notes = t.notes || ''; t.subs = t.subs || [];
    if (t.area === 'home') t.area = '';
    if (t.repeat === 'weekdays') { t.repeat = 'weekly'; t.days = [1, 2, 3, 4, 5]; }
    if (t.repeat === 'weekly' && !(t.days && t.days.length)) t.days = [pd(t.date).getDay()];
    t.days = t.days || [];
    if (t.repeat === 'monthly') { t.mmode = t.mmode || 'dom'; t.mday = t.mday || pd(t.date).getDate(); }
    if (!t.doneDays) { t.doneDays = {}; if (t.done) t.doneDays[t.doneDay || t.date] = 1; }
    delete t.done; delete t.doneDay;
  });
  (S.reminders || []).forEach(r => S.tasks.push({ id: r.id, title: r.title, type: 'reminder', date: today, time: r.time, repeat: 'daily', est: 0, doneDays: {}, created: Date.now() }));
  delete S.reminders;
  S.habits.forEach(h => { h.unit = h.unit || 'times'; h.per = h.per || 'day'; h.skips = h.skips || {}; }); S.reviews = S.reviews || {};
}
function applyTheme() {
  const t = S.settings.theme || 'dark'; document.documentElement.dataset.theme = t;
  const light = t === 'light' || (t === 'auto' && window.matchMedia && matchMedia('(prefers-color-scheme: light)').matches);
  const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = light ? '#F5F6F8' : '#0F1218';
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (_) { toast('Storage is full or blocked', null); } scheduleSync(); }
load(); applyTheme();

/* ---------- push server (lock-screen reminders) ---------- */
const PUSH_URL = 'https://focusday-push.suleymanbuyukalpelli.workers.dev'; // Cloudflare Worker address, e.g. https://focusday-push.<name>.workers.dev
const VAPID_PUBLIC = 'BMmOAKt8mkdnZjmP3ev5nNZdTP4qDwerEc4irojjlxt__SmvXWo1FPXM8pgH4OmFc0AbWdrjcHB3oiO8InVjsOE';
const SUBKEY = 'focusday.pushsub', DEVKEY = 'focusday.dev';
function pushSub() { try { return JSON.parse(localStorage.getItem(SUBKEY)); } catch (_) { return null; } }
function pushOn() { return !!(PUSH_URL && pushSub()); }
function deviceId() {
  let d = localStorage.getItem(DEVKEY);
  if (!d) { d = Array.from(crypto.getRandomValues(new Uint8Array(18)), b => b.toString(36).padStart(2, '0')).join('').slice(0, 28) + uid() + uid(); localStorage.setItem(DEVKEY, d); }
  return d;
}
const b64uToBytes = str => { str = str.replace(/-/g, '+').replace(/_/g, '/'); while (str.length % 4) str += '='; return Uint8Array.from(atob(str), c => c.charCodeAt(0)); };
async function serverCall(path, body) {
  const r = await fetch(PUSH_URL.replace(/\/$/, '') + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ deviceId: deviceId() }, body)) });
  return r.json().catch(() => ({}));
}
let syncTimer;
function scheduleSync() { if (!pushOn()) return; clearTimeout(syncTimer); syncTimer = setTimeout(syncNow, 1500); }
function reminderList() {
  const out = [], now = Date.now();
  const mk = (t, id, date, repeat, done) => ({ id, title: t.title, kind: typeOf(t.type)[2], time: t.time, date, repeat, done });
  S.tasks.forEach(t => {
    if (!t.time) return;
    if (t.repeat === 'none') { if (!isDone(t, t.date)) out.push(mk(t, t.id, t.date, 'none', [])); return; }
    const dn = Object.keys(t.doneDays || {}).sort().slice(-3);
    let rule = null;
    if (t.repeat === 'daily' || t.repeat === 'weekdays') rule = [t.date, t.repeat];
    else if (t.repeat === 'weekly') { const ds = taskDays(t); if (ds.length === 5 && ![0, 6].some(x => ds.includes(x))) rule = [t.date, 'weekdays']; else if (ds.length === 1) { const d = pd(t.date); while (d.getDay() !== ds[0]) d.setDate(d.getDate() + 1); rule = [dkey(d), 'weekly']; } }
    else if (t.repeat === 'monthly' && (t.mmode || 'dom') === 'dom' && (!t.mday || t.mday === pd(t.date).getDate()) && pd(t.date).getDate() <= 28) rule = [t.date, 'monthly'];
    if (rule) { out.push(mk(t, t.id, rule[0], rule[1], dn)); return; }
    for (let i = 0; i < 30; i++) { const d = new Date(); d.setDate(d.getDate() + i); const k = dkey(d); if (occursOn(t, k)) out.push(mk(t, t.id + '~' + k.slice(5).replace('-', ''), k, 'none', isDone(t, k) ? [k] : [])); }
  });
  const c = S.cd;
  if (c && c.running && c.endsAt > now) { const at = new Date(Math.ceil(c.endsAt / 60000) * 60000); out.push({ id: 'tm' + Math.floor(c.endsAt / 60000).toString(36), title: 'Timer finished', kind: 'Timer', time: pad(at.getHours()) + ':' + pad(at.getMinutes()), date: dkey(at), repeat: 'none', done: [] }); }
  return out.slice(0, 100);
}
async function syncNow() {
  if (!pushOn()) return;
  const T = S.timer;
  try {
    return await serverCall('/sync', {
      sub: pushSub(), tz: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Istanbul',
      reminders: reminderList(),
      timer: T.running ? { endsAt: T.endsAt, phase: T.phase } : null
    });
  } catch (_) { /* offline: next change syncs again */ }
}
async function enablePush() {
  if (!PUSH_URL) { toast('Push server address is not set yet', null); return; }
  if (!('Notification' in window) || !('serviceWorker' in navigator) || !('PushManager' in window)) { toast('Open FocusDay from the Home Screen icon first (iOS 16.4+)', null); return; }
  try {
    if (Notification.permission !== 'granted') { const p = await Notification.requestPermission(); if (p !== 'granted') { toast('Notifications are blocked in iOS Settings', null); render(); return; } }
    const reg = await navigator.serviceWorker.ready;
    const sub = (await reg.pushManager.getSubscription()) || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64uToBytes(VAPID_PUBLIC) });
    localStorage.setItem(SUBKEY, JSON.stringify(sub.toJSON()));
    const res = await syncNow();
    toast(res && res.ok ? 'Lock-screen notifications enabled' : 'Could not reach the push server', null);
  } catch (e) { toast('Could not enable: ' + (e && e.message || e), null); }
  render();
}
async function disablePush() {
  try { const reg = await navigator.serviceWorker.ready, sub = await reg.pushManager.getSubscription(); if (sub) await sub.unsubscribe(); await serverCall('/unsubscribe', {}); } catch (_) {}
  localStorage.removeItem(SUBKEY); toast('Lock-screen notifications turned off', null); render();
}

/* ---------- toast with undo ---------- */
let toastTimer;
function toast(msg, undo) {
  const t = $('#toast');
  t.innerHTML = '<div class="t"><span>' + esc(msg) + '</span>' + (undo ? '<button id="undo">Undo</button>' : '') + '</div>';
  if (undo) $('#undo').onclick = () => { clearTimeout(toastTimer); t.innerHTML = ''; undo(); };
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.innerHTML = ''; }, 5000);
}

/* ---------- notifications ---------- */
async function notify(title, body, tag) {
  if (!S.settings.notify) return;
  try {
    if ('Notification' in window && Notification.permission === 'granted') {
      const reg = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration() : null;
      if (reg) return reg.showNotification(title, { body, icon: 'icons/icon-192.png', tag });
      new Notification(title, { body });
    }
  } catch (_) { /* ignore */ }
}
async function askPermission() {
  if (!('Notification' in window)) { toast('Notifications need the app on the Home Screen (iOS 16.4+)', null); return; }
  const p = await Notification.requestPermission();
  toast(p === 'granted' ? 'Notifications enabled' : 'Notifications are blocked in iOS Settings', null);
  render();
}


/* ---------- tasks (one-off and repeating) ---------- */
const dow = day => pd(day).getDay();
const daysIn = (y, m) => new Date(y, m + 1, 0).getDate();
const WDN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], WORDER = [1, 2, 3, 4, 5, 6, 0], ICSD = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const ordinal = n => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10 > 3 ? 0 : n % 10] || 'th');
const taskDays = t => (t.days && t.days.length ? t.days : [pd(t.date).getDay()]);
function occursOn(t, day) {
  if (day < t.date) return false;
  const d = pd(day), w = d.getDay();
  switch (t.repeat) {
    case 'daily': return true;
    case 'weekdays': return w >= 1 && w <= 5;
    case 'weekly': return taskDays(t).includes(w);
    case 'monthly': {
      const dm = d.getDate(), last = daysIn(d.getFullYear(), d.getMonth());
      if (t.mmode === 'first') return dm === 1;
      if (t.mmode === 'last') return dm === last;
      return dm === Math.min(t.mday || pd(t.date).getDate(), last);
    }
    default: return day === t.date;
  }
}
function repeatText(t) {
  switch (t.repeat) {
    case 'daily': return 'Every day';
    case 'weekdays': return 'Weekdays';
    case 'weekly': {
      const k = taskDays(t).slice().sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
      if (k.length === 7) return 'Every day';
      if (k.length === 5 && !k.includes(0) && !k.includes(6)) return 'Weekdays';
      return k.length === 1 ? 'Every ' + WDN[k[0]] : k.map(x => WDN[x]).join(', ');
    }
    case 'monthly': return t.mmode === 'first' ? '1st of each month' : t.mmode === 'last' ? 'End of each month' : 'Monthly, ' + ordinal(t.mday || pd(t.date).getDate());
    default: return '';
  }
}
function firstOcc(t) { for (let i = 0; i < 400; i++) { const d = pd(t.date); d.setDate(d.getDate() + i); const k = dkey(d); if (occursOn(t, k)) return k; } return t.date; }
const isDone = (t, day) => !!(t.doneDays && t.doneDays[day]);
function tasksFor(day) {
  return S.tasks.filter(t => occursOn(t, day)).sort((a, b) => (a.time || '').localeCompare(b.time || '') || (a.created || 0) - (b.created || 0));
}
function overdue() { const today = dkey(); return S.tasks.filter(t => t.repeat === 'none' && !isDone(t, t.date) && t.date < today).sort((a, b) => a.date.localeCompare(b.date)); }
let pulse = null;
const buzz = p => { try { navigator.vibrate && navigator.vibrate(p); } catch (_) {} };
function toggleDone(id, day) {
  const t = S.tasks.find(x => x.id === id); if (!t) return;
  t.doneDays = t.doneDays || {}; if (t.doneDays[day]) delete t.doneDays[day]; else { t.doneDays[day] = 1; pulse = id; buzz(15); }
  save(); render();
}
function removeTask(id) {
  const i = S.tasks.findIndex(x => x.id === id), it = S.tasks[i]; if (i < 0) return;
  S.tasks.splice(i, 1); save(); render();
  toast('"' + it.title + '" deleted', () => { S.tasks.splice(Math.min(i, S.tasks.length), 0, it); save(); render(); });
}
const dayLabel = day => {
  const t = dkey(), n = new Date(); n.setDate(n.getDate() + 1);
  if (day === t) return 'Today'; if (day === dkey(n)) return 'Tomorrow';
  return pd(day).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
};
const repeatLabel = r => (REPEATS.find(x => x[0] === r) || REPEATS[0])[1];
const taskMeta = t => { const ar = areaOf(t.area), ns = (t.subs || []).length; return [t.repeat === 'none' ? dayLabel(t.date) : repeatText(t), t.time || 'All day'].concat(ns ? ['☑ ' + t.subs.filter(s => s.done).length + '/' + ns] : [], t.notes ? ['📝'] : [], ar ? [ar[1] + ' ' + ar[2]] : []).join(' · '); };

/* ---------- habits (amount per day, with a unit) ---------- */
const habitAmt = (h, day) => h.log[day] || 0;
const perOf = h => h.per || 'day';
function periodKeys(h, day) { // all day keys of the day / week (Mon–Sun) / month that contains `day`
  const per = perOf(h), d = pd(day);
  if (per === 'day') return [day];
  if (per === 'week') { const s = new Date(d); s.setDate(d.getDate() - (d.getDay() + 6) % 7); return Array.from({ length: 7 }, (_, i) => { const x = new Date(s); x.setDate(s.getDate() + i); return dkey(x); }); }
  const y = d.getFullYear(), m = d.getMonth(), n = new Date(y, m + 1, 0).getDate();
  return Array.from({ length: n }, (_, i) => dkey(new Date(y, m, i + 1)));
}
const periodAmt = (h, day) => periodKeys(h, day).reduce((a, k) => a + habitAmt(h, k), 0);
const habitMet = (h, day) => periodAmt(h, day) >= h.goal;
const habitSkipped = (h, day) => !!(h.skips && h.skips[day]);
function habitStreak(h) {
  const per = perOf(h), d = new Date(); let n = 0, g = 0;
  if (per === 'month') d.setDate(1);
  const step = () => { if (per === 'day') d.setDate(d.getDate() - 1); else if (per === 'week') d.setDate(d.getDate() - 7); else d.setMonth(d.getMonth() - 1); };
  if (per === 'day') {
    if (!habitMet(h, dkey(d)) && !habitSkipped(h, dkey(d))) step(); // today may still be in progress
    while (g++ < 2000) { const k = dkey(d); if (habitMet(h, k)) n++; else if (!habitSkipped(h, k)) break; step(); }
    return n;
  }
  if (!habitMet(h, dkey(d))) step(); // the current period may still be in progress
  while (n < 1000 && habitMet(h, dkey(d))) { n++; step(); }
  return n;
}
const streakText = (n, h) => n + '-' + perOf(h) + ' streak';
function setHabit(id, fn) { const h = S.habits.find(x => x.id === id); if (!h) return; const k = dkey(), wasMet = habitMet(h, k); const v = fn(habitAmt(h, k)); if (v <= 0) delete h.log[k]; else h.log[k] = r2(v); if (habitMet(h, k) && !wasMet) { pulse = id; buzz(15); } save(); render(); }
function removeHabit(id) {
  const i = S.habits.findIndex(x => x.id === id), it = S.habits[i]; if (i < 0) return;
  S.habits.splice(i, 1); save(); render();
  toast('"' + it.title + '" deleted', () => { S.habits.splice(Math.min(i, S.habits.length), 0, it); save(); render(); });
}
const parseNum = v => { const n = parseFloat(String(v).replace(',', '.')); return Number.isFinite(n) ? n : NaN; };

/* ---------- forms state (Plan tab) ---------- */
let form = null, hform = null, editing = false;
const next7 = () => Array.from({ length: 7 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() + i); return dkey(d); });
const FORM_TYPES = TYPES.concat([['habit', '🔁', 'Habit']]);
const blankForm = () => ({ id: null, title: '', type: 'todo', date: dkey(), other: false, hasTime: false, time: '09:00', repeat: 'none', days: [], mmode: 'dom', mday: new Date().getDate(), area: S.settings.area || '', notes: '', checklist: '', more: false, goal: '1', unit: 'times', per: 'day' });
const formFrom = t => Object.assign(blankForm(), { id: t.id, title: t.title, type: t.type, date: t.date, other: !next7().includes(t.date), hasTime: !!t.time, time: t.time || '09:00', repeat: t.repeat, days: (t.days || []).slice(), mmode: t.mmode || 'dom', mday: t.mday || pd(t.date).getDate(), area: t.area || '', notes: t.notes || '', checklist: (t.subs || []).map(s => s.text).join('\n') });
const formFromHabit = x => Object.assign(blankForm(), { id: x.id, type: 'habit', title: x.title, goal: String(x.goal), unit: x.unit, per: perOf(x), area: '' });
function saveForm() {
  const f = form, title = f.title.trim();
  if (f.type === 'habit') {
    const goal = parseNum(f.goal);
    if (!title) { toast('Give the habit a name', null); return; }
    if (!(goal > 0) || goal > 100000) { toast('Goal must be greater than 0', null); return; }
    if (f.id) { const x = S.habits.find(q => q.id === f.id); if (x) Object.assign(x, { title: title.slice(0, 60), goal, unit: f.unit, per: f.per }); }
    else S.habits.push({ id: uid(), title: title.slice(0, 60), goal, unit: f.unit, per: f.per, log: {}, skips: {} });
    form = null; save(); render(); return;
  }
  if (!title) { toast('Give the task a title', null); return; }
  const old = f.id ? (S.tasks.find(x => x.id === f.id) || {}).subs || [] : [];
  const subs = f.checklist.split('\n').map(s => s.trim()).filter(Boolean).slice(0, 50).map(text => { const o = old.find(s => s.text === text); return { id: o ? o.id : uid(), text: text.slice(0, 120), done: o ? !!o.done : false }; });
  const date = f.date || dkey();
  const rec = { title: title.slice(0, 120), type: f.type, date, time: f.hasTime ? f.time : '', repeat: f.repeat, days: f.repeat === 'weekly' ? (f.days.length ? f.days.slice() : [pd(date).getDay()]) : [], mmode: f.mmode, mday: +f.mday || pd(date).getDate(), area: f.area || '', notes: f.notes.trim().slice(0, 1000), subs };
  if (f.id) { const t = S.tasks.find(x => x.id === f.id); if (t) Object.assign(t, rec); }
  else S.tasks.push(Object.assign({ id: uid(), doneDays: {}, created: Date.now(), est: 0 }, rec));
  form = null; save(); render();
}

/* ---------- Today info: weather, other country's time, EUR/TRY ---------- */
const PROVINCES = 'Adana 37.00 35.32;Adıyaman 37.76 38.28;Afyonkarahisar 38.76 30.54;Ağrı 39.72 43.05;Aksaray 38.37 34.03;Amasya 40.65 35.83;Ankara 39.93 32.86;Antalya 36.90 30.70;Ardahan 41.11 42.70;Artvin 41.18 41.82;Aydın 37.85 27.84;Balıkesir 39.65 27.89;Bartın 41.64 32.34;Batman 37.88 41.13;Bayburt 40.26 40.23;Bilecik 40.14 29.98;Bingöl 38.89 40.50;Bitlis 38.40 42.11;Bolu 40.73 31.61;Burdur 37.72 30.29;Bursa 40.19 29.06;Çanakkale 40.15 26.41;Çankırı 40.60 33.62;Çorum 40.55 34.95;Denizli 37.78 29.09;Diyarbakır 37.91 40.24;Düzce 40.84 31.16;Edirne 41.68 26.56;Elazığ 38.67 39.22;Erzincan 39.75 39.49;Erzurum 39.90 41.27;Eskişehir 39.78 30.52;Gaziantep 37.07 37.38;Giresun 40.91 38.39;Gümüşhane 40.46 39.48;Hakkari 37.57 43.74;Hatay 36.20 36.16;Iğdır 39.92 44.04;Isparta 37.76 30.55;İstanbul 41.01 28.98;İzmir 38.42 27.14;Kahramanmaraş 37.58 36.94;Karabük 41.20 32.63;Karaman 37.18 33.23;Kars 40.60 43.10;Kastamonu 41.39 33.78;Kayseri 38.72 35.49;Kilis 36.72 37.12;Kırıkkale 39.85 33.52;Kırklareli 41.74 27.23;Kırşehir 39.15 34.17;Kocaeli 40.77 29.94;Konya 37.87 32.48;Kütahya 39.42 29.98;Malatya 38.35 38.31;Manisa 38.61 27.43;Mardin 37.31 40.74;Mersin 36.80 34.64;Muğla 37.22 28.36;Muş 38.74 41.49;Nevşehir 38.62 34.71;Niğde 37.97 34.68;Ordu 40.98 37.88;Osmaniye 37.07 36.25;Rize 41.02 40.52;Sakarya 40.69 30.44;Samsun 41.29 36.33;Siirt 37.93 41.94;Sinop 42.03 35.15;Sivas 39.75 37.02;Şanlıurfa 37.16 38.79;Şırnak 37.52 42.46;Tekirdağ 40.98 27.51;Tokat 40.31 36.55;Trabzon 41.00 39.72;Tunceli 39.11 39.55;Uşak 38.68 29.41;Van 38.49 43.38;Yalova 40.65 29.27;Yozgat 39.82 34.81;Zonguldak 41.45 31.80'.split(';').map(x => { const p = x.split(' '); return [p[0], +p[1], +p[2]]; });
const CITIES = {}; PROVINCES.forEach(p => { CITIES[p[0]] = [p[1], p[2]]; });
const PAIRS = [['EUR', 'TRY'], ['USD', 'TRY'], ['GBP', 'TRY'], ['CHF', 'TRY'], ['EUR', 'USD'], ['GBP', 'USD'], ['EUR', 'GBP']];
let customPair = false;
const CURRENCIES = ['TRY', 'EUR', 'USD', 'GBP', 'CHF', 'JPY', 'CNY', 'AUD', 'CAD', 'SEK', 'NOK', 'DKK', 'PLN', 'CZK', 'HUF', 'RON', 'BGN', 'INR', 'BRL', 'KRW', 'ZAR', 'AED', 'SAR', 'RUB'];
const ZONES = [['Belgrade (Serbia)', 'Europe/Belgrade'], ['Berlin (Germany)', 'Europe/Berlin'], ['London', 'Europe/London'], ['New York', 'America/New_York'], ['Los Angeles', 'America/Los_Angeles'], ['Dubai', 'Asia/Dubai'], ['Moscow', 'Europe/Moscow'], ['Mumbai', 'Asia/Kolkata'], ['Shanghai', 'Asia/Shanghai'], ['Tokyo', 'Asia/Tokyo'], ['Sydney', 'Australia/Sydney']];
const WX_KEY = 'focusday.wx', FX_KEY = 'focusday.fx';
const wxIcon = (c, day) => c === 0 ? (day ? '☀️' : '🌙') : c <= 2 ? '🌤' : c === 3 ? '☁️' : c <= 48 ? '🌫' : c <= 57 ? '🌦' : c <= 67 ? '🌧' : c <= 77 ? '🌨' : c <= 82 ? '🌦' : c <= 86 ? '🌨' : '⛈';
const cache = k => { try { return JSON.parse(localStorage.getItem(k)); } catch (_) { return null; } };
function zoneOffsetMs(zone, at) {
  const p = {}; new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }).formatToParts(at).forEach(x => { p[x.type] = +x.value; });
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(at.getTime() / 1000) * 1000;
}
function infoHTML() {
  const wx = cache(WX_KEY), fx = cache(FX_KEY), city = S.settings.city, now = new Date(), pair = S.settings.base + '/' + S.settings.quote, local = Intl.DateTimeFormat().resolvedOptions().timeZone, cl = [];
  [S.settings.zone, S.settings.zone2].forEach(z => {
    if (!z) return;
    try {
      const time = new Intl.DateTimeFormat('en-GB', { timeZone: z, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(now), lbl = (ZONES.find(q => q[1] === z) || [z])[0].split(' (')[0], hit = cl.find(c => c.time === time);
      if (hit) { hit.labels.push(lbl); return; }
      const d = Math.round((zoneOffsetMs(z, now) - zoneOffsetMs(local, now)) / 60000) / 60;
      cl.push({ time, labels: [lbl], diff: d === 0 ? 'same' : (d > 0 ? '+' : '−') + fmtNum(Math.abs(d)) + 'h' });
    } catch (_) { /* unknown zone */ }
  });
  const w = wx && wx.city === city ? wx : null;
  const clock = cl.length > 1 ? '<div class="stat two">' + cl.map(c => '<span class="ck"><b>' + c.time + '</b><span class="sub">' + esc(c.labels.join(' · ')) + '</span></span>').join('') + '</div>'
    : '<div class="stat"><b>' + (cl[0] ? cl[0].time : '--:--') + '</b><span class="sub w">' + (cl[0] ? esc(cl[0].labels.join(' · ')) + (cl[0].labels.length > 1 ? '' : ' · ' + cl[0].diff) : '') + '</span></div>';
  return '<div class="stat"><b>' + (w ? wxIcon(w.code, w.day) + ' ' + Math.round(w.temp) + '°' : '—') + '</b><span class="sub">' + esc(city) + '</span></div>' + clock +
    '<div class="stat"><b>' + (fx && fx.pair === pair ? fmtRate(fx.rate) : '—') + '</b><span class="sub" title="' + (fx && fx.date ? 'Rate of ' + fx.date : '') + '">' + pair.replace('/', ' / ') + '</span></div>';
}
const fmtRate = r => r >= 10 ? r.toFixed(2) : r >= 1 ? r.toFixed(4) : r.toFixed(5);
function updateInfo() { const el = $('#info'); if (el) el.innerHTML = infoHTML(); }
async function fetchJSON(url) { const r = await fetch(url, { cache: 'no-store' }); if (!r.ok) throw new Error(r.status); return r.json(); }
async function refreshInfo(force) {
  const now = Date.now(), wx = cache(WX_KEY), fx = cache(FX_KEY), c = CITIES[S.settings.city] || CITIES['İstanbul'];
  const jobs = [];
  if (force || !wx || wx.city !== S.settings.city || now - wx.t > 20 * 60000) jobs.push(fetchJSON('https://api.open-meteo.com/v1/forecast?latitude=' + c[0] + '&longitude=' + c[1] + '&current=temperature_2m,weather_code,is_day').then(j => {
    localStorage.setItem(WX_KEY, JSON.stringify({ t: now, city: S.settings.city, temp: j.current.temperature_2m, code: j.current.weather_code, day: !!j.current.is_day }));
  }).catch(() => {}));
  const base = S.settings.base, quote = S.settings.quote, pair = base + '/' + quote;
  if (base !== quote && (force || !fx || fx.pair !== pair || now - fx.t > 60 * 60000)) jobs.push(fetchJSON('https://api.frankfurter.dev/v1/latest?base=' + base + '&symbols=' + quote).then(j => {
    if (!(j.rates && j.rates[quote] > 0)) throw new Error('no rate');
    localStorage.setItem(FX_KEY, JSON.stringify({ t: now, pair, rate: j.rates[quote], date: j.date }));
  }).catch(() => fetchJSON('https://open.er-api.com/v6/latest/' + base).then(j => {
    if (!(j.rates && j.rates[quote] > 0)) throw new Error('no rate');
    localStorage.setItem(FX_KEY, JSON.stringify({ t: now, pair, rate: j.rates[quote], date: new Date(now).toISOString().slice(0, 10) }));
  })).catch(() => {}));
  if (jobs.length) { await Promise.all(jobs); updateInfo(); }
}

/* ---------- progress + smart nudges (rule-based, on-device) ---------- */
function dayProgress() {
  const today = dkey(), ts = tasksFor(today), hs = S.habits.filter(x => !(perOf(x) === 'day' && !habitMet(x, today) && habitSkipped(x, today)));
  const done = ts.filter(t => isDone(t, today)).length + hs.filter(x => habitMet(x, today)).length, total = ts.length + hs.length;
  return { done, total, pct: total ? Math.round(100 * done / total) : 0 };
}
function nudges() {
  const out = [], now = new Date(), today = dkey(now), hr = now.getHours(), wd = now.getDay();
  S.habits.forEach(x => {
    if (habitMet(x, today) || (perOf(x) === 'day' && habitSkipped(x, today))) return;
    const per = perOf(x), pa = periodAmt(x, today), left = r2(x.goal - pa);
    if (per !== 'day') {
      const rem = per === 'week' ? 7 - (now.getDay() + 6) % 7 : new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate() - now.getDate() + 1;
      if (rem <= 3) out.push(['⏳', x.title + ': ' + fmtNum(pa) + ' of ' + fmtNum(x.goal) + ' ' + x.unit + ' this ' + per + ' — ' + fmtNum(left) + ' left, ' + rem + (rem === 1 ? ' day' : ' days') + ' to go.']);
      return;
    }
    const st = habitStreak(x);
    if (st >= 2 && hr >= 16) { out.push(['🔥', x.title + ': ' + st + '-day streak at risk — ' + fmtNum(left) + ' ' + x.unit + ' to go today.']); return; }
    const keys = Object.keys(x.log).sort(); if (keys.length < 5) return;
    let seen = 0, miss = 0; for (let i = 1; i <= 4; i++) { const d = new Date(now); d.setDate(d.getDate() - 7 * i); const k = dkey(d); if (k >= keys[0] && !habitSkipped(x, k)) { seen++; if (!habitMet(x, k)) miss++; } }
    if (seen >= 3 && miss >= 3) out.push(['🧠', 'You often skip "' + x.title + '" on ' + now.toLocaleDateString('en-GB', { weekday: 'long' }) + 's — do it early today.']);
  });
  const tm = new Date(now); tm.setDate(tm.getDate() + 1); const tl = tasksFor(dkey(tm));
  if (tl.length) { const f = tl.find(t => t.time) || tl[0]; out.push(['📅', 'Tomorrow: ' + (f.time ? f.time + ' ' : '') + f.title + (tl.length > 1 ? ' (+' + (tl.length - 1) + ' more)' : '')]); }
  const mins = S.sessions.filter(s => dkey(new Date(s.start)) === today).reduce((q, s) => q + s.dur, 0);
  if (mins > 0) out.push(['⏱', fmtMin(mins) + ' of focus today. Nice rhythm.']);
  else if (hr >= 13 && hr < 20 && wd >= 1 && wd <= 5) out.push(['⏱', 'No focus session yet today — one 25-minute round is enough to start.']);
  const yd = new Date(now); yd.setDate(yd.getDate() - 1); const yr2 = S.reviews[dkey(yd)];
  if (yr2 && yr2.note) out.unshift(['📝', 'Note from yesterday: ' + yr2.note]);
  return out.slice(0, 3);
}
let celebrate = false;
function confetti() {
  const box = document.createElement('div'); box.className = 'confetti'; box.setAttribute('aria-hidden', 'true');
  const cols = ['#7C8CFF', '#F472B6', '#FBBF24', '#34D399', '#FB923C'];
  for (let i = 0; i < 28; i++) { const s = document.createElement('i'); s.style.cssText = 'left:' + Math.round(Math.random() * 100) + '%;background:' + cols[i % 5] + ';animation-delay:' + (Math.random() * 0.4).toFixed(2) + 's;--dx:' + Math.round(Math.random() * 120 - 60) + 'px'; box.appendChild(s); }
  document.body.appendChild(box); setTimeout(() => box.remove(), 2400); buzz([30, 40, 30]);
}

/* ---------- quick add (natural language, English + Turkish) ---------- */
const ascii = s => String(s).toLocaleLowerCase('tr').replace(/ı/g, 'i').replace(/ç/g, 'c').replace(/ş/g, 's').replace(/ğ/g, 'g').replace(/ö/g, 'o').replace(/ü/g, 'u');
const WD = { pazartesi: 1, monday: 1, sali: 2, tuesday: 2, carsamba: 3, wednesday: 3, persembe: 4, thursday: 4, cuma: 5, friday: 5, cumartesi: 6, saturday: 6, pazar: 0, sunday: 0 };
const WD_RE = 'pazartesi|monday|sal[ıiİI]|tuesday|[çc]ar[şs]amba|wednesday|per[şs]embe|thursday|cumartesi|saturday|cuma|friday|pazar|sunday';
const MON = { ocak: 0, jan: 0, january: 0, subat: 1, feb: 1, february: 1, mart: 2, mar: 2, march: 2, nisan: 3, apr: 3, april: 3, mayis: 4, may: 4, haziran: 5, jun: 5, june: 5, temmuz: 6, jul: 6, july: 6, agustos: 7, aug: 7, august: 7, eylul: 8, sep: 8, sept: 8, september: 8, ekim: 9, oct: 9, october: 9, kasim: 10, nov: 10, november: 10, aralik: 11, dec: 11, december: 11 };
const MON_RE = 'ocak|january|jan|[şs]ubat|february|feb|mart|march|mar|nisan|april|apr|may[ıi]s|may|haziran|june|jun|temmuz|july|jul|a[ğg]ustos|august|aug|eyl[üu]l|september|sept|sep|ekim|october|oct|kas[ıi]m|november|nov|aral[ıi]k|december|dec';
function parseQuick(raw) {
  let w = ' ' + String(raw).replace(/\s+/g, ' ').trim() + ' ';
  const out = { title: '', type: 'todo', date: '', time: '', repeat: 'none', days: [], mmode: 'dom', mday: 0, area: '' };
  const take = (src, fn) => { const m = new RegExp('\\s(?:' + src + ')(?=[\\s,;]|$)', 'i').exec(w); if (!m || fn(m) === false) return false; w = w.slice(0, m.index) + ' ' + w.slice(m.index + m[0].length); return true; };
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const addDays = n => { const d = new Date(today); d.setDate(d.getDate() + n); return dkey(d); };
  const nextWd = n => { let k = (n - today.getDay() + 7) % 7; if (k === 0) k = 7; return addDays(k); };
  const setT = (h, mi, ap) => { h = +h; mi = +(mi || 0); if (ap) { ap = ap.toLowerCase(); if (h < 1 || h > 12) return false; if (ap === 'pm' && h < 12) h += 12; if (ap === 'am' && h === 12) h = 0; } if (h > 23 || mi > 59) return false; out.time = pad(h) + ':' + pad(mi); return true; };
  const yr = s => !s ? 0 : s.length === 2 ? 2000 + +s : +s;
  const setD = (y, mo, d) => {
    if (!(d >= 1 && d <= 31) || mo === undefined) return false;
    let dt = new Date(y || today.getFullYear(), mo, d); if (dt.getMonth() !== mo) return false;
    if (!y && dt < today) dt = new Date(today.getFullYear() + 1, mo, d);
    out.date = dkey(dt); return true;
  };
  take('#(work|i[şs]|personal|ki[şs]isel)', m => { const a = ascii(m[1]); out.area = a === 'work' || a === 'is' ? 'work' : 'personal'; });
  if (!take('(?:every|her)\\s+(' + WD_RE + ')', m => { out.repeat = 'weekly'; out.days = [WD[ascii(m[1])]]; out.date = nextWd(WD[ascii(m[1])]); })) {
    take('every\\s+day|daily|her\\s+g[üu]n|g[üu]nl[üu]k', () => { out.repeat = 'daily'; }) ||
    take('weekdays|hafta\\s+i[çc]i', () => { out.repeat = 'weekly'; out.days = [1, 2, 3, 4, 5]; }) ||
    take('every\\s+week|weekly|her\\s+hafta|haftal[ıi]k', () => { out.repeat = 'weekly'; }) ||
    take('her\\s+ay[ıi]n\\s+(?:ba[şs][ıi]|ilk\\s+g[üu]n[üu])|ay[ıi]n\\s+(?:ba[şs][ıi]|ilk\\s+g[üu]n[üu])|(?:first|1st)\\s+(?:day\\s+)?of\\s+(?:the\\s+|every\\s+|each\\s+)?month|(?:start|beginning)\\s+of\\s+(?:the\\s+|every\\s+|each\\s+)?month', () => { out.repeat = 'monthly'; out.mmode = 'first'; }) ||
    take('her\\s+ay[ıi]n\\s+son\\s+g[üu]n[üu]|ay[ıi]n\\s+son\\s+g[üu]n[üu]|ay[ıi]n\\s+sonu|last\\s+day\\s+of\\s+(?:the\\s+|every\\s+|each\\s+)?month|(?:end|last)\\s+of\\s+(?:the\\s+|every\\s+|each\\s+)?month', () => { out.repeat = 'monthly'; out.mmode = 'last'; }) ||
    take('every\\s+month|monthly|her\\s+ay|ayl[ıi]k', () => { out.repeat = 'monthly'; });
  }
  take('(?:saat|at|@)\\s*(\\d{1,2})(?:[:.](\\d{2}))?\\s*(am|pm)?', m => setT(m[1], m[2], m[3])) ||
  take('(\\d{1,2}):(\\d{2})\\s*(am|pm)?', m => setT(m[1], m[2], m[3])) ||
  take('(\\d{1,2})\\s*(am|pm)', m => setT(m[1], 0, m[2]));
  if (!out.date) {
    take('day\\s+after\\s+tomorrow|[öo]b[üu]r\\s+g[üu]n', () => { out.date = addDays(2); }) ||
    take('tomorrow|tmrw|yar[ıiİI]n', () => { out.date = addDays(1); }) ||
    take('today|bug[üu]n|tonight|bu\\s+ak[şs]am', () => { out.date = addDays(0); }) ||
    take('in\\s+(\\d{1,3})\\s+(day|days|week|weeks)', m => { out.date = addDays(+m[1] * (/^w/i.test(m[2]) ? 7 : 1)); }) ||
    take('(\\d{1,3})\\s+(g[üu]n|hafta)\\s+sonra', m => { out.date = addDays(+m[1] * (ascii(m[2]) === 'hafta' ? 7 : 1)); }) ||
    take('next\\s+week|gelecek\\s+hafta|haftaya', () => { out.date = addDays(7); }) ||
    take('(?:(?:next|this|gelecek|bu|[öo]n[üu]m[üu]zdeki)\\s+)?(' + WD_RE + ')', m => { out.date = nextWd(WD[ascii(m[1])]); }) ||
    take('(\\d{4})-(\\d{2})-(\\d{2})', m => setD(+m[1], +m[2] - 1, +m[3])) ||
    take('(\\d{1,2})\\s+(' + MON_RE + ')(?:\\s+(\\d{4}))?', m => setD(yr(m[3]), MON[ascii(m[2])], +m[1])) ||
    take('(' + MON_RE + ')\\s+(\\d{1,2})(?:\\s+(\\d{4}))?', m => setD(yr(m[3]), MON[ascii(m[1])], +m[2])) ||
    take('(\\d{1,2})/(\\d{1,2})(?:/(\\d{2,4}))?', m => setD(yr(m[3]), +m[2] - 1, +m[1])) ||
    take('(\\d{1,2})\\.(0[1-9]|1[0-2])(?:\\.(\\d{2,4}))?', m => setD(yr(m[3]), +m[2] - 1, +m[1]));
  }
  let title = w.replace(/\s+/g, ' ').trim().replace(/^[\s,;:\-–]+|[\s,;:\-–]+$/g, '');
  title = title.replace(/^(?:on|at|by|saat|tarihinde)\s+/i, '').replace(/\s+(?:on|at|by|saat)$/i, '').trim();
  out.title = title.slice(0, 120);
  const a = ascii(title);
  out.type = /toplanti|meeting|gorusme|standup|(^| )sync( |$)/.test(a) ? 'meeting' : /randevu|appointment|doktor|doctor|dentist|dis hekim/.test(a) ? 'appointment' : /seyahat|trip|travel|ucus|flight|tatil/.test(a) ? 'trip' : /(^| )(call|arama|telefon)( |$)|aramak/.test(a) ? 'call' : /remind|hatirlat/.test(a) ? 'reminder' : 'todo';
  if (!out.date) {
    out.date = addDays(0);
    if (out.time && out.repeat === 'none') { const n = new Date(); if (+out.time.slice(0, 2) * 60 + +out.time.slice(3) < n.getHours() * 60 + n.getMinutes()) out.date = addDays(1); }
  }
  if (out.repeat === 'weekly' && !out.days.length) out.days = [pd(out.date).getDay()];
  if (out.repeat === 'monthly') out.mday = pd(out.date).getDate();
  return out;
}
const quickPreview = p => p.title ? typeOf(p.type)[1] + ' ' + p.title + ' · ' + (p.repeat !== 'none' ? repeatText(p) + ' from ' : '') + dayLabel(p.date) + (p.time ? ' · ' + p.time : '') + (p.area ? ' · ' + areaOf(p.area)[1] + ' ' + areaOf(p.area)[2] : '') : 'Type what to do…';
function addQuick(text) {
  const p = parseQuick(text); if (!p.title) return null;
  const t = { id: uid(), title: p.title, type: p.type, date: p.date, time: p.time, repeat: p.repeat, days: p.days, mmode: p.mmode, mday: p.mday, area: p.area || S.settings.area || '', notes: '', subs: [], doneDays: {}, created: Date.now(), est: 0 };
  S.tasks.push(t); save(); return t;
}
const QA_HINT = 'Try: “friday 10:00 call bank”, “yarın saat 9 toplantı #work”, “her gün 08:00 ilaç”';
function quickAddHTML() {
  return '<section class="card qa" style="gap:6px"><div class="row"><input type="text" id="qa" placeholder="Quick add: tomorrow 14:30 meeting" aria-label="Quick add task" autocomplete="off" enterkeyhint="done"><button class="btn pri" id="qaBtn">Add</button></div><div class="sub" id="qaPrev">' + esc(QA_HINT) + '</div></section>';
}

/* ---------- calendar export (.ics) ---------- */
function taskICS(t) {
  const ex = s => String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
  const t0 = t.repeat === 'none' ? t.date : firstOcc(t), d = t0.replace(/-/g, ''), stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//FocusDay//EN', 'CALSCALE:GREGORIAN', 'BEGIN:VEVENT', 'UID:' + t.id + '@focusday', 'DTSTAMP:' + stamp];
  if (t.time) { const s = +t.time.slice(0, 2) * 60 + +t.time.slice(3), e = Math.min(s + 45, 1439); L.push('DTSTART:' + d + 'T' + t.time.replace(':', '') + '00', 'DTEND:' + d + 'T' + pad(Math.floor(e / 60)) + pad(e % 60) + '00'); }
  else { const n = pd(t0); n.setDate(n.getDate() + 1); L.push('DTSTART;VALUE=DATE:' + d, 'DTEND;VALUE=DATE:' + dkey(n).replace(/-/g, '')); }
  const rr = { daily: 'FREQ=DAILY', weekdays: 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR', weekly: 'FREQ=WEEKLY;BYDAY=' + taskDays(t).map(x => ICSD[x]).join(','), monthly: 'FREQ=MONTHLY;BYMONTHDAY=' + (t.mmode === 'first' ? '1' : t.mmode === 'last' ? '-1' : (t.mday || pd(t.date).getDate())) }[t.repeat]; if (rr) L.push('RRULE:' + rr);
  L.push('SUMMARY:' + ex(t.title));
  const desc = [t.notes].concat((t.subs || []).map(s => (s.done ? '[x] ' : '[ ] ') + s.text)).filter(Boolean).join('\n'); if (desc) L.push('DESCRIPTION:' + ex(desc));
  if (t.time) L.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + ex(t.title), 'TRIGGER:-PT15M', 'END:VALARM');
  L.push('END:VEVENT', 'END:VCALENDAR'); return L.join('\r\n') + '\r\n';
}
function downloadICS(t) {
  const blob = new Blob([taskICS(t)], { type: 'text/calendar' }), a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = (t.title.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'task') + '.ics';
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  toast('Calendar file ready — open it to add the event', null);
}

/* ---------- Today: summary ---------- */
let openTask = null;
const inArea = t => !S.settings.area || t.area === S.settings.area;
function areaChips() {
  const opts = [['', 'All']].concat(AREAS.map(a => [a[0], a[1] + ' ' + a[2]]));
  return '<div class="chips" role="group" aria-label="Filter by area" style="padding-bottom:8px">' + opts.map(o => '<button class="chip' + (S.settings.area === o[0] ? ' sel' : '') + '" data-area="' + o[0] + '" aria-pressed="' + (S.settings.area === o[0]) + '">' + o[1] + '</button>').join('') + '</div>';
}
function taskDetailHTML(t) {
  let h = '<div class="tdet">';
  if (t.notes) h += '<div class="tnote">' + esc(t.notes) + '</div>';
  (t.subs || []).forEach(s => { h += '<div class="srow"><button class="chk sm' + (s.done ? ' on' : '') + '" data-st="' + t.id + '|' + s.id + '" role="checkbox" aria-checked="' + !!s.done + '" aria-label="' + esc(s.text) + '">' + (s.done ? '✓' : '') + '</button><span class="stxt' + (s.done ? ' done' : '') + '">' + esc(s.text) + '</span><button class="icon sm" data-sx="' + t.id + '|' + s.id + '" aria-label="Delete item: ' + esc(s.text) + '">✕</button></div>'; });
  h += '<form class="row" data-sf="' + t.id + '"><input type="text" maxlength="120" placeholder="Add checklist item" aria-label="New checklist item for ' + esc(t.title) + '"><button class="btn" type="submit">Add</button></form>';
  return h + '<div class="row"><button class="btn sp" data-ics="' + t.id + '">📅 Add to Calendar</button><button class="btn sp" data-tedit="' + t.id + '">Edit</button></div></div>';
}
function timelineHTML(list, today) {
  const timed = list.filter(t => t.time), any = list.filter(t => !t.time), DUR = 45, PX = 56;
  let h = any.length ? '<div class="tl-any">' + any.map(t => '<button class="chip' + (isDone(t, today) ? ' done' : '') + '" data-tc="' + t.id + '" role="checkbox" aria-checked="' + isDone(t, today) + '">' + typeOf(t.type)[1] + ' ' + esc(t.title) + '</button>').join('') + '</div>' : '';
  if (!timed.length) return h + '<div class="empty">No timed tasks today.</div>';
  const mins = t => +t.time.slice(0, 2) * 60 + +t.time.slice(3), ms = timed.map(mins);
  const start = Math.min(8 * 60, Math.floor(Math.min(...ms) / 60) * 60), end = Math.min(24 * 60, Math.max(18 * 60, Math.ceil((Math.max(...ms) + DUR) / 60) * 60));
  const items = timed.map(t => ({ t, s: mins(t), e: mins(t) + DUR })).sort((a, b) => a.s - b.s);
  let cl = [], clEnd = -1; const flush = () => { const n = Math.max(...cl.map(c => c.col)) + 1; cl.forEach(c => { c.n = n; }); cl = []; clEnd = -1; };
  items.forEach(it => { if (cl.length && it.s >= clEnd) flush(); const used = cl.filter(c => c.e > it.s).map(c => c.col); let col = 0; while (used.includes(col)) col++; it.col = col; cl.push(it); clEnd = Math.max(clEnd, it.e); });
  if (cl.length) flush();
  h += '<div class="tl" style="height:' + (end - start) / 60 * PX + 'px">';
  for (let m = start; m <= end; m += 60) h += '<div class="tl-h" style="top:' + (m - start) / 60 * PX + 'px"><span>' + pad(m / 60 % 24) + ':00</span></div>';
  h += '<div class="tl-grid">' + items.map(it => {
    const d = isDone(it.t, today);
    return '<button class="blk' + (d ? ' done' : '') + '" data-tc="' + it.t.id + '" role="checkbox" aria-checked="' + d + '" style="--tc:' + (TCOL[it.t.type] || TCOL.todo) + ';top:' + (it.s - start) / 60 * PX + 'px;height:' + (DUR / 60 * PX - 3) + 'px;left:calc(' + it.col * 100 / it.n + '% + 1px);width:calc(' + 100 / it.n + '% - 3px)"><b>' + typeOf(it.t.type)[1] + ' ' + esc(it.t.title) + '</b><span>' + it.t.time + '</span></button>';
  }).join('') + '</div>';
  const n = new Date(), nm = n.getHours() * 60 + n.getMinutes();
  if (nm >= start && nm <= end) h += '<div class="tl-now" aria-hidden="true" style="top:' + (nm - start) / 60 * PX + 'px"></div>';
  return h + '</div>';
}
function todoRows(list, today) {
  return list.slice().sort((a, b) => isDone(a, today) - isDone(b, today)).map(t => {
    const d = isDone(t, today), ar = areaOf(t.area), ns = (t.subs || []).length, nd2 = (t.subs || []).filter(s => s.done).length, open = openTask === t.id;
    return '<div class="item ' + (d ? 'done' : '') + '"><button class="chk ' + (d ? 'on' : '') + (pulse === t.id ? ' pop' : '') + '" role="checkbox" aria-checked="' + d + '" aria-label="' + esc(t.title) + '" data-tc="' + t.id + '">' + (d ? '✓' : '') + '</button>' +
      tchip(t) + '<button class="link sp" data-tx="' + t.id + '" aria-expanded="' + open + '"><div class="title" style="white-space:normal">' + esc(t.title) + '</div><div class="sub">' + (t.time || 'All day') + (t.repeat !== 'none' ? ' · ' + repeatText(t) : '') + (ns ? ' · ☑ ' + nd2 + '/' + ns : '') + (t.notes ? ' · 📝' : '') + (ar ? ' · ' + ar[1] + ' ' + ar[2] : '') + '</div></button></div>' + (open ? taskDetailHTML(t) : '');
  }).join('');
}
function viewToday() {
  const today = dkey(), all = tasksFor(today), list = all.filter(inArea), over = overdue().filter(inArea);
  const hr = new Date().getHours(), greet = hr < 12 ? 'Good morning' : hr < 18 ? 'Good afternoon' : 'Good evening';
  const dayStr = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
  const pr = dayProgress(), best = Math.max(0, ...S.habits.map(habitStreak));
  let h = '<section class="hero' + (pr.total && pr.done === pr.total ? ' win' : '') + '"><div class="hr" role="img" aria-label="' + pr.pct + ' percent of today done"><div class="hring" style="--p:' + pr.pct + '"></div><b>' + pr.pct + '%</b></div>' +
    '<div class="hx"><h1>' + greet + '</h1><div class="hsub">' + esc(dayStr) + '</div><div class="hline">' + (!pr.total ? 'A clean slate. Add something in Plan.' : pr.done === pr.total ? 'All done — nice work 🎉' : pr.done + ' of ' + pr.total + ' done') + (best >= 2 ? ' · 🔥 ' + best + '-day streak' : '') + '</div></div></section>';
  h += '<div class="grid3" id="info" aria-label="Weather, clocks and exchange rate">' + infoHTML() + '</div>';
  const nd = nudges();
  if (nd.length) h += '<section class="card nudge" aria-label="Smart nudges"><h2>✨ Smart nudges</h2>' + nd.map(n => '<div class="nrow"><span class="nic" aria-hidden="true">' + n[0] + '</span><span>' + esc(n[1]) + '</span></div>').join('') + '</section>';
  if (hr >= 18 && !(S.reviews[today] && S.reviews[today].done)) h += '<div class="banner"><span>🌙 Wrap up your day — plan tomorrow.</span><button class="btn pri" data-go="review">Review</button></div>';
  if (new Date().getDay() === 0) h += '<div class="banner"><span>It\'s Sunday — your weekly report is ready.</span><button class="btn pri" data-go="report">Open</button></div>';
  if (over.length) {
    h += '<section class="card" style="gap:6px"><h2 style="color:var(--danger)">Overdue</h2>';
    over.forEach(t => {
      h += '<div class="item"><button class="chk" role="checkbox" aria-checked="false" aria-label="' + esc(t.title) + '" data-od="' + t.id + '"></button>' + tchip(t) + '<span class="title">' + esc(t.title) + '</span><span class="sub">' + dayLabel(t.date) + '</span>' +
        '<button class="btn" data-mv="' + t.id + '" aria-label="Move to today: ' + esc(t.title) + '">→ Today</button></div>';
    });
    h += (over.length > 1 ? '<button class="btn" id="mvAll">All → Today</button>' : '') + '</section>';
  }
  h += '<section class="card" style="gap:6px"><h2>To-do</h2>' + (S.tasks.some(t => t.area) || S.settings.area ? areaChips() : '') + (list.length ? todoRows(list, today) : '<div class="empty">Nothing to do today ✨<br>Add items in Plan.</div>') + '</section>';
  h += '<section class="card" style="gap:6px"><h2>Day plan</h2>' + timelineHTML(list, today) + '</section>';

  h += '<section class="card"><h2 style="padding-bottom:6px">Habits</h2>';
  if (!S.habits.length) h += '<div class="empty">No habits yet. Add one in Plan.</div>';
  S.habits.forEach(x => {
    const a = habitAmt(x, today), pa = periodAmt(x, today), per = perOf(x), met = pa >= x.goal, sk = per === 'day' && !met && habitSkipped(x, today), st = habitStreak(x), p = Math.min(100, Math.round(100 * pa / x.goal));
    h += '<div class="habit"><div class="row"><span class="mring' + (met ? ' on' : '') + (sk ? ' sk' : '') + (pulse === x.id ? ' pop' : '') + '" style="--p:' + p + '" aria-hidden="true"><i>' + (met ? '✓' : sk ? '–' : '') + '</i></span><div class="sp"><div class="title" style="white-space:normal">' + esc(x.title) + '</div>' +
      '<div class="sub">' + (st >= 2 ? '<span class="flame">🔥 ' + st + '</span> ' : '') + fmtNum(pa) + ' / ' + fmtNum(x.goal) + ' ' + esc(x.unit) + (per === 'day' ? '' : ' this ' + per) + (per !== 'day' && a > 0 ? ' · today ' + fmtNum(a) : '') + (met ? ' · done' : sk ? ' · skipped today' : '') + (st >= 2 ? '' : st ? ' · ' + streakText(st, x) : '') + '</div></div>' +
      (a > 0 ? '<button class="btn" data-hr="' + x.id + '" aria-label="Reset today: ' + esc(x.title) + '">Reset</button>' : per === 'day' && !met ? '<button class="btn" data-hskip="' + x.id + '" aria-label="' + (sk ? 'Undo skip: ' : 'Skip today: ') + esc(x.title) + '">' + (sk ? 'Undo skip' : 'Skip') + '</button>' : '') + '</div>' +
      '<form class="row" data-hf="' + x.id + '"><input type="text" inputmode="decimal" placeholder="How many ' + esc(x.unit) + '?" aria-label="Amount of ' + esc(x.unit) + ' for ' + esc(x.title) + '"><button class="btn pri" type="submit">Add</button>' + (met ? '' : '<button class="btn" type="button" data-hdone="' + x.id + '" aria-label="Mark done: ' + esc(x.title) + '">Done</button>') + '</form></div>';
  });
  h += '</section>';

  const sess = S.sessions.filter(s => dkey(new Date(s.start)) === today).sort((a, b) => a.start - b.start), tot = sess.reduce((q, s) => q + s.dur, 0);
  h += '<section class="card" style="gap:8px"><h2>Pomodoro</h2><div class="g2"><div class="stat"><b>' + sess.length + '</b><span class="sub">' + (sess.length === 1 ? 'Session' : 'Sessions') + '</span></div><div class="stat"><b>' + fmtMin(tot) + '</b><span class="sub">Focus time</span></div></div>' +
    (sess.length ? sess.map(s => '<div class="item"><span class="sub" style="width:44px">' + fmtClock(s.start) + '</span><span class="title">' + esc(s.label || 'Focus') + '</span><span class="pill">' + s.dur + ' min</span></div>').join('') : '<div class="empty">No focus sessions yet today.</div>') + '</section>';
  return h;
}
function bindTaskDetail() {
  const find = id => S.tasks.find(x => x.id === id);
  document.querySelectorAll('[data-tx]').forEach(b => b.onclick = () => { openTask = openTask === b.dataset.tx ? null : b.dataset.tx; render(); });
  document.querySelectorAll('[data-st]').forEach(b => b.onclick = () => { const [tid, sid] = b.dataset.st.split('|'), t = find(tid), s = t && t.subs.find(x => x.id === sid); if (s) { s.done = !s.done; save(); render(); } });
  document.querySelectorAll('[data-sx]').forEach(b => b.onclick = () => { const [tid, sid] = b.dataset.sx.split('|'), t = find(tid); if (t) { t.subs = t.subs.filter(x => x.id !== sid); save(); render(); } });
  document.querySelectorAll('[data-sf]').forEach(f => f.onsubmit = e => {
    e.preventDefault(); const t = find(f.dataset.sf), v = f.querySelector('input').value.trim(); if (!t || !v) return;
    t.subs = t.subs || []; t.subs.push({ id: uid(), text: v.slice(0, 120), done: false }); save(); render();
    const nf2 = document.querySelector('[data-sf="' + t.id + '"] input'); if (nf2) nf2.focus();
  });
  document.querySelectorAll('[data-ics]').forEach(b => b.onclick = () => { const t = find(b.dataset.ics); if (t) downloadICS(t); });
  document.querySelectorAll('[data-tedit]').forEach(b => b.onclick = () => { const t = find(b.dataset.tedit); if (t) { form = formFrom(t); go('plan'); } });
}
function openSearch() { go('more'); moreSub = 'search'; render(); window.scrollTo(0, 0); }
function bindToday() {
  document.querySelectorAll('[data-go]').forEach(b => b.onclick = () => go(b.dataset.go));
  document.querySelectorAll('[data-area]').forEach(b => b.onclick = () => { S.settings.area = b.dataset.area; save(); render(); });
  document.querySelectorAll('[data-tc]').forEach(b => b.onclick = () => toggleDone(b.dataset.tc, dkey()));
  document.querySelectorAll('[data-od]').forEach(b => b.onclick = () => { const t = S.tasks.find(x => x.id === b.dataset.od); if (t) toggleDone(t.id, t.date); });
  document.querySelectorAll('[data-mv]').forEach(b => b.onclick = () => { const t = S.tasks.find(x => x.id === b.dataset.mv); if (t) { t.date = dkey(); save(); render(); } });
  if ($('#mvAll')) $('#mvAll').onclick = () => { const was = overdue().filter(inArea).map(t => [t, t.date]); was.forEach(([t]) => { t.date = dkey(); }); save(); render(); toast(was.length + ' tasks moved to today', () => { was.forEach(([t, d]) => { t.date = d; }); save(); render(); }); };
  document.querySelectorAll('[data-hr]').forEach(b => b.onclick = () => setHabit(b.dataset.hr, () => 0));
  document.querySelectorAll('[data-hskip]').forEach(b => b.onclick = () => skipHabit(b.dataset.hskip));
  document.querySelectorAll('[data-hdone]').forEach(b => b.onclick = () => { const x = S.habits.find(q => q.id === b.dataset.hdone); if (x) setHabit(x.id, a => a + Math.max(0, x.goal - periodAmt(x, dkey()))); });
  document.querySelectorAll('[data-hf]').forEach(f => f.onsubmit = e => {
    e.preventDefault();
    const v = parseNum(f.querySelector('input').value);
    if (!(v > 0) || v > 100000) { toast('Enter an amount greater than 0', null); return; }
    setHabit(f.dataset.hf, a => a + v);
  });
  bindTaskDetail();
}

/* ---------- evening review ---------- */
function skipHabit(id) { const x = S.habits.find(q => q.id === id); if (!x) return; x.skips = x.skips || {}; const k = dkey(); if (x.skips[k]) delete x.skips[k]; else x.skips[k] = 1; save(); render(); }
function viewReview() {
  const today = dkey(), tm = new Date(); tm.setDate(tm.getDate() + 1); const tom = dkey(tm);
  const ts = tasksFor(today), open = ts.filter(t => !isDone(t, today)), pr = dayProgress();
  const mins = S.sessions.filter(s => dkey(new Date(s.start)) === today).reduce((q, s) => q + s.dur, 0);
  const hopen = S.habits.filter(x => !habitMet(x, today) && !(perOf(x) === 'day' && habitSkipped(x, today)));
  const tl = tasksFor(tom), rv = S.reviews[today] || {};
  let h = '<button class="btn" data-go="today" style="align-self:flex-start">‹ Today</button><h1>Wrap up</h1><div class="sub">Close the day, plan tomorrow.</div>';
  h += '<section class="card"><div class="grid3"><div class="stat"><b>' + ts.filter(t => isDone(t, today)).length + '/' + ts.length + '</b><span class="sub">Tasks</span></div><div class="stat"><b>' + S.habits.filter(x => habitMet(x, today)).length + '/' + S.habits.length + '</b><span class="sub">Habits</span></div><div class="stat"><b>' + fmtMin(mins) + '</b><span class="sub">Focus</span></div></div></section>';
  h += '<section class="card"><h2 style="padding-bottom:6px">Unfinished today</h2>';
  if (!open.length) h += '<div class="empty">Everything is done 🎉</div>';
  open.forEach(t => {
    h += '<div class="item" style="flex-wrap:wrap;padding:8px 0">' + tchip(t) + '<span class="title" style="white-space:normal">' + esc(t.title) + '</span><div class="row" style="width:100%;padding-left:44px"><button class="btn" data-rdone="' + t.id + '" aria-label="Mark done: ' + esc(t.title) + '">Done</button>' +
      (t.repeat === 'none' ? '<button class="btn" data-rmv="' + t.id + '" aria-label="Move to tomorrow: ' + esc(t.title) + '">→ Tomorrow</button>' : '<span class="sub">Repeats</span>') + '<button class="icon" data-rdel="' + t.id + '" aria-label="Delete: ' + esc(t.title) + '">🗑</button></div></div>';
  });
  h += '</section>';
  if (hopen.length) {
    h += '<section class="card"><h2 style="padding-bottom:6px">Habits still open</h2>';
    hopen.forEach(x => { h += '<div class="item"><span class="title">' + esc(x.title) + '</span><span class="sub">' + fmtNum(r2(x.goal - periodAmt(x, today))) + ' ' + esc(x.unit) + ' left' + (perOf(x) === 'day' ? '' : ' this ' + perOf(x)) + '</span>' + (perOf(x) === 'day' ? '<button class="btn" data-rskip="' + x.id + '" aria-label="Skip today: ' + esc(x.title) + '">Skip</button>' : '') + '</div>'; });
    h += '</section>';
  }
  h += '<section class="card"><h2 style="padding-bottom:6px">Tomorrow</h2>' + (tl.length ? tl.map(t => '<div class="item">' + tchip(t) + '<span class="title">' + esc(t.title) + '</span><span class="sub">' + (t.time || 'All day') + '</span></div>').join('') : '<div class="empty">Nothing planned yet.</div>') + '</section>';
  h += '<section class="card" style="gap:8px"><h2>Note for tomorrow-you</h2><textarea id="rvNote" rows="3" maxlength="300" placeholder="Optional. It shows up in Smart nudges tomorrow." aria-label="Note for tomorrow">' + esc(rv.note || '') + '</textarea></section>';
  return h + '<button class="btn pri big" id="rvFinish">Finish review</button>';
}
function bindReview() {
  const today = dkey(), tom = (() => { const d = new Date(); d.setDate(d.getDate() + 1); return dkey(d); })();
  document.querySelectorAll('[data-rdone]').forEach(b => b.onclick = () => toggleDone(b.dataset.rdone, today));
  document.querySelectorAll('[data-rmv]').forEach(b => b.onclick = () => { const t = S.tasks.find(x => x.id === b.dataset.rmv); if (!t) return; const was = t.date; t.date = tom; save(); render(); toast('"' + t.title + '" moved to tomorrow', () => { t.date = was; save(); render(); }); });
  document.querySelectorAll('[data-rdel]').forEach(b => b.onclick = () => removeTask(b.dataset.rdel));
  document.querySelectorAll('[data-rskip]').forEach(b => b.onclick = () => skipHabit(b.dataset.rskip));
  const note = () => { S.reviews[today] = Object.assign(S.reviews[today] || {}, { note: $('#rvNote').value.trim() }); save(); };
  $('#rvNote').oninput = note;
  $('#rvFinish').onclick = () => { note(); S.reviews[today].done = true; save(); go('today'); toast('Day closed. Rest well 🌙', null); };
}

/* ---------- Plan: tasks + habits ---------- */
function timeOptions(f) {
  const vals = []; for (let m = 0; m < 1440; m += 15) vals.push(pad(Math.floor(m / 60)) + ':' + pad(m % 60));
  if (f.hasTime && !vals.includes(f.time)) { vals.push(f.time); vals.sort(); }
  return '<option value=""' + (!f.hasTime ? ' selected' : '') + '>All day</option>' + vals.map(v => '<option' + (f.hasTime && f.time === v ? ' selected' : '') + '>' + v + '</option>').join('');
}
function dateOptions(f) {
  return next7().map(d => '<option value="' + d + '"' + (!f.other && f.date === d ? ' selected' : '') + '>' + (d === dkey() ? 'Today' : dayLabel(d)) + '</option>').join('') + '<option value="other"' + (f.other ? ' selected' : '') + '>Other date…</option>';
}
function formHTML() {
  const f = form, habit = f.type === 'habit', types = f.id ? (habit ? FORM_TYPES.filter(t => t[0] === 'habit') : TYPES) : FORM_TYPES;
  const sel = (v, cur) => v === cur ? ' selected' : '';
  let h = '<section class="card" style="gap:10px"><h2>' + (f.id ? 'Edit' : 'New') + '</h2>' +
    '<input type="text" id="f-title" value="' + esc(f.title) + '" placeholder="' + (habit ? 'e.g. Read, Run, Brush teeth' : 'What is it?') + '" aria-label="Title" maxlength="120" autocomplete="off">';
  const typeSel = '<label class="sub" for="f-type">Type</label><select id="f-type">' + types.map(t => '<option value="' + t[0] + '"' + sel(t[0], f.type) + '>' + t[1] + ' ' + t[2] + '</option>').join('') + '</select>';
  if (habit) {
    h += '<div>' + typeSel + '</div><div class="hrow"><input type="text" inputmode="decimal" id="h-goal" value="' + esc(f.goal) + '" aria-label="Goal amount" maxlength="7" autocomplete="off"><select id="h-unit" aria-label="Unit">' + UNITS.map(u => '<option' + sel(u, f.unit) + '>' + u + '</option>').join('') + '</select><select id="h-per" aria-label="Goal period">' + PERS.map(p => '<option value="' + p[0] + '"' + sel(p[0], f.per) + '>' + p[1] + '</option>').join('') + '</select></div>';
  } else {
    h += '<div class="g2"><div>' + typeSel + '</div><div><label class="sub" for="f-repeat">Repeat</label><select id="f-repeat">' + [['none', 'No repeat'], ['daily', 'Every day'], ['weekly', 'Days of the week'], ['monthly', 'Monthly']].map(r => '<option value="' + r[0] + '"' + sel(r[0], f.repeat === 'weekdays' ? 'weekly' : f.repeat) + '>' + r[1] + '</option>').join('') + '</select></div>' +
      '<div><label class="sub" for="f-date">' + (f.repeat === 'none' ? 'Date' : 'Starts') + '</label><select id="f-date">' + dateOptions(f) + '</select></div>' +
      '<div><label class="sub" for="f-time">Time</label><select id="f-time">' + timeOptions(f) + '</select></div></div>' +
      (f.other ? '<input type="date" id="f-date2" value="' + f.date + '" aria-label="Pick a date">' : '');
    if (f.repeat === 'weekly') h += '<div class="wdays" role="group" aria-label="Days of the week">' + WORDER.map(w => '<button type="button" class="chip' + (f.days.includes(w) ? ' sel' : '') + '" data-wd="' + w + '" aria-pressed="' + f.days.includes(w) + '">' + WDN[w] + '</button>').join('') + '</div>' + (f.days.length ? '' : '<div class="sub" style="text-align:center">Pick one or more days</div>');
    if (f.repeat === 'monthly') h += '<div class="' + (f.mmode === 'dom' ? 'g2' : '') + '"><div><label class="sub" for="f-mmode">Repeat on</label><select id="f-mmode"><option value="dom"' + sel('dom', f.mmode) + '>A day of the month</option><option value="first"' + sel('first', f.mmode) + '>First day of the month</option><option value="last"' + sel('last', f.mmode) + '>Last day of the month</option></select></div>' +
      (f.mmode === 'dom' ? '<div><label class="sub" for="f-mday">Day</label><select id="f-mday">' + Array.from({ length: 31 }, (_, i) => '<option' + sel(i + 1, +f.mday) + '>' + (i + 1) + '</option>').join('') + '</select></div>' : '') + '</div>';
    h += '<div><div class="sub" id="f-arealbl">Area</div><div class="seg" role="group" aria-labelledby="f-arealbl">' + [['', 'None']].concat(AREAS.map(a => [a[0], a[1] + ' ' + a[2]])).map(a => '<button type="button" data-farea="' + a[0] + '" class="' + (f.area === a[0] ? 'on' : '') + '" aria-pressed="' + (f.area === a[0]) + '">' + a[1] + '</button>').join('') + '</div></div>' +
      '<details class="more" id="f-more"' + (f.more || f.notes || f.checklist ? ' open' : '') + '><summary>Notes &amp; checklist</summary><label class="sub" for="f-notes">Notes</label><textarea id="f-notes" rows="3" maxlength="1000" placeholder="Details, numbers, who to ask…">' + esc(f.notes) + '</textarea><label class="sub" for="f-check">Checklist (one item per line)</label><textarea id="f-check" rows="4" maxlength="1500" placeholder="Item one\nItem two">' + esc(f.checklist) + '</textarea></details>' +
      (f.id ? '<button class="btn" id="f-ics">📅 Add to Calendar</button>' : '');
  }
  return h + '<div class="g2"><button class="btn pri" id="f-save">Save</button><button class="btn" id="f-cancel">Cancel</button></div>' + (f.id ? '<button class="btn" id="f-del" style="color:var(--danger)">Delete</button>' : '') + '</section>';
}
function bindForm() {
  const f = form, q = id => document.getElementById(id);
  q('f-title').oninput = e => { f.title = e.target.value; };
  q('f-type').onchange = e => { f.type = e.target.value; if (f.type !== 'habit' && f.type !== 'todo' && f.type !== 'trip' && !f.hasTime) f.hasTime = true; render(); };
  if (f.type === 'habit') {
    q('h-goal').oninput = e => { f.goal = e.target.value; };
    q('h-unit').onchange = e => { f.unit = e.target.value; };
    q('h-per').onchange = e => { f.per = e.target.value; };
  } else {
    q('f-repeat').onchange = e => { f.repeat = e.target.value; if (f.repeat === 'weekly' && !f.days.length) f.days = [pd(f.date).getDay()]; render(); };
    document.querySelectorAll('[data-wd]').forEach(b => b.onclick = () => { const w = +b.dataset.wd; f.days = f.days.includes(w) ? f.days.filter(x => x !== w) : f.days.concat(w); render(); });
    document.querySelectorAll('[data-farea]').forEach(b => b.onclick = () => { f.area = b.dataset.farea; render(); });
    if (q('f-mmode')) q('f-mmode').onchange = e => { f.mmode = e.target.value; render(); };
    if (q('f-mday')) q('f-mday').onchange = e => { f.mday = +e.target.value; };
    q('f-notes').oninput = e => { f.notes = e.target.value; };
    q('f-check').oninput = e => { f.checklist = e.target.value; };
    q('f-more').ontoggle = e => { f.more = e.target.open; };
    if (q('f-ics')) q('f-ics').onclick = () => { const t = S.tasks.find(x => x.id === f.id); if (t) downloadICS(t); };
    q('f-date').onchange = e => { if (e.target.value === 'other') { f.other = true; } else { f.other = false; f.date = e.target.value; } render(); };
    if (q('f-date2')) q('f-date2').onchange = e => { f.date = e.target.value || dkey(); };
    q('f-time').onchange = e => { f.hasTime = e.target.value !== ''; if (f.hasTime) f.time = e.target.value; };
  }
  q('f-save').onclick = saveForm;
  q('f-cancel').onclick = () => { form = null; render(); };
  if (q('f-del')) q('f-del').onclick = () => { const id = f.id, habit = f.type === 'habit'; form = null; habit ? removeHabit(id) : removeTask(id); };
}
function bindQuick() {
  const qa = $('#qa'), prev = $('#qaPrev'); if (!qa) return;
  qa.oninput = () => { prev.textContent = qa.value.trim() ? quickPreview(parseQuick(qa.value)) : QA_HINT; };
  qa.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); $('#qaBtn').click(); } };
  $('#qaBtn').onclick = () => {
    const t = addQuick(qa.value); if (!t) { toast('Type what you want to do first', null); qa.focus(); return; }
    render(); toast('Added: ' + t.title + ' · ' + dayLabel(t.date) + (t.time ? ' ' + t.time : ''), () => { S.tasks = S.tasks.filter(x => x.id !== t.id); save(); render(); });
  };
}
function viewPlan() {
  const today = dkey();
  const row = t => '<div class="item">' + tchip(t) + '<button class="link sp" data-te="' + t.id + '"><div class="title" style="white-space:normal">' + esc(t.title) + '</div><div class="sub">' + esc(taskMeta(t)) + '</div></button>' +
    '<button class="icon" data-td="' + t.id + '" aria-label="Delete: ' + esc(t.title) + '">🗑</button></div>';
  const over = overdue().filter(inArea), oneoff = S.tasks.filter(t => inArea(t) && t.repeat === 'none' && t.date >= today && !isDone(t, t.date)).sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || ''))), rep = S.tasks.filter(t => inArea(t) && t.repeat !== 'none');
  let h = '<h1>Plan</h1>';
  h += form ? formHTML() : quickAddHTML() + '<button class="btn pri big" id="newItem">+ New</button>';
  h += '<section class="card" style="gap:2px"><h2 style="padding-bottom:6px">Planned</h2>' + (S.tasks.some(t => t.area) || S.settings.area ? areaChips() : '');
  if (!over.length && !oneoff.length && !rep.length && !S.habits.length) h += '<div class="empty">Nothing here yet. Tap “+ New”.</div>';
  if (over.length) h += '<div class="sub grp" style="color:var(--danger)">Overdue</div>' + over.map(row).join('');
  let last = '';
  oneoff.forEach(t => { if (t.date !== last) { last = t.date; h += '<div class="sub grp">' + esc(dayLabel(t.date)) + '</div>'; } h += row(t); });
  if (rep.length) h += '<div class="sub grp">Repeating</div>' + rep.map(row).join('');
  if (S.habits.length) {
    h += '<div class="sub grp">Habits</div>';
    S.habits.forEach(x => {
      h += '<div class="item"><span class="tdot" style="--tc:#34D399" aria-hidden="true">🔁</span><button class="link sp" data-he="' + x.id + '"><div class="title" style="white-space:normal">' + esc(x.title) + '</div><div class="sub">' + fmtNum(x.goal) + ' ' + esc(x.unit) + ' per ' + perOf(x) + '</div></button>' +
        '<button class="icon" data-hd="' + x.id + '" aria-label="Delete habit: ' + esc(x.title) + '">🗑</button></div>';
    });
  }
  return h + '</section>';
}
function bindPlan() {
  if ($('#newItem')) $('#newItem').onclick = () => { form = blankForm(); render(); };
  bindQuick();
  if (form) bindForm();
  document.querySelectorAll('[data-te]').forEach(b => b.onclick = () => { const t = S.tasks.find(x => x.id === b.dataset.te); if (t) { form = formFrom(t); render(); window.scrollTo(0, 0); } });
  document.querySelectorAll('[data-he]').forEach(b => b.onclick = () => { const x = S.habits.find(q => q.id === b.dataset.he); if (x) { form = formFromHabit(x); render(); window.scrollTo(0, 0); } });
  document.querySelectorAll('[data-area]').forEach(b => b.onclick = () => { S.settings.area = b.dataset.area; save(); render(); });
  document.querySelectorAll('[data-td]').forEach(b => b.onclick = () => removeTask(b.dataset.td));
  document.querySelectorAll('[data-hd]').forEach(b => b.onclick = () => removeHabit(b.dataset.hd));
}

/* in-app reminders for tasks with a time (the server covers the locked phone) */
function checkReminders() {
  const now = new Date(), day = dkey(now), mins = now.getHours() * 60 + now.getMinutes();
  tasksFor(day).forEach(t => {
    if (!t.time || isDone(t, day)) return;
    const at = +t.time.slice(0, 2) * 60 + +t.time.slice(3), k = t.id + '@' + day;
    if (mins >= at && mins - at < 60 && !S.notified[k]) {
      S.notified[k] = 1; save();
      if (!pushOn()) notify(typeOf(t.type)[2], t.title, 'task-' + t.id);
      toast(typeOf(t.type)[1] + ' ' + t.title, null);
    }
  });
  const keep = Object.keys(S.notified).filter(k => k.endsWith('@' + day));
  if (keep.length !== Object.keys(S.notified).length) { const n = {}; keep.forEach(k => n[k] = 1); S.notified = n; save(); }
}

/* ---------- pomodoro ---------- */
let wakeLock = null, tick = null;
const phaseLen = p => (p === 'focus' ? S.settings.focus : p === 'brk' ? S.settings.brk : S.settings.long) * 60;
const phaseName = p => p === 'focus' ? 'Focus' : p === 'brk' ? 'Break' : 'Long break';
function remaining() { const T = S.timer; return T.running ? Math.max(0, Math.ceil((T.endsAt - Date.now()) / 1000)) : T.remaining; }
async function lockScreen(on) {
  try {
    if (on && S.settings.wake && 'wakeLock' in navigator) wakeLock = await navigator.wakeLock.request('screen');
    else if (wakeLock) { await wakeLock.release(); wakeLock = null; }
  } catch (_) { /* not supported */ }
}
function startTimer() {
  const T = S.timer; if (T.running) return;
  T.endsAt = Date.now() + T.remaining * 1000; T.running = true; T.startedAt = T.startedAt || Date.now();
  save(); lockScreen(true); render();
}
function pauseTimer() {
  const T = S.timer; if (!T.running) return;
  T.remaining = remaining(); T.running = false; save(); lockScreen(false); render();
}
function nextPhase(finished) {
  const T = S.timer;
  if (T.phase === 'focus') {
    if (finished || T.logPartial) {
      const dur = Math.max(1, Math.round((phaseLen('focus') - T.remaining) / 60)) || S.settings.focus;
      S.sessions.push({ id: uid(), start: T.startedAt || Date.now(), dur: finished ? S.settings.focus : dur, taskId: null, label: T.label || 'Focus', free: true });
    }
    T.phase = T.round % 4 === 0 ? 'long' : 'brk';
  } else { T.round = T.phase === 'long' ? 1 : T.round + 1; T.phase = 'focus'; }
  T.running = false; T.remaining = phaseLen(T.phase); T.startedAt = 0; T.logPartial = false;
  save(); lockScreen(false);
}
function finishNow() {
  const T = S.timer, left = remaining(), spent = phaseLen(T.phase) - left;
  if (T.phase === 'focus' && spent >= 60) { T.remaining = left; T.logPartial = true; }
  if (T.phase === 'focus' && spent < 60) { T.logPartial = false; }
  T.running = false; nextPhase(false); render();
}
function resetTimer() { const T = S.timer; T.running = false; T.phase = 'focus'; T.round = 1; T.remaining = phaseLen('focus'); T.startedAt = 0; save(); lockScreen(false); render(); }
function onTick() {
  tickMore();
  const T = S.timer;
  if (T.running && remaining() <= 0) {
    const was = T.phase, late = Date.now() - T.endsAt; T.remaining = 0;
    nextPhase(true);
    if (!(pushOn() && late > 5000)) notify(was === 'focus' ? 'Focus complete 🍅' : 'Break is over', was === 'focus' ? 'Time for a break.' : 'Ready for the next round?', 'timer');
    try { navigator.vibrate && navigator.vibrate([200, 100, 200]); } catch (_) {}
    render(); return;
  }
  const el = $('#clock'); if (el) {
    const r = remaining(); el.textContent = pad(Math.floor(r / 60)) + ':' + pad(r % 60);
    const ring = $('#ring'); if (ring) ring.style.background = ringBg(r);
    const ends = $('#ends'); if (ends) ends.textContent = T.running ? 'Ends at ' + fmtClock(T.endsAt) : 'Paused';
    document.title = T.running ? el.textContent + ' · FocusDay' : 'FocusDay';
  }
}
const ringBg = r => { const T = S.timer, p = Math.round(100 * (1 - r / phaseLen(T.phase))); return 'conic-gradient(' + (T.phase === 'focus' ? 'var(--tom)' : 'var(--ok)') + ' 0 ' + p + '%, var(--track) ' + p + '% 100%)'; };
function viewPomodoro() {
  const T = S.timer, today = dkey(), r = remaining();
  const sess = S.sessions.filter(s => dkey(new Date(s.start)) === today).sort((a, b) => a.start - b.start);
  const total = sess.reduce((a, s) => a + s.dur, 0);
  let h = '<h1>Pomodoro</h1>';
  h += '<div class="ring" id="ring" style="background:' + ringBg(r) + '"><div><span class="sub" style="font-weight:600">' + phaseName(T.phase) + ' · Round ' + T.round + '/4</span><span class="time" id="clock">' + pad(Math.floor(r / 60)) + ':' + pad(r % 60) + '</span><span class="sub" id="ends">' + (T.running ? 'Ends at ' + fmtClock(T.endsAt) : 'Ready') + '</span></div></div>';
  h += '<div class="dots" role="img" aria-label="Round ' + T.round + ' of 4">' + [1, 2, 3, 4].map(i => '<i class="' + (i <= T.round ? 'on' : '') + '"></i>').join('') + '</div>';
  h += '<div class="grid3"><button class="btn big tom" id="startPause">' + (T.running ? 'Pause' : (r < phaseLen(T.phase) ? 'Resume' : 'Start')) + '</button><button class="btn big" id="finish">' + (T.phase === 'focus' ? 'Finish' : 'Skip') + '</button><button class="btn big" id="reset">Reset</button></div>';
  h += '<section class="card"><label class="sw"><span class="sp"><b>Keep screen on</b><div class="sub">Phone stays awake while the timer runs</div></span><input type="checkbox" id="wake" ' + (S.settings.wake ? 'checked' : '') + '></label>' +
    '<label class="sw"><span class="sp"><b>Notify when done</b><div class="sub">Locked-phone alerts need the server</div></span><input type="checkbox" id="ntf" ' + (S.settings.notify ? 'checked' : '') + '></label>' +
    '<div class="item"><span class="sp"><b>Durations (min)</b></span><input type="number" id="dFocus" min="1" max="120" value="' + S.settings.focus + '" aria-label="Focus minutes" style="width:64px"><input type="number" id="dBrk" min="1" max="60" value="' + S.settings.brk + '" aria-label="Break minutes" style="width:64px"><input type="number" id="dLong" min="1" max="90" value="' + S.settings.long + '" aria-label="Long break minutes" style="width:64px"></div></section>';
  h += '<section class="card"><div class="row" style="padding-bottom:6px"><h2 class="sp">Today\'s sessions</h2><span class="sub" id="tot">' + sess.length + (sess.length === 1 ? ' pomodoro · ' : ' pomodoros · ') + fmtMin(total) + '</span></div>';
  if (!sess.length) h += '<div class="empty">No sessions logged today yet.</div>';
  sess.forEach(s => {
    const t = S.tasks.find(x => x.id === s.taskId), name = s.label || (t ? t.title : 'Focus');
    h += '<div class="item"><span class="sub" style="width:44px">' + fmtClock(s.start) + '</span><span class="title">' + esc(name) + '</span><span class="pill">' + s.dur + ' min</span>' +
      '<button class="icon" data-sd="' + s.id + '" aria-label="Delete session: ' + fmtClock(s.start) + ', ' + esc(name) + '">🗑</button></div>';
  });
  return h + '</section>';
}
function bindPomodoro() {
  const T = S.timer; T.label = 'Focus';
  $('#startPause').onclick = () => { T.running ? pauseTimer() : startTimer(); };
  $('#finish').onclick = finishNow; $('#reset').onclick = resetTimer;
  $('#wake').onchange = e => { S.settings.wake = e.target.checked; save(); if (T.running) lockScreen(e.target.checked); };
  $('#ntf').onchange = e => { S.settings.notify = e.target.checked; save(); };
  const dur = (id, k) => { $(id).onchange = e => { const v = Math.min(+e.target.max, Math.max(1, parseInt(e.target.value, 10) || DEFAULT.settings[k])); S.settings[k] = v; e.target.value = v; if (!T.running && !T.startedAt) T.remaining = phaseLen(T.phase); save(); render(); }; };
  dur('#dFocus', 'focus'); dur('#dBrk', 'brk'); dur('#dLong', 'long');
  document.querySelectorAll('[data-sd]').forEach(b => b.onclick = () => {
    const i = S.sessions.findIndex(x => x.id === b.dataset.sd), it = S.sessions[i]; if (i < 0) return;
    S.sessions.splice(i, 1); save(); render(); toast(fmtClock(it.start) + ' session deleted', () => { S.sessions.splice(Math.min(i, S.sessions.length), 0, it); save(); render(); });
  });
}

/* ---------- report ---------- */
function weekDays() { // Monday → Sunday of the current week
  const d = new Date(); const wd = (d.getDay() + 6) % 7; d.setDate(d.getDate() - wd);
  return Array.from({ length: 7 }, (_, i) => { const x = new Date(d); x.setDate(d.getDate() + i); return x; });
}
function histDays() { const end = weekDays()[6], out = []; for (let i = 83; i >= 0; i--) { const d = new Date(end); d.setDate(end.getDate() - i); out.push(dkey(d)); } return out; }
function histCount(x) { const t = dkey(); return histDays().filter(k => k <= t && habitAmt(x, k) > 0).length; }
function heatGrid(x) {
  const t = dkey(), per = perOf(x);
  return '<div class="hist" role="img" aria-label="' + esc(x.title) + ': ' + histCount(x) + ' active days in the last 12 weeks">' + histDays().map(k => {
    const c = habitAmt(x, k);
    return '<i class="' + (k > t ? 'f' : per === 'day' ? (c >= x.goal ? 'l3' : c > 0 ? 'l1' : habitSkipped(x, k) ? 'sk' : '') : (c > 0 ? 'l3' : '')) + '"></i>';
  }).join('') + '</div>';
}
function viewReport() {
  const days = weekDays(), keys = days.map(d => dkey(d)), names = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
  const mins = keys.map(k => S.sessions.filter(s => dkey(new Date(s.start)) === k).reduce((a, s) => a + s.dur, 0));
  const totalMin = mins.reduce((a, b) => a + b, 0), maxMin = Math.max(30, ...mins);
  const poms = S.sessions.filter(s => keys.includes(dkey(new Date(s.start)))).length;
  const doneTasks = S.tasks.reduce((n, t) => n + keys.filter(k => isDone(t, k)).length, 0);
  const planned = keys.reduce((n, k) => n + S.tasks.filter(t => occursOn(t, k) && k <= dkey()).length, 0);
  const passed = Math.max(1, keys.filter(k => k <= dkey()).length);
  const best = mins.indexOf(Math.max(...mins));
  let h = '<button class="btn" data-go="more" style="align-self:flex-start">‹ More</button><h1>Weekly report</h1><div class="sub">' + days[0].toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) + ' – ' + days[6].toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) + '</div>';
  h += '<section class="card" style="gap:10px"><div class="grid3"><div class="stat"><b>' + fmtMin(totalMin) + '</b><span class="sub">Focus time</span></div><div class="stat"><b>' + poms + '</b><span class="sub">Pomodoros</span></div><div class="stat"><b>' + doneTasks + '/' + planned + '</b><span class="sub">Tasks done</span></div></div>' +
    '<div class="bars" role="img" aria-label="Focus minutes per day">' + mins.map((m, i) => '<div><span>' + (m || '') + '</span><b style="height:' + Math.round(100 * m / maxMin) + '%"></b><span>' + names[i] + '</span></div>').join('') + '</div>' +
    (totalMin ? '<div class="sub">Best day: ' + days[best].toLocaleDateString('en-GB', { weekday: 'long' }) + ' (' + fmtMin(mins[best]) + ')</div>' : '<div class="sub">No focus sessions yet this week.</div>') + '</section>';
  h += '<section class="card"><h2 style="padding-bottom:6px">Habits this week</h2>';
  if (!S.habits.length) h += '<div class="empty">No habits.</div>';
  S.habits.forEach(x => {
    const per = perOf(x);
    if (per !== 'day') {
      const pa = periodAmt(x, dkey()), ok = pa >= x.goal;
      h += '<div class="item" style="flex-wrap:wrap;padding:8px 0"><span class="title">' + esc(x.title) + '</span><span class="pill" style="color:var(--ok)">' + (ok ? '✓ ' : '') + fmtNum(pa) + ' / ' + fmtNum(x.goal) + ' this ' + per + '</span>' +
        '<div class="sub" style="width:100%">' + esc(x.unit) + ' · goal ' + fmtNum(x.goal) + ' per ' + per + '</div>' +
        '<div class="heat" style="width:100%" role="img" aria-label="Days with activity this week">' + keys.map(k => '<i class="' + (habitAmt(x, k) > 0 ? 'l3' : '') + '"></i>').join('') + '</div></div>';
      return;
    }
    const met = keys.filter(k => habitMet(x, k)).length, tot = keys.reduce((a, k) => a + habitAmt(x, k), 0);
    h += '<div class="item" style="flex-wrap:wrap;padding:8px 0"><span class="title">' + esc(x.title) + '</span><span class="pill" style="color:var(--ok)">' + met + '/' + passed + ' days</span>' +
      '<div class="sub" style="width:100%">Total ' + fmtNum(tot) + ' ' + esc(x.unit) + ' · goal ' + fmtNum(x.goal) + '/day</div>' +
      '<div class="heat" style="width:100%" role="img" aria-label="' + met + ' of ' + passed + ' days done">' + keys.map(k => { const c = habitAmt(x, k); return '<i class="' + (c >= x.goal ? 'l3' : c > 0 ? 'l1' : '') + '"></i>'; }).join('') + '</div></div>';
  });
  h += '</section>';
  if (S.habits.length) {
    h += '<section class="card"><h2 style="padding-bottom:6px">Habit history · 12 weeks</h2>';
    S.habits.forEach(x => { h += '<div style="padding:8px 0;border-top:1px solid var(--line)"><div class="row"><span class="title">' + esc(x.title) + '</span><span class="sub">' + histCount(x) + ' active days</span></div>' + heatGrid(x) + '</div>'; });
    h += '<div class="sub" style="padding-top:6px">Dark = goal reached · light = some progress · dashed = skipped</div></section>';
  }
  const top = {}; S.sessions.filter(s => keys.includes(dkey(new Date(s.start)))).forEach(s => {
    const t = S.tasks.find(x => x.id === s.taskId), n = s.label || (t ? t.title : null); if (n) top[n] = (top[n] || 0) + s.dur;
  });
  const rows = Object.entries(top).sort((a, b) => b[1] - a[1]).slice(0, 5);
  if (rows.length) h += '<section class="card"><h2 style="padding-bottom:6px">Where the time went</h2>' + rows.map(r => '<div class="item"><span class="title">' + esc(r[0]) + '</span><span class="pill">' + fmtMin(r[1]) + '</span></div>').join('') + '</section>';
  return h;
}

/* ---------- settings ---------- */
function viewSettings() {
  const perm = 'Notification' in window ? Notification.permission : 'unsupported';
  const standalone = window.navigator.standalone || matchMedia('(display-mode: standalone)').matches;
  return '<h1>Settings</h1>' +
    '<section class="card" style="gap:10px"><h2>Notifications</h2><div class="sub">Permission: ' + perm + (standalone ? '' : ' · open FocusDay from the Home Screen icon to enable') + '</div>' +
    '<div class="sub">Lock-screen reminders: <b>' + (pushOn() ? 'on' : PUSH_URL ? 'off' : 'server not set up') + '</b></div>' +
    (pushOn() ? '<button class="btn pri" id="testS">Send test from server</button><button class="btn" id="offP">Turn off lock-screen reminders</button>' : '<button class="btn pri" id="perm">Enable lock-screen reminders</button>') +
    '<button class="btn" id="testN">Test local notification</button></section>' +
    '<section class="card" style="gap:10px"><h2>Appearance & Today info</h2>' +
    '<label class="sub" for="s-theme">Theme</label><select id="s-theme">' + [['dark', 'Dark'], ['light', 'Light'], ['auto', 'Automatic']].map(o => '<option value="' + o[0] + '"' + (S.settings.theme === o[0] ? ' selected' : '') + '>' + o[1] + '</option>').join('') + '</select>' +
    '<label class="sub" for="s-city">Weather city (all 81 provinces)</label><select id="s-city">' + PROVINCES.map(p => p[0]).sort((a, b) => a.localeCompare(b, 'tr')).map(c => '<option' + (S.settings.city === c ? ' selected' : '') + '>' + c + '</option>').join('') + '</select>' +
    '<label class="sub" for="s-pair">Exchange rate</label><select id="s-pair">' + PAIRS.map(p => '<option value="' + p.join('/') + '"' + (!customPair && S.settings.base === p[0] && S.settings.quote === p[1] ? ' selected' : '') + '>' + p.join(' / ') + '</option>').join('') + '<option value="custom"' + (customPair || !PAIRS.some(p => p[0] === S.settings.base && p[1] === S.settings.quote) ? ' selected' : '') + '>Other pair…</option></select>' +
    (customPair || !PAIRS.some(p => p[0] === S.settings.base && p[1] === S.settings.quote) ? '<div class="g2"><div><label class="sub" for="s-base">From</label><select id="s-base">' + CURRENCIES.map(c => '<option' + (S.settings.base === c ? ' selected' : '') + '>' + c + '</option>').join('') + '</select></div>' +
    '<div><label class="sub" for="s-quote">To</label><select id="s-quote">' + CURRENCIES.map(c => '<option' + (S.settings.quote === c ? ' selected' : '') + '>' + c + '</option>').join('') + '</select></div></div>' : '') +
    '<label class="sub" for="s-zone">Clock 1</label><select id="s-zone">' + ZONES.map(z => '<option value="' + z[1] + '"' + (S.settings.zone === z[1] ? ' selected' : '') + '>' + z[0] + '</option>').join('') + '</select>' +
    '<label class="sub" for="s-zone2">Clock 2</label><select id="s-zone2"><option value="">None</option>' + ZONES.map(z => '<option value="' + z[1] + '"' + (S.settings.zone2 === z[1] ? ' selected' : '') + '>' + z[0] + '</option>').join('') + '</select></section>' +
    '<section class="card" style="gap:10px"><h2>Backup</h2><div class="sub">Your data lives only on this phone. Export a copy now and then.</div>' +
    '<button class="btn pri" id="exp">Export backup (JSON)</button><label class="btn" style="display:flex;align-items:center;justify-content:center">Import backup<input type="file" id="imp" accept="application/json,.json" hidden></label></section>' +
    '<section class="card" style="gap:10px"><h2>Reset</h2><button class="btn" id="wipe" style="color:var(--danger)">Delete all data</button></section>' +
    '<section class="card" style="gap:10px"><h2>App version</h2><div class="sub">FocusDay ' + BUILD + '</div><button class="btn" id="upd">Check for updates</button></section>';
}
function bindSettings() {
  if ($('#perm')) $('#perm').onclick = enablePush;
  if ($('#offP')) $('#offP').onclick = disablePush;
  if ($('#testS')) $('#testS').onclick = async () => { await syncNow(); const r = await serverCall('/test', {}).catch(() => ({})); toast(r && r.ok ? 'Sent — check your lock screen' : 'Server could not send (' + (r && (r.status || r.error) || 'no reply') + ')', null); };
  $('#testN').onclick = () => { const p = S.settings.notify; S.settings.notify = true; notify('FocusDay', 'Notifications work 🎉', 'test'); S.settings.notify = p; };
  $('#upd').onclick = async () => {
    toast('Updating…', null);
    try { const reg = await navigator.serviceWorker.getRegistration(); if (reg) await reg.update(); for (const k of await caches.keys()) await caches.delete(k); } catch (_) { /* ignore */ }
    location.reload();
  };
  $('#s-theme').onchange = e => { S.settings.theme = e.target.value; save(); applyTheme(); render(); };
  $('#s-city').onchange = e => { S.settings.city = e.target.value; save(); refreshInfo(true); };
  $('#s-pair').onchange = e => { if (e.target.value === 'custom') { customPair = true; render(); return; } customPair = false; const [b, q] = e.target.value.split('/'); S.settings.base = b; S.settings.quote = q; save(); refreshInfo(true); render(); };
  if ($('#s-base')) $('#s-base').onchange = e => { S.settings.base = e.target.value; save(); refreshInfo(true); };
  if ($('#s-quote')) $('#s-quote').onchange = e => { S.settings.quote = e.target.value; save(); refreshInfo(true); };
  $('#s-zone').onchange = e => { S.settings.zone = e.target.value; save(); };
  $('#s-zone2').onchange = e => { S.settings.zone2 = e.target.value; save(); };
  $('#exp').onclick = () => {
    const blob = new Blob([JSON.stringify(S, null, 2)], { type: 'application/json' }), a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = 'focusday-backup-' + dkey() + '.json'; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  };
  $('#imp').onchange = e => {
    const f = e.target.files[0]; if (!f) return;
    const r = new FileReader();
    r.onload = () => {
      try {
        const d = JSON.parse(r.result);
        if (!d || !Array.isArray(d.tasks) || !Array.isArray(d.habits) || !Array.isArray(d.sessions)) throw new Error('bad');
        if (!confirm('Replace current data with this backup?')) return;
        localStorage.setItem(KEY, JSON.stringify(d)); load(); toast('Backup restored', null); render();
      } catch (_) { toast('That file is not a FocusDay backup', null); }
    };
    r.readAsText(f);
  };
  $('#wipe').onclick = () => { if (confirm('Delete ALL data? This cannot be undone.')) { localStorage.removeItem(KEY); load(); toast('All data deleted', null); render(); } };
}

/* ---------- More: lists, notes, calculator ---------- */
let moreSub = null, openList = null, openNote = null;
const calc = { expr: '', prev: '', eq: false, vat: 20 };
const nf = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 8 });
const BACK = '<button class="btn" data-back style="align-self:flex-start">‹ Back</button>';
const listById = id => S.lists.find(x => x.id === id);
const noteById = id => S.notes.find(x => x.id === id);
function viewMore() {
  if (moreSub === 'notes' || moreSub === 'lists') return openList && listById(openList) ? viewListDetail() : openNote && noteById(openNote) ? viewNoteEdit() : viewNotes();
  if (moreSub === 'calc') return viewCalc();
  if (moreSub === 'search') return viewSearch();
  if (moreSub === 'timer') return viewTimer();
  if (moreSub === 'stopwatch') return viewStopwatch();
  if (moreSub === 'journal') return viewJournal();
  if (moreSub === 'breath') return viewBreath();
  const n = S.lists.length + S.notes.length;
  const tile = (ic, t, s, attr, cls) => '<button class="tile' + (cls || '') + '" ' + attr + '><span class="ic" aria-hidden="true">' + ic + '</span><b>' + t + '</b><span class="sub">' + s + '</span></button>';
  return '<h1>More</h1><div class="tiles">' +
    tile('🔍', 'Search', 'Find anything', 'data-m="search"', ' w2') +
    tile('📝', 'Notes &amp; lists', n ? n + (n === 1 ? ' item' : ' items') : 'Notes, shopping lists', 'data-m="notes"') +
    tile('📖', 'Journal', Object.keys(S.journal).length ? Object.keys(S.journal).length + ' entries' : 'Write your day', 'data-m="journal"') +
    tile('⏳', 'Timer', S.cd.running ? 'Running' : 'Countdown', 'data-m="timer"') +
    tile('⏱', 'Stopwatch', S.sw.running ? 'Running' : 'With laps', 'data-m="stopwatch"') +
    tile('🌬️', 'Breathing', 'Triangle 4-4-6', 'data-m="breath"') +
    tile('🧮', 'Calculator', 'VAT shortcuts', 'data-m="calc"') +
    tile('📊', 'Weekly report', 'Focus &amp; habits', 'data-go="report"') +
    tile('🌙', 'Evening review', 'Close the day', 'data-go="review"') + '</div>';
}

function viewListDetail() {
  const l = listById(openList), open = l.items.filter(i => !i.done), done = l.items.filter(i => i.done);
  const row = i => '<div class="item' + (i.done ? ' done' : '') + '"><button class="chk' + (i.done ? ' on' : '') + '" data-lt="' + i.id + '" role="checkbox" aria-checked="' + !!i.done + '" aria-label="' + esc(i.text) + '">' + (i.done ? '✓' : '') + '</button><span class="title" style="white-space:normal">' + esc(i.text) + '</span><button class="icon" data-ld="' + i.id + '" aria-label="Delete ' + esc(i.text) + '">✕</button></div>';
  let h = BACK + '<h1 class="sr">List</h1><input type="text" id="ltitle" class="h1in" maxlength="60" value="' + esc(l.title) + '" placeholder="List name" aria-label="List name">' +
    '<section class="card"><div class="row"><input type="text" id="li" maxlength="120" placeholder="Add item" aria-label="New item" enterkeyhint="done"><button class="btn pri" id="liAdd">Add</button></div></section>';
  if (!l.items.length) return h + '<div class="empty">Nothing here yet. Add your first item.</div><button class="btn" id="ldel" style="color:var(--danger)">Delete list</button>';
  h += '<section class="card">' + open.map(row).join('') + (done.length ? '<div class="sub" style="padding:10px 0 2px;border-top:1px solid var(--line)">Done · ' + done.length + '</div>' + done.map(row).join('') : '') + '</section>';
  h += '<div class="g2">' + (done.length ? '<button class="btn" id="lclr">Clear ticked (' + done.length + ')</button>' : '<span></span>') + (done.length ? '<button class="btn" id="luncheck">Untick all</button>' : '<span></span>') + '</div>';
  return h + '<button class="btn" id="ldel" style="color:var(--danger)">Delete list</button>';
}
/* notes and lists in one place */
function viewNotes() {
  const items = S.notes.map(n => ({ k: 'n', id: n.id, t: n.updated || 0, n })).concat(S.lists.map(l => ({ k: 'l', id: l.id, t: l.updated || l.created || 0, l }))).sort((a, b) => b.t - a.t);
  let h = BACK + '<h1>Notes &amp; lists</h1><div class="g2"><button class="btn pri big" id="nnew">📝 New note</button><button class="btn pri big" id="lnew">☑ New list</button></div>';
  if (!items.length) return h + '<div class="empty">Nothing yet. Pick note or list above.</div>';
  return h + '<section class="card">' + items.map(it => {
    if (it.k === 'l') { const l = it.l, d = l.items.filter(i => i.done).length; return '<button class="menu" data-ol="' + l.id + '"><span class="ic" aria-hidden="true">☑</span><span class="mt"><b>' + esc(l.title.trim() || 'Untitled list') + '</b><span class="sub">' + (l.items.length ? d + ' of ' + l.items.length + ' done' : 'Empty list') + '</span></span><span aria-hidden="true">›</span></button>'; }
    const n = it.n, first = (n.body || '').split('\n').find(s => s.trim()) || '';
    return '<button class="menu" data-on="' + n.id + '"><span class="ic" aria-hidden="true">📝</span><span class="mt"><b>' + esc(n.title.trim() || first || 'Untitled note') + '</b><span class="sub" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + new Date(n.updated).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) + (n.title.trim() && first ? ' · ' + esc(first) : '') + '</span></span><span aria-hidden="true">›</span></button>';
  }).join('') + '</section>';
}
function viewNoteEdit() {
  const n = noteById(openNote);
  return BACK + '<h1 class="sr">Note</h1><input type="text" id="ntitle" class="h1in" maxlength="80" placeholder="Title" value="' + esc(n.title) + '" aria-label="Note title">' +
    '<div class="g2"><button class="btn" id="nbul">• Bullet points</button><button class="btn" id="nnum">1. Numbered</button></div>' +
    '<textarea id="nbody" aria-label="Note text" placeholder="Write something…">' + esc(n.body) + '</textarea>' +
    '<div class="sub" id="nsaved" style="text-align:center">Saved automatically</div><button class="btn" id="ndel" style="color:var(--danger)">Delete note</button>';
}
function noteFmt(kind) {
  const ta = $('#nbody'), v = ta.value, s = ta.selectionStart, e = ta.selectionEnd;
  const ls = v.lastIndexOf('\n', s - 1) + 1; let le = v.indexOf('\n', e); if (le < 0) le = v.length;
  const lines = v.slice(ls, le).split('\n'), re = /^(?:•\s|\d+\.\s)/;
  const has = l => kind === 'b' ? l.startsWith('• ') : /^\d+\.\s/.test(l);
  const all = lines.every(l => !l.trim() || has(l));
  let n = 0;
  const out = lines.map(l => { const bare = l.replace(re, ''); if (all) return bare; if (!bare.trim()) return l; n++; return (kind === 'b' ? '• ' : n + '. ') + bare; }).join('\n');
  ta.value = v.slice(0, ls) + out + v.slice(le); ta.setSelectionRange(ls, ls + out.length);
  ta.dispatchEvent(new Event('input')); ta.focus();
}
function noteKey(e) {
  if (e.key !== 'Enter' || e.shiftKey) return;
  const ta = e.target, v = ta.value, s = ta.selectionStart, ls = v.lastIndexOf('\n', s - 1) + 1, line = v.slice(ls, s), m = /^(•\s|(\d+)\.\s)/.exec(line);
  if (!m) return;
  e.preventDefault();
  if (line.trim() === m[1].trim()) { ta.value = v.slice(0, ls) + v.slice(ta.selectionEnd); ta.setSelectionRange(ls, ls); }
  else { const pre = m[2] ? (+m[2] + 1) + '. ' : '• '; ta.value = v.slice(0, s) + '\n' + pre + v.slice(ta.selectionEnd); const p = s + 1 + pre.length; ta.setSelectionRange(p, p); }
  ta.dispatchEvent(new Event('input'));
}

/* ---------- countdown timer + stopwatch ---------- */
let audioCtx = null;
function unlockAudio() { try { audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)(); if (audioCtx.state === 'suspended') audioCtx.resume(); } catch (_) {} }
function beep(n) {
  try {
    unlockAudio(); if (!audioCtx) return;
    for (let i = 0; i < n; i++) {
      const o = audioCtx.createOscillator(), g = audioCtx.createGain(), t0 = audioCtx.currentTime + i * 0.45;
      o.frequency.value = 880; o.connect(g); g.connect(audioCtx.destination);
      g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.4, t0 + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.3);
      o.start(t0); o.stop(t0 + 0.32);
    }
  } catch (_) { /* no audio */ }
}
const cdLeft = () => S.cd.running ? Math.max(0, Math.ceil((S.cd.endsAt - Date.now()) / 1000)) : S.cd.left;
const fmtHMS = s => { const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return (h ? h + ':' + pad(m) : pad(m)) + ':' + pad(s % 60); };
function cdSet(sec) { S.cd = { running: false, endsAt: 0, left: sec, dur: sec }; save(); render(); }
function cdStart() { const c = S.cd; if (c.running) return; if (c.left <= 0) { toast('Pick a time first', null); return; } unlockAudio(); c.endsAt = Date.now() + c.left * 1000; c.running = true; save(); render(); }
function cdPause() { const c = S.cd; if (!c.running) return; c.left = cdLeft(); c.running = false; save(); render(); }
function cdReset() { const c = S.cd; c.running = false; c.left = c.dur; save(); render(); }
const swMs = () => S.sw.acc + (S.sw.running ? Date.now() - S.sw.start : 0);
function fmtSW(ms) { const cs = Math.floor(ms / 10) % 100, s = Math.floor(ms / 1000) % 60, m = Math.floor(ms / 60000) % 60, h = Math.floor(ms / 3600000); return (h ? h + ':' : '') + pad(m) + ':' + pad(s) + '.' + pad(cs); }
function tickMore() {
  const c = S.cd;
  if (c.running && cdLeft() <= 0) {
    const late = Date.now() - c.endsAt; c.running = false; c.left = c.dur; save();
    if (!(pushOn() && late > 5000)) notify('Timer finished', 'Your countdown is over.', 'cd');
    beep(3); buzz([300, 150, 300]); toast('Timer finished ⏳', null);
    if (tab === 'more' && moreSub === 'timer') render();
  }
  const el = $('#cdclock'); if (el) { el.textContent = fmtHMS(cdLeft()); const e = $('#cdends'); if (e) e.textContent = c.running ? 'Ends at ' + fmtClock(c.endsAt) : (c.left < c.dur ? 'Paused' : 'Ready'); }
}
function viewTimer() {
  const c = S.cd, left = cdLeft(), presets = [[60, '1 min'], [300, '5 min'], [600, '10 min'], [900, '15 min'], [1800, '30 min'], [3600, '1 hour']];
  return BACK + '<h1>Timer</h1><section class="card" style="gap:6px"><div class="bigclock" id="cdclock" role="timer" aria-live="off">' + fmtHMS(left) + '</div><div class="sub" id="cdends" style="text-align:center">' + (c.running ? 'Ends at ' + fmtClock(c.endsAt) : left < c.dur ? 'Paused' : 'Ready') + '</div></section>' +
    '<div class="g2"><button class="btn big ' + (c.running ? '' : 'tom') + '" id="cdgo">' + (c.running ? 'Pause' : left < c.dur ? 'Resume' : 'Start') + '</button><button class="btn big" id="cdreset">Reset</button></div>' +
    '<section class="card" style="gap:8px"><h2>Quick set</h2><div class="g3">' + presets.map(p => '<button class="btn" data-cdp="' + p[0] + '">' + p[1] + '</button>').join('') + '</div></section>' +
    '<section class="card" style="gap:8px"><h2>Custom</h2><div class="g3"><div><label class="sub" for="cdh">Hours</label><input type="number" id="cdh" min="0" max="99" inputmode="numeric" value="0"></div><div><label class="sub" for="cdm">Minutes</label><input type="number" id="cdm" min="0" max="59" inputmode="numeric" value="0"></div><div><label class="sub" for="cds">Seconds</label><input type="number" id="cds" min="0" max="59" inputmode="numeric" value="0"></div></div><button class="btn pri" id="cdset">Set timer</button></section>' +
    '<div class="sub" style="text-align:center">' + (pushOn() ? 'A lock-screen alert is sent when it ends (to the minute).' : 'Sound plays while the app is open. For a lock-screen alert, turn on reminders in Settings.') + '</div>';
}
function viewStopwatch() {
  const w = S.sw, ms = swMs(), tot = w.laps.length;
  return BACK + '<h1>Stopwatch</h1><section class="card"><div class="bigclock" id="swclock" role="timer" aria-live="off">' + fmtSW(ms) + '</div></section>' +
    '<div class="g2"><button class="btn big ' + (w.running ? '' : 'tom') + '" id="swgo">' + (w.running ? 'Stop' : ms > 0 ? 'Resume' : 'Start') + '</button>' + (w.running ? '<button class="btn big" id="swlap">Lap</button>' : '<button class="btn big" id="swreset">Reset</button>') + '</div>' +
    (tot ? '<section class="card"><h2 style="padding-bottom:6px">Laps</h2>' + w.laps.map((t, i) => '<div class="item"><span class="sub" style="width:44px">#' + (tot - i) + '</span><span class="title">+' + fmtSW(t - (w.laps[i + 1] || 0)) + '</span><span class="sub">' + fmtSW(t) + '</span></div>').join('') + '</section>' : '');
}
function bindTimer() {
  if (moreSub === 'timer') {
    $('#cdgo').onclick = () => S.cd.running ? cdPause() : cdStart();
    $('#cdreset').onclick = cdReset;
    document.querySelectorAll('[data-cdp]').forEach(b => b.onclick = () => cdSet(+b.dataset.cdp));
    $('#cdset').onclick = () => { const v = id => Math.max(0, parseInt($(id).value, 10) || 0), sec = Math.min(v('#cdh') * 3600 + v('#cdm') * 60 + v('#cds'), 99 * 3600); if (!sec) { toast('Enter a time greater than 0', null); return; } cdSet(sec); };
  }
  if (moreSub === 'stopwatch') {
    $('#swgo').onclick = () => { const w = S.sw; if (w.running) { w.acc = swMs(); w.running = false; } else { w.start = Date.now(); w.running = true; } save(); render(); };
    if ($('#swlap')) $('#swlap').onclick = () => { S.sw.laps.unshift(swMs()); save(); render(); };
    if ($('#swreset')) $('#swreset').onclick = () => { S.sw = { running: false, start: 0, acc: 0, laps: [] }; save(); render(); };
  }
}

/* ---------- journal ---------- */
let jDay = null, jTimer = 0;
const MOODS = [['😞', 'Rough'], ['😕', 'Low'], ['😐', 'Okay'], ['🙂', 'Good'], ['😄', 'Great']];
const jLong = k => pd(k).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const jShort = k => pd(k).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
const jShift = (k, n) => { const d = pd(k); d.setDate(d.getDate() + n); return dkey(d); };
function jPut(patch) {
  const e = Object.assign({ mood: 0, text: '' }, S.journal[jDay], patch);
  if (!e.mood && !e.text.trim()) delete S.journal[jDay]; else { e.updated = Date.now(); S.journal[jDay] = e; }
  save();
}
function jSave() { clearTimeout(jTimer); const ta = $('#jtext'); if (ta && jDay) { const cur = (S.journal[jDay] || {}).text || ''; if (ta.value !== cur) jPut({ text: ta.value }); } }
window.addEventListener('pagehide', jSave);
function viewJournal() {
  const today = dkey(); jDay = jDay || today;
  const e = S.journal[jDay] || { mood: 0, text: '' }, keys = Object.keys(S.journal).sort().reverse().slice(0, 60);
  const sub = jDay === today ? 'Today' : jDay === jShift(today, -1) ? 'Yesterday' : '';
  const row = k => { const x = S.journal[k], first = (x.text || '').split('\n').find(s => s.trim()) || 'Mood only'; return '<button class="menu" data-jd="' + k + '"><span class="ic" aria-hidden="true">' + (x.mood ? MOODS[x.mood - 1][0] : '📖') + '</span><span class="mt"><b>' + esc(jShort(k)) + '</b><span class="sub" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(first) + '</span></span><span aria-hidden="true">›</span></button>'; };
  return BACK + '<h1>Journal</h1>' +
    '<section class="card jnav"><button class="btn" id="jprev" aria-label="Previous day">‹</button><div class="jd"><b>' + esc(jLong(jDay)) + '</b><span class="sub">' + (sub || '&nbsp;') + '</span></div><button class="btn" id="jnext" aria-label="Next day"' + (jDay >= today ? ' disabled' : '') + '>›</button></section>' +
    '<section class="card" style="gap:8px"><h2>How was your day?</h2><div class="moods" role="radiogroup" aria-label="Mood">' + MOODS.map((m, i) => '<button class="mood' + (e.mood === i + 1 ? ' on' : '') + '" data-mood="' + (i + 1) + '" role="radio" aria-checked="' + (e.mood === i + 1) + '" aria-label="' + m[1] + '"><span aria-hidden="true">' + m[0] + '</span><span class="sub">' + m[1] + '</span></button>').join('') + '</div></section>' +
    '<section class="card" style="gap:8px"><label for="jtext"><h2>Write</h2></label><textarea id="jtext" placeholder="What happened today? What went well? What are you grateful for?">' + esc(e.text) + '</textarea></section>' +
    (keys.length ? '<section class="card"><h2 style="padding-bottom:6px">Entries</h2>' + keys.map(row).join('') + '</section>' : '<div class="empty">Your entries will appear here.</div>');
}
function bindJournal() {
  if (moreSub !== 'journal') return;
  const go2 = k => { jSave(); jDay = k; render(); window.scrollTo(0, 0); };
  $('#jprev').onclick = () => go2(jShift(jDay, -1));
  $('#jnext').onclick = () => { if (jDay < dkey()) go2(jShift(jDay, 1)); };
  document.querySelectorAll('[data-jd]').forEach(b => b.onclick = () => go2(b.dataset.jd));
  const ta = $('#jtext');
  ta.oninput = () => { clearTimeout(jTimer); jTimer = setTimeout(jSave, 400); };
  ta.onblur = jSave;
  document.querySelectorAll('[data-mood]').forEach(b => b.onclick = () => {
    jSave(); const v = +b.dataset.mood, cur = (S.journal[jDay] || {}).mood || 0, nv = cur === v ? 0 : v; jPut({ mood: nv });
    document.querySelectorAll('[data-mood]').forEach(x => { const on = +x.dataset.mood === nv; x.classList.toggle('on', on); x.setAttribute('aria-checked', on); });
  });
}

/* ---------- breathing (triangle 4-4-6) ---------- */
const BRP = [['Breathe in', 4, '#7C8CFF', 'In'], ['Hold', 4, '#FBBF24', 'Hold'], ['Breathe out', 6, '#2DD4BF', 'Out']];
const BRV = [[26, 160], [170, 33], [314, 160]], BRC = 14;
const br = { run: false, t: 0, last: 0, logged: 0, ph: -1 };
function tone(f, d) {
  try {
    unlockAudio(); if (!audioCtx) return;
    const o = audioCtx.createOscillator(), g = audioCtx.createGain(), t = audioCtx.currentTime;
    o.type = 'sine'; o.frequency.value = f; o.connect(g); g.connect(audioCtx.destination);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.2, t + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.start(t); o.stop(t + d + 0.03);
  } catch (_) { /* no audio */ }
}
function brLog() { const s = (br.t - br.logged) / 1000; if (s > 0.5) { const k = dkey(); S.breath[k] = (S.breath[k] || 0) + s; br.logged = br.t; save(); } }
function brPause() { if (!br.run) return; br.run = false; cancelAnimationFrame(br.raf); brLog(); if (!S.timer.running) lockScreen(false); const b = $('#brgo'); if (b) { b.textContent = br.t > 0 ? 'Resume' : 'Start'; b.classList.add('tom'); } brDraw(); }
function brStart() {
  if (br.run) return; const tot = S.settings.brMins * 60000; if (tot && br.t >= tot) { br.t = 0; br.logged = 0; }
  unlockAudio(); br.run = true; br.last = performance.now(); br.ph = -1; lockScreen(true);
  const b = $('#brgo'); if (b) { b.textContent = 'Pause'; b.classList.remove('tom'); }
  br.raf = requestAnimationFrame(brFrame);
}
function brReset() { brPause(); br.t = 0; br.logged = 0; br.ph = -1; const b = $('#brgo'); if (b) b.textContent = 'Start'; brDraw(); }
function brDone() { br.run = false; brLog(); if (!S.timer.running) lockScreen(false); beep(2); toast('Session complete 🌿', null); render(); }
function brFrame(now) {
  if (!br.run) return;
  if (!$('#brsvg')) { brPause(); return; }
  br.t += Math.min(now - br.last, 250); br.last = now;
  const tot = S.settings.brMins * 60000;
  if (tot && br.t >= tot) { br.t = tot; brDraw(); brDone(); return; }
  brDraw(); br.raf = requestAnimationFrame(brFrame);
}
function brDraw() {
  const svg = $('#brsvg'); if (!svg) return;
  const c = (br.t / 1000) % BRC, st = [0, 4, 8], i = c < 4 ? 0 : c < 8 ? 1 : 2, len = BRP[i][1], w = c - st[i], f = Math.min(1, w / len);
  const A = BRV[i], B = BRV[(i + 1) % 3], x = A[0] + (B[0] - A[0]) * f, y = A[1] + (B[1] - A[1]) * f;
  const dx = B[0] - A[0], dy = B[1] - A[1], ang = Math.atan2(dy, Math.abs(dx)) * 180 / Math.PI, flip = dx < 0 ? -1 : 1;
  $('#brcar').setAttribute('transform', 'translate(' + x.toFixed(1) + ' ' + y.toFixed(1) + ') rotate(' + (flip * ang).toFixed(1) + ') scale(' + flip + ' 1)');
  for (let k = 0; k < 3; k++) { const p = br.t === 0 ? 0 : k < i ? 1 : k === i ? f : 0; $('#brs' + k).style.strokeDashoffset = (1 - p).toFixed(3); $('#brl' + k).classList.toggle('on', br.t > 0 && k === i); }
  const idle = br.t === 0 && !br.run;
  $('#brsec').textContent = idle ? '' : Math.max(1, Math.ceil(len - w - 0.001));
  $('#brphase').textContent = idle ? 'Ready' : BRP[i][0];
  $('#brphase').style.color = idle ? '' : BRP[i][2];
  const tot = S.settings.brMins * 60000, left = tot ? Math.max(0, Math.ceil((tot - br.t) / 1000)) : 0;
  $('#brinfo').textContent = 'Cycle ' + (Math.floor(br.t / 1000 / BRC) + 1) + (tot ? ' · ' + fmtHMS(left) + ' left' : ' · ' + fmtHMS(Math.floor(br.t / 1000)));
  if (br.run && i !== br.ph) { br.ph = i; if (S.settings.brSound) tone([523, 659, 392][i], [0.5, 0.35, 0.7][i]); buzz([30]); }
}
function viewBreath() {
  const mins = S.settings.brMins, today = Math.round((S.breath[dkey()] || 0) / 60), opts = [[1, '1 min'], [3, '3 min'], [5, '5 min'], [10, '10 min'], [0, '∞']];
  const side = (k, a, b) => '<line id="brs' + k + '" x1="' + a[0] + '" y1="' + a[1] + '" x2="' + b[0] + '" y2="' + b[1] + '" pathLength="1" stroke="' + BRP[k][2] + '" stroke-width="12" stroke-linecap="round" stroke-dasharray="1" stroke-dashoffset="1"/>';
  const road = (a, b) => '<line x1="' + a[0] + '" y1="' + a[1] + '" x2="' + b[0] + '" y2="' + b[1] + '" class="brroad"/>';
  return BACK + '<h1>Breathing</h1>' +
    '<section class="card" style="align-items:center;gap:4px"><svg id="brsvg" viewBox="0 0 340 200" class="brsvg" role="img" aria-label="Triangle breathing guide: breathe in for 4 seconds, hold for 4, breathe out for 6">' +
    road(BRV[0], BRV[1]) + road(BRV[1], BRV[2]) + road(BRV[2], BRV[0]) +
    side(0, BRV[0], BRV[1]) + side(1, BRV[1], BRV[2]) + side(2, BRV[2], BRV[0]) +
    '<text id="brl0" class="brl" x="78" y="80" text-anchor="end">In · 4s</text><text id="brl1" class="brl" x="262" y="80">Hold · 4s</text><text id="brl2" class="brl" x="170" y="192" text-anchor="middle">Out · 6s</text>' +
    '<text id="brsec" class="brsec" x="170" y="128" text-anchor="middle"></text>' +
    '<g id="brcar"><g transform="translate(0 -1) scale(.8)"><rect x="-15" y="-8" width="30" height="11" rx="3.5" fill="#FB923C"/><path d="M-8 -8 L-5 -15 H5 L10 -8 Z" fill="#FB923C"/><path d="M-5.5 -8.5 L-3.5 -13 H-.5 V-8.5 Z M1 -8.5 V-13 H4.5 L7 -8.5 Z" fill="#DBEAFE"/><circle cx="-8.5" cy="3" r="3.6" fill="#1F2937"/><circle cx="8.5" cy="3" r="3.6" fill="#1F2937"/><circle cx="-8.5" cy="3" r="1.3" fill="#9CA3AF"/><circle cx="8.5" cy="3" r="1.3" fill="#9CA3AF"/></g></g></svg>' +
    '<div class="brphase" id="brphase" aria-live="polite">Ready</div><div class="sub" id="brinfo">Cycle 1</div></section>' +
    '<div class="g2"><button class="btn big ' + (br.run ? '' : 'tom') + '" id="brgo">' + (br.run ? 'Pause' : br.t > 0 ? 'Resume' : 'Start') + '</button><button class="btn big" id="brreset">Reset</button></div>' +
    '<section class="card" style="gap:8px"><h2>Session length</h2><div class="chips" role="radiogroup" aria-label="Session length">' + opts.map(o => '<button class="chip' + (mins === o[0] ? ' sel' : '') + '" data-brm="' + o[0] + '" role="radio" aria-checked="' + (mins === o[0]) + '">' + o[1] + '</button>').join('') + '</div>' +
    '<label class="row" style="min-height:44px"><span class="sp">Sound cues</span><input type="checkbox" id="brsound"' + (S.settings.brSound ? ' checked' : '') + '></label></section>' +
    '<div class="sub" style="text-align:center">Follow the car around the triangle: in 4 · hold 4 · out 6.' + (today ? ' Today: ' + today + ' min.' : '') + '</div>';
}
function bindBreath() {
  if (moreSub !== 'breath') return;
  $('#brgo').onclick = () => br.run ? brPause() : brStart();
  $('#brreset').onclick = brReset;
  document.querySelectorAll('[data-brm]').forEach(b => b.onclick = () => { brPause(); S.settings.brMins = +b.dataset.brm; br.t = 0; br.logged = 0; save(); render(); });
  $('#brsound').onchange = e => { S.settings.brSound = e.target.checked; save(); };
  brDraw();
}

/* calculator */
const OPS = '+−×÷';
function calcEval(s) {
  s = s.replace(/[+−×÷]$/, ''); if (!s) return null;
  const t = s.match(/(?:\d+\.?\d*|\.\d+)%?|[+−×÷]/g); if (!t || t.join('') !== s) return null;
  let i = 0;
  const num = () => { let k = t[i++], neg = false; if (k === '−') { neg = true; k = t[i++]; } if (k === undefined || OPS.includes(k)) throw 0; const v = parseFloat(k); return { v: neg ? -v : v, pct: k.endsWith('%') }; };
  const term = () => {
    const a = num(); let v = a.v, single = true;
    while (t[i] === '×' || t[i] === '÷') {
      const op = t[i++], b = num(); if (single) { if (a.pct) v = v / 100; single = false; }
      const bv = b.pct ? b.v / 100 : b.v; if (op === '÷' && bv === 0) throw 0; v = op === '×' ? v * bv : v / bv;
    }
    return { v, pct: single && a.pct };
  };
  try {
    const f = term(); let acc = f.pct ? f.v / 100 : f.v;
    while (i < t.length) {
      const op = t[i++]; if (op !== '+' && op !== '−') throw 0;
      const r = term(), rv = r.pct ? acc * r.v / 100 : r.v; acc = op === '+' ? acc + rv : acc - rv;
    }
    if (!isFinite(acc) || Math.abs(acc) >= 1e15) return null;
    return Math.round(acc * 1e8) / 1e8;
  } catch (_) { return null; }
}
const calcStr = v => String(v).replace('-', '−');
const calcNum = () => calc.eq ? parseFloat(calc.expr.replace('−', '-')) : calcEval(calc.expr);
function calcDisp() {
  const hasOp = /[+−×÷%]/.test(calc.expr.slice(1)) || /%$/.test(calc.expr), v = !calc.eq && hasOp ? calcEval(calc.expr) : null;
  return { prev: calc.prev, expr: calc.expr ? calc.expr.replace(/\./g, ',') : '0', res: v === null ? '' : '= ' + nf.format(v) };
}
function calcShow() { const d = calcDisp(); $('#cprev').textContent = d.prev; $('#cexpr').textContent = d.expr; $('#cres').textContent = d.res; }
function calcPress(k) {
  let e = calc.expr; const last = e.slice(-1);
  const fresh = () => { if (calc.eq) { calc.expr = ''; calc.prev = ''; calc.eq = false; e = ''; } };
  if (k === 'AC') { calc.expr = ''; calc.prev = ''; calc.eq = false; }
  else if (k === '⌫') { if (calc.eq) { calc.expr = ''; calc.prev = ''; calc.eq = false; } else calc.expr = e.slice(0, -1); }
  else if (/^\d$/.test(k)) { fresh(); if (e.slice(-1) === '%') return; const m = e.match(/\d*\.?\d*$/)[0]; if (m === '0') e = e.slice(0, -1); calc.expr = e + k; }
  else if (k === '.') { fresh(); if (e.slice(-1) === '%') return; const m = e.match(/\d*\.?\d*$/)[0]; if (m.includes('.')) return; calc.expr = e + (m ? '.' : '0.'); }
  else if (OPS.includes(k)) {
    if (calc.eq) { calc.eq = false; calc.prev = ''; }
    if (!e) { if (k === '−') calc.expr = '−'; } else if (e !== '−') { if (OPS.includes(last)) e = e.slice(0, -1); calc.expr = e + k; }
  }
  else if (k === '%') { if (calc.eq) { calc.eq = false; calc.prev = ''; } if (/\d$/.test(calc.expr)) calc.expr += '%'; }
  else if (k === '=') {
    if (calc.eq || !/[+−×÷%]/.test(e.slice(1)) && !/%$/.test(e)) return;
    const v = calcEval(e); if (v === null) { toast('Check the calculation', null); return; }
    calc.prev = e.replace(/\./g, ',') + ' ='; calc.expr = calcStr(v); calc.eq = true;
  }
  calcShow();
}
function calcVat(add) {
  const v = calcNum(); if (v === null || isNaN(v)) { toast('Enter a number first', null); return; }
  const r = calc.vat / 100, nv = Math.round((add ? v * (1 + r) : v / (1 + r)) * 100) / 100;
  calc.prev = nf.format(v) + (add ? ' + ' : ' − ') + 'VAT ' + calc.vat + '% ='; calc.expr = calcStr(nv); calc.eq = true; calcShow();
}
function viewCalc() {
  const d = calcDisp();
  const K = (k, label, cls, aria) => '<button data-k="' + k + '" class="' + (cls || '') + '"' + (aria ? ' aria-label="' + aria + '"' : '') + '>' + (label || k) + '</button>';
  return BACK + '<h1>Calculator</h1>' +
    '<div class="cdisp" aria-live="polite"><div class="sub" id="cprev">' + esc(d.prev) + '</div><div class="cexpr" id="cexpr">' + esc(d.expr) + '</div><div class="cres" id="cres">' + esc(d.res) + '</div></div>' +
    '<div class="keys">' + K('AC', 'AC', 'fn') + K('⌫', '⌫', 'fn', 'Backspace') + K('%', '%', 'fn', 'Percent') + K('÷', '÷', 'op', 'Divide') +
    K('7') + K('8') + K('9') + K('×', '×', 'op', 'Multiply') + K('4') + K('5') + K('6') + K('−', '−', 'op', 'Minus') +
    K('1') + K('2') + K('3') + K('+', '+', 'op', 'Plus') + K('0', '0', 'w2') + K('.', ',', '', 'Decimal comma') + K('=', '=', 'eq', 'Equals') + '</div>' +
    '<section class="card" style="gap:8px"><h2>VAT (KDV)</h2><div class="chips" role="group" aria-label="VAT rate">' + [1, 10, 20].map(r => '<button class="chip' + (calc.vat === r ? ' sel' : '') + '" data-vr="' + r + '" aria-pressed="' + (calc.vat === r) + '">' + r + '%</button>').join('') + '</div>' +
    '<div class="g2"><button class="btn" id="vAdd">+ VAT</button><button class="btn" id="vSub">− VAT</button></div><button class="btn" id="cCopy">Copy result</button></section>';
}
function bindMore() {
  document.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { moreSub = b.dataset.m; openList = openNote = null; jDay = null; render(); window.scrollTo(0, 0); });
  if ($('[data-back]')) $('[data-back]').onclick = () => {
    if (moreSub === 'journal') jSave(); if (moreSub === 'breath') brPause();
    if (openNote) { const n = noteById(openNote); if (n && !n.title.trim() && !n.body.trim()) { S.notes.splice(S.notes.indexOf(n), 1); save(); } openNote = null; }
    else if (openList) { const l = listById(openList); if (l && !l.title.trim() && !l.items.length) { S.lists.splice(S.lists.indexOf(l), 1); save(); } openList = null; } else moreSub = null;
    render(); window.scrollTo(0, 0);
  };
  const enter = (sel, btn) => { const el = $(sel); if (el) el.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); $(btn).click(); } }; };
  /* lists */
  if ($('#lnew')) $('#lnew').onclick = () => { const l = { id: uid(), title: '', items: [], created: Date.now(), updated: Date.now() }; S.lists.unshift(l); openList = l.id; save(); render(); $('#ltitle').focus(); };
  document.querySelectorAll('[data-ol]').forEach(b => b.onclick = () => { openList = b.dataset.ol; render(); window.scrollTo(0, 0); });
  if (openList && listById(openList)) {
    const id = openList;
    $('#ltitle').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); $('#li').focus(); } };
    enter('#li', '#liAdd');
    $('#liAdd').onclick = () => { const v = $('#li').value.trim(); if (!v) { $('#li').focus(); return; } listById(id).items.push({ id: uid(), text: v, done: false }); listById(id).updated = Date.now(); save(); render(); $('#li').focus(); };
    $('#ltitle').onchange = e => { const l = listById(id); l.title = e.target.value.trim() || 'Untitled'; e.target.value = l.title; save(); };
    document.querySelectorAll('[data-lt]').forEach(b => b.onclick = () => { const i = listById(id).items.find(x => x.id === b.dataset.lt); if (i) { i.done = !i.done; listById(id).updated = Date.now(); save(); render(); } });
    document.querySelectorAll('[data-ld]').forEach(b => b.onclick = () => {
      const l = listById(id), idx = l.items.findIndex(x => x.id === b.dataset.ld), it = l.items[idx]; if (!it) return;
      l.items.splice(idx, 1); save(); render(); toast('"' + it.text + '" deleted', () => { const q = listById(id); if (q) { q.items.splice(Math.min(idx, q.items.length), 0, it); save(); render(); } });
    });
    if ($('#lclr')) $('#lclr').onclick = () => { const l = listById(id), snap = l.items.slice(), n = l.items.filter(x => x.done).length; l.items = l.items.filter(x => !x.done); save(); render(); toast(n + ' ticked items cleared', () => { const q = listById(id); if (q) { q.items = snap; save(); render(); } }); };
    if ($('#luncheck')) $('#luncheck').onclick = () => { listById(id).items.forEach(x => { x.done = false; }); save(); render(); };
    $('#ldel').onclick = () => { const idx = S.lists.findIndex(x => x.id === id), l = S.lists[idx]; S.lists.splice(idx, 1); openList = null; save(); render(); toast('"' + l.title + '" deleted', () => { S.lists.splice(Math.min(idx, S.lists.length), 0, l); save(); render(); }); };
  }
  /* notes */
  if ($('#nnew')) $('#nnew').onclick = () => { const n = { id: uid(), title: '', body: '', updated: Date.now() }; S.notes.unshift(n); openNote = n.id; save(); render(); $('#ntitle').focus(); };
  document.querySelectorAll('[data-on]').forEach(b => b.onclick = () => { openNote = b.dataset.on; render(); window.scrollTo(0, 0); });
  if (openNote && noteById(openNote)) {
    const id = openNote, edit = f => e => { const n = noteById(id); if (!n) return; n[f] = e.target.value; n.updated = Date.now(); save(); $('#nsaved').textContent = 'Saved ' + fmtClock(n.updated); };
    $('#ntitle').oninput = edit('title'); $('#nbody').oninput = edit('body');
    enter('#ntitle', '#nbody');
    $('#ntitle').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); $('#nbody').focus(); } };
    $('#nbul').onclick = () => noteFmt('b'); $('#nnum').onclick = () => noteFmt('n'); $('#nbody').onkeydown = noteKey;
    $('#ndel').onclick = () => { const idx = S.notes.findIndex(x => x.id === id), n = S.notes[idx]; S.notes.splice(idx, 1); openNote = null; save(); render(); toast('Note deleted', () => { S.notes.splice(Math.min(idx, S.notes.length), 0, n); save(); render(); }); };
  }
  bindTimer(); bindJournal(); bindBreath();
  /* search */
  if (moreSub === 'search') { const q = $('#q'); q.oninput = () => { $('#qres').innerHTML = searchHTML(q.value); bindSearchRes(); }; q.focus(); }
  /* calculator */
  if (moreSub === 'calc') {
    document.querySelectorAll('[data-k]').forEach(b => b.onclick = () => calcPress(b.dataset.k));
    document.querySelectorAll('[data-vr]').forEach(b => b.onclick = () => { calc.vat = +b.dataset.vr; render(); });
    $('#vAdd').onclick = () => calcVat(true); $('#vSub').onclick = () => calcVat(false);
    $('#cCopy').onclick = async () => {
      const v = calcNum(); if (v === null || isNaN(v)) { toast('Nothing to copy', null); return; }
      try { await navigator.clipboard.writeText(String(v).replace('.', ',')); toast('Copied ' + nf.format(v), null); } catch (_) { toast('Copy is not available here', null); }
    };
  }
}

/* search */
const norm = s => String(s || '').toLocaleLowerCase('tr');
function searchHTML(q) {
  q = norm(q).trim(); if (q.length < 2) return '<div class="empty">Type at least 2 letters.</div>';
  const has = s => norm(s).includes(q);
  const tasks = S.tasks.filter(t => has(t.title) || has(t.notes) || (t.subs || []).some(s => has(s.text))).slice(0, 8);
  const lists = S.lists.filter(l => has(l.title) || l.items.some(i => has(i.text))).slice(0, 8);
  const notes = S.notes.filter(n => has(n.title) || has(n.body)).slice(0, 8);
  const habits = S.habits.filter(x => has(x.title)).slice(0, 8);
  const jr = Object.keys(S.journal).sort().reverse().filter(k => has(S.journal[k].text)).slice(0, 8);
  const grp = (title, rows) => rows.length ? '<section class="card"><h2 style="padding-bottom:6px">' + title + '</h2>' + rows.join('') + '</section>' : '';
  const h = grp('Tasks', tasks.map(t => '<button class="menu" data-rt="' + t.id + '">' + tchip(t) + '<span class="mt"><b>' + esc(t.title) + '</b><span class="sub">' + esc(taskMeta(t)) + '</span></span><span aria-hidden="true">›</span></button>')) +
    grp('Lists', lists.map(l => { const it = l.items.find(i => has(i.text)); return '<button class="menu" data-rl="' + l.id + '"><span class="ic" aria-hidden="true">🛒</span><span class="mt"><b>' + esc(l.title) + '</b><span class="sub">' + (it ? esc(it.text) : l.items.length + ' items') + '</span></span><span aria-hidden="true">›</span></button>'; })) +
    grp('Notes', notes.map(n => { const first = (n.body || '').split('\n').find(s => has(s)) || (n.body || '').split('\n')[0] || ''; return '<button class="menu" data-rn="' + n.id + '"><span class="ic" aria-hidden="true">📝</span><span class="mt"><b>' + esc(n.title.trim() || first || 'Untitled') + '</b><span class="sub" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(first) + '</span></span><span aria-hidden="true">›</span></button>'; })) +
    grp('Journal', jr.map(k => { const first = S.journal[k].text.split('\n').find(s => has(s)) || ''; return '<button class="menu" data-rj="' + k + '"><span class="ic" aria-hidden="true">📖</span><span class="mt"><b>' + esc(jShort(k)) + '</b><span class="sub" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(first) + '</span></span><span aria-hidden="true">›</span></button>'; })) +
    grp('Habits', habits.map(x => '<button class="menu" data-rh="' + x.id + '"><span class="ic" aria-hidden="true">🔁</span><span class="mt"><b>' + esc(x.title) + '</b><span class="sub">' + fmtNum(x.goal) + ' ' + esc(x.unit) + ' per ' + perOf(x) + '</span></span><span aria-hidden="true">›</span></button>'));
  return h || '<div class="empty">No matches.</div>';
}
function bindSearchRes() {
  document.querySelectorAll('[data-rt]').forEach(b => b.onclick = () => { const t = S.tasks.find(x => x.id === b.dataset.rt); if (t) { form = formFrom(t); go('plan'); } });
  document.querySelectorAll('[data-rl]').forEach(b => b.onclick = () => { moreSub = 'notes'; openList = b.dataset.rl; render(); window.scrollTo(0, 0); });
  document.querySelectorAll('[data-rj]').forEach(b => b.onclick = () => { moreSub = 'journal'; jDay = b.dataset.rj; render(); window.scrollTo(0, 0); });
  document.querySelectorAll('[data-rn]').forEach(b => b.onclick = () => { moreSub = 'notes'; openNote = b.dataset.rn; render(); window.scrollTo(0, 0); });
  document.querySelectorAll('[data-rh]').forEach(b => b.onclick = () => { const x = S.habits.find(q => q.id === b.dataset.rh); if (x) { form = formFromHabit(x); go('plan'); } });
}
function viewSearch() {
  return BACK + '<h1>Search</h1><section class="card"><input type="search" id="q" placeholder="Tasks, notes, lists, journal, habits" aria-label="Search everything" autocomplete="off" enterkeyhint="search"></section><div id="qres" style="display:flex;flex-direction:column;gap:14px"></div>';
}

/* ---------- shell ---------- */
const TABS = [['today', '☀️', 'Today'], ['plan', '🗓', 'Plan'], ['pomodoro', '⏱', 'Pomodoro'], ['more', '➕', 'More'], ['settings', '⚙️', 'Settings']];
let tab = (location.hash || '#today').slice(1);
if (!TABS.find(t => t[0] === tab) && tab !== 'report' && tab !== 'review') tab = 'today';
function go(t) { const v = $('#view'); v.classList.remove('in'); void v.offsetWidth; v.classList.add('in'); if (t === 'more') { moreSub = null; openList = openNote = null; } tab = t; location.hash = t; editing = false; window.scrollTo(0, 0); render(); }
function render() {
  const view = $('#view'), views = { today: viewToday, plan: viewPlan, pomodoro: viewPomodoro, report: viewReport, review: viewReview, more: viewMore, settings: viewSettings };
  const act = tab === 'report' ? 'more' : tab === 'review' ? 'today' : tab, y = window.scrollY; view.innerHTML = views[tab]();
  ({ today: bindToday, plan: bindPlan, pomodoro: bindPomodoro, settings: bindSettings, more: bindMore, review: bindReview }[tab] || (() => {}))();
  $('#nav').innerHTML = TABS.map(t => '<button data-tab="' + t[0] + '" class="' + (t[0] === act ? 'on' : '') + '"' + (t[0] === act ? ' aria-current="page"' : '') + '><span aria-hidden="true">' + t[1] + '</span>' + t[2] + '</button>').join('');
  document.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => go(b.dataset.tab));
  document.querySelectorAll('[data-go]').forEach(b => b.onclick = () => go(b.dataset.go));
  window.scrollTo(0, y);
  pulse = null;
  if (tab === 'today') { const pr = dayProgress(); if (pr.total && pr.done === pr.total && S.celebrated !== dkey()) { S.celebrated = dkey(); save(); if (!matchMedia('(prefers-reduced-motion: reduce)').matches) confetti(); } }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) { load(); applyTheme(); refreshInfo(); if (S.timer.running) lockScreen(true); onTick(); render(); checkReminders(); } });
setInterval(onTick, 500);
setInterval(() => { const e = $('#swclock'); if (e && S.sw.running) e.textContent = fmtSW(swMs()); }, 50);
setInterval(checkReminders, 20000);
setInterval(updateInfo, 30000);
render(); checkReminders(); refreshInfo();
if ('serviceWorker' in navigator) {
  const hadController = !!navigator.serviceWorker.controller; let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadController && !reloaded) { reloaded = true; location.reload(); } }); // a new version took over: load it
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
