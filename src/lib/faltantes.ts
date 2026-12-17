// Qué le falta a una solicitud para enviarse (sección 11: lo que falte se marca en el propio campo).
// Espejo de private.nom_faltantes: mismas claves. La base lo vuelve a revisar al enviar.
import type { TipoSolicitud } from "@/lib/nomina";
import { validarJornada, type Horario, type Parametro } from "@/lib/jornada";
import type { Periodicidad } from "@/lib/nomina";

export type Faltantes = Record<string, string>;
type Datos = Record<string, unknown>;

const PERIODICIDADES = ["semanal", "catorcenal", "quincenal", "veintiochenal", "mensual"];
const MOTIVOS = ["renuncia", "despido_injustificado", "terminacion_contrato", "abandono", "rescision_justificada"];
/** Conceptos del bloque 4 de la baja: sí o no explícito, sin valor por omisión. */
export const CONCEPTOS_DEBE = [
  { clave: "dias_pendientes", etiqueta: "Días de sueldo pendientes", dato: "dias", pregunta: "¿Cuántos días?" },
  { clave: "propinas", etiqueta: "Propinas", dato: "monto", pregunta: "Monto" },
  { clave: "extras", etiqueta: "Horas extra, comisiones o bonos", dato: "detalle", pregunta: "Detalle" },
  { clave: "reembolsos", etiqueta: "Reembolsos pendientes", dato: "monto", pregunta: "Monto" },
  { clave: "adeudos", etiqueta: "Adeudos a favor de la empresa", dato: "monto", pregunta: "Monto" },
] as const;

const tiene = (d: Datos | undefined, k: string) => {
  const v = d?.[k];
  return v != null && String(v).trim() !== "";
};
const esFecha = (d: Datos, k: string) => typeof d[k] === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d[k] as string);
const esBool = (d: Datos | undefined, k: string) => typeof d?.[k] === "boolean";
const esMonto = (d: Datos | undefined, k: string) => typeof d?.[k] === "number" && (d[k] as number) > 0;

const OBLIGATORIO = "Obligatorio.";
const ELIGE = "Elige sí o no.";

