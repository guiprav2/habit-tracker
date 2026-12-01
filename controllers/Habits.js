let PREFIX = 'habit-tracker:week:';
let LEGACY = 'habit-tracker';
let DECAY = 0.75; // weight multiplier per week of age in the overall score

export default class Habits {
  state = {
    today: '', ringLabel: '0/0', ringCls: 'bg-white/30', name: '', emoji: '\u{1F4A7}', color: 'sky', palette: [], list: [], week: [], habits: [],
    weekKey: '', weekTitle: '', weekRange: '', canPrev: false, canNext: false,
    overall: { score: 0, ringCls: '', headline: '', delta: '', deltaCls: '', since: '', checkins: 0, weeks: 0, best: 0, raw: 0 },
    trend: [],
  };

  // { 'YYYY-MM-DD' (Sunday): { habits: [{ id, name, emoji, color }], done: { [habitId]: { 'YYYY-MM-DD': true } } } }
  weeks = {};

  colors = { violet: ['bg-violet-500 border-violet-500 text-white shadow', 'bg-white border-violet-300 text-violet-400 hover:bg-violet-50', 'bg-violet-100', 'bg-violet-100 border-violet-500 scale-110'], sky: ['bg-sky-500 border-sky-500 text-white shadow', 'bg-white border-sky-300 text-sky-400 hover:bg-sky-50', 'bg-sky-100', 'bg-sky-100 border-sky-500 scale-110'], orange: ['bg-orange-500 border-orange-500 text-white shadow', 'bg-white border-orange-300 text-orange-400 hover:bg-orange-50', 'bg-orange-100', 'bg-orange-100 border-orange-500 scale-110'], emerald: ['bg-emerald-500 border-emerald-500 text-white shadow', 'bg-white border-emerald-300 text-emerald-400 hover:bg-emerald-50', 'bg-emerald-100', 'bg-emerald-100 border-emerald-500 scale-110'], rose: ['bg-rose-500 border-rose-500 text-white shadow', 'bg-white border-rose-300 text-rose-400 hover:bg-rose-50', 'bg-rose-100', 'bg-rose-100 border-rose-500 scale-110'], amber: ['bg-amber-500 border-amber-500 text-white shadow', 'bg-white border-amber-300 text-amber-400 hover:bg-amber-50', 'bg-amber-100', 'bg-amber-100 border-amber-500 scale-110'] };
  choices = [['\u{1F4A7}', 'sky'], ['\u{1F4DA}', 'violet'], ['\u{1F3C3}', 'orange'], ['\u{1F9D8}', 'emerald'], ['\u{1F957}', 'emerald'], ['\u{1F3B8}', 'rose'], ['\u{1F4AA}', 'amber'], ['\u{1F634}', 'violet']];

  // ---- dates (local time, weeks start on Sunday) ----
  key(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  parse(k) { let [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); }
  shift(d, n) { return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n); }
  sunday(d) { return this.shift(d, -d.getDay()); }
  todayKey() { return this.key(new Date()); }
  curWeek() { return this.key(this.sunday(new Date())); }
  weekOf(k) { return this.key(this.sunday(this.parse(k))); }
  nextWeek(wk, n) { return this.key(this.shift(this.parse(wk), 7 * n)); }
  weekKeys() { return Object.keys(this.weeks).sort(); }
  fmt(d, opts) { return d.toLocaleDateString(undefined, opts); }

  // ---- storage ----
  load() {
    for (let i = 0; i < localStorage.length; i++) {
      let k = localStorage.key(i);
      if (!k || !k.startsWith(PREFIX)) continue;
      try { let w = JSON.parse(localStorage.getItem(k)); if (w && Array.isArray(w.habits)) this.weeks[k.slice(PREFIX.length)] = { habits: w.habits, done: w.done || {} }; } catch (e) {}
    }
    if (!Object.keys(this.weeks).length) this.migrate();
  }

