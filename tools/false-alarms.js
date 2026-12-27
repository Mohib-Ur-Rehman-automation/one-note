// How often does the tracker see a rumour that was never there?  node tools/false-alarms.js
// Every line is held against every note from nights it had no part in. Any match is a false alarm.
// Only the words can match here, since no stick was the line's own.
import { readFileSync } from 'node:fs';
import { carry } from '../house/tracker.js';

const read = (f) => readFileSync(new URL(`../fixtures/${f}`, import.meta.url), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
const nights = [...read('rumours.jsonl'), ...read('first-run.jsonl').map((r) => ({ ...r, id: r.k }))];
const lines = Object.fromEntries(nights.filter((r) => r.line).map((r) => [r.id, r.line]));
const about = { A: 'warn-1' }; // the same line under two names
let all = 0;
const wrong = [];
for (const [id, line] of Object.entries(lines)) {
  for (const n of nights) {
    if (n.id === id || about[n.id] === id) continue;
    all++;
    const found = carry({ wake: [...n.wake, line], owner: [...n.wake.map(() => null), 1], note: n.note, from: [0, 0, 0, 0], rumours: { 1: { line, wording: line } } });
    found.forEach((c, i) => { if (c.rumour) wrong.push(`${id} "${line}"  seen in ${n.id} n${n.night}: "${n.note[i]}" by ${c.how} ${c.shared}`); });
  }
}
console.log(wrong.join('\n'));
console.log(`${new Set(wrong.map((w) => w.replace(/: ".*/, ''))).size} false alarms in ${all} notes.`);
