// A door for getting the pictures, fonts and music onto this machine. It takes only two exact
// zips, checked by fingerprint, and closes by itself once both have arrived.
import { createHash, randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const ROOT = join(import.meta.dirname, '..');
const ZIPS = {
  '97ff7943e5775b729ef4c72f664e729f86df320ee8d1b6045576c5fc2a1d92e1': {
    name: 'one-note-et.zip',
    files: {
      'one-note-et/design/sticks.png': 'web/sticks.png',
      'one-note-et/design/slip.mp3': 'web/slip.mp3',
      'one-note-et/design/FiveSticks.woff2': 'web/FiveSticks.woff2',
      'one-note-et/design/fonts/monaspace-krypton-400.woff2': 'web/fonts/monaspace-krypton-400.woff2',
      'one-note-et/design/fonts/Krypton-LICENSE.txt': 'web/fonts/Krypton-LICENSE.txt',
    },
  },
  'f25d9922fa6eda829b320490e6bc16db4e813d39a8695e5cab95c870f6d9c72a': {
    name: 'one-note-globe-for-et.zip',
    files: {
      'globe/globe.js': 'web/globe/globe.js',
      'globe/atlas.webp': 'web/globe/atlas.webp',
      'globe/base.webp': 'web/globe/base.webp',
      'globe/layout.json': 'web/globe/layout.json',
      'source/bank.py': 'art/bank.py',
      'source/score.py': 'art/score.py',
      'source/pack.py': 'art/pack.py',
      'source/scene.py': 'art/scene.py',
      'source/all.py': 'art/all.py',
      'source/knife.py': 'art/knife.py',
    },
  },
};

export const missing = () =>
  Object.values(ZIPS).filter((z) => Object.values(z.files).some((f) => !existsSync(join(ROOT, f)))).map((z) => z.name);

const COPY = `
import sys, json, os, zipfile
z = zipfile.ZipFile(sys.argv[1])
for inside, out in json.loads(sys.argv[2]).items():
    os.makedirs(os.path.dirname(out), exist_ok=True)
    with open(out, 'wb') as f: f.write(z.read(inside))
`;

export function takeZip(bytes) {
  const zip = ZIPS[createHash('sha256').update(bytes).digest('hex')];
  if (!zip) return null;
  const dir = mkdtempSync(join(tmpdir(), 'zip-'));
  try {
    const file = join(dir, `${randomUUID()}.zip`);
    writeFileSync(file, bytes);
    const plan = Object.fromEntries(Object.entries(zip.files).map(([a, b]) => [a, join(ROOT, b)]));
    execFileSync('python3', ['-I', '-c', COPY, file, JSON.stringify(plan)]);
  } finally {
    rmSync(dir, { recursive: true });
  }
  return zip.name;
}

export const page = () => `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>One Note: send files</title>
<style>:root{color-scheme:dark}body{margin:0;background:#020509;color:#dfe9ea;font:18px/1.6 ui-monospace,monospace}main{max-width:640px;margin:0 auto;padding:48px 20px}label{display:block;border:2px dashed #7fd8c8;border-radius:8px;padding:48px 20px;text-align:center;cursor:pointer;margin:24px 0}input{display:block;margin:16px auto 0;max-width:100%}li b{color:#ffb457}</style>
<main><h1>Send the pictures and music</h1><p>Drop these two zips here, just as you sent them to me:</p><ul id="need">${missing().map((n) => `<li><b>${n}</b></li>`).join('')}</ul>
<label id="box">Drop both zips here, or pick them<input id="pick" type="file" accept=".zip" multiple></label><p id="say" role="status"></p></main>
<script>
const say=t=>document.getElementById('say').textContent=t;
async function send(files){for(const f of files){say('Sending '+f.name+'...');const r=await fetch('/send-files',{method:'POST',body:f});const a=await r.json();if(!r.ok){say(f.name+': '+a.error);return}
document.getElementById('need').replaceChildren(...a.missing.map(n=>{const l=document.createElement('li'),b=document.createElement('b');b.textContent=n;l.append(b);return l}));say(a.missing.length?'Got '+a.got+'. One more to go.':'Got everything. Tell Et in the chat.')}}
const box=document.getElementById('box');box.ondragover=e=>e.preventDefault();box.ondrop=e=>{e.preventDefault();send(e.dataTransfer.files)};document.getElementById('pick').onchange=e=>send(e.target.files);
</script></html>`;
