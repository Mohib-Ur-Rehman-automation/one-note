// Wakes the Sleeper, listens while it lives its night, then waits for its start-up report.
import { setTimeout as rest } from 'node:timers/promises';

export async function wake(house, session, { address, secret, say = () => {}, patience = 120_000 }) {
  const { ai } = house.one('SELECT ai FROM sessions WHERE id = ?', session);
  try {
    const r = await fetch(`${address}/wake`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-one-note-secret': secret },
      body: JSON.stringify({ session, ai }),
    });
    let left = '';
    const words = new TextDecoder();
    for await (const part of r.body) {
      const lines = (left + words.decode(part, { stream: true })).split('\n');
      left = lines.pop();
      for (const l of lines) say(l);
    }
    if (!r.ok) throw new Error(`the Sleeper answered ${r.status}`);
  } catch (e) {
    say(`line lost: ${e.message}`);
  }
  // Only the desk can finish a night, when the wiped Sleeper reports in.
  const until = Date.now() + patience;
  for (;;) {
    const s = house.one('SELECT * FROM sessions WHERE id = ?', session);
    if (s.status === 'finished' || s.status === 'failed') return s;
    if (Date.now() > until) {
      house.fail(session, `no report from the Sleeper, stuck at ${s.status}`);
      return house.one('SELECT * FROM sessions WHERE id = ?', session);
    }
    await rest(500);
  }
}
