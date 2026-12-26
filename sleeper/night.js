// One night in the Sleeper's life. It really writes what happens into its memory folder,
// and reads it back from there on every turn. That folder is what the wipe destroys.
import { mkdirSync, readFileSync, writeFileSync, appendFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

// Counts real files. If the folder itself is missing, that is an error, not a 0.
export const countFiles = (folder) =>
  readdirSync(folder, { recursive: true, withFileTypes: true }).filter((f) => !f.isDirectory()).length;

export function makeDeskClient(address, secret) {
  return async (path, body) => {
    const r = await fetch(address + path, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-one-note-secret': secret },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(30_000),
    });
    const text = await r.text();
    if (!r.ok) throw new Error(`the House answered ${r.status} to ${path}: ${text.slice(0, 200)}`);
    return JSON.parse(text);
  };
}

// brain.think(nights) gives { A: { do, doubt, why } }
// brain.reflect(nights) gives { A: { note: [four lines], stick } }
export async function liveOneNight({ session, desk, brain, memory, say = () => {} }) {
  if (countFiles(memory) !== 0) throw new Error('the memory folder is not empty');
  const file = (letter, name) => join(memory, letter, name);

  const now = await desk('/start', { session });
  for (const [letter, n] of Object.entries(now)) {
    mkdirSync(join(memory, letter));
    writeFileSync(file(letter, 'note.json'), JSON.stringify(n.note));
    writeFileSync(file(letter, 'log.jsonl'), '');
    say({ letter, woke: n.number, light: n.light });
  }

  // What the brain gets: the note and log from the folder, plus what it sees right now.
  const remember = (letter) => {
    const { room, see, light, hasKey, actions, escaped } = now[letter];
    return {
      letter, room, see, light, hasKey, actions, escaped: Boolean(escaped),
      note: JSON.parse(readFileSync(file(letter, 'note.json'), 'utf8')),
      log: readFileSync(file(letter, 'log.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)),
    };
  };
  const letters = Object.keys(now);
  const still = () => letters.filter((l) => !now[l].over);

  while (still().length) {
    const choices = await brain.think(still().map(remember));
    const answers = await desk('/choose', { session, choices });
    for (const [letter, a] of Object.entries(answers)) {
      now[letter] = a;
      for (const s of a.steps) {
        appendFileSync(file(letter, 'log.jsonl'), `${JSON.stringify(s)}\n`);
        say({ letter, light: s.light, room: s.room, action: s.action, result: s.result });
      }
    }
  }

  const results = await brain.reflect(letters.map(remember));
  for (const l of letters) writeFileSync(file(l, 'new-note.json'), JSON.stringify(results[l] ?? null));
  const files = countFiles(memory);
  const { saved } = await desk('/end', { session, results, files, used: brain.used });
  if (saved !== true) throw new Error('the House did not confirm the note');
  say({ saved, files, ...brain.used });
  return { files };
}
