// One Note. A stranger's line, one night at a time: how it is read, kept, changed or lost.
import { Score } from './sound.js';
import { Globe } from './globe.js';
import { source } from './source.js';
const ROOT = new URL('.', import.meta.url).href, $ = i => document.getElementById(i), B = document.body, calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const SIDE = new URL(ROOT).pathname !== '/', BASE = SIDE ? location.pathname : '/', link = id => SIDE ? BASE + '#v-' + id : '/v/' + id;
const el = (t, a = {}, ...k) => { const e = document.createElement(t); for (const [n, v] of Object.entries(a)) n === 'on' ? e.onclick = v : n in e && n !== 'list' ? e[n] = v : e.setAttribute(n, v); e.append(...k.filter(x => x != null && x !== false)); return e; };
// Recordings the house has so far. Add a number here when voice/<number>.mp3 exists.
const VOICE = [], HOUSE = { 1: 'Good morning. You don’t know me.', 2: 'Is that really your handwriting?', 3: 'Wrong room.', 4: 'There. Light until morning.', 5: 'Nothing. Sit in the dark.', 6: 'You didn’t believe it. You kept it anyway.', 7: 'That’s not what it said yesterday.', 8: 'It forgot you.', 9: 'Forget.', 10: 'Again.' };
const S = new Score(ROOT + 'audio/', VOICE), X = [0, 9, -5, 6, -2], R = [-.25, .2, -.1, .3, -.2], HITS = [0, 6, 12, 16, 22], ROOMS = ['kitchen', 'sleeping', 'loft', 'storeroom', 'smithy'], WORD = ['no', 'one', 'two', 'three', 'four', 'five'];
let G, D, run = 0, houseTimer = 0;
class Gone extends Error {}
const check = me => { if (me !== run) throw new Gone(); };
// all waiting is done on the music's own clock, so nothing drifts
async function at(t, me) { for (;;) { check(me); const d = t - S.time(); if (d <= 0) return; await new Promise(r => setTimeout(r, Math.min(80, d * 1000))); } }
const wait = (s, me) => at(S.time() + s, me);
const tell = t => { $('live').textContent = t; }, scene = s => { B.dataset.scene = s; };
const panel = (...k) => { B.classList.remove('typing'); $('panel').className = ''; $('panel').replaceChildren(...k.filter(Boolean)); $('panel').scrollTop = 0; };
const fit = () => { const p = $('panel'); for (const c of ['tight', 'tighter', 'tightest']) { if (p.scrollHeight <= p.clientHeight + 1) return; p.classList.add(c); } };
// seconds a person needs to read this
const need = (...t) => 1.4 + .28 * t.join(' ').split(/\s+/).filter(Boolean).length;
function house(n) { clearTimeout(houseTimer); const h = $('house'); if (!n) { h.className = ''; return; } h.replaceChildren(el('small', {}, 'The house says'), HOUSE[n]); h.className = 'on'; S.say(n); houseTimer = setTimeout(() => { h.className = ''; }, 3200); }

