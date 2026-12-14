// An in-memory Postgres (PGlite) set up like a Supabase project, with every
// migration in supabase/migrations applied, so access rules can be tested
// without a real database.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { PGlite, type Transaction } from "@electric-sql/pglite";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";

const migrationsDir = join(process.cwd(), "supabase", "migrations");

// What Supabase provides before any migration runs: its roles, the auth
// schema's helpers, the schema extensions go in, a minimal storage schema
// (buckets and objects), and its default grants
// (which migrations must revoke).
const supabaseBasics = `
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;
  create role supabase_auth_admin nologin;
  create schema auth;
  create schema extensions;
  grant usage on schema extensions to anon, authenticated, service_role;
  grant usage on schema auth to anon, authenticated, service_role;
  create schema storage;
  grant usage on schema storage to anon, authenticated, service_role;
  create table storage.buckets (
    id text primary key, name text not null, public boolean default false,
    file_size_limit bigint, allowed_mime_types text[]
  );
  create table storage.objects (
    id uuid primary key default gen_random_uuid(), bucket_id text not null,
    name text not null, owner_id text, created_at timestamptz default now()
  );
  alter table storage.objects enable row level security;
  grant select, insert, delete on storage.objects to authenticated;
  grant all on storage.buckets, storage.objects to service_role;
  create function auth.jwt() returns jsonb language sql stable as $$
    select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb
  $$;
  create function auth.uid() returns uuid language sql stable as $$
    select nullif(auth.jwt() ->> 'sub', '')::uuid
  $$;
  grant usage on schema public to anon, authenticated, service_role;
  alter default privileges in schema public
    grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public
    grant all on sequences to anon, authenticated, service_role;
  alter default privileges in schema public
    grant all on functions to anon, authenticated, service_role;
`;

export type TestDatabase = {
  /** Runs as the website's server (bypasses row-level security). */
  asServer<T>(work: (tx: Transaction) => Promise<T>): Promise<T>;
  /** Runs as a signed-in person with this email. */
  asUser<T>(email: string, work: (tx: Transaction) => Promise<T>): Promise<T>;
  /** Runs as a visitor who is not signed in. */
  asAnon<T>(work: (tx: Transaction) => Promise<T>): Promise<T>;
  close(): Promise<void>;
};

export async function createTestDatabase(): Promise<TestDatabase> {
  const db = await PGlite.create({ extensions: { btree_gist } });
  await db.exec(supabaseBasics);
  for (const file of readdirSync(migrationsDir).filter((f) => f.endsWith(".sql")).sort()) {
    await db.exec(readFileSync(join(migrationsDir, file), "utf8"));
  }

  async function as<T>(
    role: string,
    claims: Record<string, string>,
    work: (tx: Transaction) => Promise<T>,
  ): Promise<T> {
    return db.transaction(async (tx) => {
      await tx.query("select set_config('request.jwt.claims', $1, true)", [
        JSON.stringify(claims),
      ]);
      await tx.exec(`set local role ${role}`);
      return work(tx);
    });
  }

  return {
    asServer: (work) => as("service_role", { role: "service_role" }, work),
    asUser: (email, work) =>
      as("authenticated", { role: "authenticated", email, sub: crypto.randomUUID() }, work),
    asAnon: (work) => as("anon", { role: "anon" }, work),
    close: () => db.close(),
  };
}
