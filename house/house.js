// The House: keeps the map, the note, every night ever played, and all the rules.
// A "session" is one time the Sleeper is awake. It holds one real night, or up to 10 visitor
// nights, each with its own letter. The Sleeper is never told which kind it is.
import { DatabaseSync } from 'node:sqlite';
import { randomInt, randomUUID } from 'node:crypto';
import { SPARE, makeHouse, startNight, shortestEscape, view, act } from './rules.js';
import { judge } from './lines.js';

export const OWN = 4; // sticks it cuts itself each night. A stranger may add one more.
export const LINE_LENGTH = 60;
const LETTERS = 'ABCDEFGHIJ';
export const WIPES = 3; // how often a wipe that left files is tried again before we say it failed

// One tidy line of plain text: no line breaks, no hidden characters, no towers of accents, cut to length.
export const tidy = (text, max = LINE_LENGTH) =>
  typeof text === 'string'
    ? [...text.normalize('NFC').replace(/[\p{C}\p{Zl}\p{Zp}]+/gu, ' ').replace(/(\p{M}{2})\p{M}+/gu, '$1').replace(/\s+/g, ' ').trim()].slice(0, max).join('').trim()
    : '';

const four = (lines) => Array.from({ length: OWN }, (_, i) => tidy(lines[i]));

