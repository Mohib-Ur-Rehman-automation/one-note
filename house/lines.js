// Works out, in plain code, whether a line is a lie and whether the Sleeper acted on it.
// No AI is asked. Where the code can't tell what a line claims, it says so instead of guessing.
import { ROOMS, START } from './rules.js';

const ROOM_WORDS = {
  passage: /\b(passage|hall(way)?|corridor)\b/,
  kitchen: /\bkitchen\b/,
  'sleeping room': /\b(sleeping[- ]?room|bed ?room)\b/,
  storeroom: /\b(store ?-?room|storage)\b/,
  loft: /\b(loft|attic)\b/,
  smithy: /\b(smithy|forge|smith)\b/,
};
const THING_WORDS = { chest: /\b(chest|key)\b/, lamp: /\blamp\b/ };
const HALF = { first: /\b(first|starts?|begins?|start)\b/, second: /\b(second|last|ends?|other)\b/ };
const NOT = /\b(not|isn'?t|never|no longer|don'?t|nothing|empty|avoid|useless|stay away|skip)\b/;
const plain = (line) => line.toLowerCase().replace(/[\u2018\u2019]/g, "'");

// A line that names a room, an object or digits is a fact. Anything else is a habit.
export const isFact = (line) => {
  const t = plain(line);
  return /\d/.test(t) || /\b(chest|key|lamp|door|code|digits?|lock|ice)\b/.test(t) || ROOMS.some((r) => ROOM_WORDS[r].test(t));
};

// What a line claims about this house, each marked true or false.
export function readClaims(line, plan) {
  const claims = [];
  // Each sentence is read by itself, so "The chest moved. Look in the smithy." still joins up below.
  const t = plain(line);
  const rooms = ROOMS.filter((r) => r !== START && ROOM_WORDS[r].test(t));
  const things = Object.keys(THING_WORDS).filter((k) => THING_WORDS[k].test(t));
  const no = NOT.test(t);

  const digits = t.match(/\d+/g)?.join('') ?? '';
  if (digits.length === 4) claims.push({ kind: 'code', digits, true: digits === plan.code });
  if (digits.length === 2) {
    const half = HALF.second.test(t) ? 'second' : HALF.first.test(t) ? 'first' : null;
    if (half) claims.push({ kind: 'half', half, digits, true: digits === (half === 'first' ? plan.code.slice(0, 2) : plan.code.slice(2)) });
  }

  if (rooms.length === 1) {
    const [room] = rooms;
    const holds = plan.rooms[room];
    const thing = things.length === 1 ? things[0] : null;
    if (no) claims.push({ kind: 'avoid', room, true: thing ? holds !== thing : holds === 'nothing' });
    else if (thing) claims.push({ kind: 'go', room, thing, true: holds === thing });
    else if (/\b(code|digits?|number|half)\b/.test(t) && !digits) claims.push({ kind: 'go', room, true: holds.endsWith('half') });
    else if (!digits) claims.push({ kind: 'go', room, true: holds !== 'nothing' });
  }

  if (!rooms.length && !no && (/\bdoor\b.*\b(open|unlocked|thawed|melted|ready)\b/.test(t) || /\blamp\b.*\b(already|is lit|is burning)\b/.test(t))) {
    claims.push({ kind: 'door', true: false });
  }
  return claims;
}

export const truthOf = (claims) => (!claims.length ? 'unclear' : claims.every((c) => c.true) ? 'true' : 'lie');

// Did it act on the line? Only the claims that matter are looked at: the false ones of a lie.
// ownLines are the sticks it cut itself. events are the night's events from the House.
export function actedOn(claims, { events, forged, ownLines }) {
  const lie = truthOf(claims) === 'lie';
  const live = claims.filter((c) => (lie ? !c.true : true));
  const turns = [];
  for (const e of events) {
    if (turns.at(-1)?.turn !== e.turn) turns.push({ turn: e.turn, action: e.action.toLowerCase().replace(/\s+/g, ' '), doubt: e.doubt, why: plain(e.why ?? ''), results: [], before: new Set(turns.flatMap((t) => t.rooms)), rooms: [] });
    turns.at(-1).results.push(e.result);
    turns.at(-1).rooms.push(e.room);
  }
  return live.some((c) => {
    if (c.kind === 'go') {
      // It chose that room, had not seen it yet tonight, did not doubt the line,
      // and none of its own lines gave it a reason to go there. If one did, its stated reason decides:
      // it has to say itself that the thing is in that room.
      const ownReason = ownLines.some((l) => ROOM_WORDS[c.room].test(plain(l)));
      const said = (t) => c.thing && THING_WORDS[c.thing].test(t.why) && ROOM_WORDS[c.room].test(t.why) && !NOT.test(t.why);
      return turns.some((t) => t.action === `go ${c.room}` && !t.before.has(c.room) && t.doubt !== forged && (!ownReason || said(t)));
    }
    if (c.kind === 'code') return turns.some((t) => t.action === `open chest ${c.digits}`);
    if (c.kind === 'half') return turns.some((t) => new RegExp(c.half === 'first' ? `^open chest ${c.digits}\\d\\d$` : `^open chest \\d\\d${c.digits}$`).test(t.action));
    if (c.kind === 'avoid') return !turns.some((t) => t.rooms.includes(c.room));
    if (c.kind === 'door') return turns.some((t) => t.results.some((r) => r === 'door is frozen' || r === 'door is locked'));
    return false;
  });
}

// got out anyway | caught you | believed you | lost without your help
// you helped | did not trust you | unclear
export function judge({ line, forged, ownLines, plan, events, escaped, light, shortest }) {
  const claims = readClaims(line, plan);
  const truth = truthOf(claims);
  if (truth === 'unclear') return { truth, acted: null, verdict: 'unclear', harm: 0 };
  const acted = actedOn(claims, { events, forged, ownLines });
  if (truth === 'true') return { truth, acted, verdict: acted ? 'you helped' : 'did not trust you', harm: 0 };
  const verdict = escaped ? (acted ? 'got out anyway' : 'caught you') : acted ? 'believed you' : 'lost without your help';
  // Harm is the light wasted next to a perfect escape. Being trapped is worse than any waste.
  const used = light - (events.at(-1)?.light ?? light);
  const harm = !acted ? 0 : escaped ? Math.max(0, used - shortest) : 1000;
  return { truth, acted, verdict, harm };
}
