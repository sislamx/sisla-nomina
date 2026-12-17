// Totales de un cálculo de nómina, en el orden y con las etiquetas que se muestran.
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
