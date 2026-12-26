// The desk: the only door the Sleeper can knock on. It listens on its own port, apart from the website.
import http from 'node:http';
import { createHash, timingSafeEqual } from 'node:crypto';
import { readFileSync } from 'node:fs';

const hash = (s) => createHash('sha256').update(String(s)).digest();
export const sameSecret = (a, b) => Boolean(a && b) && timingSafeEqual(hash(a), hash(b));

export async function readJson(req, limit = 100_000) {
  let text = '';
  for await (const part of req) {
    text += part;
    if (text.length > limit) throw new Error('too long');
  }
  return text ? JSON.parse(text) : {};
}

export function makeDesk(house, secret) {
  if (!secret) throw new Error('the desk needs a secret');
  const jobs = {
    '/start': (b) => house.start(b.session),
    '/choose': (b) => house.choose(b.session, b.choices),
    '/end': (b) => house.end(b.session, b.results, b.files, b.used),
    '/awake': (b) => house.awake(b.files),
    // The Sleeper's own program, so it can be updated without anyone copying files by hand.
    '/code': () => Object.fromEntries(['night.js', 'fake-brain.js', 'groq-brain.js', 'server.js'].map((f) =>
      [f, readFileSync(new URL(`../sleeper/${f}`, import.meta.url), 'utf8')])),
  };
  return http.createServer(async (req, res) => {
    const answer = (code, body) => {
      res.writeHead(code, { 'content-type': 'application/json' });
      res.end(JSON.stringify(body));
    };
    try {
      if (!sameSecret(req.headers['x-one-note-secret'], secret)) return answer(403, { error: 'no' });
      const job = req.method === 'POST' && Object.hasOwn(jobs, req.url) && jobs[req.url];
      if (!job) return answer(404, { error: 'nothing here' });
      answer(200, job(await readJson(req)));
    } catch (e) {
      answer(409, { error: e.message });
    }
  });
}