  // Converts the old single-key format ([{ ..., done: { date: true } }]) into per-week records.
  migrate() {
    let old = null; try { old = JSON.parse(localStorage.getItem(LEGACY)); } catch (e) {}
    if (!Array.isArray(old) || !old.length) return;
    let defs = old.map(h => ({ id: h.id, name: h.name, emoji: h.emoji, color: h.color }));
    for (let h of old) {
      for (let k of Object.keys(h.done || {})) {
        let wk = this.weekOf(k);
        let w = this.weeks[wk] || (this.weeks[wk] = { habits: defs.map(x => ({ ...x })), done: {} });
        (w.done[h.id] || (w.done[h.id] = {}))[k] = true;
      }
    }
    if (!Object.keys(this.weeks).length) this.weeks[this.curWeek()] = { habits: defs, done: {} };
    this.save();
    localStorage.removeItem(LEGACY);
  }

  save() { for (let k of this.weekKeys()) localStorage.setItem(PREFIX + k, JSON.stringify(this.weeks[k])); }

  // Fills every week from the first registered one up to the current one, carrying habit lists forward.
  fill() {
    let cur = this.curWeek(); let keys = this.weekKeys();
    let wk = keys.length ? keys[0] : cur;
    if (wk > cur) wk = cur;
    let last = null;
    for (; wk <= cur; wk = this.nextWeek(wk, 1)) {
      if (!this.weeks[wk]) this.weeks[wk] = { habits: last ? last.habits.map(h => ({ ...h })) : [], done: {} };
      last = this.weeks[wk];
    }
  }

  seed() {
    let defs = [[1, 'Morning run', '\u{1F3C3}', 'orange'], [2, 'Read 20 minutes', '\u{1F4DA}', 'violet'], [3, 'Drink water', '\u{1F4A7}', 'sky'], [4, 'Meditate', '\u{1F9D8}', 'emerald'], [5, 'Eat greens', '\u{1F957}', 'rose']].map(([id, name, emoji, color]) => ({ id, name, emoji, color }));
    let cur = this.curWeek(); let tk = this.todayKey();
    for (let wi = 0; wi < 4; wi++) {
      let wk = this.nextWeek(cur, wi - 3); let done = {};
      defs.forEach((h, hi) => {
        done[h.id] = {};
        for (let di = 0; di < 7; di++) {
          let k = this.key(this.shift(this.parse(wk), di));
          if (k <= tk && (hi * 3 + di * 5 + wi) % 7 < 2 + wi) done[h.id][k] = true;
        }
      });
      this.weeks[wk] = { habits: defs.map(x => ({ ...x })), done };
    }
  }

  // ---- metrics ----
  isDone(id, k) { let w = this.weeks[this.weekOf(k)]; return !!(w && w.done[id] && w.done[id][k]); }
  streak(id) { let t = new Date(); let n = 0; let k = this.isDone(id, this.key(t)) ? 0 : 1; while (this.isDone(id, this.key(this.shift(t, -k)))) { n++; k++; } return n; }
  elapsed(wk) { let cur = this.curWeek(); return wk < cur ? 7 : wk == cur ? new Date().getDay() + 1 : 0; }
  count(wk) { let w = this.weeks[wk]; let tk = this.todayKey(); return w.habits.reduce((a, h) => a + Object.keys(w.done[h.id] || {}).filter(k => k <= tk).length, 0); }
  // Raw completion rate of a week (0..1), or null when there's nothing to measure.
  rate(wk) { let w = this.weeks[wk]; let e = this.elapsed(wk); if (!w || !w.habits.length || !e) return null; return Math.min(1, this.count(wk) / (w.habits.length * e)); }

  // Overall score: each week's completion is passed through a square root, so early check-ins
  // move the needle a lot (10% done -> 32 pts, 25% -> 50 pts) while the top end takes real
  // consistency. Weeks are then blended with recency weights (DECAY per week of age), and the
  // in-progress week counts proportionally to how many of its days have passed.
  score(keys) {
    let rows = keys.map(k => ({ k, r: this.rate(k) })).filter(x => x.r != null);
    let sw = 0; let sv = 0;
    rows.forEach((x, i) => { let w = Math.pow(DECAY, rows.length - 1 - i) * this.elapsed(x.k) / 7; sw += w; sv += w * Math.sqrt(x.r); });
    return sw ? sv / sw * 100 : null;
  }