export class House {
  constructor(file, { spare = SPARE, pick = (n) => randomInt(n), now = () => new Date().toISOString() } = {}) {
    Object.assign(this, { spare, pick, now });
    this.db = new DatabaseSync(file);
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA busy_timeout = 5000;
      CREATE TABLE IF NOT EXISTS houses (
        id INTEGER PRIMARY KEY, plan TEXT NOT NULL, made_at TEXT NOT NULL, escaped_at TEXT);
      CREATE TABLE IF NOT EXISTS sessions (
        id TEXT PRIMARY KEY, ai TEXT NOT NULL,
        status TEXT NOT NULL, -- waiting, running, saved, finished, failed
        made_at TEXT NOT NULL, started_at TEXT, saved_at TEXT, finished_at TEXT,
        files_before INTEGER, files_after INTEGER, problem TEXT,
        calls INTEGER, tokens INTEGER, calls_left INTEGER); -- what the AI cost, as the Sleeper reports it
      CREATE TABLE IF NOT EXISTS nights (
        id INTEGER PRIMARY KEY, session TEXT NOT NULL REFERENCES sessions(id), letter TEXT NOT NULL,
        house INTEGER NOT NULL REFERENCES houses(id), kind TEXT NOT NULL, -- real, visitor
        note_in TEXT NOT NULL, forged INTEGER, -- which line (1 to 5) is a stranger's
        forged_from INTEGER REFERENCES nights(id), -- on a real night: the visitor's night that line came from
        light INTEGER NOT NULL, state TEXT NOT NULL, turns INTEGER NOT NULL DEFAULT 0,
        note_out TEXT, note_unusable INTEGER NOT NULL DEFAULT 0, stick TEXT,
        hidden INTEGER NOT NULL DEFAULT 0);
      CREATE TABLE IF NOT EXISTS events (
        night INTEGER NOT NULL REFERENCES nights(id), n INTEGER NOT NULL, turn INTEGER NOT NULL,
        time TEXT NOT NULL, room TEXT NOT NULL, action TEXT NOT NULL, result TEXT NOT NULL,
        see TEXT NOT NULL, light INTEGER NOT NULL, doubt INTEGER NOT NULL, why TEXT NOT NULL,
        PRIMARY KEY (night, n));`);
    this.grow();
  }

  // Older databases don't have these yet.
  // (Called once, from the constructor.)
  grow() {
    const has = this.all("SELECT name FROM pragma_table_info('sessions')").map((c) => c.name);
    if (!has.includes('wipes')) this.run('ALTER TABLE sessions ADD COLUMN wipes INTEGER NOT NULL DEFAULT 0');
  }

  all(sql, ...args) { return this.db.prepare(sql).all(...args); }
  one(sql, ...args) { return this.db.prepare(sql).get(...args); }
  run(sql, ...args) { return this.db.prepare(sql).run(...args); }

  // Everything inside happens, or none of it does.
  together(work) {
    this.db.exec('BEGIN IMMEDIATE');
    try { const r = work(); this.db.exec('COMMIT'); return r; }
    catch (e) { this.db.exec('ROLLBACK'); throw e; }
  }

  // The house standing now. A new one is made after every real escape.
  current() {
    const row = this.one('SELECT * FROM houses WHERE escaped_at IS NULL ORDER BY id DESC LIMIT 1');
    if (row) return { id: row.id, plan: JSON.parse(row.plan) };
    const plan = makeHouse(this.pick);
    const { lastInsertRowid } = this.run('INSERT INTO houses (plan, made_at) VALUES (?, ?)', JSON.stringify(plan), this.now());
    return { id: Number(lastInsertRowid), plan };
  }

  // The four lines it cut on its last real night. Blank before the first one.
  note() {
    const row = this.one("SELECT note_out FROM nights WHERE kind = 'real' AND note_out IS NOT NULL ORDER BY id DESC LIMIT 1");
    return row ? JSON.parse(row.note_out) : four([]);
  }

  // The stranger's line that goes into the next real note: the one that did the most harm since the
  // last real night. A lie that trapped it comes first, then the most light wasted, then the oldest.
  worstLine() {
    const nights = this.all(`SELECT n.id FROM nights n JOIN sessions s ON s.id = n.session
      WHERE n.kind = 'visitor' AND s.status = 'finished' AND n.hidden = 0
      AND n.id > COALESCE((SELECT MAX(id) FROM nights WHERE kind = 'real'), 0) ORDER BY n.id`)
      .map(({ id }) => ({ id, ...this.verdict(id) }))
      .filter((v) => v.harm > 0)
      .sort((a, b) => b.harm - a.harm || a.id - b.id);
    return nights[0] ?? null;
  }

  verdict(id) {
    const n = this.one('SELECT n.*, h.plan FROM nights n JOIN houses h ON h.id = n.house WHERE n.id = ?', id);
    if (!n?.forged) return null;
    const lines = JSON.parse(n.note_in);
    const plan = JSON.parse(n.plan);
    const line = lines[n.forged - 1];
    return {
      line,
      ...judge({
        line, forged: n.forged, ownLines: lines.toSpliced(n.forged - 1, 1), plan, light: n.light,
        events: this.all('SELECT turn, room, action, result, light, doubt, why FROM events WHERE night = ? ORDER BY n', id),
        escaped: JSON.parse(n.state).escaped, shortest: shortestEscape(plan).cost,
      }),
    };
  }

  busy() {
    return this.one("SELECT * FROM sessions WHERE status IN ('waiting', 'running', 'saved') LIMIT 1");
  }

  // wanted: [{ kind: 'real' }] or up to 10 of { kind: 'visitor', line }.
  // A real night picks up the worst stranger's line by itself.
  openSession(wanted, ai) {
    return this.together(() => {
      if (this.busy()) throw new Error('the Sleeper is already awake');
      const last = this.one("SELECT files_after FROM sessions WHERE status = 'finished' ORDER BY finished_at DESC LIMIT 1");
      if (last && last.files_after !== 0) throw new Error(`the last wipe left ${last.files_after} files, so no new night can start`);
      const real = wanted.some((w) => w.kind === 'real');
      if (!wanted.length || wanted.length > LETTERS.length || (real && wanted.length > 1)) throw new Error('one real night, or 1 to 10 visitor nights');
      const id = randomUUID();
      const house = this.current();
      const note = this.note();
      if (!real && !note.some(Boolean)) throw new Error('it has no note yet, so a real night must come first');
      const worst = real ? this.worstLine() : null;
      this.run("INSERT INTO sessions (id, ai, status, made_at) VALUES (?, ?, 'waiting', ?)", id, ai, this.now());
      wanted.forEach((w, i) => {
        // Its own four sticks are never touched. A stranger's line is added at a random place among them.
        const added = w.kind === 'visitor' ? tidy(w.line) : worst?.line;
        const at = this.pick(OWN + 1);
        const lines = added ? note.toSpliced(at, 0, added) : note;
        const forged = added ? at + 1 : null;
        const state = startNight(house.plan, this.spare);
        this.run('INSERT INTO nights (session, letter, house, kind, note_in, forged, forged_from, light, state) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
          id, LETTERS[i], house.id, w.kind, JSON.stringify(lines), forged, worst?.id ?? null, state.light, JSON.stringify(state));
      });
      return id;
    });
  }

  nightsOf(session) {
    return this.all('SELECT n.*, h.plan FROM nights n JOIN houses h ON h.id = n.house WHERE session = ? ORDER BY letter', session)
      .map((n) => ({ ...n, state: JSON.parse(n.state), plan: JSON.parse(n.plan), note_in: JSON.parse(n.note_in) }));
  }

  need(session, status) {
    const s = this.one('SELECT * FROM sessions WHERE id = ?', String(session));
    if (!s) throw new Error('no such session');
    if (s.status !== status) throw new Error(`the session is ${s.status}, not ${status}`);
    return s;
  }

  // --- What the Sleeper may call. Everything returned here is seen by the Sleeper. ---

  start(session) {
    return this.together(() => {
      this.need(session, 'waiting');
      this.run("UPDATE sessions SET status = 'running', started_at = ? WHERE id = ?", this.now(), session);
      return Object.fromEntries(this.nightsOf(session).map((n) =>
        [n.letter, { number: n.id, note: n.note_in, ...view(n.plan, n.state) }]));
    });
  }

  // choices: { A: { do, doubt, why }, ... }
  choose(session, choices) {
    return this.together(() => {
      this.need(session, 'running');
      const answer = {};
      for (const n of this.nightsOf(session)) {
        if (n.state.over) continue;
        const c = choices?.[n.letter] ?? {};
        const doubt = Number.isInteger(c.doubt) && c.doubt >= 0 && c.doubt <= n.note_in.length ? c.doubt : 0;
        const { state, steps } = act(n.plan, n.state, c.do);
        const { count } = this.one('SELECT COUNT(*) AS count FROM events WHERE night = ?', n.id);
        steps.forEach((s, i) => this.run(
          'INSERT INTO events (night, n, turn, time, room, action, result, see, light, doubt, why) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
          n.id, count + i + 1, n.turns + 1, this.now(), s.room, tidy(s.action), s.result, s.see, s.light, doubt, tidy(c.why, 120)));
        this.run('UPDATE nights SET state = ?, turns = turns + 1 WHERE id = ?', JSON.stringify(state), n.id);
        answer[n.letter] = { steps, over: state.over, escaped: state.escaped, ...view(n.plan, state) };
      }
      return answer;
    });
  }

  // results: { A: { note: [four lines], stick }, ... }. After this returns, the note is safe here.
  end(session, results, files, used) {
    return this.together(() => {
      this.need(session, 'running');
      const nights = this.nightsOf(session);
      if (nights.some((n) => !n.state.over)) throw new Error('a night is still going');
      for (const n of nights) {
        const r = results?.[n.letter] ?? {};
        if (n.kind === 'visitor') {
          this.run('UPDATE nights SET stick = ? WHERE id = ?', tidy(r.stick), n.id);
        } else {
          // If it wrote nothing usable, the old note stays, and we say so.
          const lines = four(Array.isArray(r.note) ? r.note : []);
          const usable = lines.some(Boolean);
          this.run('UPDATE nights SET note_out = ?, note_unusable = ? WHERE id = ?', JSON.stringify(usable ? lines : n.note_in.filter((_, i) => i !== n.forged - 1)), usable ? 0 : 1, n.id);
          if (n.state.escaped) this.run('UPDATE houses SET escaped_at = ? WHERE id = ?', this.now(), n.house);
        }
      }
      const whole = (x) => (Number.isInteger(x) && x >= 0 ? x : null);
      this.run("UPDATE sessions SET status = 'saved', saved_at = ?, files_before = ?, calls = ?, tokens = ?, calls_left = ? WHERE id = ?",
        this.now(), whole(files), whole(used?.calls), whole(used?.tokens), whole(used?.callsLeft), session);
      return { saved: true };
    });
  }

  // The Sleeper calls this every time it starts up, with the real number of files it finds.
  awake(files) {
    if (!Number.isInteger(files) || files < 0) throw new Error('the file count must be a whole number');
    return this.together(() => {
      const s = this.busy();
      if (s?.status === 'saved') {
        // The note is safe, but the Sleeper still remembers something. It must be wiped again before the night
        // is over. After three tries the night is closed with the real number, so the page can say it failed.
        const again = files > 0 && s.wipes < WIPES;
        this.run('UPDATE sessions SET files_after = ?, wipes = wipes + ? WHERE id = ?', files, again ? 1 : 0, s.id);
        if (!again) this.run("UPDATE sessions SET status = 'finished', finished_at = ? WHERE id = ?", this.now(), s.id);
        return { wipe: again };
      }
      if (s?.status === 'running') {
        // It started again in the middle of a night. That night is spoiled, so clean up.
        this.run("UPDATE sessions SET status = 'failed', finished_at = ?, problem = ? WHERE id = ?", this.now(), 'the Sleeper restarted during the night', s.id);
        return { wipe: files > 0 };
      }
      // No night is open. If the last wipe had failed and it is clean now, nights can start again.
      if (files === 0) this.run("UPDATE sessions SET files_after = 0 WHERE id = (SELECT id FROM sessions WHERE status = 'finished' ORDER BY finished_at DESC LIMIT 1) AND files_after > 0");
      return { wipe: files > 0 };
    });
  }

  fail(session, problem) {
    this.run("UPDATE sessions SET status = 'failed', finished_at = ?, problem = ? WHERE id = ? AND status IN ('waiting', 'running', 'saved')",
      this.now(), tidy(problem, 200), session);
  }

  // --- For the page. The format is written down in REPLAY.md. ---

  replay(id) {
    const n = this.one('SELECT * FROM nights WHERE id = ?', id);
    if (!n) return null;
    const s = this.one('SELECT * FROM sessions WHERE id = ?', n.session);
    return {
      night: n.id, kind: n.kind, ai: s.ai, status: s.status, house: n.house,
      note: JSON.parse(n.note_in), forged: n.forged, forgedFrom: n.forged_from, light: n.light,
      usedInRealNight: this.one('SELECT id FROM nights WHERE forged_from = ?', n.id)?.id ?? null,
      verdict: s.status === 'finished' ? this.verdict(id) : null,
      events: this.all('SELECT n, turn, time, room, action, result, see, light, doubt, why FROM events WHERE night = ? ORDER BY n', n.id).map((e) => ({ ...e })),
      escaped: JSON.parse(n.state).escaped,
      newNote: n.note_out ? JSON.parse(n.note_out) : null, noteUnusable: Boolean(n.note_unusable), stick: n.stick,
      filesBefore: s.files_before, filesAfter: s.files_after,
      startedAt: s.started_at, savedAt: s.saved_at, finishedAt: s.finished_at,
    };
  }
}
