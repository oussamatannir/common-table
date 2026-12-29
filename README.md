# Common Table

A diet center app where a dietitian, a kitchen and a client share one PostgreSQL database that runs inside your browser tab and refuses unsafe meals by itself.

**Try it: https://common-table-eight.vercel.app/** No account needed. Press **Sit as Maya** to start.

![Maya gives Lina a pasta with walnuts and the database refuses it, a lentil soup is accepted, then the kitchen starts cooking and the ingredients leave the stock](docs/images/play.gif)

**First visit?** Read the [guide](docs/GUIDE.md). **Want to run it?** See [quick start](#quick-start) or the [how-to recipes](docs/HOW-TO.md). **Curious about the code?** See the [architecture](docs/ARCHITECTURE.md).

You pick one of three seats, and a change made in one shows up in the other two. The rules live in the database, so they hold no matter which screen sends the request.

## Features

- **A planner that cannot serve an allergen.** Maya plans each client's week. The database refuses a meal with something the client is allergic to and names the ingredient.
- **Fill the gaps.** One button puts a safe meal in every empty place, close to the daily calorie target.
- **A kitchen that counts.** Rami moves tickets from cooking to served. Starting a meal takes the whole recipe out of stock, or nothing at all.
- **A week the client can change.** Lina swaps a meal for a safe one, skips it, leaves a note, logs her weight, books a visit and writes to Maya.
- **Try to break it.** Eight forbidden actions to run, each with PostgreSQL's real answer and the rule that stopped it.
- **Ask the database.** Fourteen questions in plain English with their SQL, and a box for your own read-only queries.
- **Behind this screen.** On every screen, a drawer shows the SQL that just ran, how long it took and as which role.

## Screenshots

| Pick a seat | A week, planned |
| --- | --- |
| ![Three places set at one table, for Maya the dietitian, Rami in the kitchen and Lina the client](docs/images/welcome.jpg) | ![Seven days with three plates each, calories per day and an empty Sunday dinner](docs/images/week.jpg) |
| **Kitchen service** | **Stock and shopping list** |
| ![Tickets to cook, cooking and ready, with allergies, notes and amounts to weigh out](docs/images/service.jpg) | ![Four ingredients that will run out this week, and a shopping list with its estimated cost](docs/images/stock.jpg) |
| **The client's day** | **Try to break it** |
| ![Three plates for today, one served, one being cooked and one that can still be swapped](docs/images/my-week.jpg) | ![A refused statement with error code CT001, beside the lines of the rule that stopped it](docs/images/break.jpg) |

![Four phone screens: the client's day, a week being planned, a kitchen ticket and an attempt to break a rule](docs/images/phone.jpg)

## Quick start

You need [Node.js](https://nodejs.org) 24 or newer.

```sh
git clone https://github.com/oussamatannir/common-table.git
cd common-table
npm ci
npm run dev
```

Then open http://127.0.0.1:5173/ and press **Sit as Maya**. Press Ctrl + C in the terminal to stop.

## How it works

There is no server. [PGlite](https://pglite.dev), which is PostgreSQL built for the browser, runs in a background worker and saves to the browser's own storage.

```mermaid
flowchart TD
  S[Screen: Maya, Rami or Lina] -- one action --> W[Worker]
  W -- as that person's role --> R{Rules in PostgreSQL}
  R -- refused --> E[Error code and reason on the screen]
  R -- accepted --> D[(Tables, saved in this browser)]
  D -- which table changed --> S
```

This is the heart of the allergy rule, from [04_rules.sql](src/db/sql/04_rules.sql):

```sql
if found then
  raise exception '% contains %. % is allergic to %.',
    clash.meal, lower(clash.ingredient), clash.client, clash.allergen
    using errcode = 'CT001', hint = 'Pick a meal without that allergen.';
end if;
```

| Folder | What it does |
| --- | --- |
| `src/db/sql` | Tables, views, rules, roles and demo data, in PostgreSQL |
| `src/db` | The worker that runs the database, and the actions the screens can ask for |
| `src/ui` | The screens |
| `tests` | The app played in a real browser |

Built with [React](https://react.dev), [TypeScript](https://www.typescriptlang.org), [Vite](https://vite.dev) and [PGlite](https://pglite.dev/docs/). [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) covers all the rules and the reasons behind the main choices, and [docs/schema.md](docs/schema.md) draws the 17 tables.

## Tests

```sh
npm test          # the database, its rules and the demo data

npm run build
npm run e2e       # the app in a browser
```

The first command runs 78 tests against a real PostgreSQL: every rule, what each role may see, and statements that try to escape the question box. The second plays the app at laptop size in Microsoft Edge, looks over every screen at phone size, and fails if the page logs an error or contacts another site. [GitHub Actions](.github/workflows/tests.yml) runs both on every push.

## Limits

- The database is in your own browser, so you own it. The roles show how PostgreSQL separates people. They do not hide secrets from you.
- People and prices are invented. Nutrition values come from USDA FoodData Central, except two that are [marked as approximate](src/db/sql/06_ingredients.sql).
- This is general information, not dietary or medical advice.
- Data stays in one browser and does not sync between devices.
- The first visit downloads about 6 MB.
- It has been tested in desktop Edge and Chromium, including at phone size, but not yet on real phones or with a screen reader.

## Credits

Made by [Oussama Tannir](https://github.com/oussamatannir).

## More

- [Guide](docs/GUIDE.md): every seat and screen, with pictures
- [How-to recipes](docs/HOW-TO.md): install, run, test, write a query, add a question, fix common problems
- [Architecture](docs/ARCHITECTURE.md): the parts, the data between them, the rules, and why
- [Database schema](docs/schema.md): the tables and how they connect
- [Notices](NOTICES.md): sources and licences of the photos, nutrition values, font and database
- [Security](SECURITY.md): how to report a problem privately
- [MIT licence](LICENSE): free to use, change and share
