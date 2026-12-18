// Edición de configuración: tipos y reglas puras. Espejo de la migración 20261218120000_nom_edicion
// (la base es la que decide; esto sólo sirve para mostrar y avisar).
import type { Rol } from "@/lib/nomina";

export type TablaEmpresa = "nom_empresas" | "nom_registros_patronales" | "nom_nominas" | "nom_empresa_vigencias" | "nom_empresa_documentos";
export type EstadoCambio = "pendiente" | "aprobado" | "rechazado";
export type Valor = string | number | boolean | null;

export interface CambioPropuesto {
  id: string;
  empresa_id: string;
  tabla: TablaEmpresa;
  registro_id: string;
  campo: string;
  valor_anterior: Valor;
  valor_propuesto: Valor;
  propuesto_por: string;
  propuesto_at: string;
  estado: EstadoCambio;
  motivo_rechazo: string | null;
  empresa?: string;
  proponente?: string;
}

export interface Notificacion {
  id: string;
  empresa_id: string | null;
  tipo: "cambio_aplicado" | "cambio_propuesto" | "cambio_aprobado" | "cambio_rechazado";
  titulo: string;
  detalle: Record<string, unknown>;
  leida_at: string | null;
  created_at: string;
}

export interface PerfilUsuario {
  user_id: string;
  nombre: string;
  correo: string;
  rol: Rol;
  activo: boolean;
}

export interface AsignacionUsuario {
  id: string;
  empresa_id: string;
  user_id: string;
  puede_solicitar: boolean;
  puede_aprobar: boolean;
  activo: boolean;
}

export interface ProblemaCuenta {
  problema: string;
  user_id: string;
  correo_auth: string | null;
  correo_perfil: string | null;
}

export const TABLA_ETIQUETA: Record<TablaEmpresa, string> = {
  nom_empresas: "Datos Generales",
  nom_registros_patronales: "Registro Patronal",
  nom_nominas: "Nómina",
  nom_empresa_vigencias: "Vigencia",
  nom_empresa_documentos: "Documento",
};

export const CAMPO_ETIQUETA: Record<string, string> = {
  razon_social: "Razón Social",
  rfc: "RFC",
  nombre_corto: "Nombre Corto",
  domicilio_imss: "Domicilio ante el IMSS",
  buzon_imss_contacto: "Contacto del Buzón IMSS",
  buzon_imss_correo: "Correo del Buzón IMSS",
  zona_salario_minimo: "Zona de Salario Mínimo",
  activa: "Activa",
  activo: "Activo",
  registro_patronal: "Registro Patronal",
  estado: "Estado",
  prima_riesgo: "Prima de Riesgo",
  nombre: "Nombre",
  periodicidad: "Periodicidad",
  tipo: "Tipo",
  encargado_id: "Encargado SISLA",
  registro_patronal_id: "Registro Patronal",
  concepto: "Concepto",
  vence: "Vence",
  archivo_path: "Archivo",
};

export const etiquetaCampo = (c: string) => CAMPO_ETIQUETA[c] ?? c;

/** Vacío para la regla del nominista: nulo o texto en blanco (igual que private.nom_vacio). */
export const vacio = (v: unknown) => v == null || (typeof v === "string" && v.trim() === "");

/**
 * Qué pasará con un cambio. Socio o admin: se aplica. Nominista: se aplica si el campo estaba vacío; si no, se
 * propone y espera aprobación.
 */
export function destinoCambio(configura: boolean, anterior: unknown): "aplica" | "propone" {
  return configura || vacio(anterior) ? "aplica" : "propone";
}

/**
 * Campos que cambiaron entre el registro y el formulario (normalizando "" → null y números).
 * Sólo se mandan éstos: la base decide campo por campo.
 */
export function camposCambiados<T extends Record<string, unknown>>(original: T, formulario: Partial<Record<keyof T, unknown>>) {
  const cambios: Record<string, Valor> = {};
  for (const [campo, crudo] of Object.entries(formulario)) {
    const anterior = original[campo] as Valor;
    let nuevo: Valor = typeof crudo === "string" ? (crudo.trim() === "" ? null : crudo.trim()) : (crudo as Valor);
    if (typeof anterior === "number" && typeof nuevo === "string" && !Number.isNaN(Number(nuevo))) nuevo = Number(nuevo);
    if (nuevo !== anterior && !(anterior == null && nuevo == null)) cambios[campo] = nuevo;
  }
  return cambios;
}

/** Clave para buscar el cambio pendiente de un campo. */
export const clavePendiente = (tabla: string, registro: string, campo: string) => `${tabla}:${registro}:${campo}`;

export function indicePendientes(cambios: CambioPropuesto[]) {
  return new Map(cambios.filter((c) => c.estado === "pendiente").map((c) => [clavePendiente(c.tabla, c.registro_id, c.campo), c]));
}

/** Tras guardar: qué campos no quedaron como se pidió (se propusieron). */
export function camposPropuestos(pedido: Record<string, Valor>, guardado: Record<string, unknown> | null) {
  if (!guardado) return [];
  return Object.keys(pedido).filter((c) => {
    const g = guardado[c] as Valor;
    const p = pedido[c];
    return typeof g === "number" || typeof p === "number" ? Number(g) !== Number(p) : g !== p;
  });
}

/** Texto para mostrar un valor de un cambio. */
export function textoValor(v: unknown) {
  if (v == null || v === "") return "(vacío)";
  if (typeof v === "boolean") return v ? "Sí" : "No";
  return String(v);
}

/** Ruta de un documento nuevo en el bucket: <empresa>/documentos/<aleatorio>-<nombre seguro>. */
export function rutaDocumento(empresaId: string, nombreArchivo: string, aleatorio = crypto.randomUUID()) {
  const limpio = nombreArchivo
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9._-]+/g, "_")
    .slice(-80);
  return `${empresaId}/documentos/${aleatorio}-${limpio || "archivo"}`;
}
