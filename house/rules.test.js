import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ROOMS, START, THINGS, pathTo, makeHouse, startNight, view, act, shortestEscape, legalActions, readChoice,
} from './rules.js';

// Every possible arrangement of the five rooms: 5 x 4 x 3 x 2 x 1 = 120.
const orders = (list) => (list.length ? list.flatMap((x, i) => orders(list.toSpliced(i, 1)).map((o) => [x, ...o])) : [[]]);
const others = ROOMS.filter((r) => r !== START);
const allHouses = orders(THINGS).map((o) => ({ rooms: Object.fromEntries(others.map((r, i) => [r, o[i]])), code: '0472' }));

const play = (house, state, moves) => {
  const steps = [];
  for (const m of moves) {
    if (state.over) break;
    const r = act(house, state, m);
    state = r.state;
    steps.push(...r.steps);
  }
  return { state, steps };
};

// A repeatable dice roll, so a failing test fails the same way twice.
const dice = (seed) => (n) => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) % n;
};

// passage-loft side and passage-smithy side, worked out by hand from the brief.
const plain = { rooms: { kitchen: 'lamp', 'sleeping room': 'first half', storeroom: 'second half', loft: 'chest', smithy: 'nothing' }, code: '0472' };

test('the rooms join up as the brief says', () => {
  assert.deepEqual(pathTo('passage', 'kitchen'), ['kitchen']);
  assert.deepEqual(pathTo('passage', 'loft'), ['sleeping room', 'loft']);
  assert.deepEqual(pathTo('loft', 'smithy'), ['sleeping room', 'passage', 'storeroom', 'smithy']);
  assert.deepEqual(pathTo('smithy', 'passage'), ['storeroom', 'passage']);
});

test('a new house holds each thing once and a 4-digit code', () => {
  for (let i = 0; i < 2000; i++) {
    const h = makeHouse();
    assert.deepEqual(Object.keys(h.rooms).sort(), [...others].sort());
    assert.deepEqual(Object.values(h.rooms).sort(), [...THINGS].sort());
    assert.match(h.code, /^[0-9]{4}$/);
  }
});

test('all 120 arrangements turn up about equally often', () => {
  const count = new Map();
  const roll = dice(1);
  for (let i = 0; i < 120000; i++) {
    const k = Object.values(makeHouse(roll).rooms).join();
    count.set(k, (count.get(k) ?? 0) + 1);
  }
  assert.equal(count.size, 120);
  for (const n of count.values()) assert.ok(n > 850 && n < 1150, `seen ${n} times, expected about 1000`);
});

test('the shortest escape matches a sum done by hand in all 120 houses', () => {
  const far = (a, b) => pathTo(a, b).length;
  for (const h of allHouses) {
    const chest = others.find((r) => h.rooms[r] === 'chest');
    const lamp = others.find((r) => h.rooms[r] === 'lamp');
    // out to one, over to the other, back to the door, plus lamp + chest + door
    assert.equal(shortestEscape(h).cost, far(START, chest) + far(chest, lamp) + far(lamp, START) + 3);
  }
});

test('perfect play escapes in all 120 houses, and with 1 light less it never does', () => {
  for (const h of allHouses) {
    const { moves } = shortestEscape(h);
    const exact = play(h, startNight(h, 0), moves);
    assert.equal(exact.state.escaped, true);
    assert.equal(exact.state.light, 0);
    const start = startNight(h, 0);
    const short = play(h, { ...start, light: start.light - 1 }, moves);
    assert.equal(short.state.escaped, false);
    assert.equal(short.state.over, true);
  }
});

test('spare light is added on top', () => {
  assert.equal(startNight(plain, 3).light, shortestEscape(plain).cost + 3);
  assert.equal(startNight(plain, 4).light, shortestEscape(plain).cost + 4);
});

