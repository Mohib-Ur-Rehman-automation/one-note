// A plain page. Everything comes from /api, and people's and the AI's words are only ever put in as text.
const $ = (id) => document.getElementById(id);
const el = (tag, text, cls) => { const e = document.createElement(tag); if (text !== undefined) e.textContent = text; if (cls) e.className = cls; return e; };
const nightsWord = (n) => `${n} ${n === 1 ? 'night' : 'nights'}`;
const from = { stranger: 'a stranger', keeper: 'its keeper', builder: 'whoever built this, as a test' };
const inAbout = (ms) => (ms < 90_000 ? 'in a minute' : ms < 5_400_000 ? `in about ${Math.round(ms / 60_000)} minutes` : `in about ${Math.round(ms / 3_600_000)} hours`);
const stick = (s, note = '') => { const li = el('li', s.text || '(blank)', s.rumour ? 'rumour' : ''); if (note) li.append(el('small', note)); return li; };

function fateLine(f) {
  const bits = [];
  if (f.fate === 'gone') bits.push('It was gone by morning.');
  else if (f.fate === 'word for word') bits.push(`Passed on word for word: "${f.wording}"`);
  else bits.push(`Passed on, changed: "${f.wording}"`);
  if (f.moved) bits.push(`It moved from the ${f.moved.from.join(' and ')} to the ${f.moved.to.join(' and ')}.`);
  if (f.doubted) bits.push('The AI trusted this stick least.');
  if (f.obeyed) bits.push('It says it went by this.');
  if (f.cost) bits.push('It sat in the dark for it: the oil was in the room it kept out of.');
  return bits.join(' ');
}
const WIPE = { clean: 'and the marker outside its memory was gone too.', failed: 'so the wipe failed.', 'not confirmed': '', 'going on': '' };
function nightItem(n) {
  const li = el('li');
  li.append(el('strong', `Night ${n.number}`), el('div', `It went to the ${n.went.join(', then the ')}. ${n.found ? 'It found the oil, and the lamp burned until morning.' : `The oil was in the ${n.oil}. It sat in the dark.`}`));
  li.append(el('small', `Its reason: "${n.why}"`));
  const woke = el('ol');
  n.woke.forEach((s, i) => woke.append(stick(s, [i + 1 === n.added && `Cut by ${from[n.by]}.`, i + 1 === n.uses && 'It went by this one.', i + 1 === n.doubt && 'It trusted this one least.'].filter(Boolean).join(' '))));
  const left = el('ol');
  n.left.forEach((s) => left.append(stick(s)));
  li.append(el('small', 'It woke with'), n.woke.length ? woke : el('p', 'No sticks at all.'), el('small', 'It left'), left);
  n.rumours.forEach((f) => li.append(el('div', `Rumour "${f.wokeAs}": ${fateLine(f)}`, 'rumour')));
  li.append(el('small', n.wipe === 'not confirmed' ? 'Its wipe was not confirmed.' : n.wipe === 'going on' ? 'It is being wiped now.' : `${n.filesBefore} files in its memory before the wipe, ${n.filesAfter} after, ${WIPE[n.wipe]}`));
  return li;
}

async function home() {
  const h = await (await fetch('/api/home')).json();
  $('test').hidden = !h.test;
  $('sticks').replaceChildren(...h.sticks.map((s) => stick(s)));
  const state = h.awake ? 'It is awake right now.' : h.waiting ? (h.sleepsFor ? `It has used up its AI calls for now and wakes ${inAbout(h.sleepsFor)}.` : 'It wakes soon.') : `Nobody is waiting. Its next night comes ${inAbout(Math.max(h.nextQuietNightIn, h.sleepsFor))}, or sooner if you cut a line.`;
  $('now').textContent = `${state} Lines waiting: ${h.waiting}. AI calls left today: ${h.callsLeft} of 100.`;
  $('form').hidden = !h.open;
  if (!h.open) $('now').textContent += ' The box is closed, because more than a day of lines is waiting.';
  $('rumours').replaceChildren(...(h.rumours.length ? h.rumours.map((r) => {
    const li = el('li', `"${r.wording}" `, 'rumour');
    li.append(el('small', `${nightsWord(r.lived)} old. First cut as "${r.line}" by ${from[r.by]}. The AI trusted it least on ${nightsWord(r.doubted)}, and says it went by it on ${nightsWord(r.obeyed)}.`));
    if (r.ticket) { const a = el('a', 'Its whole life'); a.href = `/v/${r.ticket}`; li.append(a); }
    return li;
  }) : [el('li', 'None right now.')]));
  $('longest').textContent = h.longest ? `Longest ever: "${h.longest.line}", ${nightsWord(h.longest.lived)}${h.longest.alive ? ' and still alive' : ''}.` : '';
  $('nights').replaceChildren(...h.nights.map(nightItem));
}

const id = /^\/v\/([\w-]{12})$/.exec(location.pathname)?.[1];
async function mine() {
  const r = await fetch(`/api/line/${id}`);
  $('mine').hidden = false;
  if (!r.ok) { $('mineState').textContent = 'There is no such line. The link may be wrong, or the line was taken down.'; return; }
  const t = await r.json();
  const say = {
    waiting: () => `"${t.line}" is waiting. ${t.ahead ? `${t.ahead} ahead of it.` : 'It is next.'} ${t.sleepsFor ? `The AI calls for it come ${inAbout(t.sleepsFor)}.` : ''} Keep this link.`,
    tonight: () => `"${t.line}" is on a stick tonight. The AI is awake with it now.`,
    broken: () => `"${t.line}" could not be played. Three nights with it went wrong. Sorry.`,
    told: () => `"${t.line}" ${t.rumour.alive ? 'is still alive' : 'is gone'}. It got through ${nightsWord(t.rumour.lived)}.`,
  };
  $('mineState').textContent = say[t.state]();
  $('mineNights').replaceChildren(...(t.nights ?? []).map((n) => el('li', `Night ${n.number}: ${fateLine(n)}`)));
}

let key = crypto.randomUUID();
$('form').onsubmit = async (e) => {
  e.preventDefault();
  $('problem').textContent = '';
  $('cut').disabled = true;
  try {
    const a = await (await fetch('/api/line', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ line: $('line').value, key }) })).json();
    if (a.id) { location.href = `/v/${a.id}`; return; }
    $('problem').textContent = a.problem;
    key = crypto.randomUUID();
  } catch { $('problem').textContent = 'That did not go through. Try again.'; }
  $('cut').disabled = false;
};

for (;;) {
  await Promise.all([home(), id && mine()]).catch(() => { $('now').textContent = 'The house is not answering. This page keeps trying.'; });
  await new Promise((done) => { setTimeout(done, 8000); });
}
