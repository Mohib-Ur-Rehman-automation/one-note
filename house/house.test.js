import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { House, tidy } from './house.js';
import { A_DAY, Queue, REFILL } from './queue.js';

// A House with a clock that can be moved, and nights that say what the test wants.
function setUp(t) {
  const dir = mkdtempSync(join(tmpdir(), 'one-note-'));
  const clock = { at: 1_800_000_000_000 };
  const house = new House(join(dir, 'house.db'), { now: () => clock.at, pick: () => 0, ai: 'fake' });
  const queue = new Queue(house, { secret: 's' });
  t.after(() => { house.db.close(); rmSync(dir, { recursive: true }); });
  let boots = 0;
  const report = (o = {}) => house.awake({ files: 0, markerGone: true, boot: 'b' + ++boots, ...o });
  report();
  const live = (line, { note, from = [0, 0, 0, 0], choice = {}, stop = null } = {}) => {
    const session = house.open(line);
    const boot = 'b' + boots;
    const { sticks } = house.start(session, boot);
    if (stop === 'started') return { session, sticks, boot };
    const seen = house.choose(session, { first: 'loft', second: 'smithy', why: 'No clues.', uses: 0, doubt: 0, ...choice });
    if (stop === 'chosen') return { session, sticks, boot };
    house.end(session, { note: note ?? ['Enter loft first.', 'Then smithy.', 'Try kitchen.', 'Look again.'], from, files: 3 });
    if (stop !== 'saved') report();
    clock.at += 60_000;
    return { session, sticks, seen, boot, row: house.one('SELECT * FROM nights WHERE session = ?', session) };
  };
  const cut = (text, by = 'builder', who = 'x') => { const { id, problem } = queue.add(text, who, { by }); assert.ok(id, problem); return house.one('SELECT * FROM lines WHERE id = ?', id); };
  return { dir, clock, house, queue, report, live, cut };
}

test('the oil moves one room each night, and it is told only what it saw', (t) => {
  const { live, house } = setUp(t);
  const oils = Array.from({ length: 7 }, () => live(null).row.oil);
  assert.deepEqual(oils, ['kitchen', 'sleeping room', 'loft', 'storeroom', 'smithy', 'kitchen', 'sleeping room']);
  const { seen } = live(null); // the eighth: the loft
  assert.deepEqual(seen, { seen: [{ room: 'loft', oil: true }], found: true }, 'it stops at the first room if the oil is there');
  assert.deepEqual(Object.keys(house.start(house.open(null), 'b')), ['sticks']);
});

test('a line goes into a real night, among its own four, and its life is followed', (t) => {
  const { live, cut, queue, house } = setUp(t);
  live(null);
  const line = cut('Do not open the smithy. The fire in there is not ours.');
  assert.equal(queue.ticket(line.id).state, 'waiting');
  const one = live(line, { note: ['Do not open smithy; fire may be dangerous.', 'Then kitchen.', '', ''], from: [1, 0, 0, 0], choice: { doubt: 1 } });
  assert.equal(one.sticks.length, 5);
  assert.equal(one.sticks[0], line.line);
  let told = queue.ticket(line.id);
  assert.equal(told.state, 'told');
  assert.equal(told.rumour.lived, 1);
  assert.equal(told.nights[0].fate, 'changed');
  assert.equal(told.nights[0].doubted, true);
  const two = live(null, { note: ['Do not open loft; fire may be dangerous.', '', '', ''], choice: { first: 'kitchen', second: 'smithy', doubt: 1, uses: 2 } });
  assert.deepEqual(two.sticks, ['Do not open smithy; fire may be dangerous.', 'Then kitchen.'], 'blank sticks are not handed on');
  assert.equal(two.row.doubt_rumour, told.rumour.id, 'the doubted stick is kept every night, and that it was a rumour');
  told = queue.ticket(line.id);
  assert.deepEqual(told.nights[1].moved, { from: ['smithy'], to: ['loft'], old: 'Do not open smithy; fire may be dangerous.', new: 'Do not open loft; fire may be dangerous.' });
  assert.equal(house.one('SELECT COUNT(*) AS n FROM moves').n, 1);
  live(null, { note: ['Kitchen first.', '', '', ''] });
  told = queue.ticket(line.id);
  assert.equal(told.rumour.alive, false);
  assert.equal(told.rumour.lived, 2);
  assert.deepEqual(told.nights.map((n) => n.fate), ['changed', 'changed', 'gone']);
  live(null, { note: ['The fire in the smithy is not ours.', '', '', ''] });
  assert.equal(queue.ticket(line.id).nights.length, 3, 'a rumour that died does not come back');
  const h = queue.home();
  assert.equal(h.longest.lived, 2);
  assert.equal(h.nights.length, 5);
  assert.equal(h.rumours.length, 0);
});

