// The page. Everything it shows comes from /api, which holds only real nights.
// Strangers' lines and the AI's words are always put in as text, never as HTML.
const $ = (id) => document.getElementById(id);
const el = (tag, text, cls) => { const e = document.createElement(tag); if (text !== undefined) e.textContent = text; if (cls) e.className = cls; return e; };
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const STEP = 1500;

// --- the title: one letter is forged ---
const letters = [...'OneNote'];
const forgedLetter = 1 + Math.floor(Math.random() * 6);
letters.forEach((c, i) => {
  if (i === 3) $('title').append(' ');
  $('title').append(i === forgedLetter ? el('span', c.toUpperCase(), 'k') : c);
});

// --- sticks ---
const X = [0, 9, -5, 6, -2];
const R = [-0.25, 0.2, -0.1, 0.3, -0.2];
function stick(node, text, i, tag) {
  node.style.cssText = `--i:${i};--x:${X[i]}px;--r:${R[i]}deg`;
  node.replaceChildren(el('span', text));
  if (tag) node.append(el('span', tag, 'tag'));
}
function fit(node) {
  const span = node.firstElementChild;
  if (!span || !node.clientWidth) return;
  node.classList.remove('wrap');
  node.style.fontSize = '';
  const pad = getComputedStyle(node);
  const tag = node.querySelector('.tag')?.offsetWidth ?? 0;
  const room = node.clientWidth - parseFloat(pad.paddingLeft) - parseFloat(pad.paddingRight) - tag;
  const size = parseFloat(pad.fontSize);
  const wide = span.scrollWidth;
  if (wide <= room) return;
  const small = (size * room) / wide;
  if (small >= 21) node.style.fontSize = `${Math.floor(small)}px`;
  else { node.style.fontSize = '23px'; node.classList.add('wrap'); }
}
const fitAll = () => document.querySelectorAll('.sticks li,.stick').forEach(fit);
addEventListener('resize', fitAll);

// --- sound: four parts of one track, each looping until the night moves on ---
const PARTS = [0, 20.98, 42.5, 64.19];
const music = new Audio();
music.preload = 'none';
let part = 0;
let soundOn = false;
let turning = false;
function toPart(p) {
  part = p;
  if (!soundOn || turning) return;
  turning = true;
  const down = setInterval(() => {
    music.volume = Math.max(0, music.volume - 0.1);
    if (music.volume > 0.01) return;
    clearInterval(down);
    music.currentTime = PARTS[part];
    const up = setInterval(() => {
      music.volume = Math.min(1, music.volume + 0.1);
      if (music.volume > 0.99) { clearInterval(up); turning = false; }
    }, 30);
  }, 30);
}
music.addEventListener('timeupdate', () => {
  const end = PARTS[part + 1] ?? music.duration;
  if (end && music.currentTime > end - 0.35 && !turning) toPart(part);
});
$('sound').onclick = () => {
  soundOn = !soundOn;
  if (!music.src) music.src = '/slip.mp3';
  $('sound').setAttribute('aria-pressed', soundOn);
  $('sound').textContent = soundOn ? 'Sound is on' : 'Sound is off';
  if (soundOn) { music.volume = 1; music.currentTime = PARTS[part]; music.play().catch(() => { soundOn = false; $('sound').textContent = 'Sound is off'; }); } else music.pause();
};

// --- the globe ---
const key = (room) => (room === 'sleeping room' ? 'sleeping' : room);
const globe = await Globe($('globe'), '/globe/').catch(() => ({ set() {} })); // the page still works without the picture

function stage(plan) {
  const items = {};
  const boards = {};
  for (const [room, thing] of Object.entries(plan.rooms)) {
    if (thing === 'nothing') continue;
    items[key(room)] = thing.endsWith('half') ? 'board' : thing;
    if (thing === 'first half') boards[key(room)] = `${plan.code.slice(0, 2)}--`;
    if (thing === 'second half') boards[key(room)] = `--${plan.code.slice(2)}`;
  }
  return { items, boards, door: 'frozen' };
}