  refresh() {
    // The page may stay open across midnight or into a new week: make sure the current week exists.
    this.fill();
    let s = this.state; let L = 'SMTWTFS'; let tk = this.todayKey(); let cur = this.curWeek();
    if (!this.weeks[s.weekKey]) s.weekKey = cur;
    let keys = this.weekKeys(); let wk = s.weekKey; let w = this.weeks[wk];
    let start = this.parse(wk); let end = this.shift(start, 6);
    s.today = this.fmt(new Date(), { weekday: 'long', month: 'long', day: 'numeric' });
    s.palette = this.choices.map((c, i) => ({ id: i, emoji: c[0], cls: (c[0] == s.emoji && c[1] == s.color ? this.colors[c[1]][3] : 'bg-slate-50 border-transparent') }));

    s.canPrev = wk > keys[0]; s.canNext = wk < cur;
    s.weekTitle = wk == cur ? 'This week' : wk == this.nextWeek(cur, -1) ? 'Last week' : 'Week of ' + this.fmt(start, { month: 'short', day: 'numeric' });
    s.weekRange = this.fmt(start, { month: 'short', day: 'numeric' }) + ' – ' + this.fmt(end, { month: 'short', day: 'numeric', year: start.getFullYear() == new Date().getFullYear() && end.getFullYear() == start.getFullYear() ? undefined : 'numeric' });

    let days = [0, 1, 2, 3, 4, 5, 6].map(i => { let d = this.shift(start, i); let k = this.key(d); return { k, label: L[i], future: k > tk, today: k == tk }; });
    s.habits = w.habits;
    s.list = w.habits.map(h => {
      let c = this.colors[h.color] || this.colors.sky; let done = w.done[h.id] || {};
      return {
        id: h.id, name: h.name, emoji: h.emoji, badge: c[2], streak: (n => n == 1 ? '1 day' : n + ' days')(this.streak(h.id)),
        days: days.map(d => ({ date: d.k, label: d.label, future: d.future, cls: (d.future ? 'bg-slate-50 border-slate-100 text-slate-300 cursor-not-allowed hover:scale-100' : done[d.k] ? c[0] : c[1]) + (d.today ? ' ring-2 ring-offset-1 ring-amber-300' : '') })),
      };
    });

    // Header ring always shows today's progress.
    let tw = this.weeks[cur]; let total = tw.habits.length;
    let doneToday = tw.habits.filter(h => (tw.done[h.id] || {})[tk]).length; let p = total ? Math.round(doneToday / total * 100) : 0;
    s.ringLabel = doneToday + '/' + total;
    s.ringCls = 'bg-[conic-gradient(#fde047_0%,#fb923c_' + p + '%,rgba(255,255,255,0.35)_' + p + '%)]';

    s.week = days.map(d => {
      if (d.future) return { label: d.label, pct: '–', cls: 'h-[4%] bg-slate-100' };
      let n = w.habits.length; let q = n ? Math.round(w.habits.filter(h => (w.done[h.id] || {})[d.k]).length / n * 100) : 0;
      return { label: d.label, pct: q + '%', cls: q == 0 ? 'h-[4%] bg-slate-200' : 'h-[' + q + '%] bg-gradient-to-t ' + (d.today ? 'from-orange-500 to-amber-300' : 'from-violet-500 to-fuchsia-400') };
    });

    // Overall progress across all registered weeks.
    let o = s.overall;
    let sc = this.score(keys); let prev = this.score(keys.filter(k => k < cur));
    o.score = sc == null ? 0 : Math.round(sc);
    o.ringCls = 'bg-[conic-gradient(#8b5cf6_0%,#d946ef_' + o.score + '%,#e2e8f0_' + o.score + '%)]';
    o.headline = o.score < 20 ? 'Getting started 🌱' : o.score < 40 ? 'Building momentum 🚀' : o.score < 60 ? 'On a roll 🔥' : o.score < 80 ? 'Strong habits 💪' : 'Unstoppable 🏆';
    if (sc == null || prev == null) { o.delta = 'Keep checking in to see your trend'; o.deltaCls = 'text-slate-400'; }
    else { let dd = Math.round(sc - prev); o.delta = dd > 0 ? '▲ ' + dd + ' pts this week' : dd < 0 ? '▼ ' + -dd + ' pts this week' : '● Steady this week'; o.deltaCls = dd > 0 ? 'text-emerald-500' : dd < 0 ? 'text-rose-500' : 'text-slate-400'; }
    o.since = this.fmt(this.parse(keys[0]), { month: 'short', day: 'numeric', year: 'numeric' });
    o.checkins = keys.reduce((a, k) => a + this.count(k), 0);
    o.weeks = keys.length;
    let rates = keys.map(k => this.rate(k)).filter(r => r != null);
    o.best = rates.length ? Math.round(Math.max(...rates) * 100) : 0;
    o.raw = this.rate(cur) == null ? 0 : Math.round(this.rate(cur) * 100);

    s.trend = keys.slice(-12).map(k => {
      let r = this.rate(k); let v = r == null ? 0 : Math.round(Math.sqrt(r) * 100); let d = this.parse(k);
      return { key: k, label: d.getMonth() + 1 + '/' + d.getDate(), pct: v, cls: (v == 0 ? 'h-[4%] bg-slate-200' : 'h-[' + v + '%] bg-gradient-to-t ' + (k == wk ? 'from-orange-500 to-amber-300' : 'from-violet-500 to-fuchsia-400')) };
    });

    this.save();
  }

