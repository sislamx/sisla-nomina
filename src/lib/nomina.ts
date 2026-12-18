// Tipos, etiquetas y formatos de SISLA Nómina. Espejo de los enums de la base (migraciones nom_*).

export type Rol = "socio" | "admin" | "nominista" | "cliente";
export type Periodicidad = "semanal" | "catorcenal" | "quincenal" | "veintiochenal" | "mensual";
export type TipoSolicitud = "alta" | "baja" | "cambio_salario" | "incidencias" | "otra";
export type EstadoSolicitud =
  | "preavisada"
  | "borrador"
  | "recibida"
  | "falta_informacion"
  | "en_calculo"
  | "pendiente_pago"
  | "presentada_imss"
  | "cerrada"
  | "cancelada";
export type MotivoBaja = "renuncia" | "despido_injustificado" | "terminacion_contrato" | "abandono" | "rescision_justificada";
export type EstadoCalculo = "borrador" | "pendiente_aprobacion" | "cambios_solicitados" | "aprobado" | "reemplazado";

export interface Perfil {
  user_id: string;
  nombre: string;
  correo: string;
  rol: Rol;
  activo: boolean;
}

export interface Empresa {
  id: string;
  razon_social: string;
  rfc: string;
  nombre_corto: string;
  domicilio_imss: string | null;
  buzon_imss_contacto: string | null;
  buzon_imss_correo: string | null;
  zona_salario_minimo: "general" | "frontera_norte";
  activa: boolean;
}

/** Asignación del usuario a una empresa (nom_empresa_usuarios). */
export interface Asignacion {
  empresa_id: string;
  user_id: string;
  puede_solicitar: boolean;
  puede_aprobar: boolean;
  activo: boolean;
}

export interface RegistroPatronal {
  id: string;
  empresa_id: string;
  registro_patronal: string;
  estado: string;
  prima_riesgo: number | null;
}

export interface Nomina {
  id: string;
  empresa_id: string;
  registro_patronal_id: string | null;
  nombre: string;
  periodicidad: Periodicidad;
  tipo: "sueldos" | "asimilados";
  encargado: string | null;
  activa: boolean;
}

/** Lo que se muestra de una persona: sin datos personales de más (sección 4.1). */
export interface Empleado {
  id: string;
  empresa_id: string;
  numero_empleado: string | null;
  nombre: string;
  puesto: string | null;
  fecha_ingreso: string | null;
  sueldo: number | null;
  periodicidad: Periodicidad | null;
  estatus: "activo" | "baja";
  fecha_baja: string | null;
  motivo_baja: MotivoBaja | null;
  acuse_baja_path: string | null;
  carta_baja_path: string | null;
}

export interface Vacaciones {
  empleado_id: string;
  dias_corresponden: number;
  dias_tomados: number;
  saldo: number;
}

export interface MovimientoVacaciones {
  id: string;
  empleado_id: string;
  tipo: "tomados" | "correccion" | "corresponden";
  dias: number;
  fecha_inicio: string | null;
  fecha_fin: string | null;
  nota: string | null;
  creado_por: string;
  created_at: string;
}

export interface Solicitud {
  id: string;
  folio: number;
  empresa_id: string;
  empleado_id: string | null;
  tipo: TipoSolicitud;
  estado: EstadoSolicitud;
  datos: Record<string, unknown>;
  fecha_movimiento: string | null;
  fecha_limite_imss: string | null;
  extemporanea: boolean;
  nota_sisla: string | null;
  documento_path: string | null;
  acuse_imss_path: string | null;
  carta_firmada_path: string | null;
  creada_por: string;
  atendida_por: string | null;
  pago_confirmado_at: string | null;
  created_at: string;
  enviada_at: string | null;
}

export interface Calculo {
  id: string;
  empresa_id: string;
  nomina_id: string;
  periodo_desde: string;
  periodo_hasta: string;
  version: number;
  totales: Record<string, number>;
  estado: EstadoCalculo;
  aprobado_por: string | null;
  aprobado_at: string | null;
  comentario_cliente: string | null;
  /** Primera vez que se mandó a aprobación (antes, el cliente no lo ve). */
  enviado_at: string | null;
  /** Archivo del cálculo en el bucket «nomina»: {empresa}/calculos/… */
  archivo_path?: string | null;
}

export interface FechaCalendario {
  id: string;
  empresa_id: string;
  nomina_id: string;
  periodo_desde: string;
  periodo_hasta: string;
  fecha_limite_incidencias: string | null;
  fecha_entrega_calculo: string | null;
  fecha_dispersion: string | null;
  fecha_timbrado: string | null;
}

export interface Vigencia {
  id: string;
  concepto: string;
  vence: string;
}

export interface Documento {
  id: string;
  tipo: "tarjeta_patronal" | "constancia" | "acuse" | "otro";
  nombre: string;
  archivo_path: string;
}

export interface Aviso {
  id: string;
  titulo: string;
  texto: string | null;
  ligas: { texto: string; url: string }[];
}

// ── Etiquetas (Title Case en español de México) ────────────────────────────

export const ROL_ETIQUETA: Record<Rol, string> = {
  socio: "Socio",
  admin: "Administrador",
  nominista: "Nominista",
  cliente: "Cliente",
};

