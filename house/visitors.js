// Strangers and their lines: who is waiting, who has been, and when the next night can be paid for.
import { createHmac, randomBytes } from 'node:crypto';
import { checkLine, shown } from './filter.js';
import { isFact } from './lines.js';

export const BATCH = 5; // visitor nights in one AI call. The brief allows 10, but Groq's free minute limit doesn't.
const PER_DAY = 3;
const GATHER = 45_000;
const MAX_WAITING = 60;
const LONGEST = 20 * 60_000; // no night takes this long

// Groq gives 100 calls a day, handed back one at a time: one every 14.4 minutes.
const CALLS = 100;
const REFILL = 864_000;
const NIGHT = 16; // the most calls one night has needed so far, with a little room

export class Visitors {
  // The test copy uses the fake AI and says so on the page. Everywhere else only the real AI's nights count.
  constructor(house, { secret, clock = Date.now, ai = 'groq', gather = GATHER } = {}) {
    if (!/^[a-z]+$/.test(ai)) throw new Error(`no AI called ${ai}`);
    Object.assign(this, { house, secret, clock, ai, gather });
    house.db.exec(`
      CREATE TABLE IF NOT EXISTS lines (
        id TEXT PRIMARY KEY, line TEXT NOT NULL, who TEXT NOT NULL, made_at INTEGER NOT NULL,
        night INTEGER REFERENCES nights(id), tries INTEGER NOT NULL DEFAULT 0, hidden INTEGER NOT NULL DEFAULT 0);
      CREATE INDEX IF NOT EXISTS lines_waiting ON lines (night, hidden, made_at);`);
  }

  // We keep a scrambled mark for the limit, never the address itself.
  mark(address) { return createHmac('sha256', this.secret).update(String(address)).digest('hex').slice(0, 24); }

  add(raw, address) {
    const { line, problem } = checkLine(raw);
    if (problem) return { problem };
    const who = this.mark(address);
    const today = this.house.one('SELECT COUNT(*) AS n FROM lines WHERE who = ? AND made_at > ?', who, this.clock() - 86_400_000).n;
    if (today >= PER_DAY) return { problem: `You have cut ${PER_DAY} lines today. Come back tomorrow.` };
    if (this.waiting().length >= MAX_WAITING) return { problem: 'Too many people are waiting right now. Try again later.' };
    const id = randomBytes(9).toString('base64url');
    this.house.run('INSERT INTO lines (id, line, who, made_at) VALUES (?, ?, ?, ?)', id, line, who, this.clock());
    return { id };
  }

  waiting() {
    return this.house.all('SELECT * FROM lines WHERE night IS NULL AND hidden = 0 AND tries < 3 ORDER BY made_at, rowid');
  }

  // --- Money: how many AI calls are left right now ---

  callsLeft() {
    const s = this.house.one(`SELECT calls_left, saved_at FROM sessions WHERE ai = '${this.ai}' AND calls_left IS NOT NULL ORDER BY saved_at DESC LIMIT 1`);
    if (!s) return CALLS;
    // A night that failed never told us its cost, so count it as a dear one.
    const lost = this.house.one(`SELECT COUNT(*) AS n FROM sessions WHERE ai = '${this.ai}' AND status = 'failed' AND finished_at > ?`, s.saved_at).n;
    return Math.min(CALLS, Math.max(0, s.calls_left - lost * NIGHT) + Math.floor((this.clock() - Date.parse(s.saved_at)) / REFILL));
  }

  // When there will be enough for this many nights. 0 means now.
  readyIn(nights) { return Math.max(0, nights * NIGHT - this.callsLeft()) * REFILL; }

  lastNight() {
    return this.house.one(`SELECT n.kind, s.finished_at FROM nights n JOIN sessions s ON s.id = n.session WHERE s.status = 'finished' AND s.ai = '${this.ai}' ORDER BY n.id DESC LIMIT 1`);
  }

  // How long a stranger waits for calls. If a real night is still owed, that one is paid for first.
  sleepsFor() {
    if (this.house.busy()) return 0;
    return this.readyIn(this.lastNight()?.kind === 'visitor' ? 2 : 1);
  }

  // --- What to play next ---

  next() {
    if (this.house.busy()) return null;
    const last = this.lastNight();
    const queue = this.waiting();
    const lastReal = this.house.one(`SELECT MAX(s.finished_at) AS at FROM nights n JOIN sessions s ON s.id = n.session WHERE n.kind = 'real' AND s.status = 'finished' AND s.ai = '${this.ai}'`).at;
    const dayOld = !lastReal || this.clock() - Date.parse(lastReal) > 22 * 3_600_000;
    // A real night follows every batch of visitors, and there is at least one a day.
    if (!last || last.kind === 'visitor' || dayOld) return this.readyIn(1) ? null : { kind: 'real' };
    // A short wait lets people who come together share one night, because AI calls are scarce.
    const gathered = queue.length >= BATCH || (queue.length && this.clock() - queue[0].made_at >= this.gather);
    if (gathered && !this.readyIn(1)) return { kind: 'visitor', lines: queue.slice(0, BATCH) };
    return null;
  }

