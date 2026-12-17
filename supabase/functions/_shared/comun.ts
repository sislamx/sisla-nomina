// Utilidades comunes de las Edge Functions de nómina (Deno). Adaptadas de SISLA Facturación.
import { createClient, type SupabaseClient } from "jsr:@supabase/supabase-js@2";

export const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

export function json(status: number, cuerpo: unknown) {
  return new Response(JSON.stringify(cuerpo), { status, headers: { ...CORS, "Content-Type": "application/json" } });
}

/** Error con mensaje para el usuario (en español) y código HTTP. */
export class ErrorUsuario extends Error {
  constructor(public status: number, mensaje: string) {
    super(mensaje);
  }
}

/** Cliente con service role (sólo dentro de la Edge Function; nunca llega al navegador). */
export function admin(): SupabaseClient {
  return createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });
}

/**
 * Valida el JWT y que el usuario opere la empresa (socio, admin o nominista asignado). Devuelve su id y un
 * cliente con SU sesión, para que las lecturas pasen por la RLS como él.
 */
export async function exigirOperador(req: Request, empresaId: string) {
  const authorization = req.headers.get("Authorization");
  if (!authorization) throw new ErrorUsuario(401, "Inicia sesión para continuar.");
  const usuario = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false },
  });
  const { data, error } = await usuario.auth.getUser(authorization.replace(/^Bearer\s+/i, ""));
  if (error || !data.user) throw new ErrorUsuario(401, "Tu sesión expiró; vuelve a iniciar sesión.");
  const { data: ok, error: errRol } = await usuario.rpc("nom_puede_operar", { _empresa: empresaId });
  if (errRol || ok !== true) throw new ErrorUsuario(403, "No tienes permiso para esta acción.");
  return { userId: data.user.id, usuario };
}

/** Envuelve el handler: CORS, sólo POST y errores en JSON (sin datos sensibles en el log). */
export function servir(handler: (req: Request) => Promise<Response>) {
  Deno.serve(async (req) => {
    if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
    if (req.method !== "POST") return json(405, { error: "Método no permitido." });
    try {
      return await handler(req);
    } catch (e) {
      if (e instanceof ErrorUsuario) return json(e.status, { error: e.message });
      console.error("Error inesperado:", e instanceof Error ? e.message : "desconocido");
      return json(500, { error: "Ocurrió un error inesperado. Intenta de nuevo." });
    }
  });
}
