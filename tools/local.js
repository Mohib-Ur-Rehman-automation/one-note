// The whole of One Note on one computer: the real website, desk, House and Sleeper programs, each in its own process.
// Two things are stand-ins: the AI is sleeper/fake-brain.js, and putting the checkpoint back is a small script that
// empties the memory folder, removes the marker and kills the Sleeper, which is then started again.
// Nothing here touches the live page, Groq or Fly.
import { spawn } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const HERE = join(import.meta.dirname, '..');

export function startLocal({ port, quiet, slow = 0, loud = false }) {
  const home = mkdtempSync(join(tmpdir(), 'one-note-test-'));
  const at = (f) => join(home, f);
  mkdirSync(at('memory'));
  writeFileSync(at('shared'), 'test-copy-only');
  writeFileSync(at('keeper'), 'test-copy-keeper-key-1234');
  // While a file called "broken" exists, putting the checkpoint back does nothing.
  writeFileSync(at('restore'), '#!/bin/bash\n[ -e "$HOME_DIR/broken" ] && exit 1\nrm -rf "$MEMORY"/* "$MARKER"\nkill -9 $PPID\n');
  chmodSync(at('restore'), 0o755);
  const env = {
    ...process.env, HOME_DIR: home, ONE_NOTE_TEST: '1', DATA: at('data'), SECRET_FILE: at('shared'), KEEPER_FILE: at('keeper'),
    SLEEPER: `http://127.0.0.1:${port + 2}`, DESK: `http://127.0.0.1:${port + 1}`, MEMORY: at('memory'), MARKER: at('marker'), RESTORE: at('restore'),
    WIPE_PATIENCE: '700', FAKE_SLOW: String(slow), ...(quiet !== undefined && { QUIET: String(quiet) }),
  };
  const running = {};
  let over = false;
  // Like Fly's services: whatever stops is started again.
  const keepUp = (file, p) => {
    const c = spawn(process.execPath, [join(HERE, file), 'one-note-local'], { env: { ...env, PORT: String(p) }, stdio: loud ? 'inherit' : 'ignore' });
    running[file] = c;
    c.on('exit', () => { if (!over) setTimeout(() => { if (!over) keepUp(file, p); }, 150); });
  };
  keepUp('house/desk-server.js', port + 1);
  keepUp('house/server.js', port);
  keepUp('sleeper/server.js', port + 2);
  return {
    home, address: `http://127.0.0.1:${port}`, db: at('data/house.db'), keeper: '/keeper/test-copy-keeper-key-1234', secret: 'test-copy-only',
    memory: () => readdirSync(at('memory')).length, marker: () => existsSync(at('marker')),
    kill: (file) => running[file].kill('SIGKILL'),
    breakRestore: (yes) => (yes ? writeFileSync(at('broken'), '') : rmSync(at('broken'), { force: true })),
    stop() { over = true; for (const c of Object.values(running)) c.kill('SIGKILL'); rmSync(home, { recursive: true, force: true }); },
  };
}