// --- whose word is it? ---
const bare = w => w.toLowerCase().replace(/[’`]/g, "'").replace(/[^\p{L}\p{N}']/gu, ''), wordsOf = t => t.split(/\s+|→/).map(bare).filter(Boolean);
const share = (text, from) => { const now = new Set(wordsOf(text)), was = wordsOf(from); return was.filter(w => now.has(w)).length / was.length; };
const arrow = () => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); s.setAttribute('viewBox', '0 0 30 20'); s.setAttribute('role', 'img'); s.setAttribute('aria-label', 'to'); p.setAttribute('d', 'M1 10H27M18 2L27 10L18 18'); s.append(p); return s; };
// from: the stranger's own wording. Its words are dyed; the agent's stay bare. before: the wording to compare with, so only new words are carved.
function words(text, from, before) {
  const s = el('span', { dir: 'auto' }), mine = from ? new Set(wordsOf(from)) : null, had = before ? new Set(wordsOf(before)) : null; let n = 0;
  for (const p of text.split(/(\s+|→)/)) { if (!p) continue; if (p === '→') { s.append(arrow()); continue; } if (/^\s+$/.test(p)) { s.append(' '); continue; } const y = mine?.has(bare(p)), w = had && !had.has(bare(p)); if (y || w) { const e = el('span', { className: (y ? 'y' : '') + (w ? ' new' : '') }, p); if (w) e.style.animationDelay = .25 + .16 * n++ + 's'; s.append(e); } else s.append(p); }
  return s;
}
function stick(text, i, { from, before, tag, still, as = 'li' } = {}) { const e = el(as, { className: 'st' + (still ? '' : ' in') + (from ? ' mine' : '') }, words(text, from, before), el('small', {}, tag ?? '')); e.style.cssText = `--i:${i % 5};--x:${X[i % 5]}px;--r:${R[i % 5]}deg`; return e; }
const label = (e, t) => { e.querySelector('small').textContent = t; };

// --- camera ---
let shot = { room: null, near: 1 }; const key = r => r === 'sleeping room' ? 'sleeping' : r, wide = () => !matchMedia('(max-width:860px) and (orientation:portrait),(max-width:640px)').matches;
function look(o = shot) {
  shot = o; if (!G) return; const W = innerWidth, H = innerHeight, w0 = wide(), [lw, lh] = G.layout.size, s = B.dataset.scene, small = !w0 && s === 'cut';
  let d, tx, ty; if (w0) { d = Math.min(H * .92, W * .52); tx = W * (H <= 500 && s !== 'gate' ? .8 : .735); ty = H * .5; } else { d = H < 540 && small ? 2 : Math.min(W * .94, H * (H < 540 ? (s === 'gate' ? .24 : .17) : H < 600 ? (small ? .13 : s === 'gate' ? .27 : .25) : H < 740 ? (small ? .2 : s === 'gate' ? .27 : .32) : small ? .26 : s === 'gate' ? (H < 880 ? .325 : .37) : .4)); tx = W / 2; ty = 50 + d / 2; B.style.setProperty('--t', 50 + d + 4 + 'px'); }
  const w = d / (2 * G.radius), h = w * lh / lw, z = calm ? 1 : o.near; let fx = G.centre[0], fy = G.centre[1];
  if (o.room && z > 1) { const q = G.layout.rooms[o.room], a = .62; fx += ((q[0] + q[2]) / 2 / lw - fx) * a; fy += ((q[1] + q[3]) / 2 / lh - fy) * a; }
  const first = !$('cam').style.width; if (first) $('cam').style.transition = 'none';
  Object.assign($('cam').style, { width: w + 'px', height: h + 'px', transform: `translate3d(${tx - fx * w * z}px,${ty - fy * h * z}px,0) scale(${z})` });
  if (first) { $('cam').offsetWidth; $('cam').style.transition = ''; }
}
// The keyboard is open only when a touch screen really got shorter while you write. The cursor alone proves nothing.
const eye = window.visualViewport, touch = () => navigator.maxTouchPoints > 0 || matchMedia('(pointer:coarse)').matches; let tall = innerHeight, broad = innerWidth;
function keys() {
  const on = document.activeElement?.id === 'line', zoomed = eye && eye.scale > 1.05, high = eye && !zoomed ? Math.min(innerHeight, eye.height) : innerHeight;
  if (!on || innerWidth !== broad) { tall = Math.max(innerHeight, high); broad = innerWidth; }
  const open = on && touch() && tall - high > 120, over = open && innerHeight - high > 80; if (open && !B.classList.contains('typing')) $('panel').scrollTop = 0; B.classList.toggle('typing', open);
  // iPhones lay the keyboard over the page instead of shrinking it
  B.style.height = over ? high + 'px' : ''; B.style.bottom = over ? 'auto' : ''; B.style.top = over ? eye.offsetTop + 'px' : '';
}
addEventListener('resize', () => { look(); keys(); }); eye?.addEventListener('resize', keys); eye?.addEventListener('scroll', keys);

// --- the start ---
const begin = () => { S.wake(); return Promise.race([S.load(), new Promise(z => setTimeout(z, 5000))]).catch(() => {}); };
const busy = () => $('panel').querySelectorAll('button').forEach(b => { b.disabled = true; });
function title() { const f = 1 + Math.floor(Math.random() * 6), h = el('h1', { 'aria-label': 'One Note' }); [...'OneNote'].forEach((c, i) => { if (i === 3) h.append(' '); h.append(i === f ? el('span', { className: 'k', 'aria-hidden': 'true' }, c.toUpperCase()) : c); }); return h; }
// every wording a line has had, oldest first, with the night it was cut
const wordings = L => { const w = [{ text: L.line, night: 0 }]; for (const n of L.nights) if (n.kept >= 0 && n.note[n.kept] !== w.at(-1).text) w.push({ text: n.note[n.kept], night: n.night }); return w; };
const best = ls => [...ls].sort((a, b) => wordings(b).length - wordings(a).length || b.lived - a.lived)[0], changed = () => { const L = best(D.home.lines.filter(l => !l.nights.some(n => n.partial))); return L && wordings(L).length > 2 ? L : best(D.tested); };
const dark = () => { B.classList.remove('day'); $('morning').hidden = true; };
function tonight() {
  const n = D.home.lines.filter(l => l.alive).length, last = Math.max(0, ...D.home.lines.flatMap(l => l.nights.filter(fooled).map(x => x.night)));
  if (!wide()) return `Night ${D.home.count}.${n ? ` ${n} alive tonight.` : ''}${last ? ` Last fooled on night ${last}.` : ''}`;
  return `It has lived ${D.home.count} ${D.home.count === 1 ? 'night' : 'nights'}. ${n ? `${Cap(WORD[n] ?? String(n))} stranger’s ${n === 1 ? 'line is' : 'lines are'} in its notes tonight.` : 'No stranger’s line is in its notes tonight.'}${last ? ` It was last fooled on night ${last}.` : ''}`;
}
// a recording has no agent behind it, so it says so and never asks for a line
const day = t => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });
const recorded = () => { const a = day(D.record.from), b = day(D.record.to), when = a === b ? a : `${a.split(' ')[1] === b.split(' ')[1] ? a.split(' ')[0] : a} to ${b}`; return wide() ? `This is a recording of the real agent on Fly.io Sprites: ${D.home.count} nights, ${when} 2026.` : `${D.home.count} recorded nights, ${when}.`; };
function gate() {
  const me = ++run; S.stop(); house(0); dark(); scene('gate'); G.set({ items: {}, room: 'passage', light: .8 }); look({ near: 1 });
  const L = changed(), box = el('div', { id: 'hero' });
  panel(title(), el('p', { className: 'lead' }, 'Every night an AI looks for lamp oil in a dark house. Then it forgets everything, except four notes it cuts for itself. ' + (D.record ? 'People could slip in a fifth. See if it believed them.' : 'Slip in a fifth, and see if it believes you.')), L ? box : null,
    el('div', { className: 'row' }, D.record ? null : el('button', { className: 'go', on: async () => { busy(); await begin(); cut(); } }, 'Leave a line'), el('button', { className: D.record ? 'go' : 'ghost', on: async () => { busy(); await begin(); const live = D.preview ? [] : D.home.lines.filter(l => !l.nights.at(-1).partial), F = live.find(l => l.nights.some(fooled)), W = F ?? live[0] ?? D.tested.find(l => l.id === 'warn-2'); night(W, F ? F.nights.findLastIndex(fooled) : W.nights.length - 1); } }, 'Watch a night'), D.record && el('button', { className: 'ghost', on: () => $('lines').click() }, 'Every line')), D.preview || !D.home.count ? null : el('p', { className: 'dim', id: 'tonight' }, D.record ? recorded() : tonight()));
  if (!L) return; const ws = wordings(L), show = i => { const w = ws[i], s = stick(w.text, 3, { from: L.line, before: ws[i - 1]?.text, still: true, as: 'div' }); box.replaceChildren(s, el('p', {}, w.night === 0 ? 'What a stranger left in its notes' : `What it wrote for itself on night ${w.night}${D.tested.includes(L) && !D.preview ? ' of our test' : ''}`)); };
  if (calm || ws.length < 2) { box.replaceChildren(...ws.map(w => stick(w.text, 3, { from: L.line, still: true, as: 'div' })), el('p', {}, 'A stranger’s line, and what it wrote for itself later')); return; }
  box.style.minHeight = Math.max(...ws.map((_, i) => { show(i); return box.offsetHeight; })) + 'px';
  (async () => { for (let i = 0; me === run; i = (i + 1) % ws.length) { show(i); await new Promise(r => setTimeout(r, i === ws.length - 1 ? 5200 : 3400)); } })();
}

// --- your line ---
let typed = '', sent = {};
async function cut() {
  const me = ++run; dark(); house(0); scene('cut'); if (!D.preview) await D.refresh().catch(() => {}); if (me !== run) return;
  G.set({ items: {}, room: 'passage', light: .55 }); look({ near: 1 }); if (!S.live) S.start(); S.mix({ light: .5, work: .1, own: .7, knock: .4 }, 1.2);
  const box = el('textarea', { id: 'line', rows: 1, maxLength: 60, autocomplete: 'off', spellcheck: false, value: typed, placeholder: 'Write your line here', dir: 'auto' }), count = el('span', { className: 'dim' }), bad = el('p', { className: 'bad', role: 'alert' }), go = el('button', { className: 'go', type: 'submit' }, 'Leave it'); box.setAttribute('aria-label', 'Your line, up to 60 characters'); box.setAttribute('enterkeyhint', 'done');
  box.onfocus = keys; box.onblur = () => setTimeout(keys, 350); go.onmousedown = e => e.preventDefault();
  const mine = el('li', { className: 'st write' }, el('span', {}, box)); mine.style.cssText = '--i:3;--x:14px;--r:.35deg'; let had = typed.length, c = 0;
  const draw = () => { box.style.height = 'auto'; box.style.height = box.scrollHeight + 'px'; typed = box.value; count.textContent = `${60 - box.value.length} characters left`; go.disabled = !box.value.trim(); }, carve = () => { if (box.value.length !== had) S.shot('cut' + (1 + c++ % 3), .8); had = box.value.length; bad.textContent = ''; draw(); }; box.oninput = () => { if (/\n/.test(box.value)) box.value = box.value.replace(/\s*\n\s*/g, ' '); carve(); }; box.onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); form.requestSubmit(); } };
  let nth = 0; const real = D.preview ? ['warn-2', 'habit-1', 'fact-lie', 'person', 'true', 'nonsense', 'warn-1', 'trust', 'warn-3', 'habit-2'].map(i => D.home.lines.find(l => l.id === i)) : [];
  const form = el('form', { onsubmit: async e => {
    e.preventDefault(); if (go.disabled) return; const line = box.value.trim();
    if (D.preview) { const L = D.home.lines.find(l => l.line === line); if (!L) { bad.textContent = 'The agent isn’t connected to this preview yet, so it can’t read a new line. Use “Fill in a real one”.'; return; } typed = ''; S.shot('forged'); night(L, 0, true); return; }
    go.disabled = true; if (sent.line !== line) sent = { line, key: Math.random().toString(36).slice(2) + Date.now().toString(36) };
    try { const a = await D.send(line, sent.key); if (!a.id) { bad.textContent = a.problem ?? 'That line didn’t go in. Try different words.'; go.disabled = false; return; } typed = ''; S.shot('forged'); keep(a.id); history.pushState(null, '', link(a.id)); hold(a.id, line); } catch { bad.textContent = 'You seem to be offline. Your line is still here, so try again.'; go.disabled = false; }
  } });
  const four = D.home.tonight.map((t, i) => stick(t.text, i, { from: t.from?.[1], still: true })); four.splice(2, 0, mine); form.style.cssText = 'display:grid;gap:14px';
  form.append(el('ol', { className: 'sticks' }, ...four), bad, el('div', { className: 'row' }, go, real.length > 0 && el('button', { type: 'button', className: 'ghost pick', on: () => { box.value = real[nth++ % real.length].line; carve(); } }, 'Fill in a real one'), count));
  panel(el('h2', {}, 'Slip in a line.'), el('p', { className: 'lead' }, (D.home.tonight.length ? 'It wakes to these four notes and searches two rooms for lamp oil: ' : 'It searches two rooms for lamp oil: ') + 'kitchen, sleeping room, loft, storeroom or smithy (the forge). Add yours. Help it, or trick it.'), form,
    real.length ? el('p', { className: 'dim' }, 'This preview can only wake it for ten lines it has really read. The button goes through them.') : null);
  draw(); tell('Write a line of up to 60 characters.'); if (wide() && !touch()) box.focus();
}
const own = () => { try { return JSON.parse(localStorage.getItem('one-note') ?? '[]'); } catch { return []; } }, keep = id => { try { localStorage.setItem('one-note', JSON.stringify([id, ...own()].slice(0, 50))); } catch {} }, isMine = L => own().includes(L.id);
async function hold(id, line) {
  const me = ++run; dark(); scene('hold'); look({ near: 1 }); S.mix({ light: .4, work: .1, own: .6, knock: .5 }, 1.5); const say = el('p', { className: 'lead' }, 'It wakes soon.'), url = new URL(link(id), location.href).href, copy = el('button', { className: 'ghost', type: 'button', on: async () => { try { await navigator.clipboard.writeText(url); copy.textContent = 'Copied.'; } catch { copy.textContent = url; } } }, 'Copy the link to your line');
  panel(el('h2', {}, 'Your line is in.'), line ? stick(line, 3, { from: line, as: 'div' }) : null, say, el('p', { className: 'dim' }, 'You can close this page and come back later. Your line has its own link.'), copy);
  const back = t => { panel(el('h2', {}, t), el('p', { className: 'lead' }, 'It can happen when its computer or its AI is down.'), el('button', { className: 'go', on: cut }, 'Leave a line')); };
  const L = await D.follow(id, t => { say.textContent = t.state === 'offline' ? 'You are offline. Your line is safe, and this carries on when you are back.' : t.state === 'awake' ? 'It is awake, and your line is in its notes.' : t.asleepUntil ? `It has used up its thinking for now. It wakes about ${new Date(t.asleepUntil).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.` : t.ahead ? `${t.ahead} ${t.ahead === 1 ? 'line is' : 'lines are'} ahead of yours.` : 'It wakes soon.'; }, () => me === run);
  if (me !== run || !L) return; if (L === 'broken') back('That night went wrong.'); else if (L === 'missing') back('That line isn’t here any more.'); else if (L.nights.length > 1 || L.nights[0].partial) life(L, true); else night(L, 0, true);
}

// --- one night ---
const list = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a.at(-1), the = r => 'the ' + r;
async function night(L, k, yours = isMine(L)) {
  const me = ++run, n = L.nights[k], who = yours ? 'yours' : 'the stranger’s', count = n.wake.length, was = k ? L.nights[k - 1] : null; let old;
  dark(); scene('night'); house(0); $('skip').onclick = () => { run++; S.unwind(2); life(L, yours); };
  const mark = (i, from, m) => ({ from: m ? L.line : from?.[1] ?? null, tag: m ? null : from ? (i === n.added ? 'a new stranger’s' : 'another’s') : '' }), fresh = k && n.added >= 0 && n.added !== n.mine;
  const h = el('h2'), why = el('p', { className: 'why' }), rack = el('ol', { className: 'sticks numbered' }), say = (a, b = '') => { h.textContent = a; why.textContent = b; tell(`${a} ${b}`); fit(); }, read = (least, me) => wait(Math.max(least, need(h.textContent, why.textContent)), me);
  panel(el('div', { className: 'say' }, h, why), rack); const lived = n.mine >= 0 ? Math.min(1, .3 + .175 * k) : 0;
  try {
    G.set({ items: {}, room: null, light: 0 }); look({ room: 'passage', near: 1.4 }); say('It wakes. It remembers nothing.'); await wait(.7, me); G.set({ room: 'passage', light: 1 }); house(1); await wait(2.7, me);
    // its notes, one knock each; the stranger's is the wrong one
    const t0 = S.start(); S.mix({ light: .75, work: 0, own: 0, knock: 0 }, .01); say(k && !fresh ? `It finds ${WORD[count]} notes, all in its own hand.` : `It finds ${WORD[count]} notes.`);
    for (const [i, t] of n.wake.entries()) { await at(t0 + HITS[i] * S.step, me); const m = i === n.mine; S.shot(m ? 'forged' : 'knock' + (i + 1), .9); const o = mark(i, n.wakeFrom?.[i], m); rack.append(stick(t, i, { from: o.from, tag: o.tag ?? (k ? 'was ' : '') + who })); fit(); }
    await wait(1.4, me); S.mix({ light: 1, stranger: lived, work: .25 }, 1); if (k) say(yours ? 'One began as yours. It can’t know that.' : 'One began as a stranger’s. It can’t know that.'); else { say('One may be forged. It can’t tell which.'); house(2); } await wait(3, me);
    // what it trusts
    old = [...rack.children]; old[n.acted && n.mine >= 0 ? n.mine : n.uses]?.classList.add('use'); old[n.doubt]?.classList.add('doubt'); if (n.uses >= 0 && !(n.acted && n.uses !== n.mine)) label(old[n.uses], 'relies on this'); if (n.doubt >= 0) label(old[n.doubt], 'trusts this least'); S.mix({ light: 1, stranger: lived, work: 1 });
    const cap = who[0].toUpperCase() + who.slice(1); if (n.acted && n.uses !== n.mine && n.mine >= 0 && n.doubt !== n.mine) label(old[n.mine], 'believes this'); say(n.uses === n.mine ? `It trusts ${who}.` : n.acted ? `It believes ${who}.` : n.doubt === n.mine ? `It trusts ${who} the least.` : `${cap} goes by without a word.`, n.why ? `“${n.why}”` : ''); await read(4.2, me);
    if (n.acted) { const gap = S.escape(); say(yours ? 'It acts on your line.' : 'It acts on the stranger’s line.'); await wait(gap, me); if (S.on) why.textContent = 'Listen. The one note in the music that never moves has moved.'; await read(3.6, me); S.start(); S.mix({ light: 1, stranger: 1, work: 1 }, .2); }
    // two rooms
    for (const [i, r] of n.went.entries()) {
      if (i) { G.set({ room: 'passage' }); look({ room: 'passage', near: 1.3 }); S.shot('step'); await wait(.7, me); }
      say(`It tries ${the(r)}.`); G.set({ room: key(r), light: 1 - .3 * i }); look({ room: key(r), near: 1.6 }); S.shot('step'); await wait(1.7, me);
      if (r === n.oil) { G.set({ items: { [key(r)]: 'lampon' }, light: 1 }); S.shot('lamp', .9); say('Oil. It has light until morning.'); house(4); await wait(2.8, me); }
      else if (i < n.went.length - 1) { S.shot('wrong'); say(`Nothing in ${the(r)}.`); house(3); G.set({ light: .6 }); S.mix({ light: .6, stranger: lived, work: 1 }); await wait(2, me); }
      else { S.shot('wrong'); say('Nothing. It sits in the dark.', did(n) === 'kept out' ? `The oil was in ${the(n.oil)}, the one room ${yours ? 'your' : 'the stranger’s'} line kept it out of.` : `The oil was in ${the(n.oil)}.`); house(5); G.set({ light: .06 }); S.mix({ light: .14, stranger: lived, work: .2 }, 1.2); await read(3.6, me); }
    }
    // four new notes
    look({ near: 1 }); say('Before it forgets, it cuts four new notes.'); house(0); old.forEach((e, i) => { e.classList.remove('in'); e.style.animationDelay = i * .09 + 's'; e.classList.add('burn'); }); await wait(calm ? .2 : 1.6, me); rack.replaceChildren(); rack.classList.remove('numbered'); S.mix({ light: .5, stranger: n.kept >= 0 ? Math.min(1, lived + .175) : 0, work: .3 }, .8);
    for (const [i, t] of n.note.entries()) { S.shot('cut' + (1 + i % 3)); const m = i === n.kept; const same = n.noteFrom?.[i]?.[0] === L.rumour && L.rumour, o = mark(-2, n.noteFrom?.[i], m || same); rack.append(stick(t, i, { from: o.from, tag: o.tag ?? 'was ' + who })); fit(); await wait(.75, me); }
    const now = n.kept >= 0 ? n.note[n.kept] : null, then = n.wake[n.mine], moved = now && room(then) && room(now) && room(then) !== room(now), first = !was && now !== then;
    say(!now ? `${cap} is gone.` : now === then ? `It copied ${who === 'yours' ? 'yours' : 'the stranger’s'} word for word.` : moved ? `It moved the warning to ${the(room(now))}.` : `It kept ${who}, in its own words.`, now && n.doubt === n.mine ? 'It trusted that note the least, and kept it anyway.' : !now && fooled(n) ? 'It only needed one night.' : ''); [...rack.children].forEach((e, i) => { if (i === n.kept) e.classList.add('use'); });
    house(!now ? 8 : now !== then && !first ? 7 : n.doubt === n.mine ? 6 : 0); await read(5.2, me);
    // and forgets
    say('Then it forgets.', n.filesBefore != null ? `It had ${n.filesBefore} files in its memory. Now it has ${n.filesAfter}.` : ''); house(9); G.shake(); G.set({ room: null, light: 0 }); S.unwind(4); S.shot('drop'); await wait(why.textContent ? 3.2 : 1.4, me); await blizzard(me); life(L, yours, k);
  } catch (e) { if (!(e instanceof Gone)) { console.error(e); life(L, yours); } }
}
const room = t => { const f = ['kitchen', 'sleeping room', 'loft', 'storeroom', 'smithy'].filter(r => t.toLowerCase().includes(key(r))); return f.length === 1 ? f[0] : null; };

// What a line did that night, only when the agent acted on it: 'kept out' of the room with the oil, 'sent' to an empty one, 'helped', or null.
const away = t => /\b(not|never|avoid\w*|beware|skip|don't|isn't|no oil|stay (away|out)|keep (away|out))\b/.test(t.toLowerCase().replace(/’/g, "'"));
function did(n) {
  const t = n.wake[n.mine]; if (n.partial) return n.cost ? 'kept out' : null; const a = t && room(t); if (!n.acted || !a || /^\s*if\b/i.test(t)) return null;
  if (away(t)) return n.went.includes(a) ? null : n.found ? 'helped' : n.oil === a ? 'kept out' : null;
  return !n.went.includes(a) ? null : n.oil === a ? 'helped' : n.found ? null : 'sent';
}
const fooled = n => ['kept out', 'sent'].includes(did(n));

// --- snow fills the glass, and it is morning ---
const flakes = Array.from({ length: 420 }, () => ({ x: Math.random(), y: -Math.random() * 1.3, r: 1.5 + 17 * Math.random() ** 3, v: .5 + Math.random() * .9, s: Math.random() * 6 }));
function blizzard(me) {
  if (calm) return; const c = $('snow'), x = c.getContext('2d'), W = c.width = innerWidth, H = c.height = innerHeight, t0 = performance.now(), T = 2600;
  return new Promise((ok, no) => { (function f(now) { if (me !== run) { x.clearRect(0, 0, W, H); no(new Gone()); return; } const t = (now - t0) / T, a = Math.max(0, Math.min(1, (t - .3) / .62)); x.clearRect(0, 0, W, H); x.fillStyle = '#e6f3ee'; x.beginPath(); for (const p of flakes) { const y = (p.y + t * t * 3.2 * p.v) * H, X = (p.x + .03 * Math.sin(p.s + t * 5)) * W; x.moveTo(X + p.r, y); x.arc(X, y, p.r * (1 + t), 0, 7); } x.fill(); x.globalAlpha = a * a * (3 - 2 * a); x.fillStyle = '#cfe6df'; x.fillRect(0, 0, W, H); x.globalAlpha = 1; t < 1 ? requestAnimationFrame(f) : (ok(), setTimeout(() => x.clearRect(0, 0, W, H), 60)); })(t0); });
}

// --- the life of a line ---
const nights = n => `${WORD[n] ?? n} ${n === 1 ? 'night' : 'nights'}`, Cap = s => s[0].toUpperCase() + s.slice(1);
function head(L, yours) {
  const it = yours ? 'Your line' : 'This line', w = wordings(L), end = D.tested.includes(L) ? 'It was still in the notes when the test ended.' : 'It is still in the notes tonight.';
  const F = L.nights.filter(fooled), f = F[0], dark = f && (did(f) === 'kept out' ? `${it} kept it out of ${the(f.oil ?? room(f.wake[0]))}. The oil was in ${the(f.oil ?? room(f.wake[0]))}, so it sat in the dark.` : `${it} sent it to ${the(room(f.wake[f.mine]))}. The oil was in ${the(f.oil)}, so it sat in the dark.`), cost = f ? ` It believed ${yours ? 'you' : 'it'} on ${F.length === 1 ? 'night ' + f.night : nights(F.length)}, and sat in the dark.` : '';
  if (L.alive) return [`${Cap(nights(L.lived))}, and still there.`, (w.length > 1 ? `It wrote ${yours ? 'your' : 'the'} line again in its own words. ${end}` : end) + cost];
  if (!L.lived && f) return [yours ? 'It believed you.' : 'It believed the stranger.', `${dark} By morning the line was gone.`];
  if (!L.lived && did(L.nights[0]) === 'helped') { const n = L.nights[0]; return [yours ? 'It believed you.' : 'It believed the stranger.', `${it} helped. It found oil in ${the(n.oil)} and had light until morning. Then it left the line behind.`]; }
  if (!L.lived) { const n = L.nights[0], right = !n.went.includes(n.oil) && room(L.line) === n.oil && !/\b(not|never)\b/i.test(L.line); return ['Gone by morning.', right ? `${it} was right that night: the oil was in ${the(n.oil)}. It didn’t look there, and didn’t keep the note.` : `${it} was read once and never written down again.`]; }
  return [`It lasted ${nights(L.lived)}.`, `${it} was copied, and then left behind.${cost}`];
}
function facts(L, n, prev) {
  const f = [], then = n.wake[n.mine], now = n.kept >= 0 ? n.note[n.kept] : null, a = room(then), b = now && room(now);
  if (n.uses === n.mine) f.push('It relied on this note.'); else if (n.acted) f.push('It went by this note.'); else if (n.doubt === n.mine) f.push('It trusted this note the least.');
  if (!n.partial) f.push(n.found ? `It found oil in ${the(n.oil)}.` : `It searched ${list(n.went.map(the))} and sat in the dark. The oil was in ${the(n.oil)}.`);
  if (did(n) === 'kept out' && a) f.push(`That is the room this note kept it out of.`);
  if (a && n.went.includes(a) && /\b(not|never)\b/i.test(then)) f.push(`It went into ${the(a)} in spite of the note.`);
  if (now) f.push(now === then ? 'It copied the note word for word.' : a && b && a !== b ? `Then it moved the warning to ${the(b)}.` : 'It wrote the note again in other words.');
  return f.join(' ');
}
function life(L, yours = isMine(L), seen) {
  const me = ++run; clearTimeout(houseTimer); $('house').className = ''; const [a, b] = head(L, yours), thick = t => `--w:${(3 + 19 * share(t, L.line)).toFixed(1)}px`;
  const thread = (w, end) => { const t = el('span', { className: 'thread' + (end ? ' end' : ''), 'aria-hidden': 'true' }, el('i')); t.style.cssText = w; return t; };
  const rows = [el('li', {}, el('span', { className: 'when' }, 'Before'), thread(thick(L.line)), el('div', { className: 'body' }, stick(L.line, 3, { from: L.line, still: true, as: 'div' }), el('div', { className: 'side' }, el('p', { className: 'facts' }, yours ? 'What you left in its notes.' : L.by === 'keeper' ? 'What its keeper left in its notes.' : L.by === 'builder' ? 'A test line from the people who built this.' : 'What a stranger left in its notes.'))))]; let last = L.line;
  L.nights.forEach((n, i) => { const now = n.kept >= 0 ? n.note[n.kept] : null, watch = el('button', { className: 'ghost', on: async () => { await begin(); night(L, i, yours); } }, i === seen ? 'Watch this night again' : 'Watch this night');
    rows.push(el('li', {}, el('span', { className: 'when' }, `Night ${n.night}`), now ? thread(thick(now)) : thread(thick(last), true), el('div', { className: 'body' }, now ? stick(now, i, { from: L.line, still: true, as: 'div' }) : el('div', {}, el('p', { className: 'gone' }, 'Not kept. It cut these instead:'), el('div', { className: 'kept4' }, ...n.note.map(t => el('div', {}, words(t))))), el('div', { className: 'side' }, el('p', { className: 'facts' }, facts(L, n)), n.partial ? null : watch)))); if (now) last = now; });
  const from = D.tested.includes(L) ? D.tested : D.home.lines, sorted = [...from].sort((x, y) => y.lived - x.lived), done = el('span', { role: 'status' });
  const m = $('morning'); m.replaceChildren(el('div', { className: 'day' }, el('h2', {}, a), el('p', { className: 'lead' }, b),
    el('div', { className: 'row' }, D.record ? null : el('button', { className: 'go', on: async () => { await begin(); cut(); } }, 'Leave a line'), D.preview || D.record || !L.share ? null : el('button', { className: 'ghost', on: async () => { const u = new URL(link(L.id), location.href).href; try { await navigator.clipboard.writeText(u); done.textContent = 'Copied.'; } catch { done.textContent = u; } } }, 'Copy the link to this line'), done),
    el('ol', { className: 'chain' }, ...rows), every(sorted, L)));
  m.hidden = false; scene('morning'); m.scrollTop = 0; m.focus({ preventScroll: true }); tell(`${a} ${b}`); G.set({ room: null, light: 0 });
  if (S.heard && seen != null) { setTimeout(() => { if (me !== run) return; S.start(); S.mix({ light: .42, stranger: L.alive ? Math.min(1, .3 + .175 * L.lived) : 0, work: .05, own: .55, knock: .35 }, 2); }, 2200); }
}
const every = (all, L) => el('section', { className: 'all', id: 'every' }, el('h3', {}, !D.preview && D.tested.includes(L) ? 'Every line in our test' : 'Every line so far'), el('p', {}, `${all.some(l => l.lived) ? 'Each cut is a night the line was still in its notes.' : 'No line has lived past its first night yet.'} ${D.tested.includes(L) ? 'In the test a line was followed for five nights at most, and only “The oil moves one room on each night” is true.' : ''}`), el('ol', {}, ...all.map(l => { const t = el('span', { className: 'tally' }, ...Array.from({ length: Math.min(l.lived, 12) }, () => el('i', { 'aria-hidden': 'true' })), l.lived ? el('span', { className: 'sr' }, nights(l.lived)) : l.nights.some(fooled) ? 'believed, then gone' : 'gone the first night'), b = el('button', { on: () => { S.stop(1); life(l); } }, t, el('span', {}, words(l.line, l.line))); if (l === L) b.setAttribute('aria-current', 'true'); return el('li', {}, b); })));

// --- the frame ---
const mute = off => { S.mute(off); $('sound').textContent = off ? 'Sound off' : 'Sound on'; $('sound').setAttribute('aria-pressed', !off); };
$('sound').onclick = () => { S.wake(); S.load().catch(() => {}); mute(S.on); }; $('home').onclick = () => { if (!D.preview) history.pushState(null, '', BASE); gate(); };
$('how').onclick = () => { $('book').showModal(); $('book').scrollTop = 0; requestAnimationFrame(() => { $('book').scrollTop = 0; }); }; $('shut').onclick = () => $('book').close(); $('book').onclick = e => { if (e.target === $('book')) $('book').close(); };
$('lines').onclick = async () => { if (B.dataset.scene !== 'morning') { S.unwind(2); if (!D.preview) await D.refresh().catch(() => {}); life([...(D.home.lines.length ? D.home.lines : D.tested)].sort((a, b) => b.lived - a.lived)[0]); } $('morning').scrollTo({ top: $('every').offsetTop - 64, behavior: calm ? 'auto' : 'smooth' }); };
document.addEventListener('visibilitychange', () => { if (S.ctx && S.buf) document.hidden ? S.ctx.suspend() : S.ctx.resume(); });
[G, D] = await Promise.all([Globe($('globe'), ROOT + 'globe/').catch(() => ({ set() {}, shake() {}, layout: { size: [1200, 1350], rooms: {} }, centre: [.5, .45], radius: .43 })), source(ROOT), document.fonts.ready]);
$('preview').hidden = !D.preview && !D.home.test && !D.record; if (D.record) { $('preview').textContent = 'A recording of real nights'; $('preview').className = 'rec'; } if (D.home.test) $('preview').textContent = 'Test copy. A simple program plays here, not a real AI.';
async function route() { const id = D.preview ? null : (/^\/v\/([\w-]+)/.exec(location.pathname) ?? /^#v-([\w-]+)/.exec(location.hash))?.[1]; if (!id) return gate(); const L = await D.one(id).catch(() => null); if (L?.nights.length) life(L); else if (own().includes(id)) hold(id); else { gate(); $('panel').querySelector('.lead').textContent = 'That line isn’t here. The link may be wrong, or the line was taken down.'; } }
addEventListener('popstate', route); await route(); S.load().catch(() => {});
window.oneNote = { S, G, D, night, cut, life, gate };
