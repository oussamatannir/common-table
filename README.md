# Common Table

**One table, three seats, one database.** A diet center where a dietitian, a kitchen and a client work from the same PostgreSQL database, running in your browser tab. The database itself refuses unsafe meals, counts stock and decides who may see what.

![A dietitian planning one client's week, with a plate for each planned meal](docs/week.jpg)

**[Open Common Table](https://common-table-eight.vercel.app)**

There is no server and no account. You pick a seat and use the app. A change made in one seat shows up in the other two.

| Welcome | Try to break it |
|---|---|
| ![Welcome screen with three places set at one table: Maya, Rami and Lina](docs/welcome.jpg) | ![A forbidden statement and the database's refusal, shown with the rule that stopped it](docs/break.jpg) |

| Kitchen service | Database map |
|---|---|
| ![Kitchen tickets for the day, with client notes and allergies](docs/service.jpg) | ![Map of the database tables and the links between them](docs/map.jpg) |

<p><img src="docs/phone.jpg" width="240" alt="Common Table on a phone screen"></p>

## What it does

**Dietitian (Maya)**

- See today's visits, visit requests to answer and clients who need a look, each with the reason.
- Plan a client's week. "Fill the gaps" puts a safe meal in every empty slot.
- Write meals. Calories, cost and allergens change as you change the amounts.

**Kitchen (Rami)**

- Work through the day's tickets, with notes and allergies in plain sight: start cooking, ready, served.
- See stock levels, what the week still needs and a shopping list, and receive deliveries.

**Client (Lina)**

- See the week's meals, swap one for a safe meal, leave a note or skip.
- Log weight and see it on a chart.
- Book a visit from the free times and send messages to the dietitian.

**Database (everyone)**

- Try forbidden things and read PostgreSQL's real answer.
- Ask plain English questions, see their SQL and live result, or write your own read-only query.
- Browse a map of the tables, read from the database itself.

Every screen has a "Behind this screen" drawer with the SQL that just ran, the time it took and the role it ran as.

## What the database does

The rules live in the database, so they hold no matter which screen sends the statement. This is part of the allergy trigger, from [04_rules.sql](src/db/sql/04_rules.sql):

```sql
select m.name as meal, i.name as ingredient, a.name as allergen, p.full_name as client
  into clash
from meal_ingredient mi
join ingredient i          using (ingredient_id)
join ingredient_allergen ia using (ingredient_id)
join client_allergy ca     on ca.allergen_id = ia.allergen_id and ca.client_id = new.client_id
join allergen a            on a.allergen_id = ia.allergen_id
join meal m                on m.meal_id = mi.meal_id
join person p              on p.person_id = ca.client_id
where mi.meal_id = new.meal_id
limit 1;

if found then
  raise exception '% contains %. % is allergic to %.',
    clash.meal, lower(clash.ingredient), clash.client, clash.allergen
    using errcode = 'CT001', hint = 'Pick a meal without that allergen.';
end if;
```

| Rule | Error code |
|---|---|
| A meal with one of the client's allergens cannot be planned or cooked | `CT001` |
| Cooking cannot start unless the whole recipe is in stock | `CT002` |
| A kitchen ticket only moves along its allowed steps | `CT003` |
| A dietitian cannot have two visits at the same time | `23P01` |
| Stock and recipe amounts cannot go negative | `23514` |
| A meal that is on a plan cannot be deleted | `23001` |
| The kitchen cannot read weights | `42501` |

Row level security also filters rows. A client who asks for another client's weight gets nothing back.

The tables are drawn in [docs/schema.md](docs/schema.md).

## Three things to try in the first minute

1. Press **Sit as Maya**. Lina's week opens. Choose "Walnut pesto pasta" and watch the database refuse it.
2. Plan her Sunday dinner. Then go to the kitchen, start cooking one of today's lunches and watch the stock drop.
3. Open **Try to break it** and run an attempt.

## Run it

You need [Node.js](https://nodejs.org) 24 or newer.

```sh
npm ci
npm run dev        # development
```

```sh
npm run build
npm start          # the finished site, http://127.0.0.1:4174
```

"Next day" moves the demo forward. "Start over" rebuilds the demo from scratch.

## Tests

```sh
npm test                            # the database, its rules and the demo data
npm run build && npm run e2e        # the app in a browser
```

The browser tests use Microsoft Edge, at a laptop and a phone size.

## How it works

| Folder | What is in it |
|---|---|
| `src/db/sql` | Tables, functions, views, rules, roles and demo data, in PostgreSQL |
| `src/db` | The worker that runs the database, and the actions the screens can ask for |
| `src/ui` | The screens |
| `src/contract.ts` | The agreement between the screens and the database worker |
| `tests` | Browser tests |
| `public/meals` | Meal photos |

Built with React, TypeScript, Vite and [PGlite](https://pglite.dev), which is PostgreSQL compiled to WebAssembly. The database is saved in the browser (IndexedDB).

## Choices worth explaining

- **Calories and cost are computed, never stored.** Views work them out from the recipe, along with allergens and portions left. Change an ingredient amount and every number follows.
- **A plan entry is the kitchen ticket.** One row is both, so the plan and the kitchen cannot disagree. Planning reserves stock. Starting to cook takes it out.
- **Its own worker instead of the library's.** One message per action keeps round trips low, and error codes such as `CT001` arrive intact.
- **No live queries.** In testing, PGlite's live queries ignored row level security when they refreshed. Instead, the database announces which table changed and each screen reads again under its own role.

## Limits

- The roles run in your own browser, so you own the database. They show how PostgreSQL separates people. They do not protect secrets.
- Prices are invented.
- The nutrition values for two ingredients are approximate. They are marked in [06_ingredients.sql](src/db/sql/06_ingredients.sql).
- General information, not dietary or medical advice.
- Data stays in one browser. It does not sync between devices.
- The first load is about 6 MB.
- Tested in Edge only so far.

## Credits

Made by [Oussama Tannir](https://github.com/oussamatannir). The code is under the [MIT licence](LICENSE). It does not cover the photos or the font, which keep their own:

- **Photos:** Wikimedia Commons, each under its own licence. See [docs/photo-credits.md](docs/photo-credits.md).
- **Nutrition:** USDA FoodData Central.
- **Font:** Bricolage Grotesque, SIL Open Font License.
- **Built on:** PGlite and React.
