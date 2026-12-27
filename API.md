# What the page can ask

All text is safe to show as text, never as HTML. Hidden lines come as `(hidden)`.

## GET /api/home

| Field | What it is |
|---|---|
| `test` | `true` on a test copy, where no real AI plays |
| `awake` | A night is going on now |
| `count` | Nights so far |
| `sticks` | The four it cut last: `{ text, rumour }`. `rumour` is a rumour's id, or `null` |
| `nights` | The last 40, newest first. See below |
| `rumours` | Every living rumour, oldest life first. See below |
| `longest` | The rumour that lived longest ever, or `null` |
| `waiting`, `open` | Lines in the queue, and whether the box takes more |
| `callsLeft`, `sleepsFor` | AI calls left of 100, and milliseconds until the next night can be paid for |
| `nextQuietNightIn` | Milliseconds until a night comes by itself with nobody waiting |

**A night:** `number`, `at` (ms), `oil`, `went` (one or two rooms), `found`, `why`, `uses` and `doubt` (stick numbers from 1, or 0), `doubtRumour` (the rumour on the doubted stick, or `null`), `woke` and `left` (sticks), `added` (which stick a person cut that night, or `null`), `by` (`stranger`, `keeper` or `builder`), `rumours` (what became of each), `filesBefore`, `filesAfter`, `markerGone`, `wipe` (`clean`, `failed`, `not confirmed` or `going on`).

**What became of a rumour that night:** `rumour`, `wokeAs`, `fate` (`word for word`, `changed` or `gone`), `wording`, `doubted`, `obeyed`, `cost` (it sat in the dark while the oil was in the room the rumour kept it out of), `moved` (`null`, or `{ from, to, old, new }` when it now names another room).

**A rumour:** `id`, `ticket` (for the link `/v/ticket`), `by`, `line` (as first cut), `wording` (now), `lived` (nights), `alive`, `born` (night number), `obeyed`, `doubted`, `darkBecauseOfIt` (nights).

## POST /api/line

`{ line, key }`. `key` is any 8 to 64 letters the page makes up for this try, so that sending twice makes one ticket. Gives `{ id }`, or `{ problem }` in plain words with status 400.

## GET /api/line/:id

`line`, `by` and `state`:

- `waiting`: `ahead`, `awake`, `sleepsFor`
- `tonight`: it is on a stick right now
- `told`: `rumour` and `nights`, its whole life so far, each with `number`, `at` and what became of it
- `broken`: three nights with it went wrong

## The keeper's page

`/keeper/<key>`: a box for the keeper's own line, and hide buttons for people's lines and the AI's words.
