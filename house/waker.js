// Wakes the Sleeper, listens while it lives its night, then waits for its start-up report.
import { setTimeout as rest } from 'node:timers/promises';
import { LONGEST } from './queue.js';

const post = (address, path, secret, body, ms) => fetch(address + path, {
  method: 'POST', headers: { 'content-type': 'application/json', 'x-one-note-secret': secret }, body: JSON.stringify(body), signal: AbortSignal.timeout(ms),
});

// patience: how long the wiped Sleeper may take to report. longest: the limit on the whole night.
export async function wake(house, session, { address, secret, say = () => {}, patience = 240_000, longest = LONGEST - 300_000 }) {
  const now = () => house.one('SELECT * FROM nights WHERE session = ?', session);
  let trouble = null;
  try {
    const r = await post(address, '/wake', secret, { session, ai: house.ai }, longest);
    if (!r.ok) throw new Error(`the Sleeper answered ${r.status}`);
    let left = '';
    const words = new TextDecoder();
    for await (const part of r.body) {
      const lines = (left + words.decode(part, { stream: true })).split('\n');
      left = lines.pop().slice(-10_000);
      for (const l of lines) {
        say(l);
        try { const { problem, used } = JSON.parse(l); if (problem) trouble = { problem, used }; } catch { /* not for us */ }
      }
    }
    if (trouble) house.fail(session, trouble.problem, trouble.used);
  } catch (e) {
    say(`line lost: ${e.message}`);
    // It never started, so there is nothing to wait for.
    if (now().status === 'waiting') house.fail(session, `could not wake it: ${e.message}`);
  }
  // Only the desk can finish a night, when the wiped Sleeper reports in.
  const until = Date.now() + patience;
  for (;;) {
    const n = now();
    if (n.status === 'finished' || n.status === 'failed') return n;
    if (Date.now() > until) { house.fail(session, `no report from the Sleeper, stuck at ${n.status}`); return now(); }
    await rest(500);
  }
}

// Asks for a wipe when we don't know that the last one worked. Its report, not this answer, says if it did.
export async function wipe(house, { address, secret, patience = 120_000 }) {
  try {
    const r = await post(address, '/wipe', secret, {}, 30_000);
    await r.text();
  } catch { patience = Math.min(patience, 20_000); } // it may only be starting up, and then it reports by itself
  for (const until = Date.now() + patience; Date.now() < until; await rest(500)) if (house.clean()) return true;
  return false;
}