  actions = {
    init: () => {
      this.weeks = {};
      this.load();
      if (!Object.keys(this.weeks).length) this.seed();
      this.fill();
      this.state.weekKey = this.curWeek();
      this.refresh();
      // Re-render when the app comes back into view (e.g. the next day), so "today" stays right.
      if (!this.onVisible) { this.onVisible = () => { if (document.visibilityState == 'visible') { this.refresh(); d.update(); } }; document.addEventListener('visibilitychange', this.onVisible); }
    },
    prevWeek: () => { if (this.state.canPrev) { this.state.weekKey = this.nextWeek(this.state.weekKey, -1); this.refresh(); } },
    nextWeek: () => { if (this.state.canNext) { this.state.weekKey = this.nextWeek(this.state.weekKey, 1); this.refresh(); } },
    goto: (wk) => { if (this.weeks[wk]) { this.state.weekKey = wk; this.refresh(); } },
    pick: (i) => { let c = this.choices[i]; this.state.emoji = c[0]; this.state.color = c[1]; this.refresh(); },
    // Adding or removing a habit applies to the viewed week and every week after it.
    add: () => {
      let s = this.state; let n = (s.name || '').replace(/\s+/g, ' ').trim(); if (!n) return;
      let h = { id: Date.now(), name: n, emoji: s.emoji, color: s.color };
      for (let k of this.weekKeys()) if (k >= s.weekKey) this.weeks[k].habits.push({ ...h });
      s.name = ''; this.refresh();
    },
    toggle: (id, date) => {
      if (date > this.todayKey()) return;
      let w = this.weeks[this.weekOf(date)]; if (!w || !w.habits.some(x => x.id == id)) return;
      let done = w.done[id] || (w.done[id] = {});
      if (done[date]) delete done[date]; else done[date] = true;
      this.refresh();
    },
    remove: (id) => {
      for (let k of this.weekKeys()) if (k >= this.state.weekKey) { let w = this.weeks[k]; w.habits = w.habits.filter(x => x.id != id); delete w.done[id]; }
      this.refresh();
    },
  };
}