  open(plan) {
    if (plan.kind === 'real') return this.house.openSession([{ kind: 'real' }], this.ai);
    const session = this.house.openSession(plan.lines.map((l) => ({ kind: 'visitor', line: l.line })), this.ai);
    this.house.nightsOf(session).forEach((n, i) => this.house.run('UPDATE lines SET night = ?, tries = tries + 1 WHERE id = ?', n.id, plan.lines[i].id));
    return session;
  }

  // If the night broke, its visitors go back to the front of the queue.
  putBack(session) {
    this.house.run('UPDATE lines SET night = NULL WHERE night IN (SELECT id FROM nights WHERE session = ?)', session);
  }

  // The website can be restarted in the middle of a night, and then nobody is left to tidy up.
  // Called only when this website has no night going.
  recover() {
    const stuck = this.house.busy();
    if (stuck && this.clock() - Date.parse(stuck.made_at) > LONGEST) this.house.fail(stuck.id, 'nobody was left waiting for this night');
    this.house.run("UPDATE lines SET night = NULL WHERE night IN (SELECT n.id FROM nights n JOIN sessions s ON s.id = n.session WHERE s.status = 'failed')");
  }

  hide(id, hidden) {
    this.house.run('UPDATE lines SET hidden = ? WHERE id = ?', hidden ? 1 : 0, id);
    this.house.run('UPDATE nights SET hidden = ? WHERE id = (SELECT night FROM lines WHERE id = ?)', hidden ? 1 : 0, id);
  }

  // --- What the page may see ---

  night(id) {
    const r = this.house.replay(id);
    if (!r) return null;
    const { plan } = this.house.one('SELECT h.plan FROM nights n JOIN houses h ON h.id = n.house WHERE n.id = ?', id);
    const from = r.forgedFrom ?? id;
    const hidden = this.house.one('SELECT hidden FROM nights WHERE id = ?', from).hidden === 1;
    const clean = (l, i) => (hidden && i + 1 === r.forged ? '(hidden)' : shown(l));
    return {
      ...r, plan: JSON.parse(plan),
      note: r.note.map(clean), newNote: r.newNote?.map((l) => shown(l)) ?? null, stick: shown(r.stick),
      events: r.events.map((e) => ({ ...e, action: shown(e.action), why: shown(e.why) })),
      verdict: r.verdict && { verdict: r.verdict.verdict, truth: r.verdict.truth, acted: r.verdict.acted },
    };
  }

  ticket(id) {
    const l = this.house.one('SELECT * FROM lines WHERE id = ?', String(id));
    if (!l || l.hidden) return null;
    if (l.night) {
      const night = this.night(l.night);
      if (night.status === 'finished') return { state: 'done', line: l.line, night };
      return { state: 'awake', line: l.line };
    }
    const queue = this.waiting();
    const ahead = queue.findIndex((q) => q.id === l.id);
    if (ahead < 0) return { state: 'broken', line: l.line };
    const busy = this.house.busy();
    return { state: 'waiting', line: l.line, ahead, awake: Boolean(busy), sleepsFor: this.sleepsFor() };
  }

  home() {
    const real = this.house.all(`SELECT n.id, n.house FROM nights n JOIN sessions s ON s.id = n.session WHERE n.kind = 'real' AND s.ai = '${this.ai}' AND s.status = 'finished' ORDER BY n.id DESC`);
    const history = real.map((n, i) => {
      const r = this.night(n.id);
      return { count: real.length - i, night: r.night, house: r.house, escaped: r.escaped, when: r.finishedAt, forged: r.forged !== null, note: r.newNote.filter(Boolean).map((line) => ({ line, fact: isFact(line) })) };
    });
    const last = real.length ? this.night(real[0].id) : null;
    const visitors = this.house.one(`SELECT COUNT(*) AS n FROM nights n JOIN sessions s ON s.id = n.session WHERE n.kind = 'visitor' AND s.ai = '${this.ai}' AND s.status = 'finished'`).n;
    // The house as it stands now, for the stranger to look at, and the sticks it will wake with.
    const now = { plan: this.house.current().plan, note: this.house.note().map(shown) };
    return { test: this.ai !== 'groq', now, last, lastCount: real.length, history, visitors, waiting: this.waiting().length, sleepsFor: this.sleepsFor() };
  }
}
