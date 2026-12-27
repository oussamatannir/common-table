# Security

Please report a security problem privately: open the **Security** tab of this repository and choose **Report a vulnerability**. Please do not open a public issue for it.

Common Table has no server and no accounts. The database runs in the visitor's browser, so its roles demonstrate how PostgreSQL separates people and do not protect secrets from the visitor. The parts most worth a look are:

- the query box, which runs SQL typed by the visitor (`src/db/database.ts`, `src/db/session.ts`)
- roles and row level security (`src/db/sql/05_security.sql`)
- the security headers (`vercel.json`)
