# How-to recipes

Commands start in the `common-table` folder.

- [Install and run it](#install-and-run-it)
- [Run the finished site](#run-the-finished-site)
- [Run the database tests](#run-the-database-tests)
- [Run the browser tests](#run-the-browser-tests)
- [Write your own query](#write-your-own-query)
- [Link to a screen](#link-to-a-screen)
- [Add a question](#add-a-question)
- [Change the database](#change-the-database)
- [Put it online](#put-it-online)
- [Fix common problems](#fix-common-problems)

## Install and run it

Needs [Node.js](https://nodejs.org) 24 or newer.

```sh
git clone https://github.com/oussamatannir/common-table.git
cd common-table
npm ci
npm run dev
```

Open http://127.0.0.1:5173/. The page updates by itself when you change a file. Press Ctrl + C to stop.

## Run the finished site

This is the version visitors get, with its security headers.

```sh
npm run build
npm start
```

Open http://127.0.0.1:4174/. To use another port:

```sh
npx vite preview --host 127.0.0.1 --port 9000
```

## Run the database tests

```sh
npm test
```

They build the demo in a real PostgreSQL and end with `78 passed`. To run one file:

```sh
npx vitest run src/db/rules.test.ts
```

## Run the browser tests

The tests drive Microsoft Edge through [Playwright](https://playwright.dev). They start the site themselves, so stop `npm start` first.

```sh
npm run build
npm run e2e
```

They end with `21 passed`. To run one size, use `laptop` or `phone`:

```sh
npm run e2e -- --project=phone
```

**Without Edge**, use Playwright's own Chromium. Download it once with `npx playwright install chromium`, then set `CI` before the tests:

| Terminal | Command |
| --- | --- |
| macOS or Linux | `export CI=1` |
| PowerShell | `$env:CI = '1'` |

**To test a site that is already running**, set `SITE` to its address, for example `$env:SITE = 'https://common-table-eight.vercel.app/'` in PowerShell or `export SITE=https://common-table-eight.vercel.app/` elsewhere.

## Write your own query

1. Open **Database**, then **Questions**.
2. Replace the SQL, for example with:

   ```sql
   select name, kcal, allergens
   from meal_facts
   where kcal < 450
   order by kcal
   ```

3. Press **Run query** or Ctrl + Enter.

[schema.md](schema.md) lists the tables. Useful views are `meal_facts` (calories, cost and allergens of each meal), `plan_detail` (plans with names) and `client_card` (clients with age and allergies).

## Link to a screen

Every screen has its own address. Add it after `#/`:

```
https://common-table-eight.vercel.app/#/database/break
```

| Seat | Addresses |
| --- | --- |
| Dietitian | `dietitian/today`, `dietitian/clients`, `dietitian/clients/5` (Lina's week), `dietitian/meals` |
| Kitchen | `kitchen/service`, `kitchen/stock` |
| Client | `client/week`, `client/progress`, `client/dietitian` |
| Database | `database/break`, `database/questions`, `database/map` |

## Add a question

1. Add a block at the end of `src/db/sql/questions.sql`. The first two lines are its name and the question:

   ```sql

   -- id: light-meals
   -- question: Which meals have fewer than 450 calories?
   select name, kcal
   from meal_facts
   where kcal < 450
   order by kcal;
   ```

2. In `src/db/database.test.ts`, change the number of questions from `14` to `15`.
3. Run `npx vitest run src/db/database.test.ts`. It runs every question and fails if one finds nothing.

The question appears on the **Questions** screen by itself.

## Change the database

The tables, rules and demo data are in `src/db/sql/`. [Architecture](ARCHITECTURE.md#the-database-files) says what each file adds.

Edit a file and reload the page. The site notices that the SQL changed and builds a fresh demo, so changes you made in the app are gone. Then run `npm test`.

## Put it online

Any host for plain files works:

1. Run `npm run build`.
2. Upload everything inside `dist`. It also works in a subfolder.

`vercel.json` lists the security headers of the live site. Vercel reads that file by itself. On another host, set the same headers there.

## Fix common problems

| Problem | Try this |
| --- | --- |
| **Common Table is open in another tab** | Only one tab can hold the database. Press **Use it here**, or close the other tab. |
| **The database did not start** | Reload. A private window or a full disk can stop the browser from saving. |
| The demo is in a mess | Press the three dots, then **Start over**. |
| "Found another Vite preview process" or "is already used" | `npm start` is still running somewhere. Stop it with Ctrl + C. |
| `npm ci` warns about the engine | Check `node -v`. It should be 24 or newer. |
| The browser tests cannot find Edge | Use Playwright's Chromium, as described [above](#run-the-browser-tests). |
| A query stops after 3 seconds | That is the limit of the question box. Add a `where` or read fewer tables. |
