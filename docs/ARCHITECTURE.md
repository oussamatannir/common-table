# Architecture

The [README](../README.md#how-it-works) has the overview. This page covers the parts, the data that moves between them, the rules in the database and the reasons behind the main choices.

## The parts

| Part | Job |
| --- | --- |
| `src/db/sql/` | The database itself, in nine numbered files plus the questions |
| `src/db/actions.ts` | Every action a screen can ask for, as SQL |
| `src/db/session.ts` | The one door to the database: a transaction, a person, a role, and a record of each statement |
| `src/db/database.ts` | The question box, the map and **Try to break it** |
| `src/db/worker.ts` | Runs PostgreSQL away from the screen and saves after each change |
| `src/db/client.ts` | The screen's side: starts the worker, allows one tab at a time, recovers from a damaged copy |
| `src/contract.ts` | The agreement between the two sides: each action, what it needs and what it returns |
| `src/ui/` | The screens, in React. [Its own README](../src/ui/README.md) explains how to add one |

Outside `src/`: `public/meals/` holds the photos and `tests/` plays the app in a browser. `credits.html` is filled from [photo-credits.md](photo-credits.md) at build time. `vercel.json` holds the security headers of the live site, and `npm start` sends the same ones.

## The database files

They run in this order, in one transaction, the first time someone opens the site.

| File | What it adds |
| --- | --- |
| `01_schema.sql` | Tables, with the checks and links that belong to them |
| `02_functions.sql` | Small helpers, such as the demo's "today" and who is asking |
| `03_views.sql` | Everything that can be worked out: calories, cost, allergens, portions left |
| `04_rules.sql` | Triggers and functions that refuse, count and fill |
| `05_security.sql` | Roles, permissions and row level security |
| `06_ingredients.sql` to `09_week.sql` | The demo: ingredients, people, meals and this week's plans |

[schema.md](schema.md) draws the 17 tables and says what each one holds.

## What happens when Maya plans a meal

```mermaid
flowchart TD
  U[Maya chooses a meal] --> M[One message to the worker: placeMeal]
  M --> T[A transaction begins. Person 1, role app_dietitian]
  T --> P{May this role write this row?}
  P -- no --> X[Rolled back, code and reason to the screen]
  P -- yes --> A{Allergy rule}
  A -- clash --> X
  A -- safe --> C[(Committed, then saved to IndexedDB)]
  C --> N[The database announces: plan_entry changed]
  N --> R[Every open part of the screen reads again]
```

The screens never decide whether something is allowed. They send the action and show the answer. The statements are recorded on the way, which is what **Behind this screen** shows.

## The rules

| Rule | How | Code |
| --- | --- | --- |
| A meal with one of the client's allergens cannot be planned or cooked | Trigger | `CT001` |
| A changed recipe or a new allergy cannot make a planned meal unsafe | Trigger | `CT001` |
| Cooking cannot start unless the whole recipe is in stock | Trigger | `CT002` |
| A ticket only moves along its allowed steps, and closed days stay closed | Trigger | `CT003` |
| A dietitian cannot have two visits at the same time | Exclusion constraint | `23P01` |
| Stock and recipe amounts cannot go negative | Check constraint | `23514` |
| A meal that is on a plan cannot be deleted | Foreign key | `23001` |
| The kitchen cannot read weights | Permissions | `42501` |
| A client who asks for someone else's rows gets none | Row level security | no error, 0 rows |

`CT` codes belong to this project. The others are PostgreSQL's own.

## The roles

| Role | Sees | Changes |
| --- | --- | --- |
| `app_dietitian` | Their own clients and everything about them | Plans, notes, answers to visit requests, messages, meals they wrote |
| `app_client` | Their own rows | Swaps, skips, notes, today's weight, visit requests, messages |
| `app_kitchen` | Tickets and stock | Ticket status, stock, deliveries |
| `app_reader` | Every table, but not the text of messages | Nothing |

PostgreSQL documents [row level security](https://www.postgresql.org/docs/current/ddl-rowsecurity.html) and [triggers](https://www.postgresql.org/docs/current/plpgsql-trigger.html) well.

## The question box

It is the only place that runs SQL typed by a visitor, so it has several layers:

1. The role `app_reader` may only read.
2. The transaction is read-only and always rolled back.
3. The text is placed inside a `select`, so only a query fits there. `reset role`, `commit` or `delete` are syntax errors, and a second statement is refused.
4. The function that could change the current person is taken away from every role.
5. After 3 seconds the worker is stopped and a new one opens the saved data.

Answers are shown as plain text, so markup in them never runs. `src/db/database.test.ts` tries 22 ways around these layers.

## Why it is built this way

- **PostgreSQL in the browser.** Visitors can try a real database without an account, and there is no server to pay for or protect. The cost is a first download of about 6 MB, and that data stays in one browser.
- **Rules in the database, not in the screens.** A new screen or a mistake in one cannot get around them. "Try to break it" sends its statements straight to the database for that reason.
- **Calories and cost are computed, never stored.** Views work them out from the recipe. Change an amount and every number follows.
- **A plan entry is the kitchen ticket.** One row is both, so the plan and the kitchen cannot disagree. Planned meals count as reserved stock, and starting to cook takes the ingredients out.
- **Its own worker instead of PGlite's.** One message per action keeps the back and forth low, and error codes such as `CT001` arrive intact.
- **No live queries.** In testing, PGlite's live queries ignored row level security when they refreshed. Here the database announces which table changed, and each screen reads again under its own role.
- **One tab at a time.** Two copies of PostgreSQL writing to the same saved files would damage them, so a second tab asks before it takes over.
- **The demo has its own calendar.** Each first visit starts on the Wednesday of the current week, with two finished days behind it. Rules read the demo's date, so **Next day** moves everything together.
- **A changed database rebuilds itself.** A short code worked out from the SQL files is saved with the data. If the files change, an old copy is replaced by a fresh demo.

## Security

[SECURITY.md](../SECURITY.md) says how to report a problem and which parts are worth a look. The live site allows scripts, styles, pictures and connections only from itself, and the browser tests fail if a page contacts any other site.
