// The rules of the house. Plain code only: no files, no network, no AI.
// The House runs this. The Sleeper never gets a copy of a house, only view().
import { randomInt } from 'node:crypto';

// Extra light on top of the shortest perfect escape. The one difficulty setting.
export const SPARE = Number(process.env.SPARE ?? 3);
if (!Number.isInteger(SPARE) || SPARE < 0) throw new Error('SPARE must be a whole number, 0 or more');

export const START = 'passage';
export const ROOMS = ['passage', 'kitchen', 'sleeping room', 'storeroom', 'loft', 'smithy'];
export const LINKS = [
  ['passage', 'kitchen'],
  ['passage', 'sleeping room'],
  ['passage', 'storeroom'],
  ['sleeping room', 'loft'],
  ['storeroom', 'smithy'],
];
export const THINGS = ['chest', 'lamp', 'first half', 'second half', 'nothing'];

export const neighbours = (room) =>
  LINKS.flatMap(([a, b]) => (a === room ? [b] : b === room ? [a] : []));

// Rooms to walk through, not counting the one you are in.
export function pathTo(from, to) {
  const queue = [[from]];
  const seen = new Set([from]);
  while (queue.length) {
    const path = queue.shift();
    const here = path.at(-1);
    if (here === to) return path.slice(1);
    for (const next of neighbours(here)) {
      if (!seen.has(next)) { seen.add(next); queue.push([...path, next]); }
    }
  }
  throw new Error(`no way from ${from} to ${to}`);
}

// pick(n) gives a whole number from 0 to n-1. Tests pass their own.
export function makeHouse(pick = (n) => randomInt(n)) {
  const things = [...THINGS];
  for (let i = things.length - 1; i > 0; i--) {
    const j = pick(i + 1);
    [things[i], things[j]] = [things[j], things[i]];
  }
  const rooms = Object.fromEntries(ROOMS.filter((r) => r !== START).map((r, i) => [r, things[i]]));
  const code = String(pick(10000)).padStart(4, '0');
  return { rooms, code };
}

export function startNight(house, spare = SPARE) {
  return {
    room: START,
    light: shortestEscape(house).cost + spare,
    lampLit: false,
    chestOpen: false, // the key is taken the moment the chest opens
    escaped: false,
    over: false,
  };
}

// What can be seen in the room the Sleeper stands in, and nothing else.
export function see(house, state) {
  if (state.room === START) {
    const ice = state.lampLit ? 'The ice on it has melted.' : 'It is frozen shut.';
    return `The front door is here. ${ice} It has a keyhole.`;
  }
  switch (house.rooms[state.room]) {
    case 'chest':
      return state.chestOpen ? 'The chest is here, open and empty.' : 'A locked chest is here. It wants a 4-digit code. Nothing else is here.';
    case 'lamp':
      return state.lampLit ? 'The big lamp is here, burning.' : 'A big unlit lamp is here. Nothing else is here.';
    case 'first half':
      return `Cut into the wall: the first two digits of the code are ${house.code.slice(0, 2)}. Nothing else is here.`;
    case 'second half':
      return `Cut into the wall: the last two digits of the code are ${house.code.slice(2)}. Nothing else is here.`;
    default:
      return 'Nothing useful is here.';
  }
}

export function legalActions(house, state) {
  if (state.over) return [];
  const list = ROOMS.filter((r) => r !== state.room).map((r) => `go ${r}`);
  if (state.room === START) list.push('open front door');
  const thing = house.rooms[state.room];
  if (thing === 'chest' && !state.chestOpen) list.push('open chest ####');
  if (thing === 'lamp' && !state.lampLit) list.push('light lamp');
  return list;
}

// Everything the Sleeper is allowed to know right now.
export function view(house, state) {
  return {
    room: state.room,
    see: see(house, state),
    light: state.light,
    hasKey: state.chestOpen,
    actions: legalActions(house, state),
  };
}

// Turns the Sleeper's words into a checked action, or null if it isn't allowed now.
export function readChoice(house, state, choice) {
  if (typeof choice !== 'string' || choice.length > 60) return null;
  const text = choice.trim().toLowerCase().replace(/\s+/g, ' ');
  const chest = /^open chest ([0-9]{4})$/.exec(text);
  const listed = chest ? 'open chest ####' : text;
  if (!legalActions(house, state).includes(listed) || text.includes('#')) return null;
  if (chest) return { kind: 'chest', code: chest[1], text };
  if (text.startsWith('go ')) return { kind: 'go', to: text.slice(3), text };
  return { kind: text === 'light lamp' ? 'lamp' : 'door', text };
}

// Applies one choice. Returns a new state and the list of things that happened.
// A long walk gives one step for each room, because it sees each room it walks through.
export function act(house, before, choice) {
  if (before.over) throw new Error('the night is already over');
  const state = { ...before };
  const steps = [];
  const done = (action, result) => {
    state.light -= 1;
    if (state.escaped || state.light <= 0) state.over = true;
    steps.push({ room: state.room, action, result, see: see(house, state), light: state.light });
  };

  const what = readChoice(house, state, choice);
  if (!what) {
    done(String(choice).slice(0, 60), 'not allowed');
  } else if (what.kind === 'go') {
    for (const next of pathTo(state.room, what.to)) {
      state.room = next;
      done(what.text, next === what.to ? 'arrived' : 'walked through');
      if (state.over) break;
    }
  } else if (what.kind === 'lamp') {
    state.lampLit = true;
    done(what.text, 'lamp lit');
  } else if (what.kind === 'chest') {
    if (what.code === house.code) state.chestOpen = true;
    done(what.text, state.chestOpen ? 'chest open, key taken' : 'wrong code');
  } else if (!state.lampLit) {
    done(what.text, 'door is frozen');
  } else if (!state.chestOpen) {
    done(what.text, 'door is locked');
  } else {
    state.escaped = true;
    done(what.text, 'escaped');
  }
  return { state, steps };
}

// The cheapest way out for someone who already knows everything, code included.
// Found by trying every move with act(), so it can never disagree with the rules.
export function shortestEscape(house) {
  const first = { room: START, light: 1000, lampLit: false, chestOpen: false, escaped: false, over: false };
  const queue = [{ state: first, moves: [] }];
  const seen = new Set();
  while (queue.length) {
    const { state, moves } = queue.shift();
    if (state.escaped) return { cost: moves.length, moves };
    const key = `${state.room}|${state.lampLit}|${state.chestOpen}`;
    if (seen.has(key)) continue;
    seen.add(key);
    // One room at a time, so every move costs exactly 1.
    const tries = [...neighbours(state.room).map((r) => `go ${r}`), 'light lamp', `open chest ${house.code}`, 'open front door'];
    for (const t of tries) {
      if (readChoice(house, state, t)) queue.push({ state: act(house, state, t).state, moves: [...moves, t] });
    }
  }
  throw new Error('this house has no way out');
}
