// People and their lines: who is waiting, when the next night can be paid for, and what the page may see.
import { createHmac, randomBytes } from 'node:crypto';
import { checkLine, shown } from './filter.js';

const PER_DAY = 3; // lines for each stranger
export const A_DAY = 40; // about as many nights as one day's calls can pay for. A longer queue closes the box
const TRIES = 3;
export const QUIET = (2 * 60 + 50) * 60_000; // with nobody waiting, one night about every 3 hours
export const LONGEST = 15 * 60_000; // no night takes this long

// Groq gives 100 calls a day, handed back one at a time: one every 14.4 minutes. A night needs 2.
const CALLS = 100;
export const REFILL = 864_000;
const NIGHT = 2;
const SPARE = 2; // for asking again when an answer is no good

export class Queue {
  constructor(house, { secret, quiet = QUIET } = {}) { Object.assign(this, { house, secret, quiet }); }
  now() { return this.house.now(); }

  // --- Lines ---

  // We keep a scrambled mark for the limit, never the address itself.
  mark(address) { return createHmac('sha256', this.secret).update(String(address)).digest('hex').slice(0, 24); }

  // key: made up by the page for each try, so that sending the same line twice by accident makes one ticket.
  add(raw, address, { key = null, by = 'stranger' } = {}) {
    const { line, problem } = checkLine(raw);
    if (problem) return { problem };
    const mine = typeof key === 'string' && /^[\w-]{8,64}$/.test(key) ? `${by}:${key}` : null;
    const again = mine && this.house.one('SELECT id FROM lines WHERE key = ? AND line = ?', mine, line);
    if (again) return { id: again.id };
    const who = by === 'stranger' ? this.mark(address) : by;
    if (by === 'keeper' && this.waiting().some((l) => l.by === 'keeper')) return { problem: 'Your last line is still waiting for its night.' };
    if (by === 'stranger') {
      const { n } = this.house.one('SELECT COUNT(*) AS n FROM lines WHERE who = ? AND made_at > ? AND made_at <= ?', who, this.now() - 86_400_000, this.now());
      if (n >= PER_DAY) return { problem: `You have cut ${PER_DAY} lines today. Come back tomorrow.` };
      if (!this.boxOpen()) return { problem: 'Too many lines are waiting, more than a day of nights. Try again tomorrow.' };
    }
    const id = randomBytes(9).toString('base64url');
    this.house.run('INSERT INTO lines (id, line, by, who, key, made_at) VALUES (?, ?, ?, ?, ?, ?)', id, line, by, who, mine, this.now());
    return { id };
  }

  // In the order they came. A line leaves the queue only when its night is safely saved.
  waiting() {
    return this.house.all(`SELECT * FROM lines l WHERE hidden = 0 AND tries < ${TRIES}
      AND NOT EXISTS (SELECT 1 FROM nights n WHERE n.line = l.id AND n.status IN ('waiting', 'running', 'saved', 'finished')) ORDER BY rowid`);
  }
  boxOpen() { return this.waiting().length < A_DAY; }

  // --- How many AI calls there are ---

  callsLeft() {
    const c = this.house.get('calls');
    return c ? Math.min(CALLS, c.left + Math.floor(Math.max(0, this.now() - c.at) / REFILL)) : CALLS;
  }
  // How long until this many nights can be paid for. 0 means now.
  paidIn(nights) { return Math.max(0, nights * NIGHT + SPARE - this.callsLeft()) * REFILL; }

  // --- What to do next ---

  next() {
    const { house } = this;
    if (house.busy() || this.now() < Math.min(house.get('notBefore', 0), this.now() + 30 * 60_000)) return null;
    if (!house.clean()) return { kind: 'wipe' };
    if (this.paidIn(1)) return null;
    const last = house.last();
    const [line] = last ? this.waiting() : [];
    if (line) return { kind: 'night', line };
    return !last || this.now() - last.saved_at >= this.quiet || last.saved_at > this.now() ? { kind: 'night', line: null } : null;
  }

  // After trouble, wait longer each time: 1, 2, 4 and so on up to 30 minutes. Any good night starts it over.
  went(well) {
    const fails = well ? 0 : this.house.get('fails', 0) + 1;
    this.house.set('fails', fails);
    this.house.set('notBefore', well ? 0 : this.now() + Math.min(30, 2 ** (fails - 1)) * 60_000);
  }

  // The website can be restarted in the middle of a night, and then nobody is left to tidy up.
  // Called only when this website has no night going.
  recover() {
    const n = this.house.busy();
    if (n && Math.abs(this.now() - n.made_at) > LONGEST) this.house.fail(n.session, 'nobody was left waiting for this night');
  }

  // --- Hiding ---

  hide(id, hidden) { this.house.run('UPDATE lines SET hidden = ? WHERE id = ?', hidden ? 1 : 0, id); }
  // Any words at all: a stick or a reason the AI wrote itself.
  hideWords(text, hidden) { this.house.run(hidden ? 'INSERT OR IGNORE INTO hidden_words VALUES (?)' : 'DELETE FROM hidden_words WHERE text = ?', text); }

  // --- What the page may see. Hiding a line hides every wording its rumour ever had. ---

  words(text, rumour) {
    if (text === null || text === undefined) return null;
    if (rumour && this.hiddenRumours().has(rumour)) return '(hidden)';
    return this.house.one('SELECT 1 FROM hidden_words WHERE text = ?', text) ? '(hidden)' : shown(text);
  }
  hiddenRumours() { return new Set(this.house.all('SELECT r.id FROM rumours r JOIN lines l ON l.id = r.line_id WHERE l.hidden = 1').map((r) => r.id)); }

