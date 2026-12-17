// Plazo IMSS de 5 días hábiles (art. 15 fr. I LSS) y contadores de días. Fechas como «AAAA-MM-DD».
// Espejo de private.nom_sumar_dias_habiles: sin sábados, domingos ni días inhábiles (nom_dias_inhabiles).

export const DIAS_PLAZO_IMSS = 5;

const aFecha = (iso: string) => {
  const [a, m, d] = iso.slice(0, 10).split("-").map(Number);
  return new Date(Date.UTC(a, m - 1, d));
};
const aIso = (f: Date) => f.toISOString().slice(0, 10);

/** Hoy en Monterrey (UTC-6 todo el año). */
export function hoyMonterrey(ahora: Date = new Date()) {
  return aIso(new Date(ahora.getTime() - 6 * 60 * 60 * 1000));
}

export function esHabil(iso: string, inhabiles: ReadonlySet<string>) {
  const dia = aFecha(iso).getUTCDay();
  return dia !== 0 && dia !== 6 && !inhabiles.has(iso);
}

export function sumarDiasHabiles(desde: string, dias: number, inhabiles: ReadonlySet<string> = new Set()) {
  const f = aFecha(desde);
  let n = 0;
  while (n < dias) {
    f.setUTCDate(f.getUTCDate() + 1);
    if (esHabil(aIso(f), inhabiles)) n++;
  }
  return aIso(f);
}

export const fechaLimiteImss = (movimiento: string, inhabiles?: ReadonlySet<string>) =>
  sumarDiasHabiles(movimiento, DIAS_PLAZO_IMSS, inhabiles);

/** ¿Ya venció el plazo de 5 días hábiles para avisar al IMSS? */
export const plazoVencido = (movimiento: string, hoy: string, inhabiles?: ReadonlySet<string>) =>
  hoy > fechaLimiteImss(movimiento, inhabiles);

/** Días naturales desde una fecha hasta hoy (contador de la baja: desde el último día de trabajo). */
export function diasDesde(desde: string, hoy: string) {
  return Math.round((aFecha(hoy).getTime() - aFecha(desde).getTime()) / 86_400_000);
}

/** Días naturales que faltan para una fecha (negativo si ya pasó). */
export const diasPara = (hasta: string, hoy: string) => -diasDesde(hasta, hoy);
