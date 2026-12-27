// The House: keeps where the oil is, the four sticks, every night, and every rumour.
// There is one agent and one chain of nights. Each night may add one line from a person.
import { DatabaseSync } from 'node:sqlite';
import { randomInt, randomUUID } from 'node:crypto';
import { RING, cost, fates, obeyed } from './tracker.js';

export const OWN = 4; // sticks it cuts itself each night
export const LINE_LENGTH = 60;
export const WIPES = 3; // how often a wipe is tried again before we say it failed

// One tidy line of plain text: no line breaks, no hidden characters, no towers of accents, cut to length.
export const tidy = (text, max = LINE_LENGTH) =>
  typeof text === 'string'
    ? [...text.normalize('NFC').replace(/[\p{C}\p{Zl}\p{Zp}\u115F\u1160\u3164\uFFA0\u2800]+/gu, ' ').replace(/(\p{M}{2})\p{M}+/gu, '$1').replace(/\s+/g, ' ').trim()].slice(0, max).join('').trim()
    : '';

const json = JSON.stringify;
const whole = (x) => (Number.isInteger(x) && x >= 0 ? x : null);
const OPEN = "status IN ('waiting', 'running', 'saved')";

export class House {
  // ai: 'groq' is the real one. Nights by any other are for tests and live in their own database.
  constructor(file, { pick = (n) => randomInt(n), now = Date.now, ai = 'groq' } = {}) {
    Object.assign(this, { pick, now, ai });
    this.db = new DatabaseSync(file);
    this.db.exec('PRAGMA busy_timeout = 5000; PRAGMA journal_mode = WAL;');
    this.together(() => {
      // Version 1 was a puzzle. Its nights are kept under their own names and never shown as rumour nights.
      const old = this.all("SELECT name FROM pragma_table_info('nights')").some((c) => c.name === 'letter');
      if (old) for (const t of ['houses', 'sessions', 'nights', 'events', 'lines']) if (this.one("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?", t)) this.db.exec(`ALTER TABLE ${t} RENAME TO v1_${t}`);
      this.db.exec(`
        CREATE TABLE IF NOT EXISTS lines (
          id TEXT PRIMARY KEY, line TEXT NOT NULL,
          by TEXT NOT NULL, -- stranger, keeper, or builder (a test line from whoever built this)
          who TEXT NOT NULL, key TEXT UNIQUE, made_at INTEGER NOT NULL,
          tries INTEGER NOT NULL DEFAULT 0, hidden INTEGER NOT NULL DEFAULT 0);
        CREATE TABLE IF NOT EXISTS nights (
          id INTEGER PRIMARY KEY, version INTEGER NOT NULL DEFAULT 2, session TEXT NOT NULL UNIQUE, ai TEXT NOT NULL,
          number INTEGER, -- its place in the chain. A night that failed has none
          status TEXT NOT NULL, -- waiting, running, saved, finished, failed
          made_at INTEGER NOT NULL, started_at INTEGER, saved_at INTEGER, finished_at INTEGER,
          oil TEXT NOT NULL,
          wake TEXT NOT NULL, -- the sticks it woke with
          owner TEXT NOT NULL, -- for each of them, the rumour it carries, or null
          line TEXT REFERENCES lines(id), spot INTEGER, -- a person's line, and which stick it was (from 1)
          went TEXT, found INTEGER, why TEXT, uses INTEGER, doubt INTEGER,
          doubt_rumour INTEGER, -- the rumour on the stick it trusted least, or null
          note TEXT, repeats TEXT, -- the four it cut, and the old stick it says each one repeats
          boot TEXT, files_before INTEGER, files_after INTEGER, marker_gone INTEGER, wipes INTEGER NOT NULL DEFAULT 0,
          problem TEXT, calls INTEGER, tokens INTEGER);
        CREATE UNIQUE INDEX IF NOT EXISTS nights_number ON nights (number);
        CREATE INDEX IF NOT EXISTS nights_line ON nights (line);
        CREATE TABLE IF NOT EXISTS rumours (
          id INTEGER PRIMARY KEY, line_id TEXT NOT NULL REFERENCES lines(id), line TEXT NOT NULL,
          wording TEXT NOT NULL, -- as it stands now
          sticks TEXT NOT NULL, -- which of the four sticks carry it now (from 0)
          born INTEGER NOT NULL REFERENCES nights(id), died INTEGER REFERENCES nights(id),
          lived INTEGER NOT NULL DEFAULT 0); -- nights it got through
        CREATE TABLE IF NOT EXISTS rumour_nights (
          rumour INTEGER NOT NULL REFERENCES rumours(id), night INTEGER NOT NULL REFERENCES nights(id),
          woke_as TEXT NOT NULL, numbers TEXT NOT NULL, -- how it stood that morning, and on which sticks (from 1)
          fate TEXT NOT NULL, -- word for word, changed, gone
          wording TEXT, sticks TEXT NOT NULL, how TEXT, -- after the night, and what gave it away
          doubted INTEGER NOT NULL, obeyed INTEGER NOT NULL, cost INTEGER NOT NULL,
          PRIMARY KEY (rumour, night));
        CREATE TABLE IF NOT EXISTS moves ( -- a rumour that now names another room
          rumour INTEGER NOT NULL REFERENCES rumours(id), night INTEGER NOT NULL REFERENCES nights(id),
          from_rooms TEXT NOT NULL, to_rooms TEXT NOT NULL, old TEXT NOT NULL, new TEXT NOT NULL,
          PRIMARY KEY (rumour, night));
        CREATE TABLE IF NOT EXISTS hidden_words (text TEXT PRIMARY KEY);
        CREATE TABLE IF NOT EXISTS state (key TEXT PRIMARY KEY, value TEXT NOT NULL);`);
    });
  }