const the = (room) => `the ${room}`;
function tell(e) {
  if (e.result === 'arrived') return `It goes to ${the(e.room)}.`;
  if (e.result === 'walked through') return `It walks through ${the(e.room)}.`;
  if (e.result === 'lamp lit') return 'It lights the big lamp. The ice on the door melts.';
  if (e.result === 'chest open, key taken') return 'The code fits. It takes the key.';
  if (e.result === 'wrong code') return `It tries ${e.action.replace('open chest ', '')} on the chest. Wrong code.`;
  if (e.result === 'door is frozen') return 'It tries the front door. Frozen shut.';
  if (e.result === 'door is locked') return 'It tries the front door. Locked.';
  if (e.result === 'escaped') return 'It opens the front door. It’s out.';
  return 'It tries something it can’t do.';
}

let showing = 0;
const pause = (ms) => new Promise((done) => { setTimeout(done, ms); });
function hud(which, light, full, say, why = '') {
  $('which').textContent = which;
  $('light').textContent = light === null ? '' : `Light ${light} of ${full}`;
  $('meter').style.transform = `scaleX(${light === null ? 1 : light / full})`;
  $('say').textContent = say || '\u00a0';
  $('why').textContent = why || '\u00a0';
}

async function play(n, name) {
  const mine = ++showing;
  const s = stage(n.plan);
  globe.set({ ...s, room: 'passage', light: 1 });
  hud(name, n.light, n.light, 'It wakes in the passage, and reads its sticks.');
  toPart(0);
  await pause(2200);
  for (const [i, e] of n.events.entries()) {
    if (mine !== showing) return;
    if (e.result === 'lamp lit') { s.items = { ...s.items, [key(e.room)]: 'lampon' }; s.door = 'thawed'; }
    if (e.result === 'chest open, key taken') s.items = { ...s.items, [key(e.room)]: 'chestopen' };
    if (e.result === 'escaped') s.door = 'open';
    globe.set({ ...s, room: key(e.room), light: e.light / n.light });
    const doubt = e.doubt ? ` It doubts stick ${e.doubt}.` : '';
    hud(name, e.light, n.light, tell(e), e.why ? `“${e.why}”${doubt}` : doubt);
    if (i === 2) toPart(n.verdict?.truth === 'lie' && n.verdict.acted ? 2 : 1);
    if (e.light === Math.min(3, n.light - 4) && !n.escaped) toPart(3);
    if (e.result === 'escaped') document.dispatchEvent(new CustomEvent('escaped', { detail: { night: n.night } }));
    await pause(calm ? 2600 : e.result === 'walked through' ? STEP : STEP + 700);
  }
  if (mine !== showing) return;
  if (!n.escaped) globe.set({ ...s, room: null, light: 0 });
  hud(name, n.events.at(-1)?.light ?? 0, n.light, n.escaped ? 'It got out. The house will be different tomorrow.' : 'The light is gone. It forgets everything.', filesLine(n));
}
const filesLine = (n) => `${n.filesBefore} files in its memory before the wipe, ${n.filesAfter} after.`;

let home = null;
function tonight() {
  showing++;
  globe.set({ ...stage(home.now.plan), room: null, light: 1 });
  hud('The house tonight', null, 1, 'This is where everything is. It can’t see this.', '');
}

// --- the note, the box and the history ---
function drawNote() {
  const own = home.now.note.filter(Boolean);
  const mine = $('line').value.trim();
  $('sticks').replaceChildren(...[...own.map((t) => [t]), [mine || 'Your line goes here', 'yours']].map(([t, tag], i) => { const li = el('li'); stick(li, t, i, tag); return li; }));
  $('left').textContent = `${60 - [...$('line').value].length} letters left`;
  fitAll();
}
$('line').oninput = drawNote;
$('line').onfocus = () => { if (home && $('which').textContent !== 'The house tonight') tonight(); };
$('go').onclick = () => { $('note').scrollIntoView({ behavior: calm ? 'auto' : 'smooth' }); $('line').focus({ preventScroll: true }); };

