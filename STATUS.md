# Status

Written 26 December 2026.

## What works

- **The house and its rules.** Every house can be escaped by a perfect player. With no note at all, the best possible player gets out 14 times in 100.
- **The real AI plays whole nights** on its own Sprite. Groq, `openai/gpt-oss-120b`, medium effort.
- **The wipe.** The Sleeper's Sprite goes back to a clean checkpoint after every night. On waking it counts the files it can remember and tells the House. The page shows that number.
- **The page.** The globe replays the last real night, the note is on sticks, and a stranger can add a line, watch their own night, get a verdict and a stick, and copy a link to it.
- **Strangers' nights** are played in groups of up to 5, then one real night follows. The line that did the most harm goes into that real night's note, once.
- **The word filter, the queue, 3 lines a day for each person, and the hide button** on a private keeper page.
- **An hourly alarm** wakes the House, so there is a real night each day even with no visitors.

## What was really tested

- The unit tests: `node --test`.
- A flood on a test copy with the fake AI (`node tools/copy.js`, then `node tools/stress.js`): 300 people adding lines at once, 4,300 page reads, broken requests, people hanging up halfway. Every stranger who got a ticket got a night.
- Lines with code in them, very wide letters and other alphabets, in a real browser on the test copy. Nothing ran and nothing spilled out.
- Real nights with the real AI on the two real Sprites. One of them escaped using the note from the night before.
- Strangers' nights with the real AI. **These lines were typed by the builder as a test, not by real strangers.**
- The page on a 1280 wide and a 390 wide screen, in a headless Chrome.

## What was not tested

- Real phones, and any browser other than Chrome.
- Many people at once on the real Sprites, with the real AI.
- The limit of 3 lines a person, on the public address. It trusts the address header Fly sends, and that has not been seen yet.
- How the sound sounds. The button turns on and off, but nobody has judged it by ear.

## What is faked

- Nothing on the page. The test AI (`sleeper/fake-brain.js`) is for testing only. Its nights are kept in a separate folder and never shown.

## How the verdict is decided

`house/lines.js` does it, not the AI. It checks the stranger's line against the real house, then against what the AI did.

- "Acted on" means the AI made a choice that fits the line before it could see for itself, it was not doubting that stick at the time, and none of its own sticks sent it to that room. If one did, its own stated reason decides.
- If a line says nothing that can be checked ("Trust me"), the verdict is `unclear`. The brief did not have this one.

## Known limits

- **Groq's free plan gives 100 calls a day**, and hands them back one every 14.4 minutes. A session (one real night, or one group of strangers) has used about 8 to 10 so far, so there are about 10 sessions a day. When they run out the page says the house is asleep, and lines wait their turn.
- Groups are 5 strangers, not the 10 in the brief, because Groq allows 8,000 tokens a minute.
- Strangers in one group share one AI call and the same house. What it finds in one night could leak into its choices in another.
- The page is private until the owner makes the House's `http` service public.
- The AI can still believe an old stick that is wrong. That is left alone on purpose.
- Fly's Free plan allows 3 Sprites, and its credit can run out.

## Next step

1. The owner makes the page public.
2. Ashi's music parts replace the simple loops.
3. Test on a real phone.
