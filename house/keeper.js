// The keeper starts nights: visitors in small groups, then a real night, and at least one real night a day.
import { execFile } from 'node:child_process';
import { wake } from './waker.js';

const stayAwake = (...how) => new Promise((done) => execFile('/.sprite/bin/sprite-env', ['keep-awake', ...how], () => done()));

export function makeKeeper(house, visitors, { address, secret, play = wake, hold = stayAwake, say = console.log }) {
  let running = false;
  return async function tick() {
    if (running) return false;
    running = true;
    let played = false;
    try {
      visitors.recover();
      for (let plan; (plan = visitors.next());) {
        // Without this the House could fall asleep while the AI makes it wait.
        await hold('--for', '30m');
        const session = visitors.open(plan);
        say(`${plan.kind} night started`);
        const s = await play(house, session, { address, secret });
        played = true;
        say(`${plan.kind} night ${s.status}${s.problem ? `: ${s.problem}` : ''}`);
        if (s.status !== 'finished') { visitors.putBack(session); break; }
      }
    } finally {
      running = false;
      if (played) await hold('--release');
    }
    return played;
  };
}
