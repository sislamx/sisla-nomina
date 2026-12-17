import { supabase } from "@/integrations/supabase/client";
import { MODO_DEMO } from "@/lib/demo";

/**
 * Registra quién consulta o exporta el padrón (nom_accesos). El servidor sella quién y cuándo.
 * Si falla no se detiene la pantalla: el registro es para auditoría.
 */
export async function registrarAcceso(empresaId: string, accion: "consulta" | "exportacion", detalle: Record<string, unknown> = {}) {
  if (MODO_DEMO) return;
  await supabase.from("nom_accesos").insert({ empresa_id: empresaId, accion, recurso: "padron", detalle });
}
