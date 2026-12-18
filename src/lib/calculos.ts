// Totales de un cálculo de nómina y versiones por periodo.
import type { Calculo } from "@/lib/nomina";

export const TOTALES_ETIQUETA: [string, string][] = [
  ["empleados", "Personas"],
  ["percepciones", "Percepciones"],
  ["deducciones", "Deducciones"],
  ["isr", "ISR Retenido"],
  ["imss_obrero", "IMSS Obrero"],
  ["neto", "Neto a Pagar"],
];

export function filasTotales(totales: Record<string, number>) {
  return TOTALES_ETIQUETA.filter(([k]) => typeof totales[k] === "number").map(([k, etiqueta]) => ({ clave: k, etiqueta, valor: totales[k] }));
}

export interface PeriodoCalculo {
  clave: string;
  /** La versión vigente: la más nueva que no fue reemplazada. */
  vigente: Calculo | null;
  /** Historial: versiones reemplazadas, de la más nueva a la más vieja. */
  reemplazadas: Calculo[];
}

/** Agrupa por nómina y periodo; la más reciente primero. */
export function porPeriodo(calculos: Calculo[]): PeriodoCalculo[] {
  const m = new Map<string, Calculo[]>();
  for (const c of calculos) {
    const k = `${c.nomina_id}|${c.periodo_desde}|${c.periodo_hasta}`;
    m.set(k, [...(m.get(k) ?? []), c]);
  }
  return [...m.entries()]
    .map(([clave, l]) => {
      const orden = [...l].sort((a, b) => b.version - a.version);
      return { clave, vigente: orden.find((c) => c.estado !== "reemplazado") ?? null, reemplazadas: orden.filter((c) => c.estado === "reemplazado") };
    })
    .sort((a, b) => {
      const da = (a.vigente ?? a.reemplazadas[0]).periodo_desde;
      const db = (b.vigente ?? b.reemplazadas[0]).periodo_desde;
      return da < db ? 1 : da > db ? -1 : 0;
    });
}

/** Totales que se capturan; «Personas» y «Neto a Pagar» son obligatorios. */
export const OBLIGATORIOS_CALCULO = ["empleados", "neto"];

/** Ruta del archivo en el bucket privado «nomina»: {empresa}/calculos/{uuid}-{nombre}. */
export function rutaCalculo(empresaId: string, nombre: string, uuid = crypto.randomUUID()) {
  const limpio = nombre.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\w.-]+/g, "_").slice(-80);
  return `${empresaId}/calculos/${uuid}-${limpio}`;
}

/** Lo que falta para subir el cálculo (vacío = listo). */
export function faltaCalculo(c: { nomina: string; desde: string; hasta: string; archivo: File | null; totales: Record<string, string> }) {
  const f: string[] = [];
  if (!c.nomina) f.push("la nómina");
  if (!c.desde || !c.hasta) f.push("el periodo");
  else if (c.hasta < c.desde) f.push("un periodo válido");
  if (!c.archivo) f.push("el archivo");
  for (const k of OBLIGATORIOS_CALCULO) if (!(Number(c.totales[k]) > 0)) f.push(TOTALES_ETIQUETA.find(([x]) => x === k)![1].toLowerCase());
  return f;
}
