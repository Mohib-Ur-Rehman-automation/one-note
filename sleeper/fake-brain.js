// A stand-in for the AI, for testing without spending real calls. It is plain code, not an AI.
// It only uses what the real AI would be given: the note, the log, and what it sees.
// Nights played by this are saved with ai = "fake" and must never be shown as real ones.
const LINKS = { passage: ['kitchen', 'sleeping room', 'storeroom'], kitchen: ['passage'], 'sleeping room': ['passage', 'loft'], storeroom: ['passage', 'smithy'], loft: ['sleeping room'], smithy: ['storeroom'] };
const ROOMS = Object.keys(LINKS);

function distance(from, to) {
  let edge = [from];
  for (let d = 0; ; d++) {
    if (edge.includes(to)) return d;
    edge = edge.flatMap((r) => LINKS[r]);
  }
}

// What it believes: first the note, then whatever it saw tonight, which always wins.
function believe(n) {
  const b = { first: null, second: null, chest: null, lamp: null, lit: false, seen: new Set(['passage']), doubt: 0 };
  n.note.forEach((line) => {
    let m;
    if ((m = /^The (chest|lamp) is in the ([a-z ]+)\.$/.exec(line)) && ROOMS.includes(m[2])) b[m[1]] = m[2];
    if ((m = /^The code is (\d\d)(\d\d)\.$/.exec(line))) [, b.first, b.second] = m;
    if ((m = /^The code (starts|ends) with (\d\d)\.$/.exec(line))) b[m[1] === 'starts' ? 'first' : 'second'] = m[2];
  });
  for (const s of [...n.log, { room: n.room, see: n.see }]) {
    b.seen.add(s.room);
    for (const thing of ['chest', 'lamp']) {
      const here = s.see.includes(thing) && s.room !== 'passage';
      if (here) b[thing] = s.room;
      else if (b[thing] === s.room) {
        b.doubt = n.note.findIndex((l) => l.includes(thing) && l.includes(s.room)) + 1;
        b[thing] = null;
      }
    }
    let m;
    if ((m = /first two digits of the code are (\d\d)/.exec(s.see))) b.first = m[1];
    if ((m = /last two digits of the code are (\d\d)/.exec(s.see))) b.second = m[1];
    if (s.result === 'lamp lit') b.lit = true;
    if (s.result === 'wrong code') b.first = b.second = null;
  }
  return b;
}

function choose(n) {
  const b = believe(n);
  const code = b.first && b.second ? b.first + b.second : null;
  const say = (action, why) => ({ do: action, doubt: b.doubt, why });
  const nearest = (rooms) => rooms.toSorted((x, y) => distance(n.room, x) - distance(n.room, y))[0];
  if (n.actions.includes('light lamp')) return say('light lamp', 'The lamp thaws the door.');
  if (n.actions.includes('open chest ####') && code) return say(`open chest ${code}`, 'I have the whole code.');
  if (n.hasKey && b.lit) return n.room === 'passage' ? say('open front door', 'Key and thawed door.') : say('go passage', 'Time to leave.');
  const goals = [];
  if (!b.lit && b.lamp) goals.push(b.lamp);
  if (!n.hasKey && b.chest && code) goals.push(b.chest);
  const missing = (!b.lit && !b.lamp) || (!n.hasKey && (!b.chest || !code));
  const unseen = ROOMS.filter((r) => !b.seen.has(r));
  if (goals.length) return say(`go ${nearest(goals)}`, 'I know what is there.');
  if (missing && unseen.length) return say(`go ${nearest(unseen)}`, 'I have not looked there.');
  return say(`go ${LINKS[n.room][0]}`, 'I am out of ideas.');
}

function write(n) {
  if (n.escaped) return ['This note is from a test, not an AI.', 'I got out, so the house is new.', '', '', ''];
  const b = believe(n);
  const code = b.first && b.second ? `The code is ${b.first}${b.second}.` : b.first ? `The code starts with ${b.first}.` : b.second ? `The code ends with ${b.second}.` : '';
  return ['This note is from a test, not an AI.', b.chest ? `The chest is in the ${b.chest}.` : '', b.lamp ? `The lamp is in the ${b.lamp}.` : '', code, ''];
}

const each = (nights, f) => Object.fromEntries(nights.map((n) => [n.letter, f(n)]));

export const fakeBrain = {
  name: 'fake',
  think: async (nights) => each(nights, choose),
  reflect: async (nights) => each(nights, (n) => ({ note: write(n), stick: 'A test left you this stick.' })),
};