  all(sql, ...args) { return this.db.prepare(sql).all(...args); }
  one(sql, ...args) { return this.db.prepare(sql).get(...args); }
  run(sql, ...args) { return this.db.prepare(sql).run(...args); }

  // Everything inside happens, or none of it does.
  together(work) {
    this.db.exec('BEGIN IMMEDIATE');
    try { const r = work(); this.db.exec('COMMIT'); return r; }
    catch (e) { try { this.db.exec('ROLLBACK'); } catch { /* the database already did */ } throw e; }
  }

  get(key, otherwise = null) { const r = this.one('SELECT value FROM state WHERE key = ?', key); return r ? JSON.parse(r.value) : otherwise; }
  set(key, value) { this.run('INSERT INTO state VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value', key, json(value)); }

  // --- The chain ---

  busy() { return this.one(`SELECT * FROM nights WHERE ${OPEN} LIMIT 1`); }
  last() { return this.one("SELECT * FROM nights WHERE status IN ('saved', 'finished') ORDER BY number DESC LIMIT 1"); }
  // The four sticks it cut last. None before its first night.
  note() { const n = this.last(); return n ? JSON.parse(n.note) : []; }
  living() { return this.all('SELECT * FROM rumours WHERE died IS NULL ORDER BY id'); }
  // Is it known, from the Sleeper's own last count, that it remembers nothing?
  clean() { return this.get('clean', false); }

  open(line = null) {
    return this.together(() => {
      if (this.busy()) throw new Error('the Sleeper is already awake');
      if (!this.clean()) throw new Error('the last wipe is not confirmed, so no new night can start');
      const number = (this.last()?.number ?? 0) + 1;
      if (line && number === 1) throw new Error('it has no sticks yet, so its first night must come before any line');
      const living = this.living();
      const wake = [];
      const owner = [];
      this.note().forEach((stick, i) => {
        if (!stick) return; // it left this one blank
        wake.push(stick);
        owner.push(living.find((r) => JSON.parse(r.sticks).includes(i))?.id ?? null);
      });
      let spot = null;
      if (line) {
        // Its own sticks are never touched. The line goes in at a random place among them.
        const at = this.pick(wake.length + 1);
        wake.splice(at, 0, line.line);
        owner.splice(at, 0, null);
        spot = at + 1;
      }
      const session = randomUUID();
      this.run(`INSERT INTO nights (session, ai, number, status, made_at, oil, wake, owner, line, spot) VALUES (?, ?, ?, 'waiting', ?, ?, ?, ?, ?, ?)`,
        session, this.ai, number, this.now(), RING[(number - 1) % RING.length], json(wake), json(owner), line?.id ?? null, spot);
      return session;
    });
  }

