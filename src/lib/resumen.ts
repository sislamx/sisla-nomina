// Cálculos de las pantallas (Inicio, Bandeja, bloque de empresa), puros para poder probarlos.
import { diasPara } from "@/lib/plazos";
import { ESTADOS_ABIERTOS, type Calculo, type FechaCalendario, type Solicitud } from "@/lib/nomina";

export type Semaforo = "verde" | "amarillo" | "rojo";

/** Vigencias: rojo si venció o faltan menos de 15 días; amarillo si faltan menos de 60. */
export function semaforo(vence: string, hoy: string): Semaforo {
  const d = diasPara(vence, hoy);
  if (d < 15) return "rojo";
  if (d < 60) return "amarillo";
  return "verde";
}

export const solicitudesAbiertas = (s: Solicitud[]) => s.filter((x) => ESTADOS_ABIERTOS.includes(x.estado));

export const calculosPorAprobar = (c: Calculo[]) => c.filter((x) => x.estado === "pendiente_aprobacion");

export interface ProximaFecha {
  fecha: string;
  concepto: string;
  nomina_id: string;
  periodo: string;
}

const CONCEPTOS: [keyof FechaCalendario, string][] = [
  ["fecha_limite_incidencias", "Límite de Incidencias"],
  ["fecha_entrega_calculo", "Entrega del Cálculo"],
  ["fecha_dispersion", "Dispersión"],
  ["fecha_timbrado", "Timbrado"],
];

/** Próximas fechas del calendario desde hoy, en orden. */
export function proximasFechas(cal: FechaCalendario[], hoy: string, limite = 6): ProximaFecha[] {
  const r: ProximaFecha[] = [];
  for (const c of cal) {
    for (const [k, concepto] of CONCEPTOS) {
      const f = c[k] as string | null;
      if (f && f >= hoy) r.push({ fecha: f, concepto, nomina_id: c.nomina_id, periodo: `${c.periodo_desde}|${c.periodo_hasta}` });
    }
  }
  return r.sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0)).slice(0, limite);
}

/** Busca en el padrón por nombre, puesto o número de empleado, sin importar acentos ni mayúsculas. */
export function normalizar(t: string) {
  return t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}
export function buscar<T extends { nombre: string; puesto?: string | null; numero_empleado?: string | null }>(lista: T[], q: string) {
  const n = normalizar(q);
  if (!n) return lista;
  return lista.filter((e) => [e.nombre, e.puesto ?? "", e.numero_empleado ?? ""].some((c) => normalizar(c).includes(n)));
}

/** Bandeja: agrupa las solicitudes abiertas por empresa; «mis empresas» = las asignadas al usuario. */
export function bandejaPorEmpresa(solicitudes: Solicitud[], filtro: { mias: boolean; asignadas: ReadonlySet<string> }) {
  const m = new Map<string, Solicitud[]>();
  for (const s of solicitudesAbiertas(solicitudes)) {
    // Los preavisos también llegan: sirven para que SISLA agende (sección 5).
    if (filtro.mias && !filtro.asignadas.has(s.empresa_id)) continue;
    m.set(s.empresa_id, [...(m.get(s.empresa_id) ?? []), s]);
  }
  for (const l of m.values()) l.sort((a, b) => Number(b.extemporanea) - Number(a.extemporanea) || a.folio - b.folio);
  return m;
}
