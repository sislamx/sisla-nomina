// Estados de una solicitud (sección 10) y qué botón ve cada quien. Espejo de private.nom_transicion_valida;
// la base lo vuelve a exigir.
import type { EstadoSolicitud, TipoSolicitud } from "@/lib/nomina";

/** Antes de esto no se ha presentado nada ante el IMSS: se puede cancelar. */
export const CANCELABLES: EstadoSolicitud[] = ["preavisada", "borrador", "recibida", "falta_informacion", "en_calculo", "pendiente_pago"];
/** Estados en que quien solicita puede editar los datos. */
export const EDITABLES: EstadoSolicitud[] = ["borrador", "preavisada", "falta_informacion"];

export function transicionValida(tipo: TipoSolicitud, de: EstadoSolicitud, a: EstadoSolicitud, opera: boolean) {
  if (a === "recibida" && (de === "borrador" || de === "preavisada" || de === "falta_informacion")) return true;
  if (de === "borrador" && a === "preavisada") return tipo === "baja";
  if (a === "cancelada") return CANCELABLES.includes(de);
  if (!opera) return false;
  if (de === "recibida" && a === "en_calculo") return true;
  if (a === "falta_informacion") return de === "recibida" || de === "en_calculo" || de === "pendiente_pago";
  if (de === "en_calculo" && a === "pendiente_pago") return tipo === "baja";
  if (de === "en_calculo" && a === "presentada_imss") return tipo === "alta" || tipo === "cambio_salario";
  if (de === "pendiente_pago" && a === "presentada_imss") return tipo === "baja";
  if (de === "presentada_imss" && a === "cerrada") return true;
  if (de === "en_calculo" && a === "cerrada") return tipo === "otra";
  return false;
}

export type Accion =
  | "editar"
  | "enviar"
  | "cancelar"
  | "confirmar_pago"
  | "tomar"
  | "pedir_informacion"
  | "subir_documento"
  | "presentar_imss"
  | "cerrar";

export const ACCION_ETIQUETA: Record<Accion, string> = {
  editar: "Completar",
  enviar: "Enviar a SISLA",
  cancelar: "Cancelar Solicitud",
  confirmar_pago: "Confirmar Pago",
  tomar: "Tomar",
  pedir_informacion: "Pedir Información",
  subir_documento: "Subir Documento del Cálculo",
  presentar_imss: "Marcar Presentada ante el IMSS",
  cerrar: "Cerrar con Acuse",
};

/** Acciones disponibles para una solicitud según quién la ve. */
export function acciones(
  s: { tipo: TipoSolicitud; estado: EstadoSolicitud; pago_confirmado_at: string | null; documento_path: string | null },
  quien: { opera: boolean; solicita: boolean },
): Accion[] {
  const r: Accion[] = [];
  const { tipo, estado } = s;
  if (quien.solicita || quien.opera) {
    if (EDITABLES.includes(estado)) r.push("editar", "enviar");
    if (estado === "pendiente_pago" && !s.pago_confirmado_at) r.push("confirmar_pago");
  }
  if (quien.opera) {
    if (transicionValida(tipo, estado, "en_calculo", true)) r.push("tomar");
    if (transicionValida(tipo, estado, "falta_informacion", true)) r.push("pedir_informacion");
    if (estado === "en_calculo" && tipo === "baja") r.push("subir_documento");
    const puedeImss =
      transicionValida(tipo, estado, "presentada_imss", true) && (tipo !== "baja" || !!s.pago_confirmado_at);
    if (puedeImss) r.push("presentar_imss");
    if (transicionValida(tipo, estado, "cerrada", true)) r.push("cerrar");
  }
  if ((quien.solicita || quien.opera) && CANCELABLES.includes(estado)) r.push("cancelar");
  return r;
}
