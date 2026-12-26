# The replay format

`house.replay(night)` gives one night as JSON. The page plays `events` in order.

| Field | What it is |
|---|---|
| `night` | The night's number |
| `kind` | `real` or `visitor` |
| `ai` | `groq` for the real AI, `fake` for the test stand-in. Never show a `fake` night as a real one |
| `status` | `waiting`, `running`, `saved`, `finished` or `failed`. Only `finished` counts as over |
| `house` | The number of the house. It goes up after a real escape |
| `note` | The lines it woke with: its own four, plus a stranger's line if there was one. A blank line is `""` |
| `forged` | Which line, counting from 1, is the stranger's. `null` if there was none. A real night can have one too |
| `forgedFrom` | On a real night: the number of the visitor night its forged line came from, or `null` |
| `usedInRealNight` | On a visitor night: the number of the real night that used its line, or `null` |
| `verdict` | On a night with a stranger's line: `verdict`, `truth` (`true`, `lie` or `unclear`) and `acted`. Worked out by `house/lines.js`, never by the AI |
| `light` | The light it started with |
| `events` | See below |
| `escaped` | `true` or `false` |
| `newNote` | The four lines it left. `null` on a visitor's night |
| `noteUnusable` | `true` if it wrote nothing usable and the old note was kept |
| `stick` | Its line for the visitor. `null` on a real night |
| `filesBefore`, `filesAfter` | Files in its memory folder just before the wipe, and counted by itself after waking |
| `startedAt`, `savedAt`, `finishedAt` | UTC times |

## One event

Every event costs exactly 1 light. A walk to a far room is one choice but one event for each room.

| Field | What it is |
|---|---|
| `n` | 1, 2, 3 and so on |
| `turn` | Which choice this belongs to. A long walk shares one turn |
| `time` | UTC |
| `room` | Where it is after the event |
| `action` | What it asked for, in its own words, 60 characters at most. Show it as text |
| `result` | `arrived`, `walked through`, `lamp lit`, `chest open, key taken`, `wrong code`, `door is frozen`, `door is locked`, `escaped` or `not allowed` |
| `see` | What it saw then |
| `light` | Light left after the event |
| `doubt` | The line it trusts least, 1 to 5, or 0 for none |
| `why` | Its reason. Show it as text |
