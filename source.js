// Where nights come from. Live: the House's API (API.md), turned into the shape below. Preview: the 22 real test nights in nights.json.
// Recording: one saved answer from /api/home, in record.json (tools/record.js makes it). Nothing can be sent.
//
// Line   { id, line, by, nights: [Night], lived, alive, share }   share: it has its own link, /v/<id>
// Night  { night, wake: [notes it woke with], mine: place of this line in wake, or -1,
//          uses, doubt: places in wake, or -1, why, went: [rooms], oil: room, found,
//          note: [the 4 it cut], kept: place of this line in note, or -1 if it is gone, acted: it acted on this line, cost: the House says it sat in the dark for it (live only),
//          wakeFrom, noteFrom: for each stick, whose line it carries, as [rumour, first wording], or null (live only),
//          added: place of the line a person cut that very night, or -1 (live only), filesBefore, filesAfter (live only),
//          partial: true when only this line's own part of the night is known }
// Places count from 0.
const json = async (u, o) => { const r = await fetch(u, o); if (!r.ok && r.status !== 400 && r.status !== 429) throw new Error(u + ' ' + r.status); return r.json(); };
const soon = ms => ms > 0 ? Date.now() + ms : null;

// Everything the page needs from one answer to /api/home.
function read(h) {
  const born = new Map(), life = new Map(), nights = [...h.nights].reverse(), known = new Map([...h.rumours, ...(h.longest ? [h.longest] : [])].map(r => [r.id, r]));
  for (const r of known.values()) born.set(r.id, r.line);
  for (const n of nights) for (const f of n.rumours) { if (!born.has(f.rumour)) born.set(f.rumour, f.wokeAs); if (!life.has(f.rumour)) life.set(f.rumour, []); }
  const from = id => id ? [id, born.get(id) ?? null] : null;
  const night = (n, id) => { const f = n.rumours.find(r => r.rumour === id), left = n.left.map(s => s.rumour); let kept = n.left.findIndex(s => s.rumour === id && s.text === f?.wording); if (kept < 0) kept = left.indexOf(id);
    return { night: n.number, wake: n.woke.map(s => s.text), mine: n.woke.findIndex(s => s.rumour === id), uses: n.uses - 1, doubt: n.doubt - 1, why: n.why, went: n.went, oil: n.oil, found: n.found, note: n.left.map(s => s.text), kept, acted: Boolean(f?.obeyed), cost: Boolean(f?.cost), wakeFrom: n.woke.map(s => from(s.rumour)), noteFrom: n.left.map(s => from(s.rumour)), added: (n.added ?? 0) - 1, filesBefore: n.filesBefore, filesAfter: n.filesAfter }; };
  for (const n of nights) for (const f of n.rumours) life.get(f.rumour).push(night(n, f.rumour));
  const lines = [...life].map(([id, ns]) => { const r = known.get(id), kept = ns.filter(n => n.kept >= 0).length; return { id: r?.ticket ?? 'r' + id, rumour: id, share: Boolean(r?.ticket), by: r?.by ?? 'stranger', line: born.get(id), nights: ns, lived: Math.max(kept, r?.lived ?? 0), alive: r ? r.alive : ns.at(-1).kept >= 0 }; }).reverse();
  return { tonight: h.sticks.map(s => ({ text: s.text, from: from(s.rumour) })), waiting: h.waiting, open: h.open, awake: h.awake, count: h.count, asleepUntil: soon(h.sleepsFor), test: h.test, lines };
}
// One line's whole life, from its own ticket. Nights older than the last 40 come without the rest of the night.
function whole(t, id, home) {
  const seen = home.lines.find(l => l.rumour === t.rumour.id);
  const nights = t.nights.map(f => seen?.nights.find(n => n.night === f.number) ?? { partial: true, night: f.number, wake: [f.wokeAs], mine: 0, uses: -1, doubt: f.doubted ? 0 : -1, went: [], note: f.wording ? [f.wording] : [], kept: f.fate === 'gone' ? -1 : 0, acted: f.obeyed, cost: f.cost });
  return { id, rumour: t.rumour.id, share: true, by: t.by, line: t.line, nights, lived: t.rumour.lived, alive: t.rumour.alive };
}

export async function source(root) {
  const tested = await json(root + 'nights.json');
  if (document.querySelector('meta[name="one-note"][content="recording"]')) {
    const h = await json(root + 'record.json'), home = read({ ...h, awake: false, sleepsFor: 0 }), when = h.nights.map(n => n.at);
    return { preview: false, record: { from: Math.min(...when), to: Math.max(...when) }, tested, home, async refresh() { return home; }, async one(id) { return home.lines.find(l => l.id === id) ?? null; } };
  }
  const home = /claude/.test(location.host) ? null : await json('/api/home').then(read).catch(() => null);
  if (!home) return { preview: true, tested, home: { tonight: tested[0].nights[0].wake.filter((_, i) => i !== tested[0].nights[0].mine).map(text => ({ text, from: null })), waiting: 0, open: true, lines: tested }, async one(id) { return tested.find(l => l.id === id) ?? null; } };
  return {
    preview: false, tested, home,
    async refresh() { this.home = read(await json('/api/home')); return this.home; },
    async one(id) { const t = await json('/api/line/' + encodeURIComponent(id)); if (t.state !== 'told') return null; await this.refresh(); return whole(t, id, this.home); },
    send: (line, key) => json('/api/line', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ line, key }) }),
    // asks until its first night is over; tell() hears every change on the way
    async follow(id, tell, going) {
      for (let gap = 1500; going(); gap = Math.min(15000, gap * 1.12)) {
        try { const t = await json('/api/line/' + encodeURIComponent(id)); if (t.state === 'told') { await this.refresh(); return whole(t, id, this.home); } if (t.state === 'broken') return 'broken'; tell({ state: t.state === 'tonight' ? 'awake' : 'waiting', ahead: t.ahead ?? 0, busy: t.awake, asleepUntil: soon(t.sleepsFor) }); }
        catch (e) { if (/ 404$/.test(e.message)) return 'missing'; tell({ state: 'offline' }); }
        await new Promise(r => setTimeout(r, gap));
      } return null;
    },
  };
}
