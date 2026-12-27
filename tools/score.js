// How often is the rumour tracker right?  node tools/score.js
// It follows every test line from its first night, on its own, and compares each night with marks made by hand
// (Et read every note on 27 December 2026). A wrong night can make the nights after it wrong too, as it would live.
import { readFileSync } from 'node:fs';
import { fates, obeyed } from '../house/tracker.js';

const read = (f) => readFileSync(new URL(`../fixtures/${f}`, import.meta.url), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
// By hand: for each night, the new sticks that carry the line (none: it is gone).
const KEY = {
  'warn-1': [[]], 'warn-2': [[1], [4], [3], [3]], 'warn-3': [[]], 'habit-1': [[3], [3], [3], [3], [3]], 'habit-2': [[]],
  'fact-lie': [[]], person: [[1], []], trust: [[]], nonsense: [[]], true: [[1], [1], [1], [4], [1]],
  A: [[4], [2], []], B: [[]],
};
const WORD_FOR_WORD = { 'warn-2': [1, 3], 'habit-1': [2, 4, 5], person: [1], true: [2, 3, 5] }; // night numbers
const MOVED = { 'warn-2': [4] };
const OBEYED = { true: [1, 2, 4], A: [3] }; // n2 used a stick it worked out from the line. n4 is a partial yes.

export function score(say = () => {}) {
  const chains = {};
  for (const r of read('rumours.jsonl')) (chains[r.id] ??= []).push({ ...r, spot: r.strangerStick });
  const first = read('first-run.jsonl').filter((r) => r.night > 1);
  chains.A = first.filter((r) => r.k === 'A').map((r) => ({ ...r, line: 'Never go up to the loft. He is still in there.', spot: r.night === 2 ? 5 : 0 }));
  chains.B = first.filter((r) => r.k === 'B').map((r) => ({ ...r, line: 'The oil is always in the smithy, behind the coal.', spot: r.night === 2 ? 5 : 0 }));

  const total = { nights: 0, alive: 0, sticks: 0, kind: 0, moved: 0, obeyed: 0, missed: [], extra: [], byCode: 0, byFrom: 0 };
  for (const [id, key] of Object.entries(KEY)) {
    let owner = null;
    let wording = chains[id][0].line;
    key.forEach((hand, n) => {
      const r = chains[id][n];
      owner ??= r.wake.map((_, i) => (i + 1 === r.spot ? 1 : null));
      const numbers = owner.flatMap((o, i) => (o ? [i + 1] : []));
      const [f] = numbers.length ? fates({ wake: r.wake, owner, note: r.note, from: r.from, rumours: { 1: { line: r.line, wording } } }) : [{ fate: 'gone', sticks: [], moved: null }];
      const alive = hand.length > 0;
      const got = f.sticks.map((i) => i + 1);
      const did = obeyed({ numbers, line: r.line, went: r.went, why: r.why, uses: r.uses });
      const kind = !alive ? 'gone' : WORD_FOR_WORD[id]?.includes(n + 1) ? 'word for word' : 'changed';
      total.nights++;
      if ((f.fate !== 'gone') === alive) total.alive++; else total[alive ? 'missed' : 'extra'].push(`${id} night ${n + 1}`);
      if (String(got) === String(hand)) total.sticks++;
      if (f.fate === kind) total.kind++;
      if (Boolean(f.moved) === Boolean(MOVED[id]?.includes(n + 1))) total.moved++;
      if (did === Boolean(OBEYED[id]?.includes(n + 1))) total.obeyed++;
      if (r.from.some((x) => numbers.includes(x)) === alive) total.byFrom++;
      if (r.alive !== undefined ? r.alive === alive : false) total.byCode++;
      say(`${id.padEnd(9)} n${n + 1} hand ${String(hand.join() || '-').padEnd(4)} code ${String(got.join() || '-').padEnd(5)} ${f.fate.padEnd(13)} ${(f.how ?? '').padEnd(12)} ${String(got) === String(hand) ? 'ok   ' : 'WRONG'} obeyed ${did}${did === Boolean(OBEYED[id]?.includes(n + 1)) ? '' : ' WRONG'} ${f.moved ? `moved ${f.moved.from} to ${f.moved.to}` : ''} | ${f.wording ?? ''}`);
      owner = r.note.map((_, i) => (f.sticks.includes(i) ? 1 : null));
      wording = f.wording ?? wording;
    });
  }
  return total;
}

if (process.argv[1] === import.meta.filename) {
  const t = score(console.log);
  console.log(`\n${t.nights} nights of a line.\nalive or gone: ${t.alive} right. Missed: ${t.missed.join(', ') || 'none'}. Kept alive wrongly: ${t.extra.join(', ') || 'none'}.\nexact sticks: ${t.sticks}. word for word, changed or gone: ${t.kind}. moved room: ${t.moved}. obeyed: ${t.obeyed}.\nthe AI's own "from" alone: ${t.byFrom} right.`);
}
