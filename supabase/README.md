# Database changes

Each file in `migrations/` is one change to the Supabase database (project
"Snehabandh Project", Mumbai), applied in name order. Never edit a file
that has been applied; add a new one.

The file name starts with the version Supabase recorded when the change was
applied (Supabase → Database → Migrations shows the same list). Changes are
applied with Supabase's management interface
(`POST /v1/projects/{ref}/database/migrations` with `name` and `query`),
then the file is renamed to the version Supabase returns in its history.

Rules for every change are in `.claude/rules/data.md`.

Access rules are tested against all migrations in an in-memory database
(`src/test/testDatabase.ts`, e.g. `src/lib/db/staffAccess.test.ts`).
