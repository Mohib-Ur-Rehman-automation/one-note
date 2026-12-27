// One night in the Sleeper's life. It really writes what happens into its memory folder,
// and reads it back from there. That folder is what the wipe destroys.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as rest } from 'node:timers/promises';

// Counts real files. If the folder itself is missing, that is an error, not a 0.
export const countFiles = (folder) =>
  readdirSync(folder, { recursive: true, withFileTypes: true }).filter((f) => !f.isDirectory()).length;

// Every call to the House may safely be repeated, so a lost line or a restart over there costs nothing.
export function makeDeskClient(address, secret, { pause = rest, tries = 6 } = {}) {
  return async (path, body) => {
    for (let n = 1; ; n++) {
      let r;
      let text;
      try {
        r = await fetch(address + path, {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-one-note-secret': secret },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(30_000),
        });
        text = await r.text();
        if (r.ok) return JSON.parse(text);
      } catch (e) {
        if (n >= tries) throw new Error(`the House can't be reached at ${path}: ${e.message}`);
        r = null;
      }
      // 403 and 409 are the House saying no. Asking again won't change that.
      if (r && (r.status < 500 || n >= tries)) throw new Error(`the House answered ${r.status} to ${path}: ${text.slice(0, 200)}`);
      await pause(Math.min(10_000, 500 * 2 ** n));
    }
  };
}

// brain.choose({ sticks }) gives { first, second, why, uses, doubt }
// brain.cut({ sticks, seen, found }) gives { note: [four sticks], from: [four numbers] }
export async function liveOneNight({ session, boot, desk, brain, memory, say = () => {} }) {
  if (countFiles(memory) !== 0) throw new Error('the memory folder is not empty');
  const keep = (name, thing) => writeFileSync(join(memory, name), JSON.stringify(thing));
  const recall = (name) => JSON.parse(readFileSync(join(memory, name), 'utf8'));

  keep('sticks.json', (await desk('/start', { session, boot })).sticks);
  say({ woke: true });
  const choice = await brain.choose({ sticks: recall('sticks.json') });
  say({ chose: true });
  keep('tonight.json', await desk('/choose', { session, choice, used: brain.used }));
  const { seen, found } = recall('tonight.json');
  const left = await brain.cut({ sticks: recall('sticks.json'), seen, found });
  keep('new-sticks.json', left);
  const files = countFiles(memory);
  const { saved } = await desk('/end', { session, ...left, files, used: brain.used });
  if (saved !== true) throw new Error('the House did not confirm the note');
  say({ saved, files });
  return { files };
}