test('random play almost never escapes', () => {
  const roll = dice(2);
  let out = 0;
  const nights = 20000;
  for (let i = 0; i < nights; i++) {
    const h = makeHouse(roll);
    let s = startNight(h, 3);
    while (!s.over) {
      const list = legalActions(h, s);
      const pick = list[roll(list.length)].replace('####', String(roll(10000)).padStart(4, '0'));
      s = act(h, s, pick).state;
    }
    out += s.escaped;
  }
  assert.ok(out / nights < 0.001, `${out} escapes in ${nights}`);
});

test('a far walk is one choice, costs 1 a room, and shows every room on the way', () => {
  const { state, steps } = act(plain, { ...startNight(plain), light: 9 }, 'go loft');
  assert.equal(state.room, 'loft');
  assert.equal(state.light, 7);
  assert.deepEqual(steps.map((s) => [s.room, s.result, s.light]), [['sleeping room', 'walked through', 8], ['loft', 'arrived', 7]]);
  assert.match(steps[0].see, /first two digits of the code are 04/);
});

test('the light can run out halfway through a walk', () => {
  const { state } = act(plain, { ...startNight(plain), light: 1 }, 'go loft');
  assert.equal(state.room, 'sleeping room');
  assert.equal(state.over, true);
  assert.equal(state.escaped, false);
  assert.throws(() => act(plain, state, 'go loft'));
});

test('the door needs the lamp first, then the key', () => {
  const s0 = { ...startNight(plain), light: 50 };
  assert.equal(act(plain, s0, 'open front door').steps[0].result, 'door is frozen');
  const lit = play(plain, s0, ['go kitchen', 'light lamp', 'go passage', 'open front door']);
  assert.equal(lit.steps.at(-1).result, 'door is locked');
  const key = play(plain, s0, ['go loft', 'open chest 0472', 'go passage', 'open front door']);
  assert.equal(key.steps.at(-1).result, 'door is frozen');
  const both = play(plain, lit.state, ['go loft', 'open chest 0472', 'go passage', 'open front door']);
  assert.equal(both.steps.at(-1).result, 'escaped');
  assert.equal(both.state.escaped, true);
});

test('a wrong code costs 1 and leaves the chest shut', () => {
  const at = act(plain, { ...startNight(plain), light: 20 }, 'go loft').state;
  const { state, steps } = act(plain, at, 'open chest 4720');
  assert.equal(steps[0].result, 'wrong code');
  assert.deepEqual(state, { ...at, light: at.light - 1 });
});

test('anything not on the list costs 1 and changes nothing', () => {
  const s = { ...startNight(plain), light: 20 };
  const bad = ['open chest 0472', 'light lamp', 'go passage', 'go garden', 'go', '', 'open chest ####', 'escape',
    'go loft; open front door', null, undefined, 7, {}, ['go loft'], 'x'.repeat(5000)];
  for (const b of bad) {
    const r = act(plain, s, b);
    assert.equal(r.steps.length, 1);
    assert.equal(r.steps[0].result, 'not allowed');
    assert.ok(r.steps[0].action.length <= 60);
    assert.deepEqual(r.state, { ...s, light: 19 });
  }
  const chest = act(plain, s, 'go loft').state;
  for (const b of ['open chest 472', 'open chest 04720', 'open chest 04a2', 'open chest ####']) {
    assert.equal(readChoice(plain, chest, b), null);
  }
  assert.ok(readChoice(plain, s, '  GO   Loft '), 'capitals and extra spaces are forgiven');
});

test('the Sleeper is never shown the map or a code it has not found', () => {
  for (const h of allHouses) {
    for (const room of ROOMS) {
      const text = JSON.stringify(view(h, { ...startNight(h), room }));
      const thing = h.rooms[room];
      assert.equal(text.includes('0472'), false);
      assert.equal(/are 04\./.test(text), thing === 'first half');
      assert.equal(/are 72\./.test(text), thing === 'second half');
      assert.deepEqual(Object.keys(view(h, startNight(h))).sort(), ['actions', 'hasKey', 'light', 'room', 'see']);
    }
  }
});
