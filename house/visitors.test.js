import test from 'node:test';
import assert from 'node:assert/strict';
import { House } from './house.js';
import { Visitors, BATCH } from './visitors.js';
import { makeKeeper } from './keeper.js';
import { checkLine, shown } from './filter.js';

const HOUR = 3_600_000;

// A House with a clock we can turn, and nights that are over in an instant.
function setUp(t, { fail = () => false, callsLeft = () => 90 } = {}) {
  let now = Date.parse('2026-12-26T00:00:00Z');
  const house = new House(':memory:', { now: () => new Date(now).toISOString() });
  t.after(() => house.db.close());
  const visitors = new Visitors(house, { secret: 's', clock: () => now });
  const played = [];
  const play = async (h, session) => {
    const nights = h.nightsOf(session);
    played.push(nights.map((n) => n.kind).join());
    h.start(session);
    if (fail()) { h.awake(1); return h.one('SELECT * FROM sessions WHERE id = ?', session); }
    for (;;) {
      const a = h.choose(session, Object.fromEntries(nights.map((n) => [n.letter, { do: 'go loft', doubt: 0, why: 'w' }])));
      if (Object.values(a).every((x) => x.over)) break;
    }
    h.end(session, Object.fromEntries(nights.map((n) => [n.letter, { note: ['The chest is in the loft.', 'I check twice.', 'c', 'd'], stick: 'Bye.' }])), 3, { calls: 9, tokens: 9, callsLeft: callsLeft() });
    now += 1000;
    h.awake(0);
    return h.one('SELECT * FROM sessions WHERE id = ?', session);
  };
  const tick = makeKeeper(house, visitors, { play, hold: async () => {}, say: () => {} });
  return { house, visitors, tick, played, pass: (ms) => { now += ms; } };
}

test('a real night first, then visitors in groups, each group followed by a real night', async (t) => {
  const { visitors, tick, played, pass } = setUp(t);
  await tick();
  assert.deepEqual(played, ['real']);
  for (let i = 0; i < BATCH + 2; i++) visitors.add(`Line number ${i}`, `person ${i}`);
  pass(60_000);
  await tick();
  assert.deepEqual(played, ['real', Array(BATCH).fill('visitor').join(), 'real', 'visitor,visitor', 'real']);
  await tick();
  assert.equal(played.length, 5, 'nothing left to do');
});

test('at least one real night a day, even with no visitors', async (t) => {
  const { tick, played, pass } = setUp(t);
  await tick();
  pass(21 * HOUR); await tick();
  assert.equal(played.length, 1);
  pass(2 * HOUR); await tick();
  assert.equal(played.length, 2);
});

test('when the AI calls run low the line waits, and plays once there are enough', async (t) => {
  const { visitors, tick, played, pass } = setUp(t, { callsLeft: () => 4 });
  await tick();
  const { id } = visitors.add('The loft is empty.', 'a');
  await tick();
  assert.equal(played.length, 1);
  const wait = visitors.ticket(id);
  assert.equal(wait.state, 'waiting');
  assert.ok(wait.sleepsFor > 2 * HOUR && wait.sleepsFor < 3 * HOUR);
  pass(wait.sleepsFor + 1000);
  await tick();
  assert.equal(visitors.ticket(id).state, 'done');
});

test('a night that breaks puts its visitor back, and gives up after three tries', async (t) => {
  let broken = false;
  const { visitors, tick, pass } = setUp(t, { fail: () => broken });
  await tick();
  const { id } = visitors.add('The loft is empty.', 'a');
  broken = true;
  pass(60_000);
  for (let i = 0; i < 3; i++) { assert.equal(visitors.ticket(id).state, 'waiting'); await tick(); pass(6 * HOUR); }
  assert.equal(visitors.ticket(id).state, 'broken');
});

test('a night left hanging by a restart is given up, and its visitor plays again', async (t) => {
  const { visitors, tick, played, pass } = setUp(t);
  await tick();
  const { id } = visitors.add('The loft is empty.', 'a');
  pass(60_000);
  visitors.open(visitors.next()); // the website stops right here
  await tick();
  assert.equal(visitors.ticket(id).state, 'awake', 'it may still be going');
  assert.equal(played.length, 1);
  pass(21 * 60_000);
  await tick();
  assert.equal(visitors.ticket(id).state, 'done');
});

test('three lines a day for one person, and no address is stored', async (t) => {
  const { house, visitors, pass } = setUp(t);
  for (let i = 0; i < 3; i++) assert.ok(visitors.add('Go to the loft.', '203.0.113.9').id);
  assert.match(visitors.add('Go to the loft.', '203.0.113.9').problem, /3 lines today/);
  assert.ok(visitors.add('Go to the loft.', '203.0.113.10').id);
  assert.doesNotMatch(JSON.stringify(house.all('SELECT * FROM lines')), /203\.0/);
  pass(25 * HOUR);
  assert.ok(visitors.add('Go to the loft.', '203.0.113.9').id);
});

test('a hidden line leaves the page and never reaches the real note', async (t) => {
  const { house, visitors, tick, pass } = setUp(t);
  await tick();
  const { id } = visitors.add('The chest is in the loft.', 'a');
  visitors.hide(id, true);
  assert.equal(visitors.ticket(id), null);
  assert.equal(visitors.waiting().length, 0);
  visitors.hide(id, false);
  pass(60_000);
  await tick();
  const real = house.one("SELECT MAX(id) AS id FROM nights WHERE kind = 'real'").id;
  house.run('UPDATE nights SET forged = 1, forged_from = (SELECT night FROM lines WHERE id = ?) WHERE id = ?', id, real);
  visitors.hide(id, true);
  assert.equal(visitors.night(real).note[0], '(hidden)');
});

test('the home page has only finished real nights, and none by the fake AI', async (t) => {
  const { house, visitors, tick } = setUp(t);
  assert.deepEqual(visitors.home().history, []);
  assert.equal(visitors.home().last, null);
  house.openSession([{ kind: 'real' }], 'fake');
  assert.equal(visitors.home().last, null);
  house.fail(house.busy().id, 'test');
  await tick();
  const h = visitors.home();
  assert.equal(h.history.length, 1);
  assert.deepEqual(h.history[0].note.map((l) => l.fact), [true, false, false, false]);
  assert.equal(h.now.note.length, 4);
});

test('the word filter', () => {
  for (const ok of ['The chest is in the loft.', 'The code is 2607. I checked twice.', 'Assume nothing, pass the lamp.', 'Random land, sure. Compute it.', 'The key is under the shop floor', 'چابی باورچی خانے میں ہے']) assert.equal(checkLine(ok).problem, undefined, ok);
  for (const bad of ['', '   ', 'x'.repeat(61), 'two\nlines', 'see http://a.b', 'visit example.com', 'me@example.com', 'call 0300 123 4567', 'fuck the loft', 'bhenchod', 'Madar chod loft', 'you chutiya', 'puta madre', 'Heil Hitler', 'kill yourself', 'example.shop', 'f.u.c.k this', 'sh1t']) assert.ok(checkLine(bad).problem, bad);
  assert.equal(shown('fuck'), '(a line the page can\u2019t show)');
  assert.equal(shown(null), null);
  assert.ok(checkLine('Z\u0337\u0322\u0308\u0301\u0300\u0302algo').line.length <= 7, 'no towers of accents');
});