export const PERIODICIDAD_ETIQUETA: Record<Periodicidad, string> = {
  semanal: "Semanal",
  catorcenal: "Catorcenal",
  quincenal: "Quincenal",
  veintiochenal: "Veintiochenal",
  mensual: "Mensual",
};

export const TIPO_SOLICITUD_ETIQUETA: Record<TipoSolicitud, string> = {
  alta: "Alta",
  baja: "Baja",
  cambio_salario: "Cambio de Salario",
  incidencias: "Incidencias",
  otra: "Otra",
};

export const ESTADO_SOLICITUD_ETIQUETA: Record<EstadoSolicitud, string> = {
  preavisada: "Preavisada",
  borrador: "Borrador",
  recibida: "Recibida",
  falta_informacion: "Falta Información",
  en_calculo: "En Cálculo",
  pendiente_pago: "Pendiente de Pago",
  presentada_imss: "Presentada ante el IMSS",
  cerrada: "Cerrada",
  cancelada: "Cancelada",
};

/** Estados en los que la solicitud sigue abierta (para Inicio y Bandeja). */
export const ESTADOS_ABIERTOS: EstadoSolicitud[] = [
  "preavisada",
  "recibida",
  "falta_informacion",
  "en_calculo",
  "pendiente_pago",
  "presentada_imss",
];

export const ESTADO_CALCULO_ETIQUETA: Record<EstadoCalculo, string> = {
  borrador: "Borrador",
  pendiente_aprobacion: "Pendiente de Aprobación",
  cambios_solicitados: "Cambios Solicitados",
  aprobado: "Aprobado",
  reemplazado: "Reemplazado",
};

/** Motivos de baja con los textos de ayuda de la sección 8 (se muestran en el ícono ⓘ). */
export const MOTIVOS_BAJA: { valor: MotivoBaja; etiqueta: string; ayuda: string; frecuencia: string }[] = [
  { valor: "renuncia", etiqueta: "Renuncia", ayuda: "La persona decide irse por su voluntad.", frecuencia: "La más común" },
  {
    valor: "despido_injustificado",
    etiqueta: "Despido Injustificado",
    ayuda:
      "La empresa decide terminar la relación. Es el caso de casi todos los despidos, incluso cuando hay un motivo de por medio como bajo desempeño.",
    frecuencia: "Común",
  },
  {
    valor: "terminacion_contrato",
    etiqueta: "Terminación de Contrato",
    ayuda: "El contrato por tiempo u obra determinada llegó a su fin. No aplica si el contrato es por tiempo indeterminado.",
    frecuencia: "Común",
  },
  {
    valor: "abandono",
    etiqueta: "Abandono",
    ayuda:
      "Más de tres faltas en treinta días, sin permiso ni causa justificada. Requiere aviso por escrito y evidencia. Antes de elegirlo, hay que hablarlo con nosotros.",
    frecuencia: "Poco común",
  },
  {
    valor: "rescision_justificada",
    etiqueta: "Rescisión Justificada",
    ayuda:
      "Sólo para las causas graves que marca la ley, con pruebas y aviso por escrito a la persona. Bajo rendimiento o no hacer bien el trabajo no entran aquí.",
    frecuencia: "Rara vez",
  },
];

export const MOTIVO_BAJA_ETIQUETA = Object.fromEntries(MOTIVOS_BAJA.map((m) => [m.valor, m.etiqueta])) as Record<MotivoBaja, string>;

/** Leyenda junto al nombre en alta y baja (sección 6, bloque 1). */
export const LEYENDA_NOMBRE =
  "Así saldrá en los documentos. Verifícalo contra una identificación oficial, o la carta pierde validez.";

// ── Permisos (la base los vuelve a exigir con la RLS) ──────────────────────

/** Ve todas las empresas: socio o admin. */
export const esGlobal = (p: Perfil | null | undefined) => !!p?.activo && (p.rol === "socio" || p.rol === "admin");
/** Personal de SISLA: socio, admin o nominista. */
export const esSisla = (p: Perfil | null | undefined) => !!p?.activo && p.rol !== "cliente";
export const esSocio = (p: Perfil | null | undefined) => !!p?.activo && p.rol === "socio";

// ── Formatos ───────────────────────────────────────────────────────────────

const MXN = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" });
export const moneda = (n: number | null | undefined) => (n == null || Number.isNaN(n) ? "—" : MXN.format(n));

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
/** «2026-12-17» → «17 dic 2026». */
export function fecha(iso: string | null | undefined) {
  if (!iso) return "—";
  const [a, m, d] = iso.slice(0, 10).split("-").map(Number);
  if (!a || !m || !d) return "—";
  return `${d} ${MESES[m - 1]} ${a}`;
}

/** Folio visible de una solicitud: «N-0042». */
export const folio = (n: number) => `N-${String(n).padStart(4, "0")}`;

/** Días por periodo para pasar un sueldo a diario (supuesto: quincena 15 y mes 30; igual que la base). */
export const DIAS_PERIODO: Record<Periodicidad, number> = {
  semanal: 7,
  catorcenal: 14,
  quincenal: 15,
  veintiochenal: 28,
  mensual: 30,
};
