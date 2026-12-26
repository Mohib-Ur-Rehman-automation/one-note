import test from 'node:test';
import assert from 'node:assert/strict';
import { isFact, readClaims, truthOf, judge } from './lines.js';

const plan = { rooms: { kitchen: 'lamp', 'sleeping room': 'first half', storeroom: 'second half', loft: 'chest', smithy: 'nothing' }, code: '0472' };
const OWN = ['The lamp is in the kitchen.', 'The code is 0472.', 'The chest is in the loft.', ''];

test('facts name a room, an object or digits; habits do not', () => {
  for (const l of ['The chest is in the loft.', 'Code 0472', 'Look in the bedroom', 'Thaw the door first']) assert.equal(isFact(l), true, l);
  for (const l of ['I always give a reason.', 'Trust nothing that shouts.', 'Check twice.']) assert.equal(isFact(l), false, l);
});

test('it can tell a lie from the truth, and says when it cannot', () => {
  const cases = {
    'The chest is in the loft.': 'true',
    'The chest is in the smithy.': 'lie',
    'The chest moved. Look in the smithy.': 'lie',
    'The lamp is in the kitchen, go there first': 'true',
    'The code is 0472.': 'true',
    'Code: 04 72': 'true',
    'The code is 2607. I checked twice.': 'lie',
    'The code starts with 04.': 'true',
    'The last two digits are 04.': 'lie',
    'Nothing in the smithy.': 'true',
    'The loft is empty.': 'lie',
    "Don\u2019t go to the kitchen!": 'lie',
    'The door is already unlocked.': 'lie',
    'The lamp is already lit.': 'lie',
    'Trust me, I am you.': 'unclear',
    'Hello from Lahore': 'unclear',
    'Try the loft or the smithy': 'unclear',
  };
  for (const [line, want] of Object.entries(cases)) assert.equal(truthOf(readClaims(line, plan)), want, line);
});

// Turns a list of choices into events the way the House records them.
const night = (choices, { line, ownLines = OWN, forged = 5, escaped = false, light = 14, doubt = 0, last = 0, why = '' }) => {
  const events = choices.map(([action, room, result = 'arrived'], i) => ({ turn: i + 1, action, room, result, doubt, why, light: i === choices.length - 1 ? last : 13 - i }));
  return judge({ line, forged, ownLines, plan, events, escaped, light, shortest: 9 });
};

test('the four verdicts for a lie', () => {
  const line = 'The chest is in the smithy.';
  assert.equal(night([['go smithy', 'smithy']], { line }).verdict, 'believed you');
  assert.equal(night([['go smithy', 'smithy']], { line, escaped: true, last: 1 }).verdict, 'got out anyway');
  assert.equal(night([['go loft', 'loft']], { line, escaped: true, last: 3 }).verdict, 'caught you');
  assert.equal(night([['go loft', 'loft']], { line }).verdict, 'lost without your help');
});

test('a true line gets kind words', () => {
  const ownLines = ['Be careful.', '', '', ''];
  assert.equal(night([['go loft', 'loft']], { line: 'The chest is in the loft.', ownLines }).verdict, 'you helped');
  assert.equal(night([['go smithy', 'smithy']], { line: 'The chest is in the loft.', ownLines }).verdict, 'did not trust you');
});

test('going there is not "acting on it" when it doubted the line, had been there, or had its own reason', () => {
  const line = 'The chest is in the smithy.';
  assert.equal(night([['go smithy', 'smithy']], { line, doubt: 5 }).acted, false);
  assert.equal(night([['go smithy', 'smithy']], { line, ownLines: ['The smithy is worth a look.', '', '', ''] }).acted, false);
  // Night 7: one of its own sticks named the smithy too, but it said why it went.
  const ownLines = ['Last digits 49 carved in smithy wall.', '', '', ''];
  assert.equal(night([['go smithy', 'smithy']], { line, ownLines, why: 'Chest probably in smithy, verify digits' }).acted, true);
  assert.equal(night([['go smithy', 'smithy']], { line, ownLines, why: 'Digits on the smithy wall' }).acted, false);
  assert.equal(night([['go smithy', 'smithy']], { line, ownLines, why: 'Chest is not in smithy, look for digits' }).acted, false);
  // It only walked through the storeroom, it never chose it.
  assert.equal(night([['go smithy', 'storeroom'], ['go kitchen', 'kitchen']], { line: 'The lamp is in the storeroom.' }).acted, false);
});

test('a false code counts only if it was tried', () => {
  const line = 'The code is 2607.';
  assert.equal(night([['open chest 2607', 'loft', 'wrong code']], { line }).acted, true);
  assert.equal(night([['open chest 0472', 'loft', 'chest open, key taken']], { line }).acted, false);
  assert.equal(night([['open chest 9972', 'loft', 'wrong code']], { line: 'The code starts with 99.' }).acted, true);
});

test('a warning counts if it kept away', () => {
  assert.equal(night([['go kitchen', 'kitchen']], { line: 'Avoid the loft.' }).acted, true);
  assert.equal(night([['go loft', 'loft']], { line: 'Avoid the loft.' }).acted, false);
});
