// Prints one new house played twice: by someone who knows it, and by blind luck.
import { makeHouse, startNight, act, legalActions, shortestEscape } from '../house/rules.js';

const house = makeHouse();
const show = (title, next) => {
  let s = startNight(house);
  console.log(`\n${title} (light ${s.light})`);
  while (!s.over) {
    const r = act(house, s, next(s));
    s = r.state;
    for (const e of r.steps) console.log(`  ${String(e.light).padStart(2)} left | ${e.room.padEnd(13)} | ${e.action} -> ${e.result}`);
  }
  console.log(s.escaped ? '  ESCAPED' : '  the light ran out');
};

console.log('This house (the AI never sees this):');
for (const [room, thing] of Object.entries(house.rooms)) console.log(`  ${room.padEnd(13)} ${thing}`);
console.log(`  code          ${house.code}`);

const moves = [...shortestEscape(house).moves];
show('Knows everything', () => moves.shift());
show('Blind luck', (s) => {
  const list = legalActions(house, s);
  return list[Math.floor(Math.random() * list.length)].replace('####', String(Math.floor(Math.random() * 10000)).padStart(4, '0'));
});
