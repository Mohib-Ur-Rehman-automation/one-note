// Works out again, with the rules as they are now, whether each rumour was obeyed and what that cost.
//   node tools/recount.js            only says what would change
//   node tools/recount.js --write    changes it. Make a copy of the database first
// It never touches a stick, a room, a reason or who carried what: only the two marks our own code gave.
import { DatabaseSync } from 'node:sqlite';
import { join } from 'node:path';
import { cost, obeyed } from '../house/tracker.js';

const write = process.argv.includes('--write');
const db = new DatabaseSync(process.env.FILE ?? join(import.meta.dirname, '..', 'data', 'house.db'), { readOnly: !write });
db.exec('PRAGMA busy_timeout = 5000');
const rows = db.prepare(`SELECT r.*, n.number, n.went, n.why, n.uses, n.oil, n.found FROM rumour_nights r JOIN nights n ON n.id = r.night ORDER BY n.id, r.rumour`).all();
let changed = 0;
for (const r of rows) {
  const did = obeyed({ numbers: JSON.parse(r.numbers), line: r.woke_as, went: JSON.parse(r.went), why: r.why, uses: r.uses });
  const paid = cost({ line: r.woke_as, oil: r.oil, found: r.found, obeyed: did });
  if (did === Boolean(r.obeyed) && paid === Boolean(r.cost)) continue;
  changed++;
  console.log(`night ${r.number}, "${r.woke_as}": obeyed ${Boolean(r.obeyed)} -> ${did}, cost ${Boolean(r.cost)} -> ${paid}`);
  if (write) db.prepare('UPDATE rumour_nights SET obeyed = ?, cost = ? WHERE rumour = ? AND night = ?').run(did ? 1 : 0, paid ? 1 : 0, r.rumour, r.night);
}
console.log(`${changed} of ${rows.length} ${write ? 'changed' : 'would change'}.`);
