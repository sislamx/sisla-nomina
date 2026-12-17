// Base de datos local para pruebas: Postgres en memoria (PGlite) con lo mínimo de Supabase (auth, storage,
// roles y los privilegios por omisión que tiene el proyecto) y TODAS las migraciones del repo, en orden.
// Nunca se conecta a Supabase. Sólo datos ficticios.
import { PGlite } from "@electric-sql/pglite";
import fs from "node:fs";
import path from "node:path";

const MIGRACIONES = path.resolve(__dirname, "../../supabase/migrations");

const STUBS = `
CREATE FUNCTION public.rls_auto_enable() RETURNS void LANGUAGE sql AS $$ SELECT $$;
CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS;
CREATE SCHEMA auth; CREATE SCHEMA storage; CREATE SCHEMA extensions;
GRANT USAGE ON SCHEMA auth, storage, public TO anon, authenticated, service_role;
CREATE TABLE auth.users (id uuid PRIMARY KEY, email text, created_at timestamptz DEFAULT now());
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT nullif(nullif(current_setting('request.jwt.claims', true), '')::jsonb->>'sub', '')::uuid $$;
CREATE TABLE storage.buckets (id text PRIMARY KEY, name text, public boolean DEFAULT false, file_size_limit bigint, allowed_mime_types text[]);
CREATE TABLE storage.objects (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), bucket_id text, name text, owner uuid);
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON storage.objects TO authenticated;
CREATE FUNCTION storage.foldername(name text) RETURNS text[] LANGUAGE sql IMMUTABLE AS $$
  SELECT (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
-- Igual que en el proyecto real: lo que crea postgres en public nace con DELETE/TRUNCATE/… para anon y authenticated.
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLES TO anon, authenticated, service_role;
`;

/** Crea la base con todas las migraciones. */
export async function crearBaseLocal(): Promise<PGlite> {
  const db = new PGlite();
  await db.exec(STUBS);
  for (const archivo of fs.readdirSync(MIGRACIONES).filter((f) => f.endsWith(".sql")).sort()) {
    try {
      await db.exec(fs.readFileSync(path.join(MIGRACIONES, archivo), "utf8"));
    } catch (e) {
      throw new Error(`${archivo}: ${(e as Error).message}`);
    }
  }
  return db;
}

/**
 * Corre una consulta como un usuario con la RLS real (rol authenticated y auth.uid() = usuario),
 * como anon ("anon") o como sistema (null: postgres, sin RLS).
 */
export async function como<T = Record<string, unknown>>(
  db: PGlite,
  usuario: string | null,
  sql: string,
  params: unknown[] = [],
): Promise<T[]> {
  await db.exec("RESET ROLE");
  const anon = usuario === "anon";
  await db.query(`SELECT set_config('request.jwt.claims', $1, false)`, [
    usuario && !anon ? JSON.stringify({ sub: usuario, role: "authenticated" }) : "",
  ]);
  if (usuario) await db.exec(anon ? "SET ROLE anon" : "SET ROLE authenticated");
  try {
    return (await db.query<T>(sql, params)).rows;
  } finally {
    await db.exec("RESET ROLE");
  }
}

/** Mensaje del error de una consulta (o null si no falló). */
export async function falla(p: Promise<unknown>): Promise<string | null> {
  try {
    await p;
    return null;
  } catch (e) {
    return (e as Error).message;
  }
}
