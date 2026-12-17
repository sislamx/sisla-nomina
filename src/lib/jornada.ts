// Jornada y validaciones del alta (sección 9). Espejo de private.nom_horas_semanales y de los parámetros
// jornada_maxima_semanal y salario_minimo.
import { DIAS_PERIODO, type Periodicidad } from "@/lib/nomina";

export type Dia = "lun" | "mar" | "mie" | "jue" | "vie" | "sab" | "dom";
export const DIAS: { valor: Dia; etiqueta: string }[] = [
  { valor: "lun", etiqueta: "Lunes" },
  { valor: "mar", etiqueta: "Martes" },
  { valor: "mie", etiqueta: "Miércoles" },
  { valor: "jue", etiqueta: "Jueves" },
  { valor: "vie", etiqueta: "Viernes" },
  { valor: "sab", etiqueta: "Sábado" },
  { valor: "dom", etiqueta: "Domingo" },
];

export interface Horario {
  dias: { dia: Dia; entrada: string; salida: string }[];
  comida_minutos: number;
}

/** Base precargada: lunes a viernes de 9:00 a 18:00 con una hora de comida incluida (40 h). */
export const HORARIO_BASE: Horario = {
  dias: (["lun", "mar", "mie", "jue", "vie"] as Dia[]).map((dia) => ({ dia, entrada: "09:00", salida: "18:00" })),
  comida_minutos: 60,
};

const minutos = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + (m || 0);
};

/**
 * Horas por semana. La comida se descuenta sólo si sale a comer fuera del lugar de trabajo; si no sale,
 * cuenta como jornada (art. 64 LFT). Un turno que cruza la medianoche suma hasta el día siguiente.
 */
export function horasSemanales(h: Horario, saleAComer: boolean) {
  let total = 0;
  for (const d of h.dias) {
    let m = minutos(d.salida) - minutos(d.entrada);
    if (m < 0) m += 24 * 60;
    if (saleAComer) m = Math.max(m - Math.max(h.comida_minutos || 0, 0), 0);
    total += m;
  }
  return Math.round((total / 60) * 100) / 100;
}

export interface Parametro {
  clave: string;
  vigente_desde: string;
  valor: unknown;
}

/** Valor vigente de un parámetro en una fecha (el más reciente que no la pase). */
export function parametroVigente<T>(parametros: Parametro[], clave: string, fecha: string): T | null {
  const vigentes = parametros.filter((p) => p.clave === clave && p.vigente_desde <= fecha);
  vigentes.sort((a, b) => (a.vigente_desde < b.vigente_desde ? 1 : -1));
  return vigentes.length ? (vigentes[0].valor as T) : null;
}

export const salarioDiario = (sueldo: number, periodicidad: Periodicidad) => sueldo / DIAS_PERIODO[periodicidad];

export interface ResultadoJornada {
  horas: number;
  maximo: number | null;
  /** Mensajes que no dejan continuar. */
  bloqueos: { campo: "horario" | "sueldo"; mensaje: string }[];
  /** Avisos informativos (no bloquean). */
  avisos: string[];
}

/** Valida jornada y salario del alta con los parámetros vigentes en el primer día de trabajo. */
export function validarJornada(a: {
  horario: Horario;
  saleAComer: boolean | null;
  primerDia: string | null;
  sueldo: number | null;
  periodicidad: Periodicidad | null;
  zona: "general" | "frontera_norte";
  parametros: Parametro[];
}): ResultadoJornada {
  const r: ResultadoJornada = { horas: horasSemanales(a.horario, a.saleAComer ?? true), maximo: null, bloqueos: [], avisos: [] };
  if (a.primerDia) {
    const max = parametroVigente<number>(a.parametros, "jornada_maxima_semanal", a.primerDia);
    r.maximo = max == null ? null : Number(max);
    if (r.maximo != null && a.saleAComer != null && r.horas > r.maximo) {
      r.bloqueos.push({
        campo: "horario",
        mensaje: `El horario suma ${r.horas} h por semana y el máximo para ${a.primerDia.slice(0, 4)} es de ${r.maximo} h. Corrígelo para continuar.`,
      });
    }
    const minimo = parametroVigente<Record<string, number>>(a.parametros, "salario_minimo", a.primerDia)?.[a.zona];
    if (minimo != null && a.sueldo && a.periodicidad) {
      const diario = salarioDiario(a.sueldo, a.periodicidad);
      if (diario < minimo) {
        r.bloqueos.push({
          campo: "sueldo",
          mensaje: `El salario diario queda en $${diario.toFixed(2)}, abajo del mínimo vigente de $${minimo.toFixed(2)}. Corrígelo para continuar.`,
        });
      }
    }
  }
  if (a.horario.dias.some((d) => d.dia === "dom")) {
    r.avisos.push("Trabajar en domingo genera prima dominical (25 % adicional sobre el salario de ese día).");
  }
  if (a.horario.dias.length === 0) r.bloqueos.push({ campo: "horario", mensaje: "Marca al menos un día de trabajo." });
  return r;
}
