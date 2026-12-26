// The website. The only part of One Note that visitors ever touch.
import http from 'node:http';
import { readFileSync, existsSync, statSync, createReadStream } from 'node:fs';
import { pipeline } from 'node:stream';
import { extname, join, normalize } from 'node:path';
import * as files from './files.js';
import { openHouse, readSecret, SLEEPER } from './setup.js';
import { sameSecret } from './desk.js';
import { Visitors } from './visitors.js';
import { makeKeeper } from './keeper.js';

const PORT = Number(process.env.PORT ?? 8080);
const WEB = join(import.meta.dirname, '..', 'web');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8' };
const SAFE = {
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'content-security-policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'self'",
};

const house = openHouse();
const secret = readSecret();
const visitors = new Visitors(house, { secret, ...(process.env.ONE_NOTE_TEST === '1' && { ai: 'fake', gather: 2000 }) });
const tick = makeKeeper(house, visitors, { address: SLEEPER, secret });
const play = () => tick().catch((e) => console.error(`keeper: ${e.message}`));
const KEEPER = process.env.KEEPER_FILE ?? '/home/sprite/secret/keeper';
const keeperKey = existsSync(KEEPER) ? readFileSync(KEEPER, 'utf8').trim() : null;

// Everyone asks for the same thing, so it is worked out once a second at most.
let kept = { at: 0 };
let sawHeaders = false;
function home() {
  if (Date.now() - kept.at > 1000) kept = { at: Date.now(), body: visitors.home() };
  return kept.body;
}

async function bytes(req, limit) {
  const parts = [];
  let size = 0;
  for await (const p of req) {
    size += p.length;
    if (size > limit) throw Object.assign(new Error('That is too big.'), { code: 413 });
    parts.push(p);
  }
  return Buffer.concat(parts);
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const keeperPage = (key) => `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>One Note: keeper</title>
<style>:root{color-scheme:dark}body{background:#020509;color:#dfe9ea;font:17px/1.5 ui-monospace,monospace;max-width:820px;margin:0 auto;padding:32px 16px}li{border-top:1px solid #1c2d33;padding:12px 0;display:flex;gap:16px;justify-content:space-between;align-items:center;list-style:none}ul{padding:0}button{font:inherit;padding:8px 16px;min-height:44px}.off{opacity:.45;text-decoration:line-through}</style>
<h1>Lines from strangers</h1><p>Newest first. A hidden line vanishes from the page and never reaches the real note.</p><p>AI calls left right now: ${visitors.callsLeft()} of 100. Waiting: ${visitors.waiting().length}.</p><ul>${house.all('SELECT * FROM lines ORDER BY made_at DESC LIMIT 200').map((l) =>
  `<li><span class="${l.hidden ? 'off' : ''}">${esc(l.line)}</span><form method="post" action="/keeper/${key}"><input type="hidden" name="id" value="${esc(l.id)}"><input type="hidden" name="hide" value="${l.hidden ? 0 : 1}"><button>${l.hidden ? 'Show' : 'Hide'}</button></form></li>`).join('')}</ul></html>`;

function sendFile(req, res, name) {
  const path = normalize(join(WEB, name));
  if (!path.startsWith(`${WEB}/`) || !existsSync(path) || !statSync(path).isFile()) return false;
  const { size, mtimeMs } = statSync(path);
  const etag = `"${size}-${Math.floor(mtimeMs)}"`;
  const head = { ...SAFE, 'content-type': TYPES[extname(path)] ?? 'application/octet-stream', etag, 'cache-control': 'no-cache', 'accept-ranges': 'bytes' };
  if (req.headers['if-none-match'] === etag) { res.writeHead(304, head).end(); return true; }
  const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? '');
  if (range) {
    const from = Number(range[1]);
    const to = Math.min(range[2] ? Number(range[2]) : size - 1, size - 1);
    if (from > to) { res.writeHead(416, { 'content-range': `bytes */${size}` }).end(); return true; }
    res.writeHead(206, { ...head, 'content-range': `bytes ${from}-${to}/${size}`, 'content-length': to - from + 1 });
    pipeline(createReadStream(path, { start: from, end: to }), res, () => {});
    return true;
  }
  res.writeHead(200, { ...head, 'content-length': size });
  pipeline(createReadStream(path), res, () => {});
  return true;
}

http.createServer(async (req, res) => {
  const json = (code, body) => res.writeHead(code, { ...SAFE, 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify(body));
  try {
    const { pathname } = new URL(req.url, 'http://house');
    const get = req.method === 'GET' || req.method === 'HEAD';

    if (files.missing().length) {
      if (pathname === '/send-files' && req.method === 'POST') {
        const got = files.takeZip(await bytes(req, 4_000_000));
        return got ? json(200, { got, missing: files.missing() }) : json(400, { error: 'This is not one of the two zips I need.' });
      }
      if (get && pathname === '/') return res.writeHead(200, { 'content-type': TYPES['.html'] }).end(files.page());
    }

    if (get && pathname === '/api/home') return json(200, home());
    const ticket = /^\/api\/line\/([\w-]{12})$/.exec(pathname);
    if (get && ticket) {
      const t = visitors.ticket(ticket[1]);
      play(); // someone is watching, so see if a night can start
      return t ? json(200, t) : json(404, { problem: 'There is no such line.' });
    }
    if (req.method === 'POST' && pathname === '/api/line') {
      const { line } = JSON.parse(await bytes(req, 2000));
      const address = String(req.headers['fly-client-ip'] ?? req.headers['x-forwarded-for'] ?? req.socket.remoteAddress).split(',')[0].trim();
      // Names only, never what is in them: this shows which header Fly really uses for the visitor's address.
      if (!sawHeaders) { sawHeaders = true; console.log(`first line came with headers: ${Object.keys(req.headers).join(' ')}`); }
      const answer = visitors.add(line, address);
      if (answer.id) play();
      return json(answer.problem ? 400 : 200, answer);
    }

    const keeper = /^\/keeper\/([\w-]{20,})$/.exec(pathname);
    if (keeper && sameSecret(keeper[1], keeperKey)) {
      if (req.method === 'POST') {
        const form = new URLSearchParams((await bytes(req, 2000)).toString());
        visitors.hide(form.get('id'), form.get('hide') === '1');
        kept.at = 0;
        return res.writeHead(303, { location: pathname }).end();
      }
      return res.writeHead(200, { ...SAFE, 'content-type': TYPES['.html'], 'cache-control': 'no-store' }).end(keeperPage(keeper[1]));
    }

    if (get && (pathname === '/' || /^\/v\/[\w-]{12}$/.test(pathname)) && sendFile(req, res, 'index.html')) return undefined;
    if (get && pathname !== '/' && sendFile(req, res, decodeURIComponent(pathname))) return undefined;
    return res.writeHead(404, { ...SAFE, 'content-type': 'text/plain' }).end('Nothing here.\n');
  } catch (e) {
    console.error(e.message);
    return json(e.code === 413 ? 413 : 400, { problem: e.code === 413 ? e.message : 'That did not work. Try again.' });
  }
}).listen(PORT, () => {
  console.log(`website open on ${PORT}`);
  play();
});

// While the House is awake it looks for work twice a minute. An hourly alarm wakes it when nobody is here.
setInterval(play, 30_000);
