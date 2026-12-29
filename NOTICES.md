# Notices

The [MIT licence](LICENSE) covers the code and text of this project. The material below comes from other sources and keeps its own terms.

## Meal photos

The 20 photos in `public/meals/` come from [Wikimedia Commons](https://commons.wikimedia.org). [docs/photo-credits.md](docs/photo-credits.md) lists the author, source page, licence and changes for each one. The licences are CC0, CC BY 2.0, CC BY-SA 2.0 and CC BY-SA 4.0. The changed versions of CC BY-SA photos are shared under the same licence as the original.

The photos also appear in the pictures of the app in `docs/images/`.

## Nutrition values

Energy, protein, carbohydrate and fat in [06_ingredients.sql](src/db/sql/06_ingredients.sql) come from [USDA FoodData Central](https://fdc.nal.usda.gov), SR Legacy, which is in the public domain. Each row names its source entry. Two rows have no match there and are marked as approximate.

## Font

[Bricolage Grotesque](https://github.com/ateliertriay/bricolage), under the [SIL Open Font License 1.1](https://openfontlicense.org). It is installed as a package and not copied into this repository.

## Database and libraries

The site contains [PGlite](https://pglite.dev), which is PostgreSQL built for the browser. The PostgreSQL licence is in [docs/postgresql-licence.txt](docs/postgresql-licence.txt).

The libraries are not copied into this repository. `npm ci` downloads them, and `npm run build` writes the licences of those that end up in the site to `dist/licenses.txt` and `dist/licenses-database.txt`.