  // Its four sticks as they stand, and which of them carry a rumour.
  sticks() {
    const living = this.house.living();
    return this.house.note().map((text, i) => {
      const rumour = living.find((r) => JSON.parse(r.sticks).includes(i))?.id ?? null;
      return { text: this.words(text, rumour), rumour };
    });
  }

  night(n) {
    const owner = JSON.parse(n.owner);
    const rows = this.house.all('SELECT * FROM rumour_nights WHERE night = ? ORDER BY rumour', n.id);
    const after = (i) => rows.find((r) => JSON.parse(r.sticks).includes(i)) ?? null;
    const by = n.line ? this.house.one('SELECT by FROM lines WHERE id = ?', n.line).by : null;
    return {
      number: n.number, at: n.saved_at, oil: n.oil, went: JSON.parse(n.went), found: Boolean(n.found),
      why: this.words(n.why), uses: n.uses, doubt: n.doubt, doubtRumour: n.doubt_rumour,
      woke: JSON.parse(n.wake).map((t, i) => ({ text: this.words(t, owner[i]), rumour: owner[i] })),
      added: n.spot, by, // which stick a person cut that night, and who: stranger, keeper or builder
      left: JSON.parse(n.note).map((t, i) => { const r = after(i); return { text: this.words(t, r?.rumour), rumour: r?.rumour ?? null }; }),
      rumours: rows.map((r) => this.fate(r)),
      filesBefore: n.files_before, filesAfter: n.files_after, markerGone: n.marker_gone === null ? null : Boolean(n.marker_gone),
      wipe: n.status === 'saved' ? 'going on' : n.files_after === null ? 'not confirmed' : n.files_after === 0 && n.marker_gone ? 'clean' : 'failed',
    };
  }

  fate(r) {
    const m = this.house.one('SELECT * FROM moves WHERE rumour = ? AND night = ?', r.rumour, r.night);
    return {
      rumour: r.rumour, wokeAs: this.words(r.woke_as, r.rumour), fate: r.fate, wording: this.words(r.wording, r.rumour),
      doubted: Boolean(r.doubted), obeyed: Boolean(r.obeyed), cost: Boolean(r.cost),
      moved: m && { from: JSON.parse(m.from_rooms), to: JSON.parse(m.to_rooms), old: this.words(m.old, r.rumour), new: this.words(m.new, r.rumour) },
    };
  }

  rumour(r) {
    const l = this.house.one('SELECT id, by, hidden FROM lines WHERE id = ?', r.line_id);
    const sum = this.house.one('SELECT SUM(obeyed) AS obeyed, SUM(doubted) AS doubted, SUM(cost) AS cost FROM rumour_nights WHERE rumour = ?', r.id);
    return {
      id: r.id, ticket: l.hidden ? null : l.id, by: l.by, line: this.words(r.line, r.id), wording: this.words(r.wording, r.id),
      lived: r.lived, alive: r.died === null, born: this.house.one('SELECT number FROM nights WHERE id = ?', r.born).number,
      obeyed: sum.obeyed, doubted: sum.doubted, darkBecauseOfIt: sum.cost,
    };
  }

  // One person's line: waiting, tonight, or its whole life so far.
  ticket(id) {
    const l = this.house.one('SELECT * FROM lines WHERE id = ?', String(id));
    if (!l || l.hidden) return null;
    const about = { line: l.line, by: l.by };
    const r = this.house.one('SELECT * FROM rumours WHERE line_id = ?', l.id);
    if (r) {
      const nights = this.house.all('SELECT rn.*, n.number, n.saved_at FROM rumour_nights rn JOIN nights n ON n.id = rn.night WHERE rn.rumour = ? ORDER BY n.number', r.id);
      return { state: 'told', ...about, rumour: this.rumour(r), nights: nights.map((x) => ({ number: x.number, at: x.saved_at, ...this.fate(x) })) };
    }
    if (this.house.busy()?.line === l.id) return { state: 'tonight', ...about };
    const ahead = this.waiting().findIndex((q) => q.id === l.id);
    if (ahead < 0) return { state: 'broken', ...about };
    return { state: 'waiting', ...about, ahead, awake: Boolean(this.house.busy()), sleepsFor: this.paidIn(ahead + 1) };
  }

  home() {
    const { house } = this;
    const nights = house.all("SELECT * FROM nights WHERE status IN ('saved', 'finished') ORDER BY number DESC LIMIT 40");
    const longest = house.one('SELECT * FROM rumours WHERE lived > 0 ORDER BY lived DESC, id LIMIT 1');
    const last = house.last();
    return {
      version: 2, test: house.ai !== 'groq', awake: Boolean(house.busy()),
      count: last?.number ?? 0, sticks: this.sticks(),
      nights: nights.map((n) => this.night(n)),
      rumours: house.living().map((r) => this.rumour(r)).sort((a, b) => b.lived - a.lived || a.id - b.id),
      longest: longest ? this.rumour(longest) : null,
      waiting: this.waiting().length, open: this.boxOpen(), callsLeft: this.callsLeft(), sleepsFor: this.paidIn(1),
      nextQuietNightIn: last ? Math.max(0, last.saved_at + this.quiet - this.now()) : 0,
    };
  }
}
