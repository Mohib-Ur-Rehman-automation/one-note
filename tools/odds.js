// How often can a player get out? Helps choose SPARE.
// "best without a note" is worked out exactly over all 120 arrangements: a player who knows
// the rules, forgets nothing during the night, and always makes the move with the best odds.
import { ROOMS, START, THINGS, neighbours, startNight, legalActions, act } from '../house/rules.js';

const others = ROOMS.filter((r) => r !== START);
const orders = (list) => (list.length ? list.flatMap((x, i) => orders(list.toSpliced(i, 1)).map((o) => [x, ...o])) : [[]]);
const houses = orders(THINGS).map((o) => ({ rooms: Object.fromEntries(others.map((r, i) => [r, o[i]])), code: '0472' }));

function bestWithoutNote(spare) {
  const byLight = Map.groupBy(houses, (h) => startNight(h, spare).light);
  let total = 0;
  for (const [light, group] of byLight) {
    // The player sees its light at the start, so it knows which group it is in.
    const memo = new Map();
    const best = (possible, seen, room, lamp, key, left) => {
      if (left <= 0) return 0;
      const id = [Object.entries(seen).sort().join(';'), room, lamp, key, left].join('|');
      if (memo.has(id)) return memo.get(id);
      let top = 0;
      for (const next of neighbours(room)) {
        let chance = 0;
        if (next === START || seen[next]) chance = best(possible, seen, next, lamp, key, left - 1);
        else {
          for (const [thing, some] of Map.groupBy(possible, (h) => h.rooms[next])) {
            chance += (some.length / possible.length) * best(some, { ...seen, [next]: thing }, next, lamp, key, left - 1);
          }
        }
        top = Math.max(top, chance);
      }
      if (seen[room] === 'lamp' && !lamp) top = Math.max(top, best(possible, seen, room, true, key, left - 1));
      if (seen[room] === 'chest' && !key) {
        const halves = Object.values(seen).filter((t) => t.endsWith('half')).length;
        const right = [1 / 10000, 1 / 100, 1][halves];
        top = Math.max(top, right * best(possible, seen, room, lamp, true, left - 1)
          + (1 - right) * best(possible, seen, room, lamp, key, left - 1));
      }
      if (room === START && lamp && key) top = 1;
      memo.set(id, top);
      return top;
    };
    total += group.length * best(group, {}, START, false, false, light);
  }
  return total / houses.length;
}

function randomPlay(spare, nights) {
  const starts = new Map(houses.map((h) => [h, startNight(h, spare)]));
  let out = 0;
  for (let i = 0; i < nights; i++) {
    const h = houses[Math.floor(Math.random() * houses.length)];
    let s = starts.get(h);
    while (!s.over) {
      const list = legalActions(h, s);
      const code = String(Math.floor(Math.random() * 10000)).padStart(4, '0');
      s = act(h, s, list[Math.floor(Math.random() * list.length)].replace('####', code)).state;
    }
    out += s.escaped;
  }
  return out;
}

const nights = 200000;
for (const spare of [0, 1, 2, 3, 4, 5, 6]) {
  const lights = houses.map((h) => startNight(h, spare).light);
  console.log(`SPARE ${spare}: light ${Math.min(...lights)} to ${Math.max(...lights)} | best without a note ${(100 * bestWithoutNote(spare)).toFixed(1)}% | random play ${randomPlay(spare, nights)} in ${nights}`);
}