export function faltantes(a: {
  tipo: TipoSolicitud;
  preaviso?: boolean;
  datos: Datos;
  empleadoId: string | null;
  empresaId: string;
  parametros?: Parametro[];
  zona?: "general" | "frontera_norte";
}): Faltantes {
  const d = a.datos;
  const f: Faltantes = {};

  if (a.tipo === "baja") {
    if (!a.empleadoId && d.no_en_lista !== true) f.empleado = "Elige a la persona o marca «No está en la lista».";
    if (!tiene(d, "nombre_completo")) f.nombre_completo = OBLIGATORIO;
    if (!esFecha(d, "ultimo_dia")) f.ultimo_dia = OBLIGATORIO;
    if (a.preaviso) return f;
    if (!esFecha(d, "fecha_inicio")) f.fecha_inicio = OBLIGATORIO;
    if (!esMonto(d, "sueldo")) f.sueldo = OBLIGATORIO;
    if (!PERIODICIDADES.includes(d.periodicidad as string)) f.periodicidad = OBLIGATORIO;
    if (!a.empleadoId && d.sueldo_es !== "neto" && d.sueldo_es !== "bruto") f.sueldo_es = "Indica si es neto o bruto.";
    if (!esBool(d, "sueldo_confirmado")) f.sueldo_confirmado = "Contesta para continuar.";
    else if (d.sueldo_confirmado === false) {
      if (!esMonto(d, "sueldo_real_monto")) f.sueldo_real_monto = OBLIGATORIO;
      if (!esFecha(d, "sueldo_real_desde")) f.sueldo_real_desde = OBLIGATORIO;
    }
    if (esFecha(d, "ultimo_dia") && esFecha(d, "fecha_inicio") && (d.ultimo_dia as string) < (d.fecha_inicio as string)) {
      f.ultimo_dia = "No puede ser anterior al inicio.";
    }
    if (!MOTIVOS.includes(d.motivo as string)) f.motivo = OBLIGATORIO;
    else if (d.motivo !== "renuncia" && !tiene(d, "observaciones")) f.observaciones = "Obligatorias en todo motivo que no sea renuncia.";
    for (const c of CONCEPTOS_DEBE) {
      const v = d[c.clave] as Datos | undefined;
      if (!esBool(v, "aplica")) f[c.clave] = ELIGE;
      else if (v!.aplica === true) {
        const ok = c.dato === "detalle" ? tiene(v, "detalle") : esMonto(v, c.dato);
        if (!ok) f[c.clave] = c.dato === "detalle" ? "Escribe el detalle." : c.dato === "dias" ? "Indica cuántos días." : "Indica el monto.";
      }
    }
    if (!esBool(d, "vacaciones_confirmadas")) f.vacaciones_confirmadas = "Confirma o corrige el saldo.";
    else if (d.vacaciones_confirmadas === false && typeof d.vacaciones_tomadas !== "number") f.vacaciones_tomadas = OBLIGATORIO;
    if (!esFecha(d, "para_cuando")) f.para_cuando = OBLIGATORIO;
    return f;
  }

  if (a.tipo === "alta") {
    if (!tiene(d, "nombre_completo")) f.nombre_completo = OBLIGATORIO;
    if (!(typeof d.nss === "string" && /^\d{11}$/.test(d.nss)) && d.nss_en_tramite !== true) {
      f.nss = "Once dígitos, o marca que no tiene para tramitarlo.";
    }
    if (!(typeof d.csf_path === "string" && d.csf_path.startsWith(`${a.empresaId}/solicitudes/`))) {
      f.csf_path = "Adjunta la constancia de situación fiscal.";
    }
    if (!tiene(d, "domicilio")) f.domicilio = OBLIGATORIO;
    if (!esFecha(d, "primer_dia")) f.primer_dia = OBLIGATORIO;
    if (!tiene(d, "puesto")) f.puesto = OBLIGATORIO;
    if (!esBool(d, "sale_a_comer")) f.sale_a_comer = ELIGE;
    if (!esMonto(d, "sueldo")) f.sueldo = OBLIGATORIO;
    if (!PERIODICIDADES.includes(d.periodicidad as string)) f.periodicidad = OBLIGATORIO;
    if (d.monto_es !== "neto" && d.monto_es !== "bruto") f.monto_es = "Indica si es neto o bruto.";
    if (!esBool(d, "prestaciones_superiores")) f.prestaciones_superiores = ELIGE;
    else if (d.prestaciones_superiores === true && !tiene(d, "prestaciones_detalle")) f.prestaciones_detalle = "Describe las prestaciones.";
    for (const k of ["infonavit", "fonacot", "pension"]) if (!esBool(d, k)) f[k] = ELIGE;
    const horario = d.horario as Horario | undefined;
    if (!horario?.dias?.length) f.horario = "Marca al menos un día de trabajo.";
    else {
      const v = validarJornada({
        horario,
        saleAComer: typeof d.sale_a_comer === "boolean" ? d.sale_a_comer : null,
        primerDia: esFecha(d, "primer_dia") ? (d.primer_dia as string) : null,
        sueldo: esMonto(d, "sueldo") ? (d.sueldo as number) : null,
        periodicidad: PERIODICIDADES.includes(d.periodicidad as string) ? (d.periodicidad as Periodicidad) : null,
        zona: a.zona ?? "general",
        parametros: a.parametros ?? [],
      });
      for (const b of v.bloqueos) f[b.campo] ??= b.mensaje;
    }
    return f;
  }

  if (a.tipo === "cambio_salario") {
    // TODO(Nóminas): confirmar los campos del cambio de salario (¿motivo?, ¿integración del SDI?).
    if (!a.empleadoId) f.empleado = "Elige a la persona.";
    if (!esMonto(d, "nuevo_sueldo")) f.nuevo_sueldo = OBLIGATORIO;
    if (!esFecha(d, "desde")) f.desde = OBLIGATORIO;
    return f;
  }

  if (a.tipo === "otra") {
    if (!tiene(d, "descripcion")) f.descripcion = OBLIGATORIO;
  }
  return f;
}

export const estaCompleta = (f: Faltantes) => Object.keys(f).length === 0;