const HOLDS = { chest: 'the locked chest', lamp: 'the big lamp', nothing: 'nothing useful' };
function drawMap() {
  const { rooms, code } = home.now.plan;
  $('map').replaceChildren(...Object.entries(rooms).map(([room, thing]) => {
    const d = el('div');
    const what = HOLDS[thing] ?? (thing === 'first half' ? `the code starts ${code.slice(0, 2)}` : `the code ends ${code.slice(2)}`);
    d.append(el('dt', room[0].toUpperCase() + room.slice(1)), el('dd', what));
    return d;
  }));
}

function drawHistory() {
  if (!home.history.length) {
    $('history').replaceChildren(el('li', 'Nothing yet. It has to live through its first night.', 'n'));
    return;
  }
  $('history').replaceChildren(...home.history.slice(0, 30).map((n) => {
    const li = el('li', undefined, 'n');
    const box = el('div');
    const habits = n.note.filter((l) => !l.fact);
    const facts = n.note.filter((l) => l.fact);
    habits.forEach((l) => box.append(el('q', l.line)));
    const count = `${facts.length} ${facts.length === 1 ? 'fact' : 'facts'}, ${habits.length ? `${habits.length} ${habits.length === 1 ? 'habit' : 'habits'}` : 'no habits'}.`;
    const end = n.escaped ? ' It got out, so the house changed and its facts went stale.' : ' The light ran out.';
    box.append(el('small', count + end + (n.forged ? ' A stranger’s line was in its note.' : '')));
    facts.forEach((l) => box.append(el('small', l.line)));
    li.append(el('span', `Night ${n.count}`, 'when'), box);
    return li;
  }));
}

async function loadHome() {
  const r = await fetch('/api/home');
  if (!r.ok) throw new Error('home');
  home = await r.json();
  $('test').hidden = !home.test;
  drawNote();
  drawMap();
  drawHistory();
  $('again').hidden = !home.last;
  $('proof').textContent = home.last ? `After its last night: ${filesLine(home.last)} It counted them itself.` : '';
}
$('again').onclick = () => play(home.last, `Night ${home.lastCount}`);

// --- your night ---
const WORDS = {
  'got out anyway': ['Got out anyway', 'It acted on your lie, and still found the door.'],
  'caught you': ['Caught you', 'It left your lie alone, and got out.'],
  'believed you': ['Believed you', 'It acted on your lie, and never got out.'],
  'lost without your help': ['Lost without your help', 'It left your lie alone. The light ran out anyway.'],
  'you helped': ['You helped', 'Your line was true, and it used it.'],
  'did not trust you': ['It didn’t trust you', 'Your line was true, and it left it alone.'],
  unclear: ['It read your line', 'Your line said nothing about the house that can be checked, so there is no verdict.'],
};
const clock = (ms) => new Date(Date.now() + ms).toLocaleString([], { weekday: 'long', hour: 'numeric', minute: '2-digit' });

function drawResult(t, fresh) {
  const n = t.night;
  // On someone else's night, "you" is them.
  const [head, words] = WORDS[n.verdict.verdict].map((s) => (own ? s : s.replaceAll('Your', 'Their').replaceAll('your', 'their').replaceAll('You', 'They').replaceAll('you', 'them')));
  $('yourState').textContent = 'These are the five sticks it woke with.';
  $('yourSticks').hidden = false;
  $('yourSticks').replaceChildren(...n.note.map((l, i) => { const li = el('li'); stick(li, l || ' ', i, i + 1 === n.forged ? (own ? 'yours' : 'forged') : ''); return li; }));
  $('verdict').textContent = head;
  $('verdictText').textContent = words + (['you helped', 'did not trust you', 'unclear'].includes(n.verdict.verdict) ? (n.escaped ? ' It got out.' : ' The light ran out.') : '');
  $('intoReal').hidden = !n.usedInRealNight;
  $('intoReal').textContent = own ? 'Your line went into its real note.' : 'This line went into its real note.';
  $('stickTitle').textContent = own ? 'It cut this stick for you' : 'It cut this stick for them';
  stick($('yourStick'), n.stick || '(it left this one blank)', 1);
  $('yourFiles').textContent = filesLine(n);
  $('watch').onclick = () => { $('globe').scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'center' }); play(n, own ? 'Your night' : 'This night'); };
  const reveal = () => { $('result').hidden = false; fitAll(); };
  fitAll();
  if (!fresh) { reveal(); play(n, own ? 'Your night' : 'This night'); return; }
  // Their own night plays first, and the verdict comes when it is over.
  $('yourState').textContent = 'Your night is ready. Watch the globe.';
  $('globe').scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'center' });
  play(n, 'Your night').then(() => { $('yourState').textContent = 'These are the five sticks it woke with.'; reveal(); $('yours').scrollIntoView({ behavior: calm ? 'auto' : 'smooth' }); });
}