test('obeying a warning costs it when the oil was in that room', (t) => {
  const { live, cut, queue } = setUp(t);
  live(null);
  live(null);
  const line = cut('Never go up to the loft. He is still in there.');
  live(line, { choice: { first: 'kitchen', second: 'smithy', uses: 1, why: 'Stick 1 keeps me out of the loft.' } });
  const [n] = queue.ticket(line.id).nights;
  assert.equal(n.obeyed, true);
  assert.equal(n.cost, true);
});

test('a wipe that left files is tried again, three times at most, and then the page says so', (t) => {
  const { live, house, queue, report } = setUp(t);
  live(null, { stop: 'saved' });
  for (let i = 0; i < 3; i++) assert.deepEqual(report({ files: 3 }), { wipe: true });
  assert.equal(house.busy().status, 'saved');
  assert.deepEqual(report({ files: 3 }), { wipe: false });
  assert.equal(queue.home().nights[0].wipe, 'failed');
  assert.throws(() => house.open(), /not confirmed/);
  assert.deepEqual(queue.next(), { kind: 'wipe' }, 'and it is asked to wipe again');
  report();
  assert.equal(queue.next(), null);
  assert.ok(house.open());
});

test('an empty folder is not enough: the marker outside it must be gone too', (t) => {
  const { live, house, report } = setUp(t);
  live(null, { stop: 'saved' });
  assert.deepEqual(report({ markerGone: false }), { wipe: true });
  assert.equal(house.clean(), false);
});

test('a late second report from the same start-up does not spoil the night that is going on', (t) => {
  const { live, house } = setUp(t);
  live(null);
  const { session, boot } = live(null, { stop: 'started' });
  assert.deepEqual(house.awake({ files: 1, markerGone: true, boot }), { wipe: false });
  assert.equal(house.busy().session, session);
});

test('every call may be repeated without playing twice', (t) => {
  const { live, house } = setUp(t);
  live(null);
  const { session, sticks, boot } = live(null, { stop: 'started' });
  assert.deepEqual(house.start(session, boot).sticks, sticks);
  assert.throws(() => house.start(session, 'another'), /running/);
  const first = house.choose(session, { first: 'kitchen', second: 'loft', why: 'a', uses: 1, doubt: 2 });
  assert.deepEqual(house.choose(session, { first: 'smithy', second: 'smithy', why: 'b', uses: 0, doubt: 0 }), first);
  house.end(session, { note: ['One', 'Two', '', ''], from: [], files: 3 });
  assert.deepEqual(house.end(session, { note: ['Three', '', '', ''], from: [], files: 3 }), { saved: true });
  assert.deepEqual(house.note(), ['One', 'Two', '', '']);
});

test('a night that fails gives the line back to the front, and an outage never breaks it', (t) => {
  const { live, house, queue, cut, report } = setUp(t);
  live(null);
  const a = cut('First come.');
  const b = cut('Second come.');
  for (let i = 0; i < 6; i++) {
    const { session } = live(a, { stop: 'started' });
    house.fail(session, 'outage');
    report();
    assert.deepEqual(queue.waiting().map((l) => l.id), [a.id, b.id]);
  }
  for (let i = 0; i < 3; i++) { house.fail(live(a, { stop: 'chosen' }).session, 'odd'); report(); }
  assert.equal(queue.ticket(a.id).state, 'broken', 'three nights that really began with it are enough');
  assert.equal(queue.ticket(b.id).ahead, 0);
  assert.equal(live(b).row.number, 2, 'nights that failed leave no hole in the chain');
});

test('a saved night that misses its wipe report is still a night', (t) => {
  const { live, house, queue } = setUp(t);
  const { session } = live(null, { stop: 'saved' });
  house.fail(session, 'no report');
  assert.equal(queue.home().nights[0].wipe, 'not confirmed');
  assert.equal(house.last().number, 1);
  assert.deepEqual(queue.next(), { kind: 'wipe' });
});

test('after trouble it waits longer each time, up to 30 minutes', (t) => {
  const { queue, clock, house } = setUp(t);
  for (const m of [1, 2, 4, 8, 16, 30, 30]) {
    queue.went(false);
    assert.equal((house.get('notBefore') - clock.at) / 60_000, m);
    assert.equal(queue.next(), null);
    clock.at += m * 60_000;
    assert.ok(queue.next());
  }
  queue.went(true);
  assert.equal(house.get('fails'), 0);
});

test('lines first, in order, one a night; with nobody waiting, a night about every 3 hours', (t) => {
  const { queue, live, cut, clock } = setUp(t);
  cut('Too early.');
  assert.equal(queue.next().line, null, 'its first night comes before any line');
  live(null);
  cut('And me.', 'keeper');
  assert.equal(queue.next().line.line, 'Too early.');
  live(queue.next().line);
  assert.equal(queue.next().line.line, 'And me.');
  live(queue.next().line);
  assert.equal(queue.next(), null);
  clock.at += 2 * 3_600_000;
  assert.equal(queue.next(), null);
  clock.at += 3_600_000;
  assert.deepEqual(queue.next(), { kind: 'night', line: null });
});

