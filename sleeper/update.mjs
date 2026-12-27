// Fetches the Sleeper's program from the House's desk. Run by update.sh.
import { readFileSync, writeFileSync } from 'node:fs';

const secret = readFileSync('/home/sprite/secret/shared', 'utf8').trim();
const r = await fetch('http://desk--one-note-house.sprite.internal/code', { method: 'POST', headers: { 'x-one-note-secret': secret }, body: '{}' });
if (!r.ok) throw new Error('desk said ' + r.status);
for (const [name, text] of Object.entries(await r.json())) if (/^[a-z-]+\.js$/.test(name)) writeFileSync('sleeper/' + name, text);
