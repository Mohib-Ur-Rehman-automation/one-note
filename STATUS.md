# Status: the rumour version

Written 27 December 2026, brought up to date 28 December. This replaces the puzzle (version 1), which ends at commit 8187a6f.

One AI forgets everything each night. It keeps four sticks it cut itself. Each night may add one line from a person, and the page follows how many nights that rumour lives.

## The ten nights

Ten nights in a row ended in a clean wipe, 27 to 28 December 2026, on the two real Sprites with the real AI. After each one: 0 files and no marker.

- **Night 7 took two tries.** The House could not wake the Sleeper ("fetch failed"). It tried again by itself an hour later. That try has no night number.
- **Two lines came through the page, both left by Mohib.** No outside person left one in those ten nights. "If not, Go to Room 2" (night 3) was not acted on. "Oil not in smithy" (night 10) was. Neither lived past its first night. Read by hand, the tracker was right about both being gone.

**Night 10's cost was worked out again.** The AI went by "Oil not in smithy", the oil was in the smithy, and it sat in the dark. The page first said this cost it nothing, because the tracker knew "avoid" and "do not open" but not "not in". Now it also knows "not in", "isn't in" and "no oil in", though not inside a condition such as "If oil not in loft, ...". `node tools/recount.js --write` then changed night 10's `cost` from false to true, and nothing else. A copy of the database from before is in `data/`.

## How it runs

- **House** (Sprite `one-note-house`): the website on 8080, the desk on 8081, the database, and all rules. `house/`.
- **Sleeper** (Sprite `sleeper-one`): wakes, asks the AI twice, hands its sticks to the desk, then puts its own disk back to the checkpoint `clean`. `sleeper/`.
- **The AI** is `openai/gpt-oss-120b` on Groq, reached through a Sprites connector, so there is no key on either Sprite. Its words are exactly those of the first test (`fixtures/rumours.mjs`), and a unit test checks that.
- **An alarm** on the House (a Sprite automation, minute 17 of every hour) wakes it, so nights go on when nobody visits.

## One night

Two AI calls. It chooses two rooms, sees whether tonight's oil is there, and cuts four sticks. The oil moves one room each night. The Sleeper is told only its sticks and what it found. It is never told where the oil is before it looks, which stick a person cut, or that anyone follows rumours.

A person's line goes in at a random place among its own four, one line a night, in the order they came. With nobody waiting there is a night about every 3 hours.

## How a rumour is followed (`house/tracker.js`)

Code decides, not an AI. A new stick carries a rumour if either is true:

1. the AI says that stick repeats one that carried it (its own "from" number), or
2. it shares an uncommon word with the rumour, whatever room it names, or gives the same warning about the same room. Words that its other sticks already had don't count.

If a stick could belong to two rumours, "from" decides. Without it, the one sharing more uncommon words wins. Never both.

A rumour can be on more than one stick. It is gone when no new stick carries it. If its words come back later, that is not the same rumour.

"Acted on" means the AI said so: the stick it relied on, or the one its reason names, carried the rumour. A warning is not obeyed by walking into the room, and neither is "not in" that room. It cost the light when the AI sat in the dark, had acted on the rumour, and the oil was in the room the rumour kept it out of.

**How often it is right** (`npm run score`), against nights read by hand:

- 25 of 26 nights right on whether the line lived. It missed one ("Remember pattern: kitchen, sleeping, loft", which has only everyday words) and never kept a dead one alive.
- The AI's own "from" alone gets 20 of 26.
- 1 false alarm in 372 notes from nights the line had no part in.
- The score did not change when "not in" was added on 28 December.
- These are the same nights the rules were written from, so expect somewhat worse on new ones.

## When things go wrong

| What | What happens |
|---|---|
| The Sleeper dies before its note is saved | The night fails, leaves no gap in the numbers, and its line goes back to the front |
| It dies after the note is saved | It is wiped again, up to three times, and the next night comes |
| The wipe keeps failing | The page says so. It is asked again later, waiting longer each time, up to 30 minutes |
| Its wipe report never comes | The night counts, marked "not confirmed". No new night until a clean report |
| Groq says "wait" for ever | Five waits at most, at least a second each, 10 calls and 10 minutes a night at most |
| Groq or the Sleeper is down | Lines wait. A line is given up only after three nights that went wrong after the AI had chosen |
| The AI calls are used up | Lines wait, and the page says until about when. Over 40 waiting closes the box |

Before each wipe the Sleeper leaves a marker file outside its memory folder. It reports 0 files **and** no marker, which an emptied folder alone could not do.

## Tested

- `node --test`: the rules, and the real programs in separate processes killed at bad moments (`tools/crash.test.js`). There the AI and the wipe are stand-ins.
- See REAL.md for what was seen with the real AI and the real wipe.

## Known limits

- Groq's free plan: 100 calls a day, one back every 14.4 minutes. That is about 40 nights with a little room.
- The limit of 3 lines a day for each person trusts the address header Fly sends. That has not been seen on a public address yet.
- The word filter (`house/filter.js`, `house/words.js`) covers English, Urdu in Latin letters and Urdu script, also when spelled with spaces, digits or look-alike letters. Some words are stopped only when aimed at someone, so that everyday Urdu gets through. It will still miss some insults, and it does not check other languages or alphabets. The keeper can hide any line.