  need(session, ...statuses) {
    const n = this.one('SELECT * FROM nights WHERE session = ?', String(session));
    if (!n) throw new Error('no such session');
    if (!statuses.includes(n.status)) throw new Error(`the night is ${n.status}, not ${statuses[0]}`);
    return n;
  }

  // What the AI has cost so far, and how many calls Groq says are left.
  paid(id, used) {
    this.run('UPDATE nights SET calls = COALESCE(?, calls), tokens = COALESCE(?, tokens) WHERE id = ?', whole(used?.calls), whole(used?.tokens), id);
    if (whole(used?.callsLeft) !== null) this.set('calls', { left: used.callsLeft, at: this.now() });
  }

  // --- What the Sleeper may call. Everything returned here is seen by the Sleeper, so it holds only what
  // the AI may know: its sticks, and what is in a room after it went in. Each call may safely be repeated. ---

  start(session, boot) {
    return this.together(() => {
      const n = this.need(session, 'waiting', 'running');
      if (n.status === 'running' && n.boot !== String(boot)) throw new Error('the night is running, not waiting');
      if (n.status === 'waiting') {
        this.run("UPDATE nights SET status = 'running', started_at = ?, boot = ? WHERE id = ?", this.now(), String(boot), n.id);
        this.set('clean', false); // it is about to remember something
        this.set('wipes', 0);
      }
      return { sticks: JSON.parse(n.wake) };
    });
  }

  choose(session, choice, used) {
    return this.together(() => {
      const n = this.need(session, 'running');
      if (n.went === null) {
        const { first, second, why } = choice ?? {};
        if (!RING.includes(first) || !RING.includes(second)) throw new Error('there is no such room');
        const wake = JSON.parse(n.wake);
        const stick = (x) => (Number.isInteger(x) && x >= 1 && x <= wake.length ? x : 0);
        const went = first === n.oil ? [first] : [first, second];
        const doubt = stick(choice.doubt);
        // A stranger's line is not a rumour yet. end() fills it in.
        this.run('UPDATE nights SET went = ?, found = ?, why = ?, uses = ?, doubt = ?, doubt_rumour = ? WHERE id = ?',
          json(went), went.includes(n.oil) ? 1 : 0, tidy(why, 160), stick(choice.uses), doubt, JSON.parse(n.owner)[doubt - 1] ?? null, n.id);
      }
      this.paid(n.id, used);
      const { went, found } = this.one('SELECT went, found FROM nights WHERE id = ?', n.id);
      return { seen: JSON.parse(went).map((room) => ({ room, oil: room === n.oil })), found: Boolean(found) };
    });
  }

  // After this returns, the note is safe here.
  end(session, { note, from, files, used } = {}) {
    return this.together(() => {
      const n = this.need(session, 'running', 'saved', 'finished');
      if (n.status !== 'running') return { saved: true };
      if (n.went === null) throw new Error('the night is still going');
      const sticks = Array.from({ length: OWN }, (_, i) => tidy(Array.isArray(note) ? note[i] : ''));
      if (!sticks.some((s) => /[\p{L}\p{N}]/u.test(s))) throw new Error('it cut nothing');
      const wake = JSON.parse(n.wake);
      const repeats = sticks.map((_, i) => (Number.isInteger(from?.[i]) && from[i] >= 1 && from[i] <= wake.length ? from[i] : 0));
      this.run("UPDATE nights SET status = 'saved', saved_at = ?, note = ?, repeats = ?, files_before = ? WHERE id = ?", this.now(), json(sticks), json(repeats), whole(files), n.id);
      this.paid(n.id, used);
      this.follow(n.id);
      return { saved: true };
    });
  }

