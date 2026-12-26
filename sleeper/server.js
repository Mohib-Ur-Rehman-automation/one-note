// The Sleeper. It waits to be woken, lives one night, hands over its note, then wipes itself
// back to a clean checkpoint. Every time it starts up it counts what it remembers and reports it.
import http from 'node:http';
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createHash, timingSafeEqual } from 'node:crypto';
import { setTimeout as rest } from 'node:timers/promises';
import { countFiles, liveOneNight, makeDeskClient } from './night.js';
import { fakeBrain } from './fake-brain.js';
import { makeGroqBrain } from './groq-brain.js';

const { DESK, MEMORY = '/home/sprite/memory', SECRET_FILE = '/home/sprite/secret/shared', CLEAN = 'clean', PORT = '8080', GROQ } = process.env;
const secret = readFileSync(SECRET_FILE, 'utf8').trim();
if (!secret || !DESK) throw new Error('the Sleeper needs a secret and the address of the desk');

const desk = makeDeskClient(DESK, secret);
const brains = { fake: () => fakeBrain, groq: (say) => makeGroqBrain({ address: GROQ, say }) };
const hash = (s) => createHash('sha256').update(String(s)).digest();
const wipe = () => {
  console.log(`wiping: going back to checkpoint ${CLEAN}`);
  spawn('/.sprite/bin/sprite-env', ['checkpoint', 'restore', CLEAN], { stdio: 'inherit' });
};

let busy = false;
http.createServer(async (req, res) => {
  if (!timingSafeEqual(hash(req.headers['x-one-note-secret']), hash(secret))) return res.writeHead(403).end('no\n');
  if (req.method !== 'POST' || req.url !== '/wake') return res.writeHead(404).end('nothing here\n');
  if (busy) return res.writeHead(409).end('already awake\n');
  busy = true;
  // The answer is a line for each thing that happens. The open line also keeps this Sprite awake.
  // Never print these here: Fly keeps a service's printed log outside the disk, so the wipe can't reach it.
  const say = (thing) => res.write(`${JSON.stringify(thing)}\n`);
  try {
    let text = '';
    for await (const part of req) text += part;
    const { session, ai } = JSON.parse(text);
    if (!Object.hasOwn(brains, ai)) throw new Error(`no brain called ${ai}`);
    res.writeHead(200, { 'content-type': 'application/x-ndjson' });
    await liveOneNight({ session, desk, brain: brains[ai](say), memory: MEMORY, say });
    say({ wiping: true });
    res.end();
    await rest(200);
    wipe();
  } catch (e) {
    console.error(e.message);
    if (!res.headersSent) res.writeHead(500);
    res.end(`${JSON.stringify({ problem: e.message })}\n`);
    if (countFiles(MEMORY) > 0) wipe();
    else busy = false;
  }
}).listen(Number(PORT), () => console.log(`asleep on ${PORT}`));

// Start-up report. This is the proof: the number is counted here, right now.
for (let tries = 1; tries <= 10; tries++) {
  try {
    const files = countFiles(MEMORY);
    const { wipe: mustWipe } = await desk('/awake', { files });
    console.log(`woke up remembering ${files} files`);
    if (mustWipe) wipe();
    break;
  } catch (e) {
    console.error(`could not report (try ${tries}): ${e.message}`);
    await rest(1000 * tries);
  }
}
