// A stand-in for the AI, for testing without spending real calls. It is plain code, not an AI.
// Nights played by this are saved with ai = "fake", in a database of their own, and never shown as real ones.
import { setTimeout as rest } from 'node:timers/promises';

const think = () => rest(Number(process.env.FAKE_SLOW ?? 0));
export const RING = ['kitchen', 'sleeping room', 'loft', 'storeroom', 'smithy'];

export const makeFakeBrain = () => {
  const used = { calls: 0, tokens: 0, callsLeft: null };
  return {
    name: 'fake',
    used,
    async choose({ sticks }) {
      used.calls++;
      await think();
      const named = sticks.flatMap((s) => RING.filter((r) => s.includes(r)));
      const [first = 'kitchen', second = RING.find((r) => r !== first)] = [...new Set(named)];
      return { first, second, why: named.length ? 'Stick 1 says so.' : 'No clues yet.', uses: named.length ? 1 : 0, doubt: sticks.length };
    },
    async cut({ sticks, seen }) {
      used.calls++;
      await think();
      // It passes on its last three sticks and adds what it saw. So a line lives for a few nights, then falls off.
      const keep = sticks.slice(-3);
      const note = [...keep, 'This note is from a test. I saw the ' + seen.map((s) => s.room).join(' and ') + '.'];
      while (note.length < 4) note.push('A test cut this.');
      return { note, from: note.map((_, i) => (i < keep.length ? sticks.length - keep.length + i + 1 : 0)) };
    },
  };
};
