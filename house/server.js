// The website. The only part of One Note that visitors ever touch.
import http from 'node:http';
import * as files from './files.js';

const PORT = Number(process.env.PORT ?? 8080);

async function bytes(req, limit) {
  const parts = [];
  let size = 0;
  for await (const p of req) {
    size += p.length;
    if (size > limit) throw Object.assign(new Error('That file is too big.'), { code: 413 });
    parts.push(p);
  }
  return Buffer.concat(parts);
}

http.createServer(async (req, res) => {
  const json = (code, body) => res.writeHead(code, { 'content-type': 'application/json' }).end(JSON.stringify(body));
  const html = (code, body) => res.writeHead(code, { 'content-type': 'text/html; charset=utf-8', 'x-content-type-options': 'nosniff' }).end(body);
  try {
    const { pathname } = new URL(req.url, 'http://house');
    const waiting = files.missing();
    if (waiting.length && pathname === '/send-files' && req.method === 'POST') {
      const got = files.takeZip(await bytes(req, 4_000_000));
      return got ? json(200, { got, missing: files.missing() }) : json(400, { error: 'This is not one of the two zips I need.' });
    }
    if (waiting.length && req.method === 'GET') return html(200, files.page());
    return html(200, '<!doctype html><title>One Note</title><p>The files are in. The page is being built.</p>');
  } catch (e) {
    console.error(e.message);
    json(e.code === 413 ? 413 : 500, { error: e.code === 413 ? e.message : 'Something broke here.' });
  }
}).listen(PORT, () => console.log(`website open on ${PORT}`));
