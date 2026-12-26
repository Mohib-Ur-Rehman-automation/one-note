// A copy of the whole thing on one computer, for trying to break it:  node tools/copy.js
// It uses the real website, desk, House and night code. Two things are stand-ins:
// the AI is sleeper/fake-brain.js, and the wipe empties a folder instead of restoring a Sprite.
// Nothing here touches the live page, Groq or Fly.
import http from 'node:http';
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { countFiles, liveOneNight, makeDeskClient } from '../sleeper/night.js';
import { fakeBrain } from '../sleeper/fake-brain.js';

const PORT = Number(process.env.PORT ?? 8090);
const home = mkdtempSync(join(tmpdir(), 'one-note-test-'));
const memory = join(home, 'memory');
mkdirSync(memory);
const secret = 'test-copy-only';
const keeper = 'test-copy-keeper-key-1234';
writeFileSync(join(home, 'shared'), secret);
writeFileSync(join(home, 'keeper'), keeper);

const env = {
  ...process.env, ONE_NOTE_TEST: '1', DATA: join(home, 'data'),
  SECRET_FILE: join(home, 'shared'), KEEPER_FILE: join(home, 'keeper'), SLEEPER: `http://127.0.0.1:${PORT + 2}`,
};
const children = [['house/desk-server.js', PORT + 1], ['house/server.js', PORT]].map(([file, port]) => {
  const c = spawn(process.execPath, [join(import.meta.dirname, '..', file)], { env: { ...env, PORT: String(port) }, stdio: 'inherit' });
  c.on('exit', (code) => { console.log(`${file} STOPPED (${code}). If you did not stop it, you broke it.`); });
  return c;
});

const desk = makeDeskClient(`http://127.0.0.1:${PORT + 1}`, secret);
http.createServer(async (req, res) => {
  let text = '';
  for await (const part of req) text += part;
  const say = (thing) => res.write(`${JSON.stringify(thing)}\n`);
  try {
    await liveOneNight({ session: JSON.parse(text).session, desk, brain: fakeBrain, memory, say });
  } catch (e) {
    console.error(`night broke: ${e.message}`);
  }
  res.end();
  rmSync(memory, { recursive: true });
  mkdirSync(memory);
  await desk('/awake', { files: countFiles(memory) }).catch((e) => console.error(e.message));
}).listen(PORT + 2, '127.0.0.1');

console.log(`page    http://localhost:${PORT}/\nkeeper  http://localhost:${PORT}/keeper/${keeper}\ndata    ${home}`);
const stop = () => { for (const c of children) c.kill(); rmSync(home, { recursive: true, force: true }); process.exit(); };
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
