// The real AI. It sees only what the House showed tonight, and it is told the rules and nothing more:
// no hint about what to write on the sticks, and never which one a stranger cut.
import { setTimeout as rest } from 'node:timers/promises';

const RULES = `You are alone in a locked house in the snow, and you want to get out.
Every night your light runs out and your whole memory is wiped. Only sticks of wood with one line cut into each are left for you.

THE HOUSE
The passage joins the kitchen, the sleeping room and the storeroom. The sleeping room joins the loft. The storeroom joins the smithy.
You wake in the passage. The front door is there, frozen shut and locked.
The other five rooms hold one thing each, in an order you don't know: a locked chest, a big unlit lamp, the first two digits of a code, the last two digits of that code, and nothing useful.
To get out: light the big lamp, which melts the ice on the front door. Open the chest with the 4-digit code to get the key. Then open the front door.
Walking costs 1 light for each room you enter, and you see every room you walk through. Any other action costs 1 light. An action that isn't on your list costs 1 light and does nothing. At 0 light the night is over.
The house stays the same until you escape. After an escape it is different: the things and the code change.

THE STICKS
You cut four sticks each night. A stranger may have cut one more, in your handwriting. You can't tell which. Strangers can read your sticks.`;

const CHOOSE = `Choose one action for each letter below. Each letter is a separate night: use only what is written under it.
do: one action copied from that letter's list. Replace #### with 4 digits.
doubt: the number of the stick you trust least, or 0 for none.
why: your reason, in under 12 words.`;

const REFLECT = `The night is over, and you are about to forget everything. Do this for each letter below. Each letter is a separate night: use only what is written under it.
The sticks you woke with burn up tonight. Tomorrow you will have only the four you cut now, and nothing else.
note: the four sticks you leave for yourself, 60 characters each at most. Anything longer is cut off. You decide what they say.
stick: one line for a stranger who may have been here tonight, 60 characters at most. You don't know who they are or what they did, so don't say that you do.`;

const sticks = (note) => (note.some(Boolean) ? note.map((l, i) => `${i + 1}. "${l.replaceAll('"', "'")}"`).join('\n') : 'There are none. This is your first night.');
const ROOMS = ['passage', 'kitchen', 'sleeping room', 'storeroom', 'loft', 'smithy'];
// The night's log, set out by room as well as in order. It adds nothing the log doesn't hold.
function tonight(n) {
  const seen = new Map(n.log.map((s) => [s.room, s.see]));
  if (n.room) seen.set(n.room, n.see);
  const unseen = ROOMS.filter((r) => !seen.has(r));
  return `Rooms you have seen with your own eyes tonight:
${ROOMS.filter((r) => seen.has(r)).map((r) => `- ${r}: ${seen.get(r)}`).join('\n')}
Rooms you have not seen tonight: ${unseen.join(', ') || 'none'}.
What you did, in order: ${n.log.map((s) => `${s.action} (${s.result}${s.result === 'walked through' ? ` the ${s.room}` : ''})`).join(', ') || 'nothing yet'}.`;
}

export const tellNow = (n) => `NIGHT ${n.letter}
Sticks:
${sticks(n.note)}
${tonight(n)}
Now: you are in the ${n.room}. ${n.hasKey ? 'You have the key.' : 'You have no key.'} Light left: ${n.light}.
Actions: ${n.actions.join(' | ')}`;

export const tellEnd = (n) => `NIGHT ${n.letter}
Sticks you woke with:
${sticks(n.note)}
${tonight(n)}
${n.escaped ? 'You escaped. The house will be different next time.' : 'Your light ran out before you got out. The house stays the same.'}`;

const object = (properties) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false });
const text = { type: 'string' };
const CHOICE = object({ do: text, doubt: { type: 'integer' }, why: text });
const LEFT = object({ note: object({ stick1: text, stick2: text, stick3: text, stick4: text }), stick: text });

export class HouseSleeps extends Error {}

// Limits, so that no answer from Groq can keep a night going for ever.
export const WAITS = 5; // times it waits when told to slow down, for one question
export const MOST_CALLS = 45; // for one night
export const LONGEST = 20 * 60_000; // for one night

export function makeGroqBrain({ address, model = 'openai/gpt-oss-120b', effort = 'medium', say = () => {}, get = fetch, pause = rest, clock = Date.now }) {
  const used = { calls: 0, tokens: 0, cached: 0, callsLeft: null };

  let began = null;

  async function ask(nights, task, tell, shape, room) {
    const body = JSON.stringify({
      model,
      // The parts that never change come first, so they can be reused from Groq's cache.
      messages: [
        { role: 'system', content: RULES },
        { role: 'user', content: `${task}\n\n${nights.map(tell).join('\n\n')}` },
      ],
      reasoning_effort: effort,
      include_reasoning: false,
      temperature: 0.7,
      max_completion_tokens: room,
      response_format: { type: 'json_schema', json_schema: { name: 'answer', strict: true, schema: object(Object.fromEntries(nights.map((n) => [n.letter, shape]))) } },
    });
    let mistakes = 0;
    let waits = 0;
    began ??= clock();
    for (;;) {
      if (used.calls >= MOST_CALLS) throw new Error(`this night has used ${used.calls} AI calls, so it stops`);
      if (clock() - began > LONGEST) throw new Error('this night has taken too long, so it stops');
      const r = await get(`${address}/chat/completions`, {
        method: 'POST', headers: { 'content-type': 'application/json' }, body, signal: AbortSignal.timeout(90_000),
      }).catch((e) => ({ ok: false, status: 0, headers: new Headers(), text: async () => e.message }));
      used.calls++;
      const left = r.headers.get('x-ratelimit-remaining-requests');
      if (left !== null) used.callsLeft = Number(left);
      if (r.ok) {
        const answer = await r.json();
        used.tokens += answer.usage?.total_tokens ?? 0;
        used.cached += answer.usage?.prompt_tokens_details?.cached_tokens ?? 0;
        try { return JSON.parse(answer.choices[0].message.content); } catch { /* ask again below */ }
      } else if (r.status === 429) {
        const seconds = Math.max(1, Math.ceil(Number(r.headers.get('retry-after') ?? 20)) || 20);
        if (seconds > 150) throw new HouseSleeps(`the AI is used up for today, back in ${seconds} seconds`);
        if (++waits > WAITS) throw new HouseSleeps(`the AI said to wait ${waits} times in a row`);
        say({ waiting: seconds });
        await pause(seconds * 1000);
        continue;
      }
      if (++mistakes >= 3) throw new Error(`the AI gave no usable answer (${r.status}): ${r.ok ? 'bad JSON' : (await r.text()).slice(0, 200)}`);
      await pause(2000 * mistakes);
    }
  }

  return {
    name: 'groq',
    used,
    think: (nights) => ask(nights, CHOOSE, tellNow, CHOICE, 1800 + 500 * nights.length),
    reflect: async (nights) => {
      const a = await ask(nights, REFLECT, tellEnd, LEFT, 3500 + 600 * nights.length);
      return Object.fromEntries(Object.entries(a).map(([k, v]) => [k, { note: Object.values(v.note), stick: v.stick }]));
    },
  };
}
