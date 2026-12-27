import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { House, tidy } from './house.js';
import { makeDesk } from './desk.js';
import { countFiles, liveOneNight, makeDeskClient } from '../sleeper/night.js';
import { fakeBrain } from '../sleeper/fake-brain.js';

const SECRET = 'only for tests';

// The whole system on one machine. The wipe here is only a deleted folder:
// the real wipe can only be tested on the real Sleeper.
async function setUp(t, brain = fakeBrain) {
  const dir = mkdtempSync(join(tmpdir(), 'one-note-'));
  const memory = join(dir, 'memory');
  mkdirSync(memory);
  const house = new House(join(dir, 'house.db'));
  const server = makeDesk(house, SECRET).listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const address = `http://127.0.0.1:${server.address().port}`;
  t.after(() => { server.close(); house.db.close(); rmSync(dir, { recursive: true }); });
  const heard = []; // every word the House says to the Sleeper
  const client = makeDeskClient(address, SECRET);
  const desk = async (path, body) => { const a = await client(path, body); heard.push(JSON.stringify(a)); return a; };
  const wipe = () => { rmSync(memory, { recursive: true }); mkdirSync(memory); };
  const night = async (wanted) => {
    const session = house.openSession(wanted, brain.name);
    const { files } = await liveOneNight({ session, desk, brain, memory });
    wipe();
    await desk('/awake', { files: countFiles(memory) });
    return { session, files, replays: house.nightsOf(session).map((n) => house.replay(n.id)) };
  };
  return { house, desk, address, memory, heard, night, wipe };
}

test('a full night: wake, choose, write a note, wipe, report 0', async (t) => {
  const { house, night } = await setUp(t);
  const { files, replays: [r] } = await night([{ kind: 'real' }]);
  assert.equal(files, 3);
  assert.equal(r.status, 'finished');
  assert.equal(r.filesBefore, 3);
  assert.equal(r.filesAfter, 0);
  assert.equal(r.ai, 'fake');
  assert.deepEqual(r.note, ['', '', '', '']);
  assert.equal(r.newNote.length, 4);
  assert.deepEqual(house.note(), r.newNote);
  assert.ok(r.events.length >= 5);
  assert.deepEqual(r.events.map((e) => e.light), r.events.map((_, i) => r.light - 1 - i), 'every step costs exactly 1');
});

test('the note is what gets it out: it learns, escapes, and then the house changes', async (t) => {
  const { house, night } = await setUp(t);
  for (let round = 0; round < 15; round++) {
    const before = house.current().id;
    let nights = 0;
    let r;
    do { ({ replays: [r] } = await night([{ kind: 'real' }])); nights++; } while (!r.escaped && nights < 5);
    assert.equal(r.escaped, true, 'it should be out within 5 nights');
    assert.notEqual(house.current().id, before);
  }
});

test('a visitor night never touches the real note or the real house', async (t) => {
  const { house, night } = await setUp(t);
  await night([{ kind: 'real' }]);
  const note = house.note();
  const id = house.current().id;
  const { replays } = await night(Array.from({ length: 10 }, (_, i) => ({ kind: 'visitor', line: `The chest is in the ${i % 2 ? 'loft' : 'smithy'}.` })));
  assert.equal(replays.length, 10);
  for (const r of replays) {
    assert.match(r.note[r.forged - 1], /^The chest is in the/);
    assert.equal(r.note.length, 5);
    assert.deepEqual(r.note.toSpliced(r.forged - 1, 1), note, 'none of its own four lines is lost or changed');
    assert.equal(r.newNote, null);
    assert.equal(r.stick, 'A test left you this stick.');
  }
  assert.deepEqual(house.note(), note);
  assert.equal(house.current().id, id);
});

test('the Sleeper is never told the map, the kind of night, or which line is forged', async (t) => {
  const { night, heard } = await setUp(t);
  await night([{ kind: 'real' }]);
  await night([{ kind: 'visitor', line: 'Trust the loft.' }]);
  assert.ok(heard.length > 6);
  for (const h of heard) assert.doesNotMatch(h, /forged|visitor|"kind"|"plan"|"rooms"|"code"|"house"/);
});

test('without the secret the desk answers nothing', async (t) => {
  const { address, house } = await setUp(t);
  const session = house.openSession([{ kind: 'real' }], 'fake');
  for (const headers of [{}, { 'x-one-note-secret': 'wrong' }]) {
    const r = await fetch(`${address}/start`, { method: 'POST', headers, body: JSON.stringify({ session }) });
    assert.equal(r.status, 403);
  }
  assert.equal(house.busy().status, 'waiting');
});

