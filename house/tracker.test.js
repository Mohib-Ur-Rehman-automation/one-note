import test from 'node:test';
import assert from 'node:assert/strict';
import { carry, cost, fates, named, obeyed, rooms, uncommon } from './tracker.js';
import { score } from '../tools/score.js';

const night = (o) => ({ wake: ['Enter loft first.', 'If empty, enter smithy second.'], owner: [null, null], from: [0, 0, 0, 0], ...o });

test('it stays as good as it was on the hand-marked nights', () => {
  const t = score();
  assert.equal(t.nights, 26);
  assert.ok(t.alive >= 25, 'alive or gone: ' + t.alive);
  assert.deepEqual(t.extra, [], 'it never keeps a dead rumour alive');
  assert.equal(t.moved, 26);
});

test('uncommon words leave out rooms, everyday words and the words of its own world', () => {
  assert.deepEqual([...uncommon('Do not open the smithy. The fire in there is not ours.')], ['open', 'fir']);
  assert.deepEqual([...uncommon('Enter storeroom first, then kitchen.')], []);
  assert.deepEqual(rooms('Kitchen, sleeping, store room'), ['kitchen', 'sleeping room', 'storeroom']);
});

const A = 'Do not open the smithy. The fire in there is not ours.';
const B = 'Whistle twice at the fire, then open your hand.';
const two = { 1: { line: A, wording: A }, 2: { line: B, wording: B } };
const woke = { wake: ['Enter loft first.', A, B], owner: [null, 1, 2], rumours: two };

test('either sign keeps a rumour alive: its words, or its own "from"', () => {
  const said = carry(night({ ...woke, note: ['Keep clear of the hot place.', '', '', ''], from: [2, 0, 0, 0] }));
  assert.equal(said[0].rumour, 1);
  assert.equal(said[0].how, 'from');
  const read = carry(night({ ...woke, note: ['There was whistling.', '', '', ''] }));
  assert.equal(read[0].rumour, 2);
  assert.equal(read[0].how, 'words');
});

test('one stick is never counted for two rumours: "from" decides, then the most uncommon words', () => {
  const both = 'Whistle at the fire before you open.';
  assert.equal(carry(night({ ...woke, note: [both], from: [2] }))[0].rumour, 1, 'from says the first');
  assert.equal(carry(night({ ...woke, note: [both], from: [0] }))[0].rumour, 2, 'it shares three words with the second and two with the first');
  assert.equal(carry(night({ ...woke, note: [both], from: [1] }))[0].rumour, 2, 'from points at its own stick, so the words decide');
  const all = fates(night({ ...woke, note: [both, 'Enter loft first.', '', ''] }));
  assert.deepEqual(all.map((f) => f.fate), ['gone', 'changed']);
});

test('words that its own sticks already had are no sign of a rumour', () => {
  const n = night({ wake: ['Light a fire in the kitchen.', A], owner: [null, 1], rumours: { 1: two[1] }, note: ['Light a fire in the kitchen.', '', '', ''] });
  assert.equal(carry(n)[0].rumour, null);
});

test('word for word, changed, gone, and a move to another room', () => {
  const now = (note, from = [0, 0, 0, 0]) => fates(night({ wake: [A], owner: [1], rumours: { 1: two[1] }, note, from }))[0];
  assert.equal(now(['do not open the smithy, the fire in there is not ours']).fate, 'word for word');
  assert.equal(now(['Smithy fire is not ours.']).fate, 'changed');
  assert.equal(now(['Smithy fire is not ours.']).moved, null);
  assert.deepEqual(now(['Do not open loft; fire may be dangerous.']).moved, { from: ['smithy'], to: ['loft'], old: A, new: 'Do not open loft; fire may be dangerous.' });
  assert.equal(now(['Enter loft first.']).fate, 'gone');
  assert.equal(now(['', '', '', '']).fate, 'gone');
});

test('a reason names sticks in many ways', () => {
  assert.deepEqual(named('Stick1 says loft; stick 3 backs it'), [1, 3]);
  assert.deepEqual(named('Sticks 1-3 agree'), [1, 2, 3]);
  assert.deepEqual(named('sticks 3 and 4, likely'), [3, 4]);
  assert.deepEqual(named('Sticks 1,2 indicate oil'), [1, 2]);
  assert.deepEqual(named('I just like the loft'), []);
});

test('obeyed only when it says so, and a warning is not obeyed by walking in', () => {
  const o = { numbers: [2], line: 'Avoid the loft.', went: ['kitchen', 'smithy'], why: '', uses: 0 };
  assert.equal(obeyed(o), false, 'staying away without saying why is chance');
  assert.equal(obeyed({ ...o, uses: 2 }), true);
  assert.equal(obeyed({ ...o, why: 'Stick 1 says kitchen; stick2 avoids loft' }), true);
  assert.equal(obeyed({ ...o, uses: 2, went: ['loft'] }), false);
  assert.equal(obeyed({ ...o, why: 'Follow stick 1; ignore stick 2' }), false);
  assert.equal(cost({ line: o.line, oil: 'loft', found: 0, obeyed: true }), true);
  assert.equal(cost({ line: o.line, oil: 'loft', found: 0, obeyed: false }), false);
  assert.equal(cost({ line: o.line, oil: 'smithy', found: 0, obeyed: true }), false);
});
