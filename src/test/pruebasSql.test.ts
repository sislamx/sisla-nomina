// @vitest-environment node
// Corre en la base local las pruebas de supabase/tests (las que se pegan en el SQL Editor): cada una termina
// con una excepción «RESULTADO (se revierte todo): …» y ningún caso debe decir «(mal)».
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { crearBaseLocal, falla } from "./baseLocal";

const CARPETA = path.resolve(__dirname, "../../supabase/tests");

describe("supabase/tests", () => {
  for (const archivo of fs.readdirSync(CARPETA).filter((f) => f.endsWith(".sql"))) {
    it(`${archivo} termina sin casos «(mal)» y no deja datos`, async () => {
      const db = await crearBaseLocal();
      // En Supabase auth.users trae aud y role; la base local no los necesita para nada más.
      await db.exec(`ALTER TABLE auth.users ADD COLUMN aud text, ADD COLUMN role text`);
      const error = await falla(db.exec(fs.readFileSync(path.join(CARPETA, archivo), "utf8")));
      expect(error).toMatch(/^RESULTADO \(se revierte todo\)/);
      expect(error).not.toMatch(/\(mal\)/);
      const { rows } = await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM public.nom_empresas`);
      expect(rows[0].n).toBe(0);
    }, 60_000);
  }
});
