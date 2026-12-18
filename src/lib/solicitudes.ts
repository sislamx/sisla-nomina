import { supabase } from "@/integrations/supabase/client";
import { MODO_DEMO } from "@/lib/demo";
import type { EstadoSolicitud, TipoSolicitud } from "@/lib/nomina";

export interface Guardar {
  id?: string;
  empresaId: string;
  tipo: TipoSolicitud;
  /** Al crear: borrador, preavisada o recibida. Al actualizar, sin estado se queda en el que está. */
  estado?: EstadoSolicitud;
  datos: Record<string, unknown>;
  empleadoId: string | null;
}

/** Resultado para la pantalla: en ejemplo/demo no se guarda nada. */
export interface Resultado {
  ok: boolean;
  ejemplo?: boolean;
  id?: string;
  mensaje?: string;
}

/**
 * Crea o actualiza una solicitud. La base pone el folio, sella quién y cuándo, calcula el plazo IMSS y
 * vuelve a revisar que esté completa al enviar.
 */
export async function guardarSolicitud(g: Guardar, ejemplo: boolean): Promise<Resultado> {
  if (ejemplo || MODO_DEMO) return { ok: true, ejemplo: true };
  const fila = { empresa_id: g.empresaId, tipo: g.tipo, datos: g.datos, empleado_id: g.empleadoId, ...(g.estado ? { estado: g.estado } : {}) };
  const r = g.id
    ? await supabase.from("nom_solicitudes").update(fila).eq("id", g.id).select("id").single()
    : await supabase.from("nom_solicitudes").insert(fila).select("id").single();
  if (r.error) {
    const faltan = /Faltan datos: (.*)/.exec(r.error.message)?.[1];
    return { ok: false, mensaje: faltan ? `Faltan datos: ${faltan}.` : "No se pudo guardar la solicitud." };
  }
  return { ok: true, ejemplo: false, id: r.data.id };
}

/** Cambia el estado (o registra datos de SISLA) de una solicitud ya enviada. */
export async function actualizarSolicitud(id: string, cambios: Record<string, unknown>, ejemplo: boolean): Promise<Resultado> {
  if (ejemplo || MODO_DEMO) return { ok: true, ejemplo: true };
  const { error } = await supabase.from("nom_solicitudes").update(cambios).eq("id", id);
  return error ? { ok: false, mensaje: error.message } : { ok: true, ejemplo: false };
}

/**
 * Sube un archivo de una solicitud y devuelve la ruta: {empresa}/solicitudes/… (lo que adjunta quien solicita
 * y el documento del cálculo) o {empresa}/imss/… (acuse y carta firmada, sólo SISLA).
 */
export async function subirArchivoSolicitud(
  empresaId: string,
  archivo: File,
  ejemplo: boolean,
  carpeta: "solicitudes" | "imss" = "solicitudes",
): Promise<string | null> {
  const limpio = archivo.name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\w.-]+/g, "_").slice(-80);
  const ruta = `${empresaId}/${carpeta}/${crypto.randomUUID()}-${limpio}`;
  if (ejemplo || MODO_DEMO) return ruta;
  const { error } = await supabase.storage.from("nomina").upload(ruta, archivo, { upsert: false });
  return error ? null : ruta;
}
