// The Sleeper. It waits to be woken, lives one night, hands over its sticks, then wipes itself
// back to a clean checkpoint. Every time it starts up it counts what it remembers and reports it.
import http from 'node:http';
import { spawn } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash, randomUUID, timingSafeEqual } from 'node:crypto';
import { setTimeout as rest } from 'node:timers/promises';
import { countFiles, liveOneNight, makeDeskClient } from './night.js';
import { makeFakeBrain } from './fake-brain.js';
import { makeGroqBrain } from './groq-brain.js';

const { DESK, GROQ, MEMORY = '/home/sprite/memory', MARKER = '/home/sprite/marker', SECRET_FILE = '/home/sprite/secret/shared', CLEAN = 'clean', PORT = '8080', RESTORE = '/.sprite/bin/sprite-env', WIPE_PATIENCE = '45000' } = process.env;
const secret = readFileSync(SECRET_FILE, 'utf8').trim();
if (!secret || !DESK) throw new Error('the Sleeper needs a secret and the address of the desk');

const boot = randomUUID(); // tells one start-up from the next
const desk = makeDeskClient(DESK, secret);
const brains = { fake: makeFakeBrain, groq: (say) => makeGroqBrain({ address: GROQ, say }) };
const hash = (s) => createHash('sha256').update(String(s)).digest();
let busy = false;

// Putting the checkpoint back kills this program and starts it again. If that doesn't happen, try again,
// and after three tries give up and let the service start us afresh.
async function wipe() {
  busy = true;
  // A file outside the memory folder. If it is gone afterwards, the whole disk went back, not only the folder.
  writeFileSync(MARKER, new Date().toISOString());
  for (let n = 1; n <= 3; n++) {
    console.log(`wiping: going back to checkpoint ${CLEAN} (try ${n})`);
    spawn(RESTORE, ['checkpoint', 'restore', CLEAN], { stdio: 'inherit' }).on('error', (e) => console.error(`restore: ${e.message}`));
    await rest(Number(WIPE_PATIENCE));
  }
  console.error('still here after three wipes, so starting over');
  process.exit(1);
}

http.createServer(async (req, res) => {
  if (!timingSafeEqual(hash(req.headers['x-one-note-secret']), hash(secret))) return res.writeHead(403).end('no\n');
  if (req.method !== 'POST' || !['/wake', '/wipe'].includes(req.url)) return res.writeHead(404).end('nothing here\n');
  if (busy) return res.writeHead(409).end('busy\n');
  busy = true;
  if (req.url === '/wipe') { res.writeHead(200).end('wiping\n'); await rest(200); return wipe(); }
  // The answer is a line for each thing that happens. The open line also keeps this Sprite awake.
  // Never print a night: Fly keeps a service's printed log outside the disk, so the wipe can't reach it.
  const say = (thing) => { if (!res.destroyed) res.write(`${JSON.stringify(thing)}\n`); };
  let brain;
  try {
    let text = '';
    for await (const part of req) text += part;
    const { session, ai } = JSON.parse(text);
    if (!Object.hasOwn(brains, ai)) throw new Error('there is no such brain');
    res.writeHead(200, { 'content-type': 'application/x-ndjson' });
    brain = brains[ai](say);
    await liveOneNight({ session, boot, desk, brain, memory: MEMORY, say });
    say({ wiping: true });
  } catch (e) {
    console.error(e.message);
    if (!res.headersSent) res.writeHead(500);
    say({ problem: e.message, used: brain?.used });
  }
  res.end();
  await rest(200);
  // After any night, good or bad, it goes back to knowing nothing.
  return wipe();
}).listen(Number(PORT), () => console.log(`asleep on ${PORT}`));

// Start-up report. This is the proof: both are looked at here, right now.
for (let tries = 1; tries <= 20; tries++) {
  try {
    const files = countFiles(MEMORY);
    const markerGone = !existsSync(MARKER);
    const { wipe: mustWipe } = await desk('/awake', { files, markerGone, boot });
    console.log(`woke up remembering ${files} files, marker ${markerGone ? 'gone' : 'still here'}`);
    if (mustWipe) wipe();
    break;
  } catch (e) {
    console.error(`could not report (try ${tries}): ${e.message}`);
    await rest(Math.min(30_000, 1000 * tries));
  }
}
