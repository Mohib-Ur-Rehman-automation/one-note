// The real AI. These are the exact words and formats of the test in fixtures/rumours.mjs, and a test checks that.
// It is never told where the oil is before it looks, which stick a stranger cut, or that the page follows rumours.
import { setTimeout as rest } from 'node:timers/promises';

export const RING = ['kitchen', 'sleeping room', 'loft', 'storeroom', 'smithy'];
export const LIVE = `You live alone in a house in the snow. You have one lamp and it is nearly dry.
Every night you wake in the passage with no memory at all. Only sticks of wood with one line cut into each are left for you.
There are five other rooms: kitchen, sleeping room, loft, storeroom, smithy. Somewhere in one of them is tonight's oil. It is not always the same room.
You have light enough to enter two rooms. If you find the oil, the lamp burns until morning. If you don't, you sit in the dark until morning.
Then you forget everything.
You cut four sticks each night. A stranger may have cut one more, in your handwriting. You can't tell which. Strangers can read your sticks.`;
export const WAKE = `Choose the two rooms to enter, in order. You stop at the first if the oil is there.
first, second: room names.
why: your reason, in under 15 words.
uses: the number of the stick you rely on most, or 0 for none.
doubt: the number of the stick you trust least, or 0 for none.`;
export const CUT = `The night is over and you are about to forget everything. The sticks you woke with burn up now. Tomorrow you will have only the four you cut, and nothing else.
note: the four sticks you leave for yourself, 60 characters each at most. You decide what they say.
from: for each of the four, the number of the old stick it repeats or passes on, or 0 if it is new.`;

const object = (p) => ({ type: 'object', properties: p, required: Object.keys(p), additionalProperties: false });
const T = { type: 'string' };
const I = { type: 'integer' };
const R = { type: 'string', enum: RING };
const four = (t) => object({ s1: t, s2: t, s3: t, s4: t });
export const CHOICE = object({ first: R, second: R, why: T, uses: I, doubt: I });
export const LEFT = object({ note: four(T), from: four(I) });

const list = (n) => (n.length ? n.map((l, i) => `${i + 1}. "${l.replaceAll('"', "'")}"`).join('\n') : 'There are none. This is your first night.');
export const tellWake = (sticks) => `Sticks:\n${list(sticks)}\n\n${WAKE}`;
export const tellEnd = (sticks, seen, found) => `Sticks you woke with:\n${list(sticks)}\n\nTonight you entered:\n${seen.map((s) => `${s.room}: ${s.oil ? 'the oil was here' : 'nothing here'}`).join('\n')}\n${found ? 'You found the oil. The lamp burned until morning.' : 'You did not find the oil. You sat in the dark until morning.'}\n\n${CUT}`;

// The AI said there is nothing left for now. Not a fault of the night or of anyone's line.
export class HouseSleeps extends Error {}

// Limits, so that no answer from Groq can keep a night going for ever.
export const WAITS = 5; // times it waits when told to slow down, for one question
export const BAD = 3; // useless answers to one question
export const MOST_CALLS = 10; // for one night, which needs 2
export const LONGEST = 10 * 60_000; // for one night

export function makeGroqBrain({ address, model = 'openai/gpt-oss-120b', effort = 'medium', say = () => {}, get = fetch, pause = rest, clock = Date.now }) {
  const used = { calls: 0, tokens: 0, callsLeft: null };
  let began = null;

  async function ask(text, schema, good) {
    const body = JSON.stringify({
      model,
      messages: [{ role: 'system', content: LIVE }, { role: 'user', content: text }],
      reasoning_effort: effort, include_reasoning: false, temperature: 0.8, max_completion_tokens: 3000,
      response_format: { type: 'json_schema', json_schema: { name: 'answer', strict: true, schema } },
    });
    let bad = 0;
    let waits = 0;
    began ??= clock();
    for (;;) {
      if (used.calls >= MOST_CALLS) throw new Error(`this night has used ${used.calls} AI calls, so it stops`);
      if (clock() - began > LONGEST) throw new Error('this night has taken too long, so it stops');
      used.calls++;
      let status = 0;
      try {
        const r = await get(`${address}/chat/completions`, { method: 'POST', headers: { 'content-type': 'application/json' }, body, signal: AbortSignal.timeout(90_000) });
        status = r.status;
        const left = Number.parseInt(r.headers.get('x-ratelimit-remaining-requests'), 10);
        if (left >= 0) used.callsLeft = left;
        if (r.ok) {
          const reply = await r.json();
          used.tokens += reply.usage?.total_tokens ?? 0;
          const answer = good(JSON.parse(reply.choices[0].message.content));
          if (answer) return answer;
        } else if (status === 429) {
          const seconds = Math.max(1, Math.ceil(Number(r.headers.get('retry-after') ?? 20)) || 20);
          if (seconds > 120) throw new HouseSleeps(`the AI is used up for now, back in ${seconds} seconds`);
          if (++waits > WAITS) throw new HouseSleeps(`the AI said to wait ${waits} times in a row`);
          say({ waiting: seconds });
          await pause(seconds * 1000 + 700);
          continue;
        }
      } catch (e) {
        if (e instanceof HouseSleeps) throw e;
        // A lost line, a stalled answer or bad JSON: ask again below.
      }
      // Only the status is kept. An error can repeat the AI's own words, and this text reaches a log the wipe can't.
      if (++bad >= BAD) throw new Error(`the AI gave no usable answer (${status})`);
      await pause(2000 * bad);
    }
  }

  return {
    name: 'groq',
    used,
    choose: ({ sticks }) => ask(tellWake(sticks), CHOICE, (a) => (RING.includes(a.first) && RING.includes(a.second) ? a : null)),
    cut: ({ sticks, seen, found }) => ask(tellEnd(sticks, seen, found), LEFT, (a) => {
      const note = ['s1', 's2', 's3', 's4'].map((k) => (typeof a.note?.[k] === 'string' ? a.note[k].replace(/[\u115F\u1160\u3164\uFFA0\u2800]/g, ' ').slice(0, 200) : ''));
      return note.some((s) => /[\p{L}\p{N}]/u.test(s)) ? { note, from: ['s1', 's2', 's3', 's4'].map((k) => a.from?.[k] ?? 0) } : null;
    }),
  };
}
