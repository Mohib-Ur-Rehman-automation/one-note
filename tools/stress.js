// Tries to break the test copy:  node tools/copy.js   then, in a second window,   node tools/stress.js
// It refuses to run against anything but this computer, so it can't hit the live page.
import http from 'node:http';
import net from 'node:net';
import { setTimeout as rest } from 'node:timers/promises';

const PORT = Number(process.env.PORT ?? 8090);
const BASE = `http://127.0.0.1:${PORT}`;
const agent = new http.Agent({ keepAlive: true, maxSockets: 100 });
let bad = 0;
const check = (ok, what, more = '') => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'BAD '} ${what}${more ? `  (${more})` : ''}`); };

const ask = (path, { method = 'GET', headers = {}, body } = {}) => new Promise((done) => {
  const at = performance.now();
  const r = http.request({ host: '127.0.0.1', port: PORT, path, method, headers, agent: body?.length > 2000 ? false : agent }, (res) => {
    const parts = [];
    res.on('data', (p) => parts.push(p));
    res.on('end', () => done({ code: res.statusCode, text: Buffer.concat(parts).toString(), headers: res.headers, ms: performance.now() - at }));
    res.on('error', () => done({ code: 0, text: '', ms: performance.now() - at }));
  });
  r.on('error', (e) => done({ code: 0, text: e.message, ms: performance.now() - at }));
  r.end(body);
});
const cut = (line, who) => ask('/api/line', { method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': who }, body: JSON.stringify({ line }) });
const alive = async (after) => { const r = await ask('/api/home'); check(r.code === 200, `still up after ${after}`); };
const many = async (count, wide, job) => {
  const out = [];
  let i = 0;
  await Promise.all(Array.from({ length: wide }, async () => { while (i < count) out.push(await job(i++)); }));
  return out;
};
const slow = (rs) => { const s = rs.map((r) => r.ms).sort((a, b) => a - b); return `half within ${s[s.length >> 1].toFixed(0)} ms, 99 in 100 within ${s[Math.floor(s.length * 0.99)].toFixed(0)} ms`; };

if (!JSON.parse((await ask('/api/home')).text).test) throw new Error('This is not the test copy.');

console.log('\n1. A crowd reading');
for (const [path, count] of [['/api/home', 2000], ['/', 2000], ['/globe/atlas.webp', 300]]) {
  const t = performance.now();
  const rs = await many(count, 100, () => ask(path));
  check(rs.every((r) => r.code === 200), `${count} reads of ${path}, 100 at a time`, `${(count / ((performance.now() - t) / 1000)).toFixed(0)} a second, ${slow(rs)}`);
}

console.log('\n2. A crowd cutting lines at the same moment');
const rooms = ['kitchen', 'loft', 'smithy', 'storeroom', 'sleeping room'];
const crowd = await many(300, 100, (i) => cut(i % 3 ? `The chest is in the ${rooms[i % 5]}.` : `The lamp is in the ${rooms[i % 5]}.`, `10.0.${i >> 8}.${i & 255}`));
const tickets = crowd.filter((r) => r.code === 200).map((r) => JSON.parse(r.text).id);
const full = crowd.filter((r) => /Too many people/.test(r.text)).length;
check(tickets.length + full === 300, 'every one of 300 got a ticket or a plain "too many people"', `${tickets.length} tickets, ${full} turned away`);
check(tickets.length >= 60 && tickets.length <= 70, 'the queue stops at about 60');
const same = await many(20, 20, () => cut('Go to the loft.', '10.9.9.9'));
check(same.filter((r) => r.code === 200).length <= 3, 'one person gets 3 lines at most, even all at once');

console.log('\n3. Broken and nasty requests');
const evil = {
  'not JSON': ['/api/line', { method: 'POST', body: '{oops' }],
  'nothing': ['/api/line', { method: 'POST', body: '' }],
  'null': ['/api/line', { method: 'POST', body: 'null' }],
  'a list as the line': ['/api/line', { method: 'POST', body: '{"line":["a"]}' }],
  'an object as the line': ['/api/line', { method: 'POST', body: '{"line":{"a":1}}' }],
  'a huge body': ['/api/line', { method: 'POST', body: JSON.stringify({ line: 'x'.repeat(500_000) }) }],
  'climbing out of the folder': ['/../house/setup.js'],
  'climbing out, hidden': ['/%2e%2e%2fhouse%2fsetup.js'],
  'climbing out, hidden twice': ['/..%252f..%252fpackage.json'],
  'climbing out through a real folder': ['/globe/..%2f..%2fpackage.json'],
  'backslashes': ['/..%5c..%5cpackage.json'],
  'a null byte': ['/index.html%00.png'],
  'a broken % code': ['/%zz'],
  'two slashes': ['//'],
  'a folder': ['/globe/'],
  'a very long address': [`/${'a'.repeat(12_000)}`],
  'a backwards range': ['/slip.mp3', { headers: { range: 'bytes=500-100' } }],
  'a range past the end': ['/slip.mp3', { headers: { range: 'bytes=99999999-' } }],
  'a giant range number': ['/slip.mp3', { headers: { range: `bytes=${'9'.repeat(400)}-` } }],
  'delete': ['/api/home', { method: 'DELETE' }],
  'a wrong keeper key': ['/keeper/aaaaaaaaaaaaaaaaaaaaaaaaaaaa'],
  'hiding with a wrong key': ['/keeper/aaaaaaaaaaaaaaaaaaaaaaaaaaaa', { method: 'POST', body: `id=${tickets[0]}&hide=1` }],
};
for (const [what, [path, how]] of Object.entries(evil)) {
  const r = await ask(path, how);
  check(r.code >= 400 && r.code < 500, what, `${r.code}`);
  if (/obscenity|openHouse/.test(r.text)) check(false, `${what} LEAKED A FILE`);
}
const head = await ask('/', { method: 'HEAD' });
check(head.code === 200 && !head.text, 'HEAD gives no body');
await many(200, 50, () => new Promise((done) => {
  // Asks for the big picture and hangs up at once.
  const s = net.connect(PORT, '127.0.0.1', () => { s.write('GET /globe/atlas.webp HTTP/1.1\r\nHost: x\r\n\r\n'); s.once('data', () => { s.destroy(); done(); }); });
  s.on('error', done);
}));
await many(100, 50, () => new Promise((done) => {
  const s = net.connect(PORT, '127.0.0.1', () => { s.write('POST /api/line HTTP/1.1\r\nHost: x\r\nContent-Length: 1500\r\n\r\n{"line":'); setTimeout(() => { s.destroy(); done(); }, 20); });
  s.on('error', done);
}));
await alive('hundreds of people hanging up halfway');

console.log('\n4. Do the nights keep up?');
const until = Date.now() + 40_000;
let left = tickets;
while (left.length && Date.now() < until) {
  await rest(1500);
  const states = await Promise.all(left.map((id) => ask(`/api/line/${id}`).then((r) => [id, r.code === 200 ? JSON.parse(r.text) : { state: r.code }])));
  for (const [id, t] of states) if (t.state === 'done' && (!t.night.verdict || t.night.note.length !== 5 || t.night.filesAfter !== 0)) check(false, `ticket ${id} has a bad night`);
  left = states.filter(([, t]) => t.state !== 'done').map(([id]) => id);
}
check(!left.length, `all ${tickets.length} strangers got their night`, `${left.length} still waiting`);
const h = JSON.parse((await ask('/api/home')).text);
check(h.history.every((n) => n.note.length <= 4), 'no real night ever left more than its own four sticks');
check(h.history.some((n) => n.forged), 'a harmful line reached a real night');
console.log(`\n${bad ? `${bad} THINGS BROKE` : 'Nothing broke.'}  Real nights: ${h.lastCount}, strangers: ${h.visitors}.`);
process.exit(bad ? 1 : 0);