test('when the calls are used up lines wait, and they come back one every 14.4 minutes', (t) => {
  const { queue, live, cut, house, clock } = setUp(t);
  live(null);
  const line = cut('Wait for me.');
  house.set('calls', { left: 0, at: clock.at });
  assert.equal(queue.next(), null);
  assert.equal(queue.ticket(line.id).sleepsFor, 4 * REFILL);
  clock.at += 4 * REFILL;
  assert.ok(queue.next().line);
  house.set('calls', { left: 5, at: clock.at + 86_400_000 });
  assert.equal(queue.callsLeft(), 5, 'a clock that jumped back does no harm');
});

test('limits: three a day each, one waiting line from the keeper, a closed box when the queue is a day long', (t) => {
  const { queue, clock } = setUp(t);
  for (const l of ['One a.', 'Two a.', 'Three a.']) assert.ok(queue.add(l, '1.1.1.1').id);
  assert.match(queue.add('Four a.', '1.1.1.1').problem, /3 lines today/);
  assert.ok(queue.add('Mine.', null, { by: 'keeper' }).id);
  assert.match(queue.add('Mine too.', null, { by: 'keeper' }).problem, /still waiting/);
  const key = 'abcdefgh';
  const { id } = queue.add('Twice.', '2.2.2.2', { key });
  assert.equal(queue.add('Twice.', '2.2.2.2', { key }).id, id, 'the same line sent twice makes one ticket');
  for (let i = queue.waiting().length; i < A_DAY; i++) assert.ok(queue.add('Line number ' + i, 'who' + i).id);
  assert.equal(queue.home().open, false);
  assert.match(queue.add('Late.', '3.3.3.3').problem, /more than a day/);
  clock.at += 1;
  assert.match(queue.add('visit www.example.com', '4.4.4.4').problem, /No links/);
});

test('hiding a line hides every wording, and any words the AI wrote can be hidden', (t) => {
  const { queue, live, cut } = setUp(t);
  live(null);
  const line = cut('Purple bananas sing on Tuesday.');
  live(line, { note: ['The bananas sing.', 'Enter loft.', '', ''], from: [1, 0, 0, 0], choice: { why: 'Something odd.' } });
  queue.hide(line.id, true);
  queue.hideWords('Something odd.', true);
  assert.doesNotMatch(JSON.stringify(queue.home()), /banana|Something odd/i);
  assert.equal(queue.ticket(line.id), null);
  queue.hide(line.id, false);
  assert.match(JSON.stringify(queue.home()), /bananas/);
});

test('rubbish from the Sleeper is refused or cut down', (t) => {
  const { live, house } = setUp(t);
  const { session } = live(null, { stop: 'started' });
  for (const c of [null, {}, { first: 'attic', second: 'loft' }, { first: ['loft'], second: 'loft' }]) assert.throws(() => house.choose(session, c), /no such room/);
  house.choose(session, { first: 'loft', second: 'loft', why: { a: 1 }, uses: 99, doubt: -1 });
  assert.throws(() => house.end(session, { note: 'abandon', files: 1 }), /cut nothing/);
  house.end(session, { note: ['x'.repeat(500), 7, null], from: ['a', 99, -1], files: 'many' });
  assert.deepEqual(house.note(), ['x'.repeat(60), '', '', '']);
  assert.throws(() => house.awake({ files: -1, markerGone: true, boot: 'z' }));
  assert.equal(tidy('a\nb\u202Ec\u200B  d\u0007'), 'a b c d');
});

test('version 1 is kept under its own names and never shown', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'one-note-'));
  t.after(() => rmSync(dir, { recursive: true }));
  const file = join(dir, 'house.db');
  const old = new DatabaseSync(file);
  old.exec("CREATE TABLE sessions (id TEXT PRIMARY KEY, ai TEXT); CREATE TABLE nights (id INTEGER PRIMARY KEY, session TEXT REFERENCES sessions(id), letter TEXT); CREATE TABLE lines (id TEXT, night INTEGER REFERENCES nights(id)); INSERT INTO sessions VALUES ('s', 'groq'); INSERT INTO nights VALUES (1, 's', 'A')");
  old.close();
  for (let i = 0; i < 2; i++) {
    const house = new House(file);
    assert.equal(house.one('SELECT COUNT(*) AS n FROM v1_nights').n, 1);
    assert.equal(new Queue(house, { secret: 's' }).home().nights.length, 0);
    house.db.close();
  }
});
