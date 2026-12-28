// The real programs, each in its own process, killed at bad moments. The AI and the wipe are stand-ins.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { setTimeout as rest } from 'node:timers/promises';
import { startLocal } from './local.js';

let port = 9100 + (process.pid % 500) * 4;
async function local(t, o) {
  const l = startLocal({ port: (port += 4), quiet: 0, slow: 250, ...o });
  t.after(() => l.stop());
  const home = async () => { try { return await (await fetch(l.address + '/api/home')).json(); } catch { return { nights: [] }; } };
  // The three programs start at once. If the House asks before the Sleeper is ready, that night fails and it waits
  // a minute before the next, as it should. So a first night can take a little over a minute.
  const until = async (ok, why, ms = 90_000) => {
    for (const end = Date.now() + ms; Date.now() < end; await rest(40)) { const h = await home(); if (await ok(h)) return h; }
    throw new Error('waited too long for: ' + why + ' ' + JSON.stringify({ ...(await home()), nights: undefined }));
  };
  const status = () => { const db = new DatabaseSync(l.db, { readOnly: true }); try { return db.prepare("SELECT status, went FROM nights WHERE status IN ('waiting', 'running', 'saved')").get(); } finally { db.close(); } };
  // Nights that failed after the first good one.
  const failed = () => { const db = new DatabaseSync(l.db, { readOnly: true }); try { return db.prepare("SELECT problem FROM nights WHERE status = 'failed' AND id > (SELECT MIN(id) FROM nights WHERE number = 1)").all().map((r) => r.problem); } finally { db.close(); } };
  return { ...l, home, until, status, failed };
}

test('ten nights in a row, a line through the public route, 0 files and no marker after each', { timeout: 240_000 }, async (t) => {
  const l = await local(t, { slow: 20 });
  await l.until((h) => h.count >= 1, 'a first night');
  const { id } = await (await fetch(l.address + '/api/line', { method: 'POST', body: JSON.stringify({ line: 'Do not open the smithy.', key: 'just-once' }) })).json();
  const h = await l.until((x) => x.count >= 11 && !x.awake, 'eleven nights');
  for (const n of h.nights.filter((x) => x.wipe !== 'going on')) assert.deepEqual([n.filesBefore, n.filesAfter, n.markerGone, n.wipe], [3, 0, true, 'clean']);
  const line = await (await fetch(l.address + '/api/line/' + id)).json();
  assert.equal(line.state, 'told');
  assert.equal(line.by, 'stranger');
  assert.ok(line.nights.length >= 1);
  assert.deepEqual(l.failed(), []);
});

for (const [when, ok] of [['before it chose', (s) => s?.status === 'running' && !s.went], ['after it chose', (s) => s?.status === 'running' && s.went], ['after the note was saved', (s) => s?.status === 'saved']]) {
  test('the Sleeper is killed ' + when + ', and the next night still comes', { timeout: 240_000 }, async (t) => {
    const l = await local(t);
    await l.until((h) => h.count >= 1, 'a first night');
    await l.until(() => ok(l.status()), 'the moment', 100_000);
    l.kill('sleeper/server.js');
    const before = (await l.home()).count;
    // After a failed night it waits a minute before the next one.
    const h = await l.until((x) => x.count >= before + 2, 'two more nights', 100_000);
    assert.equal(h.nights.at(-1).number, 1);
    assert.deepEqual(h.nights.map((n) => n.number), h.nights.map((_, i) => h.count - i), 'no holes');
    assert.ok(h.nights.slice(1).every((n) => n.wipe === 'clean'));
  });
}

test('a wipe that does nothing for a while is said out loud, and it recovers by itself', { timeout: 240_000 }, async (t) => {
  const l = await local(t);
  await l.until((h) => h.count >= 1 && h.nights[0].wipe === 'clean', 'a first night');
  l.breakRestore(true);
  const h = await l.until((x) => x.nights[0]?.wipe === 'failed', 'a failed wipe', 90_000);
  assert.ok(h.nights[0].filesAfter > 0);
  l.breakRestore(false);
  await l.until((x) => x.count > h.count && x.nights[1].number === h.count, 'the next night', 150_000);
});

test('the desk is killed in the middle of a night and the night goes on', { timeout: 240_000 }, async (t) => {
  const l = await local(t, { slow: 600 });
  await l.until((h) => h.count >= 1, 'a first night');
  await l.until(() => l.status()?.status === 'running', 'a night');
  l.kill('house/desk-server.js');
  const { count } = await l.home();
  await l.until((x) => x.count >= count + 2, 'two more nights');
  assert.deepEqual(l.failed(), []);
});

test('the keeper has one line at a time, marked as from the keeper, and can hide', { timeout: 240_000 }, async (t) => {
  const l = await local(t, { quiet: 3_600_000, slow: 1500 });
  await l.until((h) => h.count >= 1 && !h.awake, 'a first night');
  const send = (o) => fetch(l.address + l.keeper, { method: 'POST', body: new URLSearchParams(o), redirect: 'manual' });
  assert.equal((await send({ line: 'I am watching over you.' })).status, 303);
  assert.equal((await send({ line: 'One more.' })).status, 400);
  assert.equal((await fetch(l.address + '/keeper/wrong-key-wrong-key-wrong')).status, 404);
  const h = await l.until((x) => x.nights[0]?.by === 'keeper', 'its night');
  assert.match(JSON.stringify(h.nights), /watching over/);
  // The line goes in at a random place, and the stand-in drops its first sticks, so it may already be gone here.
  // The keeper's page lists it either way.
  const [, id] = (await (await fetch(l.address + l.keeper)).text()).match(/name="id" value="([^"]+)"/);
  assert.equal((await (await fetch(l.address + '/api/line/' + id)).json()).by, 'keeper');
  await send({ id, hide: '1' });
  assert.doesNotMatch(JSON.stringify(await l.home()), /watching over/);
});