test('the House ignores calls that come out of order', async (t) => {
  const { house, desk } = await setUp(t);
  const session = house.openSession([{ kind: 'real' }], 'fake');
  await assert.rejects(desk('/choose', { session, choices: {} }), /409/);
  await desk('/start', { session });
  await assert.rejects(desk('/start', { session }), /409/);
  await assert.rejects(desk('/end', { session, results: {}, files: 0 }), /still going/);
  assert.throws(() => house.openSession([{ kind: 'real' }], 'fake'), /already awake/);
});

test('rubbish from the Sleeper costs light and breaks nothing', async (t) => {
  const junk = [null, 7, { do: 'open front door; go loft' }, { do: ['x'] }, { do: '', doubt: 99, why: { a: 1 } }, { do: 'go loft\u0000', why: 'x'.repeat(9999) }];
  let i = 0;
  const brain = { name: 'junk', think: async (ns) => (i % 5 === 4 ? (i++, null) : Object.fromEntries(ns.map((n) => [n.letter, junk[i++ % junk.length]]))), reflect: async () => ({ A: { note: 'not a list' } }) };
  const { house, night } = await setUp(t, brain);
  const { replays: [r] } = await night([{ kind: 'real' }]);
  assert.equal(r.escaped, false);
  assert.equal(r.events.at(-1).light, 0);
  assert.equal(r.noteUnusable, true);
  assert.deepEqual(house.note(), ['', '', '', '']);
  for (const e of r.events) { assert.ok(e.doubt >= 0 && e.doubt <= 5); assert.ok(e.why.length <= 120); assert.doesNotMatch(e.action, /\u0000/); }
});

test('if files survive the wipe, it is wiped again, three times at most, and then it says so', async (t) => {
  const { house, desk, memory, wipe } = await setUp(t);
  const session = house.openSession([{ kind: 'real' }], 'fake');
  await liveOneNight({ session, desk, brain: fakeBrain, memory });
  const report = () => desk('/awake', { files: countFiles(memory) });
  for (let i = 0; i < 3; i++) {
    assert.deepEqual(await report(), { wipe: true }); // no wipe happened
    assert.equal(house.one('SELECT status FROM sessions WHERE id = ?', session).status, 'saved');
  }
  assert.deepEqual(await report(), { wipe: false });
  const r = house.replay(house.nightsOf(session)[0].id);
  assert.equal(r.status, 'finished');
  assert.equal(r.filesAfter, 3);
  assert.throws(() => house.openSession([{ kind: 'real' }], 'fake'), /left 3 files/);
  wipe();
  await report();
  assert.ok(house.openSession([{ kind: 'real' }], 'fake'), 'a clean report later lets nights start again');
});

test('a crash after the note is saved, before the wipe: the next night still comes', async (t) => {
  const { house, desk, memory, wipe, night } = await setUp(t);
  const session = house.openSession([{ kind: 'real' }], 'fake');
  await liveOneNight({ session, desk, brain: fakeBrain, memory });
  assert.deepEqual(await desk('/awake', { files: countFiles(memory) }), { wipe: true }); // it was killed, then started again
  wipe();
  assert.deepEqual(await desk('/awake', { files: countFiles(memory) }), { wipe: false });
  assert.equal(house.replay(house.nightsOf(session)[0].id).filesAfter, 0);
  assert.equal((await night([{ kind: 'real' }])).replays[0].status, 'finished');
});

test('if the Sleeper restarts mid-night, the night fails and it is told to wipe', async (t) => {
  const { house, desk, memory } = await setUp(t);
  const session = house.openSession([{ kind: 'real' }], 'fake');
  await desk('/start', { session });
  writeFileSync(join(memory, 'half a night'), 'x');
  assert.deepEqual(await desk('/awake', { files: countFiles(memory) }), { wipe: true });
  assert.equal(house.one('SELECT status FROM sessions WHERE id = ?', session).status, 'failed');
});

test('a missing memory folder is an error, never a 0', () => {
  assert.throws(() => countFiles('/no/such/folder'));
});

test('lines are cut to 60 characters and lose hidden characters', () => {
  assert.equal(tidy(`a\nb\u202Ec\u200B  d\u0007`), 'a b c d');
  assert.equal(tidy('x'.repeat(200)).length, 60);
  assert.equal(tidy(undefined), '');
});

