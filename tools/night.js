// Plays one real night on the two real Sprites and prints it.  node tools/night.js fake
import { openHouse, readSecret, SLEEPER } from '../house/setup.js';
import { wake } from '../house/waker.js';

const house = openHouse();
const session = house.openSession([{ kind: 'real' }], process.argv[2] ?? 'fake');
const s = await wake(house, session, { address: SLEEPER, secret: readSecret(), say: (l) => console.log(`  sleeper: ${l}`) });
const r = house.replay(house.nightsOf(session)[0].id);
console.log(`\nNight ${r.night} (${r.ai} AI), house ${r.house}, light ${r.light}: ${s.status}${s.problem ? ` (${s.problem})` : ''}`);
console.log(`note it woke with: ${JSON.stringify(r.note)}`);
for (const e of r.events) console.log(`  ${String(e.light).padStart(2)} left | ${e.room.padEnd(13)} | ${e.action} -> ${e.result} | doubts ${e.doubt} | ${e.why}`);
console.log(r.escaped ? '  ESCAPED' : '  the light ran out');
console.log(`note it left:      ${JSON.stringify(r.newNote)}`);
console.log(`files before the wipe: ${r.filesBefore}, after: ${r.filesAfter}`);
if (s.calls) console.log(`AI calls: ${s.calls}, tokens: ${s.tokens}, calls left today: ${s.calls_left}`);
if (r.forgedFrom) console.log(`line ${r.forged} came from a visitor, night ${r.forgedFrom}`);
console.log(`saved ${r.savedAt}, reported back ${r.finishedAt}`);
