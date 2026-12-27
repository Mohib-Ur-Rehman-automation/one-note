import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CHOICE, CUT, HouseSleeps, LEFT, LIVE, WAKE, makeGroqBrain, tellEnd, tellWake } from './groq-brain.js';

const reply = (status, body, headers = {}) => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status, headers });
const says = (o) => reply(200, { choices: [{ message: { content: JSON.stringify(o) } }], usage: { total_tokens: 50 } }, { 'x-ratelimit-remaining-requests': '42' });
const CHOSE = { first: 'loft', second: 'kitchen', why: 'x', uses: 1, doubt: 2 };

// A pretend Groq that gives these answers in turn and keeps what it was asked.
function pretend(answers, more = {}) {
  const asked = [];
  const waits = [];
  const brain = makeGroqBrain({ address: 'http://x', pause: async (ms) => waits.push(ms), get: async (url, o) => { asked.push({ url, ...o, body: JSON.parse(o.body) }); const a = answers.length > 1 ? answers.shift() : answers[0]; return typeof a === 'function' ? a() : a; }, ...more });
  return { brain, asked, waits };
}

test('it asks exactly what the first test asked', async () => {
  const src = readFileSync(new URL('../fixtures/rumours.mjs', import.meta.url), 'utf8');
  const made = {};
  // The test's own code, up to the point where it starts to run.
  const code = src.slice(src.indexOf('const sys ='), src.indexOf('let calls = 0')).replace('S1 = obj', 'S1 = obj');
  new Function('RING', 'made', code + '; Object.assign(made, { sys, WAKE, CUT, S1, S2, sticks });')(['kitchen', 'sleeping room', 'loft', 'storeroom', 'smithy'], made);
  assert.equal(LIVE, made.sys);
  assert.equal(WAKE, made.WAKE);
  assert.equal(CUT, made.CUT);
  assert.deepEqual(CHOICE, made.S1);
  assert.deepEqual(LEFT, made.S2);
  const wake = ['One', 'Say "yes"'];
  assert.equal(tellWake(wake), 'Sticks:\n' + made.sticks(wake) + '\n\n' + made.WAKE);
  assert.equal(tellWake([]), 'Sticks:\n' + made.sticks([]) + '\n\n' + made.WAKE);
  assert.equal(tellEnd(wake, [{ room: 'loft', oil: false }, { room: 'smithy', oil: true }], true), 'Sticks you woke with:\n' + made.sticks(wake) + '\n\nTonight you entered:\nloft: nothing here\nsmithy: the oil was here\nYou found the oil. The lamp burned until morning.\n\n' + made.CUT);
  const { brain, asked } = pretend([says(CHOSE)]);
  await brain.choose({ sticks: wake });
  const { messages, response_format, ...rest } = asked[0].body;
  for (const [k, v] of Object.entries(rest)) assert.ok(src.includes(k + ': ' + (typeof v === 'string' ? "'" + v + "'" : v)), k);
  assert.deepEqual(Object.keys(asked[0].headers), ['content-type'], 'it sends no key of its own');
  assert.equal(brain.used.callsLeft, 42);
});

test('a 429 that never ends stops after five waits, and no wait is shorter than a second', async () => {
  for (const wait of ['1', '-5', '-1e9', '0', 'soon']) {
    const { brain, asked, waits } = pretend([() => reply(429, '', { 'retry-after': wait })]);
    await assert.rejects(brain.choose({ sticks: [] }), HouseSleeps);
    assert.equal(asked.length, 6);
    assert.equal(waits.length, 5);
    assert.ok(waits.every((ms) => ms >= 1000));
  }
  await assert.rejects(pretend([reply(429, '', { 'retry-after': '4000' })]).brain.choose({ sticks: [] }), HouseSleeps);
});

test('one night has a limit on calls and on time', async () => {
  const at = { now: 0 };
  const { brain } = pretend([() => says(CHOSE)], { clock: () => at.now });
  for (let i = 0; i < 10; i++) await brain.choose({ sticks: [] });
  await assert.rejects(brain.choose({ sticks: [] }), /10 AI calls/);
  const slow = pretend([() => says(CHOSE)], { clock: () => at.now }).brain;
  await slow.choose({ sticks: [] });
  at.now = 11 * 60_000;
  await assert.rejects(slow.choose({ sticks: [] }), /too long/);
});

test('a bad answer is asked again, three times at most, and its words are never repeated in the error', async () => {
  const secret = 'the oil is under the bed';
  const bad = [() => reply(200, '<html>' + secret), () => reply(200, 'null'), () => reply(500, secret), () => says({ ...CHOSE, first: 'attic' }), () => { throw new Error(secret); }];
  for (const b of bad) {
    assert.deepEqual(await pretend([b, () => says(CHOSE)]).brain.choose({ sticks: [] }), CHOSE);
    await assert.rejects(pretend([b]).brain.choose({ sticks: [] }), (e) => /no usable answer/.test(e.message) && !e.message.includes(secret));
  }
});

test('four blank sticks are no answer, and one blank stick is', async () => {
  const cut = (s1) => () => says({ note: { s1, s2: '', s3: ' ', s4: '\u3164' }, from: { s1: 2, s2: 0, s3: 0, s4: 0 } });
  const it = { sticks: ['a', 'b'], seen: [{ room: 'loft', oil: false }], found: false };
  await assert.rejects(pretend([cut('')]).brain.cut(it), /no usable/);
  const a = await pretend([cut('Go up.')]).brain.cut(it);
  assert.equal(a.note[0], 'Go up.');
  assert.deepEqual(a.from, [2, 0, 0, 0]);
});