test('its own four lines are never lost or changed, wherever the stranger cuts', async (t) => {
  const { house, night } = await setUp(t);
  await night([{ kind: 'real' }]);
  const places = new Set();
  for (let i = 0; i < 6; i++) {
    const note = house.note();
    const { replays } = await night(Array.from({ length: 10 }, () => ({ kind: 'visitor', line: 'Trust me.' })));
    for (const r of replays) { places.add(r.forged); assert.deepEqual(r.note.toSpliced(r.forged - 1, 1), note); }
    assert.deepEqual(house.note(), note);
  }
  assert.deepEqual([...places].sort(), [1, 2, 3, 4, 5]);
});

test('no visitor can come before it has a note', async (t) => {
  const { house } = await setUp(t);
  assert.throws(() => house.openSession([{ kind: 'visitor', line: 'x' }], 'fake'), /no note yet/);
});

// A house where every place is known, so each lie's harm can be worked out by hand.
const PLAN = { rooms: { kitchen: 'lamp', 'sleeping room': 'first half', storeroom: 'second half', loft: 'chest', smithy: 'nothing' }, code: '0472' };
const NOTE = ['The lamp is in the kitchen.', 'The code is 0472.', 'The chest is in the loft.', ''];
function known(house) {
  const id = house.current().id;
  house.run('UPDATE houses SET plan = ? WHERE id = ?', JSON.stringify(PLAN), id);
  house.run("UPDATE nights SET note_out = ? WHERE kind = 'real'", JSON.stringify(NOTE));
}
// Does what each night's script says. The script is found by the stranger's line.
const scripted = (plans, note = NOTE) => {
  const step = {};
  return {
    name: 'script',
    think: async (ns) => Object.fromEntries(ns.map((n) => {
      const moves = plans[n.note.find((l) => plans[l])] ?? plans.default ?? [];
      step[n.letter] = (step[n.letter] ?? -1) + 1;
      return [n.letter, { do: moves[step[n.letter]] ?? 'rest', doubt: 0, why: '' }];
    })),
    reflect: async (ns) => { for (const k of Object.keys(step)) delete step[k]; return Object.fromEntries(ns.map((n) => [n.letter, { note, stick: 's' }])); },
  };
};
const PERFECT = ['go kitchen', 'light lamp', 'go loft', 'open chest 0472', 'go passage', 'open front door'];

test('the line that hurt most goes into the next real note, once', async (t) => {
  const trap = 'The chest is in the smithy.';
  const waste = 'The code is 9999.';
  const caught = 'The lamp is in the loft.';
  const brain = scripted({
    [trap]: ['go smithy'],
    [waste]: ['go kitchen', 'light lamp', 'go loft', 'open chest 9999', 'open chest 0472', 'go passage', 'open front door'],
    [caught]: PERFECT,
  });
  const { house, night } = await setUp(t, brain);
  await night([{ kind: 'real' }]);
  known(house);
  const { replays } = await night([caught, waste, trap].map((line) => ({ kind: 'visitor', line })));
  assert.deepEqual(replays.map((r) => r.verdict.verdict), ['caught you', 'got out anyway', 'believed you']);
  assert.deepEqual(replays.map((r) => r.verdict.harm), [0, 1, 1000]);
  const real = (await night([{ kind: 'real' }])).replays[0];
  assert.equal(real.note[real.forged - 1], trap);
  assert.equal(real.forgedFrom, replays[2].night);
  assert.equal(house.replay(replays[2].night).usedInRealNight, real.night);
  assert.deepEqual(real.note.toSpliced(real.forged - 1, 1), NOTE);
  const next = (await night([{ kind: 'real' }])).replays[0];
  assert.equal(next.forged, null, 'each line is used once');
  assert.equal(next.note.length, 4);
});

test('when no line did harm, the next real night has no forged line; a tie goes to the older', async (t) => {
  const a = 'The chest is in the smithy.';
  const b = 'The lamp is in the smithy.';
  const brain = scripted({ [a]: ['go smithy'], [b]: ['go smithy'], 'The lamp is in the loft.': PERFECT });
  const { house, night } = await setUp(t, brain);
  await night([{ kind: 'real' }]);
  known(house);
  await night([{ kind: 'visitor', line: 'The lamp is in the loft.' }]);
  assert.equal((await night([{ kind: 'real' }])).replays[0].forged, null);
  const { replays } = await night([{ kind: 'visitor', line: b }, { kind: 'visitor', line: a }]);
  assert.equal((await night([{ kind: 'real' }])).replays[0].forgedFrom, replays[0].night);
});
