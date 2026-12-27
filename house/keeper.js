// The keeper starts nights, one after another, for as long as there is something to play and calls to pay for it.
import { execFile } from 'node:child_process';
import { wake, wipe } from './waker.js';

const stayAwake = (...how) => new Promise((done) => execFile('/.sprite/bin/sprite-env', ['keep-awake', ...how], () => done()));

export function makeKeeper(house, queue, { address, secret, play = wake, clean = wipe, hold = stayAwake, say = console.log }) {
  let running = false;
  return async function tick() {
    if (running) return false;
    running = true;
    let held = false;
    let played = 0;
    try {
      queue.recover();
      for (let plan; (plan = queue.next());) {
        // Without this the House could fall asleep in the middle of a night.
        await hold('--for', '20m');
        held = true;
        if (plan.kind === 'wipe') {
          const ok = await clean(house, { address, secret });
          say(ok ? 'the Sleeper is clean' : 'the Sleeper is not clean yet');
          if (!ok) { queue.went(false); break; }
          continue;
        }
        const session = house.open(plan.line);
        const n = await play(house, session, { address, secret });
        // Never print what was said or cut.
        say(`night ${n.number ?? '(none)'} ${n.status}${n.problem ? `: ${n.problem}` : ''}, ${n.files_after} files left`);
        queue.went(n.status === 'finished');
        if (n.status !== 'finished') break;
        played++;
      }
    } finally {
      running = false;
      if (held) await hold('--release');
    }
    return played;
  };
}