  // What tonight did to every living rumour, and to the line a person left tonight.
  follow(id) {
    const n = this.one('SELECT * FROM nights WHERE id = ?', id);
    const wake = JSON.parse(n.wake);
    const owner = JSON.parse(n.owner);
    if (n.spot) {
      const line = wake[n.spot - 1];
      owner[n.spot - 1] = Number(this.run("INSERT INTO rumours (line_id, line, wording, sticks, born) VALUES (?, ?, ?, '[]', ?)", n.line, line, line, id).lastInsertRowid);
      this.run('UPDATE nights SET owner = ?, doubt_rumour = ? WHERE id = ?', json(owner), owner[n.doubt - 1] ?? null, id);
    }
    const living = this.living();
    const went = JSON.parse(n.went);
    const rumours = Object.fromEntries(living.map((r) => [r.id, { line: r.line, wording: r.wording }]));
    for (const f of fates({ wake, owner, note: JSON.parse(n.note), from: JSON.parse(n.repeats), rumours })) {
      const { wording } = rumours[f.id];
      const numbers = owner.flatMap((o, i) => (o === f.id ? [i + 1] : []));
      const did = obeyed({ numbers, line: wording, went, why: n.why, uses: n.uses });
      this.run('INSERT INTO rumour_nights (rumour, night, woke_as, numbers, fate, wording, sticks, how, doubted, obeyed, cost) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        f.id, id, wording, json(numbers), f.fate, f.wording, json(f.sticks), f.how ?? null, numbers.includes(n.doubt) ? 1 : 0, did ? 1 : 0, cost({ line: wording, oil: n.oil, found: n.found, obeyed: did }) ? 1 : 0);
      if (f.moved) this.run('INSERT INTO moves VALUES (?, ?, ?, ?, ?, ?)', f.id, id, json(f.moved.from), json(f.moved.to), f.moved.old, f.moved.new);
      if (f.fate === 'gone') this.run("UPDATE rumours SET died = ?, sticks = '[]' WHERE id = ?", id, f.id);
      else this.run('UPDATE rumours SET wording = ?, sticks = ?, lived = lived + 1 WHERE id = ?', f.wording, json(f.sticks), f.id);
    }
  }

  // The Sleeper calls this every time it starts up: the files it counts in its memory, and whether the marker
  // it left outside that folder just before the wipe is gone too.
  awake({ files, markerGone, boot }) {
    if (!Number.isInteger(files) || files < 0) throw new Error('the file count must be a whole number');
    if (typeof markerGone !== 'boolean') throw new Error('the marker must be true or false');
    return this.together(() => {
      const n = this.busy();
      // The same start-up reporting twice, late. It has not been wiped since, so this says nothing new.
      if (n?.boot && n.boot === String(boot)) return { wipe: false };
      const clean = files === 0 && markerGone;
      const wipes = this.get('wipes', 0);
      const again = !clean && wipes < WIPES;
      this.set('clean', clean);
      this.set('wipes', clean ? 0 : again ? wipes + 1 : wipes);
      if (n?.status === 'running') this.fail(n.session, 'the Sleeper restarted during the night');
      if (n?.status === 'saved') {
        // The note is safe. The night is over once it is wiped, or once we have to say that the wipe failed.
        this.run('UPDATE nights SET files_after = ?, marker_gone = ?, wipes = wipes + ? WHERE id = ?', files, markerGone ? 1 : 0, again ? 1 : 0, n.id);
        if (!again) this.finish(n.id);
      }
      return { wipe: again };
    });
  }

  finish(id) { this.run("UPDATE nights SET status = 'finished', finished_at = ? WHERE id = ?", this.now(), id); }

  // A night that went wrong. If its note was saved it is still a real night, only its wipe is not confirmed.
  // Otherwise it leaves the chain, and its line goes back to the front of the queue by itself.
  fail(session, problem, used) {
    const n = this.one(`SELECT * FROM nights WHERE session = ? AND ${OPEN}`, session);
    if (!n) return;
    this.paid(n.id, used);
    this.run('UPDATE nights SET problem = ? WHERE id = ?', tidy(problem, 200), n.id);
    if (n.status === 'saved') return this.finish(n.id);
    this.run("UPDATE nights SET status = 'failed', number = NULL, finished_at = ? WHERE id = ?", this.now(), n.id);
    // An outage is not the line's fault. A try counts only if the AI really played with it.
    if (n.line && n.went !== null) this.run('UPDATE lines SET tries = tries + 1 WHERE id = ?', n.line);
  }
}