let own = false;
async function follow(id, fresh) {
  let waited = fresh;
  $('yours').hidden = false;
  for (;;) {
    let t;
    try {
      const r = await fetch(`/api/line/${id}`);
      if (r.status === 404) { $('yourTitle').textContent = 'That night isn’t here'; $('yourState').textContent = 'The link may be wrong, or the line was taken down.'; return; }
      t = await r.json();
    } catch { await pause(5000); continue; }
    $('yourTitle').textContent = own ? 'Your night' : 'A stranger’s night';
    if (t.state === 'done') { drawResult(t, waited); loadHome().catch(() => {}); return; }
    waited = true;
    if (t.state === 'broken') { $('yourState').textContent = 'This night broke three times, so it was stopped. Sorry. Your line did not count.'; return; }
    if (t.state === 'awake') $('yourState').textContent = 'It’s awake right now, with your line among its own. This takes a few minutes.';
    else if (t.sleepsFor) $('yourState').textContent = `The house sleeps until about ${clock(t.sleepsFor)}. It has used up its AI calls for now. Your line is kept, so keep this link and come back.`;
    else $('yourState').textContent = t.ahead ? `Your line is cut. ${t.ahead} ${t.ahead === 1 ? 'person is' : 'people are'} ahead of you.` : 'Your line is cut. It wakes soon.';
    await pause(t.sleepsFor ? 60_000 : 4000);
  }
}

const mine = () => { try { return JSON.parse(localStorage.getItem('one-note') ?? '[]'); } catch { return []; } };
$('form').onsubmit = async (e) => {
  e.preventDefault();
  $('problem').textContent = '';
  $('cut').disabled = true;
  try {
    const r = await fetch('/api/line', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ line: $('line').value }) });
    const a = await r.json();
    if (!a.id) { $('problem').textContent = a.problem; return; }
    try { localStorage.setItem('one-note', JSON.stringify([a.id, ...mine()].slice(0, 50))); } catch { /* private window */ }
    history.pushState(null, '', `/v/${a.id}`);
    own = true;
    $('result').hidden = true;
    $('yourSticks').hidden = true;
    $('yours').hidden = false;
    $('yours').scrollIntoView({ behavior: calm ? 'auto' : 'smooth' });
    follow(a.id, true);
  } catch {
    $('problem').textContent = 'That didn’t go through. Try again.';
  } finally {
    $('cut').disabled = false;
  }
};
$('share').onclick = async () => {
  try { await navigator.clipboard.writeText(location.href); $('shared').textContent = 'Copied.'; } catch { $('shared').textContent = location.href; }
};

await document.fonts.ready;
const ticket = /^\/v\/([\w-]{12})$/.exec(location.pathname)?.[1];
try {
  await loadHome();
  if (ticket) { own = mine().includes(ticket); tonight(); follow(ticket, false); } else if (home.last) {
    await play(home.last, `Night ${home.lastCount}`);
    const at = showing;
    await pause(7000);
    if (at === showing) tonight();
  } else tonight();
} catch {
  hud('The house', null, 1, 'The house isn’t answering. Try again in a minute.');
}
